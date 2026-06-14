import { runAgentLoop } from "./agent-loop.js";

/**
 * runHarness — the top-level harness.
 *
 * This is what Tejas called "run harness" in his demo.
 * It wraps the agent loop with:
 *   - Retry logic (max N attempts)
 *   - Verification after each attempt
 *   - Login handler intercept
 *
 * The agent loop is called "run harness attempt" here,
 * same as in the talk.
 */
export async function runHarness({
  task,
  tools,
  browserSession,
  verifyFn,
  maxAttempts = 3,
}) {
  console.log(`\n🛡️  Harness starting — max ${maxAttempts} attempts`);

  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    console.log(`\n━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━`);
    console.log(`🔁 Attempt ${attempt} / ${maxAttempts}`);
    console.log(`━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━`);

    // ── LOGIN HANDLER ────────────────────────────────────────
    // Just like Tejas's login handler:
    // The harness intercepts if the browser lands on a login page
    // and handles it DETERMINISTICALLY (not the agent's job).
    const loginHandler = async () => {
      const currentURL = browserSession.currentURL();
      const isLoginPage =
        currentURL.includes("login") ||
        currentURL.includes("signin") ||
        currentURL.includes("auth");

      if (isLoginPage) {
        console.log(`\n🔐 Harness detected login page: ${currentURL}`);
        console.log("   ⚠️  ImgBB upload works without login.");
        console.log("   Harness will navigate back to upload page...");

        // Navigate back to upload page (ImgBB doesn't require login for basic upload)
        await browserSession.page.goto("https://imgbb.com", {
          waitUntil: "domcontentloaded",
        });

        console.log("   ✅ Harness recovered from login redirect");
      }
    };

    // ── RUN AGENT ATTEMPT ────────────────────────────────────
    let result;
    try {
      result = await runAgentLoop({
        task,
        tools,
        loginHandler,
      });
    } catch (err) {
      console.log(`\n💥 Agent loop crashed: ${err.message}`);
      result = { trace: [], status: "crashed", link: null };
    }

    console.log(`\n   Agent loop ended with status: ${result.status}`);

    // ── VERIFY STEP ──────────────────────────────────────────
    // This is the key part: don't trust the agent blindly.
    // Run a deterministic check to confirm success.
    const verification = verifyFn(result.trace, result.link);

    if (verification.success) {
      console.log("\n✅ Verification passed!");
      return {
        success: true,
        link: verification.link,
        attempts: attempt,
      };
    } else {
      console.log(`\n❌ Verification failed: ${verification.reason}`);

      if (attempt < maxAttempts) {
        console.log("   Retrying...\n");
        // Navigate back to start for retry
        try {
          await browserSession.page.goto("https://imgbb.com", {
            waitUntil: "domcontentloaded",
          });
        } catch (_) {}
      }
    }
  }

  // All attempts exhausted
  return {
    success: false,
    reason: `Failed after ${maxAttempts} attempts`,
    attempts: maxAttempts,
  };
}
