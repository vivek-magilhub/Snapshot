import { GoogleGenAI } from "@google/genai";
import {
  DEFAULT_GUARDRAILS,
  isIterationLimitHit,
  compressContext,
} from "./guardrails.js";

const ai = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY });

/**
 * Extracts the retry delay in ms from a 429 error message.
 * The API tells us exactly how long to wait — use that instead of guessing.
 * e.g. "Please retry in 37.6s" → 38000ms
 */
function getRetryDelayMs(errorMessage, attempt) {
  const match = errorMessage?.match(/retry in (\d+(?:\.\d+)?)s/i);
  if (match) {
    const seconds = Math.ceil(parseFloat(match[1]));
    return seconds * 1000;
  }
  // Fallback: exponential backoff if no delay found in message
  return 2000 * attempt;
}

async function callGeminiWithRetry(model, contents, functionDeclarations, maxRetries = 4) {
  for (let attempt = 1; attempt <= maxRetries; attempt++) {
    try {
      return await ai.models.generateContent({
        model,
        contents,
        config: { tools: [{ functionDeclarations }] },
      });
    } catch (err) {
      const is503 = err.message?.includes("503") || err.message?.includes("UNAVAILABLE");
      const is429 = err.message?.includes("429") || err.message?.includes("RESOURCE_EXHAUSTED");

      if ((is503 || is429) && attempt < maxRetries) {
        // ✅ FIX: Read the exact wait time from the API error message
        const waitMs = getRetryDelayMs(err.message, attempt);
        const waitSec = Math.ceil(waitMs / 1000);
        console.log(`   ⏳ Gemini ${is429 ? "429 quota" : "503 overload"} — API says wait ${waitSec}s (attempt ${attempt}/${maxRetries})...`);
        await new Promise((r) => setTimeout(r, waitMs));
        continue;
      }
      throw err;
    }
  }
}

export async function runAgentLoop({
  task,
  tools,
  loginHandler,
  guardrails = DEFAULT_GUARDRAILS,
}) {
  const MODEL = "gemini-2.5-flash-lite";

  const functionDeclarations = tools.map((t) => ({
    name: t.name,
    description: t.description,
    parameters: t.parameters,
  }));

  let contents = [{ role: "user", parts: [{ text: task }] }];
  const trace = [];
  let iteration = 0;

  while (true) {
    iteration++;
    console.log(`\n🔄 Iteration ${iteration}`);

    if (isIterationLimitHit(iteration, guardrails)) {
      console.log("⚠️  Max iterations hit — stopping loop.");
      trace.push({ type: "guardrail", event: "max_iterations_hit", iteration });
      return { trace, status: "max_iterations_hit" };
    }

    if (contents.length > guardrails.maxMessages) {
      const first = contents.slice(0, 1);
      const last = contents.slice(-2);
      contents = [...first, ...last];
      console.log(`🗜️  Context compressed to ${contents.length} messages`);
    }

    const response = await callGeminiWithRetry(MODEL, contents, functionDeclarations);
    const candidate = response.candidates[0];
    const finishReason = candidate.finishReason;
    const parts = candidate.content.parts || [];

    console.log(`   Stop reason: ${finishReason}`);

    contents.push({ role: "model", parts });

    const functionCallParts = parts.filter((p) => p.functionCall);

    if (functionCallParts.length === 0) {
      const lastText = parts.filter((p) => p.text).map((p) => p.text).join("");
      trace.push({ type: "end_turn", text: lastText });
      console.log("   Gemini ended turn:", lastText.slice(0, 120));

      const linkMatch = lastText.match(/LINK:(https?:\/\/\S+)/);
      if (linkMatch) return { trace, status: "success", link: linkMatch[1] };

      return { trace, status: "ended_without_link", text: lastText };
    }

    const functionResponseParts = [];

    for (const part of functionCallParts) {
      const toolName = part.functionCall.name;
      const toolInput = part.functionCall.args || {};

      console.log(`   🔧 Tool call: ${toolName}`, JSON.stringify(toolInput).slice(0, 80));

      if (loginHandler) await loginHandler();

      const tool = tools.find((t) => t.name === toolName);
      let toolResult;

      if (!tool) {
        toolResult = `Error: Unknown tool "${toolName}"`;
      } else {
        try {
          toolResult = await tool.execute(toolInput);
        } catch (err) {
          toolResult = `Error executing ${toolName}: ${err.message}`;
        }
      }

      console.log(`   ✅ Result: ${String(toolResult).slice(0, 100)}`);

      trace.push({ type: "tool_call", name: toolName, input: toolInput, result: toolResult });

      if (toolName === "done" && String(toolResult).startsWith("DONE:")) {
        const link = toolResult.replace("DONE:", "").trim();
        return { trace, status: "success", link };
      }

      functionResponseParts.push({
        functionResponse: { name: toolName, response: { result: String(toolResult) } },
      });
    }

    contents.push({ role: "user", parts: functionResponseParts });
  }
}