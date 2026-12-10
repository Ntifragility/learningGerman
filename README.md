# LinguaFloat Web — Installable German Reader & Shadowing PWA

A **100% static, zero-server Progressive Web App (PWA)** for interactive German listening, shadowing, and reading practice. Designed to run anywhere—including locked-down company laptops—with **no `.exe`, no Python, no installation rights, and no cloud backend required**.

## Two Ways to Run It

### Option A: Pin as an Independent Windows Taskbar App (Recommended)
1. Host this folder on any free static HTTPS URL (for example, **GitHub Pages**: push this folder to a repo → *Settings → Pages → Deploy from branch `main` / root*).
2. Open that `https://...` URL in **Chrome** or **Edge**.
3. Click the **⬇️ Install App (Pin to Taskbar)** button in the sidebar (or the browser address-bar Install icon).
4. Right-click the LinguaFloat icon in your Windows Taskbar → **Pin to taskbar**.
   - Now it launches in its own clean standalone window, works **100% offline**, and supports **📌 Always-on-Top Floating Mode**!

### Option B: Instant Offline File Mode (Zero Hosting)
- Simply **double-click `index.html`** to open it directly in Chrome, Edge, or Firefox.

## Key Features

- **🎙️ Built-In Dual AI Audio Transcription (Raw `.mp3` → Word-Synced German Text):**
  - **⚡ Groq Whisper (`whisper-large-v3-turbo`):** Paste your free key from [console.groq.com/keys](https://console.groq.com/keys) in **⚙️ AI Settings** (Free Tier: 8 hrs/day, ~2 sec per file, pinpoint word-level timestamps).
  - **🧠 In-Browser Whisper (`Transformers.js`):** Zero API key, runs locally inside Chrome/Edge via WebAssembly, downloads once (~40–75 MB) and stays cached offline!
- **📁 Direct Local Folder Link:** Click **📁 Link Folder** in Chrome/Edge to point directly at a local folder on your PC (e.g., `downloads/`) containing your `.mp3`/`.m4a` files and matching `_transcript.json` / `.srt` / `.vtt` files—nothing is uploaded to the cloud.
- **📌 Always-on-Top Floating Mini-Player (`F`):** Uses Chrome/Edge **Document Picture-in-Picture** to pop out a live synchronized floating window that stays above Excel, Teams, Outlook, or any other app (with automatic compact popup fallback).
- **⬇️ Installable Offline PWA:** Includes `manifest.json`, Taskbar icons, and `sw.js` Service Worker for full offline caching.
- **✨ New Text Lesson & Starter Lessons (A1–B1):** Study immediately with built-in German browser speech (`de-DE`) or paste any German article/dialogue.
- **Word-by-Word Sync, Shadowing & A–B Loops:** Click any paragraph to replay, loop `1x`/`2x`/`∞`, or `Shift+Click` for an A–B multi-paragraph range loop.
- **Noun Gender Highlighting & English Translations:** Color-codes `der` (blue), `die` (red), `das` (green), toggles inline `EN` subtitles, and offers highlight-to-translate popovers with German pronunciation (`🔊`).

## Project Structure

```
Project_Learn_German/
├── index.html            # Main entry point (PWA + file:// compatible)
├── manifest.json         # Web App Manifest (standalone window & Taskbar icons)
├── sw.js                 # Offline Service Worker (relative paths for any host)
├── web/
│   ├── style.css         # Responsive Dark/Light theme & ticker mode
│   ├── app.js            # Core sync engine, audio/TTS, loops, PWA & translation
│   ├── local-folder.js   # Chrome/Edge File System Access API local folder link
│   ├── pip-float.js      # Document Picture-in-Picture Always-on-Top mini-player
│   ├── storage.js        # IndexedDB + localStorage persistence
│   ├── parsers.js        # .json, .srt, .vtt, plain text & noun gender engine
│   ├── demo-lessons.js   # Built-in A1, A2, B1 German starter lessons
│   └── icon*.{svg,png}   # App & Windows Taskbar icons
└── src/                  # (Legacy) Optional offline Whisper CLI / Python scripts
```
