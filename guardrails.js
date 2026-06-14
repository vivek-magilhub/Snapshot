// ── GUARDRAILS ───────────────────────────────────────────────
// Just like Tejas showed: guardrails are limits that prevent
// the agent from going off the rails (infinite loops, token burn, etc.)

export const DEFAULT_GUARDRAILS = {
  maxIterations: 15,     // max tool calls before giving up
  maxMessages: 20,       // max messages before compressing context
};

/**
 * Checks if max iterations has been hit.
 */
export function isIterationLimitHit(iteration, guardrails = DEFAULT_GUARDRAILS) {
  return iteration >= guardrails.maxIterations;
}

/**
 * Compresses context if too many messages accumulate.
 * Keeps: system prompt + first user message + last 2 messages.
 * (same naive strategy as Tejas showed — simple but effective)
 */
export function compressContext(messages) {
  if (messages.length <= 6) return messages; // nothing to compress

  const system = messages.filter((m) => m.role === "system");
  const firstUser = messages.filter((m) => m.role === "user").slice(0, 1);
  const lastTwo = messages.slice(-2);

  const compressed = [...system, ...firstUser, ...lastTwo];
  console.log(
    `🗜️  Context compressed: ${messages.length} → ${compressed.length} messages`
  );
  return compressed;
}
