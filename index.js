import { runHarness } from "./harness.js";
import { takeScreenshot } from "./screenshot.js";
import { createTools } from "./tools.js";
import { verifyUpload } from "./verify.js";

const TASK = `
You are a browser agent. Upload a screenshot to ImgBB and get the image link.

Follow these steps IN ORDER:

1. navigate → "https://imgbb.com"
2. upload_file → filePath: "./screenshot.png"
   (this clicks "Start uploading" and selects the file)
3. wait → ms: 2000
   (let the preview load)
4. click_upload_button
   (clicks the green UPLOAD button visible on screen)
5. wait → ms: 5000
   (wait for upload to complete and links to appear)
6. get_links
   (find the image URL)
7. done → link: <the ibb.co URL from get_links>

Rules:
- Do NOT skip click_upload_button — the file is selected but NOT uploaded until you click it
- Do NOT try any other selectors or approaches
- Call done as soon as you have a link containing "ibb.co"
`;

async function main() {
  console.log("\n🚀 ImgBB Upload Agent Harness Starting...\n");

  console.log("📸 Taking screenshot...");
  await takeScreenshot("./screenshot.png");
  console.log("✅ Screenshot saved: screenshot.png\n");

  const { tools, browserSession } = await createTools();

  const result = await runHarness({
    task: TASK,
    tools,
    browserSession,
    verifyFn: verifyUpload,
    maxAttempts: 3,
  });

  if (result.success) {
    console.log("\n🎉 SUCCESS!");
    console.log("📎 Image Link:", result.link);
  } else {
    console.log("\n❌ FAILED after all attempts.");
    console.log("Reason:", result.reason);
  }

  await browserSession.close();
}

main().catch(console.error);