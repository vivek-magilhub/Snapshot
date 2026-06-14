export function verifyUpload(trace, link) {
  console.log("\n🔍 Running verification...");

  // ── Check 1: upload_file called? ──────────────────────────
  const uploadCall = trace.find(
    (e) => e.type === "tool_call" && e.name === "upload_file"
  );
  if (!uploadCall) {
    return { success: false, reason: "Agent never called upload_file — file was never uploaded" };
  }
  console.log("   ✅ upload_file was called (filechooser intercepted)");

  // ── Check 2: upload_file succeeded? ───────────────────────
  if (String(uploadCall.result).toLowerCase().startsWith("error")) {
    return { success: false, reason: `upload_file failed: ${uploadCall.result}` };
  }
  console.log("   ✅ upload_file succeeded");

  // ── Check 3: UPLOAD button clicked? ───────────────────────
  const uploadBtnCall = trace.find(
    (e) => e.type === "tool_call" && e.name === "click_upload_button"
  );
  if (!uploadBtnCall) {
    return { success: false, reason: "Agent never clicked the UPLOAD button — upload not submitted" };
  }
  console.log("   ✅ UPLOAD button was clicked");

  // ── Check 4: Got a link? ───────────────────────────────────
  if (!link) {
    // Fallback: scan get_links trace for ibb.co URL
    const linksCall = trace.find((e) => e.type === "tool_call" && e.name === "get_links");
    if (linksCall) {
      const match = String(linksCall.result).match(/https?:\/\/[^\s]*ibb\.co[^\s]*/);
      if (match) {
        console.log("   ✅ Link recovered from get_links trace");
        return { success: true, link: match[0] };
      }
    }
    return { success: false, reason: "Upload submitted but no image link was found" };
  }
  console.log("   ✅ Link returned by agent");

  // ── Check 5: Valid ImgBB URL? ──────────────────────────────
  if (!link.includes("ibb.co") && !link.includes("imgbb.com")) {
    return { success: false, reason: `Not a valid ImgBB URL: ${link}` };
  }
  console.log("   ✅ Valid ImgBB URL confirmed");

  return { success: true, link };
}