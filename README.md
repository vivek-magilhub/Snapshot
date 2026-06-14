# SnapShot — AI Browser Agent Harness

> Take a screenshot. Upload it. Get the link. Automatically.

SnapShot is an AI agent harness that captures your screen, uploads it to [ImgBB](https://imgbb.com), and returns a shareable image link — all without you touching the browser. Built on the **agent harness pattern** introduced by Tejas Kumar (IBM): a cheap AI model made reliable through guardrails, a login handler, a verify step, and retry logic.

---

## How it works

```
📸 Screenshot  →  🤖 Agent  →  🌐 ImgBB  →  🔗 Link
```

1. Takes a screenshot of your current screen
2. Opens a browser and navigates to imgbb.com
3. Intercepts the file chooser dialog and selects the screenshot
4. Clicks the UPLOAD button
5. Reads the image link from the embed codes textarea
6. Verifies the link is real before returning it

The AI never guesses selectors. The harness handles everything fragile — file dialogs, upload buttons, link extraction — deterministically.

---

## Project structure

```
SnapShot/
│
├── index.js          ← Entry point — runs the full pipeline
├── screenshot.js     ← Captures screen (Windows / macOS / Linux)
├── capture.ps1       ← PowerShell screen capture script (Windows)
├── tools.js          ← Browser tools the agent can call
├── agent-loop.js     ← Core LLM loop (Gemini 2.5 Flash Lite)
├── guardrails.js     ← Max iterations, context compression
├── harness.js        ← Retry logic, login handler, verify step
└── verify.js         ← Deterministic upload confirmation
```

---

## Harness components

Every component maps directly to Tejas Kumar's agent harness pattern:

| Component | File | What it does |
|---|---|---|
| Tool registry | `tools.js` | navigate, upload_file, click_upload_button, get_links, done |
| Agent loop | `agent-loop.js` | `while(true)` loop — calls Gemini, executes tools, feeds results back |
| Guardrails | `guardrails.js` | Stops after 15 iterations; compresses context after 20 messages |
| Login handler | `harness.js` | Intercepts unexpected login redirects; navigates back automatically |
| Verify step | `verify.js` | Confirms upload_file ran, UPLOAD was clicked, and link is a real ibb.co URL |
| Retry logic | `harness.js` | Tries up to 3 times; reads exact wait time from API error messages |

---

## Setup

### 1. Install dependencies

```bash
npm install
npx playwright install chromium
```

### 2. Get your free API keys

**Gemini API key** (free, no credit card):
1. Go to [aistudio.google.com/app/apikey](https://aistudio.google.com/app/apikey)
2. Sign in with your Google account
3. Click "Create API key"

**Free tier limits:** 1,500 requests/day, 15 requests/minute on `gemini-2.5-flash-lite`

### 3. Set environment variables

**Windows (PowerShell):**
```powershell
$env:GEMINI_API_KEY = "your_gemini_key_here"
```

**macOS / Linux:**
```bash
export GEMINI_API_KEY="your_gemini_key_here"
```

### 4. Run

```bash
npm start
```

---

## What to expect

```
🚀 SnapShot — AI Browser Agent Harness Starting...

📸 Taking screenshot...
✅ Screenshot saved: screenshot.png

🛡️  Harness starting — max 3 attempts

━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
🔁 Attempt 1 / 3
━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━

🔄 Iteration 1
   🔧 Tool call: navigate { url: 'https://imgbb.com' }
   ✅ Result: Navigated to https://imgbb.com

🔄 Iteration 2
   🔧 Tool call: upload_file { filePath: './screenshot.png' }
   ✅ Result: File selected — filechooser intercepted

🔄 Iteration 3
   🔧 Tool call: click_upload_button
   ✅ Result: Clicked UPLOAD button

🔄 Iteration 4
   🔧 Tool call: get_links
   ✅ Result: ImgBB links found: https://ibb.co/xxxxxxx

🔍 Running verification...
   ✅ upload_file was called
   ✅ upload_file succeeded
   ✅ UPLOAD button was clicked
   ✅ Link returned by agent
   ✅ Valid ImgBB URL confirmed

🎉 SUCCESS!
📎 Image Link: https://ibb.co/xxxxxxx
```

---

## How the file upload works

ImgBB uses **Dropzone.js** — the file input is hidden and dynamically injected with no stable CSS selector. Instead of trying to find it, SnapShot uses Playwright's **filechooser intercept**:

```js
// Listen FIRST, then click — both in Promise.all (order matters)
const [fileChooser] = await Promise.all([
  page.waitForEvent('filechooser'),              // intercept before dialog opens
  page.getByText('Start uploading').first().click()  // trigger it
]);
await fileChooser.setFiles(absolutePath);        // bypass OS dialog entirely
```

This intercepts the OS file picker *before* it opens, so the agent never has to interact with native OS dialogs.

---

## Troubleshooting

**`Screenshot file was not created`**
The `capture.ps1` script must be in the same folder as `screenshot.js`. On Windows, inline PowerShell commands have variable interpolation issues — the `.ps1` file avoids this entirely.

**`429 Too Many Requests`**
You've hit the free tier daily limit (20 requests/day on first use, 1,500/day normally). The harness reads the exact retry delay from the API error and waits accordingly. If all 3 attempts exhaust the quota, wait until the next day or create a new API key project.

**`503 Service Unavailable`**
Gemini is overloaded. The harness retries automatically with backoff — usually resolves within 1-2 retries.

**`Agent never clicked the UPLOAD button`**
ImgBB has two stages: file selection, then clicking the green UPLOAD button. If the agent skips the second step, the harness catches it in the verify step and retries.

---

## Key design principle

> *"I did not touch the prompt once. We just built a harness and the outcome radically changed."*
> — Tejas Kumar, IBM

SnapShot uses `gemini-2.5-flash-lite` — a small, free model — but makes it reliable through the harness:

- Guardrails prevent infinite loops and token burn
- The filechooser intercept removes selector guessing entirely
- The verify step prevents the agent from lying about success
- Smart retry logic reads wait times directly from API errors
- Retry logic at the harness level handles transient failures

The model is replaceable. The harness is what makes it work.