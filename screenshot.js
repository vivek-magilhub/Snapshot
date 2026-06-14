import { exec } from "child_process";
import { promisify } from "util";
import { existsSync } from "fs";
import { resolve, dirname } from "path";
import { fileURLToPath } from "url";

const execAsync = promisify(exec);
const __dirname = dirname(fileURLToPath(import.meta.url));

/**
 * Takes a screenshot of the current screen and saves it to outputPath.
 *
 * FIX: On Windows, we call the capture.ps1 script file instead of
 * inline PowerShell commands — because inline commands have $variable
 * interpolation issues when passed through Node's exec().
 */
export async function takeScreenshot(outputPath = "./screenshot.png") {
  const platform = process.platform;

  // Resolve to absolute path — PowerShell needs this
  const absolutePath = resolve(outputPath);

  try {
    if (platform === "darwin") {
      // macOS
      await execAsync(`screencapture -x "${absolutePath}"`);

    } else if (platform === "linux") {
      // Try scrot first, then gnome-screenshot
      try {
        await execAsync(`scrot "${absolutePath}"`);
      } catch {
        await execAsync(`gnome-screenshot -f "${absolutePath}"`);
      }

    } else if (platform === "win32") {
      // ✅ FIX: Use the capture.ps1 script file instead of inline command.
      // Inline PowerShell in exec() breaks because Node interprets $variables
      // before passing them to PowerShell.
      // The capture.ps1 file is in the same folder as this script.
      const scriptPath = resolve(__dirname, "capture.ps1");

      if (!existsSync(scriptPath)) {
        throw new Error(
          `capture.ps1 not found at: ${scriptPath}\n` +
          `Please make sure capture.ps1 is in your project folder.`
        );
      }

      // Call the .ps1 file and pass output path as a parameter
      await execAsync(
        `powershell -ExecutionPolicy Bypass -File "${scriptPath}" -OutputPath "${absolutePath}"`
      );

    } else {
      throw new Error(`Unsupported platform: ${platform}`);
    }

    // ── Verify file was actually created ────────────────────
    if (!existsSync(absolutePath)) {
      throw new Error("Screenshot file was not created.");
    }

    console.log(`✅ Screenshot taken → ${absolutePath}`);

  } catch (err) {
    throw new Error(`❌ Screenshot failed: ${err.message}`);
  }
}