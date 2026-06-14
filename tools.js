import { chromium } from "playwright";
import path from "path";
import { fileURLToPath } from "url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));

export async function createTools() {
  const browser = await chromium.launch({ headless: false });
  const context = await browser.newContext();
  const page = await context.newPage();

  const browserSession = {
    page,
    context,
    browser,
    currentURL: () => page.url(),
    close: async () => await browser.close(),
  };

  const tools = [
    {
      name: "navigate",
      description: "Navigate browser to a URL",
      parameters: {
        type: "object",
        properties: {
          url: { type: "string", description: "The URL to navigate to" },
        },
        required: ["url"],
      },
      execute: async ({ url }) => {
        await page.goto(url, { waitUntil: "domcontentloaded", timeout: 30000 });
        return `Navigated to ${url}`;
      },
    },

    {
      name: "click",
      description: "Click an element by CSS selector or visible text",
      parameters: {
        type: "object",
        properties: {
          selector: { type: "string", description: "CSS selector or visible text to click" },
        },
        required: ["selector"],
      },
      execute: async ({ selector }) => {
        try {
          await page.click(selector, { timeout: 10000 });
          return `Clicked: ${selector}`;
        } catch {
          await page.getByText(selector).first().click();
          return `Clicked by text: ${selector}`;
        }
      },
    },

    // ── STEP 1: File selection via filechooser intercept ────
    {
      name: "upload_file",
      description: "Click 'Start uploading', intercept the file dialog, and select the file. Call click_upload_button after this to submit.",
      parameters: {
        type: "object",
        properties: {
          filePath: { type: "string", description: "Path to the image file" },
        },
        required: ["filePath"],
      },
      execute: async ({ filePath }) => {
        const absolutePath = path.resolve(__dirname, filePath);

        const [fileChooser] = await Promise.all([
          page.waitForEvent("filechooser", { timeout: 15000 }),
          page.getByText("Start uploading").first().click(),
        ]);

        await fileChooser.setFiles(absolutePath);
        return `File selected: ${absolutePath}. Now call click_upload_button to submit.`;
      },
    },

    // ── STEP 2: Click the green UPLOAD button ───────────────
    // This is the button visible in your screenshot after file is selected.
    // It's a separate step because ImgBB shows a preview+UPLOAD page
    // after file selection before actually uploading.
    {
      name: "click_upload_button",
      description: "Click the green UPLOAD button that appears after file selection to submit the upload",
      parameters: { type: "object", properties: {} },
      execute: async () => {
        try {
          // Try the green UPLOAD button by text first
          await page.getByRole("button", { name: /upload/i }).first().click({ timeout: 10000 });
          return "Clicked UPLOAD button";
        } catch {
          try {
            // Fallback: find button with text "UPLOAD"
            await page.getByText("UPLOAD").first().click({ timeout: 10000 });
            return "Clicked UPLOAD button (text fallback)";
          } catch {
            // Last fallback: any submit/upload button
            await page.locator("button[type=submit], input[type=submit], .btn-upload, #upload-submit").first().click({ timeout: 10000 });
            return "Clicked UPLOAD button (selector fallback)";
          }
        }
      },
    },

    {
      name: "wait",
      description: "Wait for a number of milliseconds",
      parameters: {
        type: "object",
        properties: {
          ms: { type: "number", description: "Milliseconds to wait" },
        },
        required: ["ms"],
      },
      execute: async ({ ms }) => {
        await page.waitForTimeout(ms);
        return `Waited ${ms}ms`;
      },
    },

    {
      name: "wait_for_selector",
      description: "Wait until an element appears on the page",
      parameters: {
        type: "object",
        properties: {
          selector: { type: "string", description: "CSS selector to wait for" },
        },
        required: ["selector"],
      },
      execute: async ({ selector }) => {
        await page.waitForSelector(selector, { timeout: 30000 });
        return `Element appeared: ${selector}`;
      },
    },

    {
      name: "get_page_content",
      description: "Get current page URL and visible text",
      parameters: { type: "object", properties: {} },
      execute: async () => {
        const url = page.url();
        const body = await page.locator("body").innerText();
        return `URL: ${url}\nContent:\n${body.slice(0, 2000)}`;
      },
    },

    // ── get_upload_link: reads the link from the textarea ───
    // After upload ImgBB shows "Embed codes" with a textarea
    // containing the viewer link (https://ibb.co/...).
    // We read textarea values directly — NOT href attributes.
    {
      name: "get_links",
      description: "Read the image link from the embed codes textarea shown after upload completes",
      parameters: { type: "object", properties: {} },
      execute: async () => {
        const result = await page.evaluate(() => {
          // ── Priority 1: read all textarea values ────────────
          // ImgBB puts the viewer link in a <textarea> after upload
          const textareas = Array.from(document.querySelectorAll("textarea"));
          const taValues = textareas
            .map((t) => t.value?.trim())
            .filter((v) => v && v.startsWith("http"));

          // ── Priority 2: read input[type=text] values ────────
          const inputs = Array.from(document.querySelectorAll("input[type=text], input:not([type])"));
          const inputValues = inputs
            .map((i) => i.value?.trim())
            .filter((v) => v && v.startsWith("http"));

          // ── Priority 3: anchor hrefs ─────────────────────────
          const anchors = Array.from(document.querySelectorAll("a[href]"))
            .map((a) => a.href)
            .filter((h) => h && h.startsWith("http"));

          return [...taValues, ...inputValues, ...anchors];
        });

        // Filter to ibb.co links only
        const imgbbLinks = [...new Set(
          result.filter((l) => l.includes("ibb.co") || l.includes("i.ibb.co"))
        )];

        if (imgbbLinks.length > 0) {
          return `ImgBB links found:\n${imgbbLinks.join("\n")}`;
        }

        // No ibb.co links — return all http links for debugging
        const allLinks = [...new Set(result.filter((l) => l.startsWith("http")))];
        return `No ImgBB links yet. All values found:\n${allLinks.slice(0, 15).join("\n")}`;
      },
    },

    {
      name: "get_text",
      description: "Get text content of an element",
      parameters: {
        type: "object",
        properties: {
          selector: { type: "string", description: "CSS selector" },
        },
        required: ["selector"],
      },
      execute: async ({ selector }) => {
        const text = await page.locator(selector).first().textContent();
        return `Text: ${text}`;
      },
    },

    {
      name: "done",
      description: "Signal task is complete with the final image link",
      parameters: {
        type: "object",
        properties: {
          link: { type: "string", description: "The uploaded image URL from ImgBB" },
        },
        required: ["link"],
      },
      execute: async ({ link }) => {
        return `DONE:${link}`;
      },
    },
  ];

  return { tools, browserSession };
}