# StayVisible — Visibility, Focus, Anti-Copy-Paste & AI Page Assistant

A zero-build Manifest V3 Chrome extension (`v1.2.0`) that prevents whitelisted websites from detecting tab switches, minimized windows, focus loss, or cursor exits, bypasses anti-copy-paste restrictions, and provides a camouflaged multi-provider AI assistant with Vision, earphone whisper TTS, and optional CSS Custom Highlights.

## Features

- **Whitelist-Only Mode**: Inactive on all websites by default. Protection and the AI assistant only run on domains you explicitly whitelist (matching both exact domains and subdomains).
- **Aggressive Detection Shields** (individually toggleable, all enabled by default, stealth-hardened via `adoptedStyleSheets` and a single non-identifying state symbol):
  - **Page Visibility API**: Forces `document.hidden`, `webkitHidden`, `mozHidden`, `msHidden`, and `prerendering` to `false`; keeps `visibilityState` at `"visible"`; suppresses `visibilitychange`, `prerenderingchange`, `freeze`, and `resume`; blocks `Screen.isExtended`, `getScreenDetails()`, and `IdleDetector.requestPermission()`.
  - **Focus & Blur**: Forces `document.hasFocus()` to `true` and suppresses window/document `blur`, `focus`, `focusout`, and `focusin` leaks (including exit `focusout` on buttons) while preserving normal in-page `<input>` focus and blur events.
  - **Mouse Leave / Viewport Exit**: Suppresses viewport-level `mouseleave`, `pointerleave`, and cursor-exit `mouseout`/`pointerout` (`relatedTarget === null`) while keeping in-page hover menus working.
  - **Bypass Anti-Copy-Paste**: Re-enables text selection via `adoptedStyleSheets` (`user-select: text !important`), removes inline `oncopy`/`oncut`/`onpaste`/`oncontextmenu`/`onselectstart` traps, and stops `copy`, `cut`, `paste`, `contextmenu`, `selectstart`, and `Ctrl+C`/`V`/`X`/`A` keydown blockers.
  - **Embedded Iframes**: Applies enabled shields to same-origin and cross-origin iframes on whitelisted pages.
- **Multi-Provider AI Page Assistant**:
  - **Providers**: Supports **Google AI Studio (Gemini)** (`v1beta`, `x-goog-api-key` header, `gemini-3.5-flash-lite` default, automatic 2.5 → 3.5/3.8 migration, automatic short-backoff `503`/`502`/`504` retry with fallback to `gemini-3.5-flash-lite`, live model discovery) and **OpenAI-Compatible** endpoints (OpenAI, Groq, OpenRouter, or custom Base URL with Bearer token and automatic text-only fallback if a model rejects images).
  - **Camouflaged Floating Window**: Dark navy & violet palette (`#111524` / `#7c3aed`) inside a closed Shadow DOM with configurable opacity (`35%–100%`), optional compact width (`268px`), and optional auto-hide timer (`5s`–`30s`, paused while hovering or typing).
  - **Shortcut-Only & Right-Click Trigger**: Stays completely hidden on page load (no standby pill) until opened via `Alt+Shift+S` (or right-click **Analisis dengan StayVisible AI**), and closes via `Alt+Shift+S` or `Esc`.
  - **Viewport-First Extraction & Vision**: Prioritizes selected text, primary content containers (`main`, `article`, `.question`, `.exam`), near-viewport text, KaTeX formulas, and an optional clean viewport screenshot (`Vision`).
  - **Earphone Whisper (TTS)**: Uses `chrome.tts` (with `speechSynthesis` fallback) to whisper a concise spoken summary with configurable volume, speed, pitch, and voice, plus silent whisper-only analysis via `Alt+Shift+W` (without opening the popup).
  - **Optional Thin Page Highlight**: Marks key clues using the non-destructive **CSS Custom Highlight API** (`::highlight(...)` via `adoptedStyleSheets` with DOM span fallback), toggleable in Options and clearable via `Alt+Shift+H`.
- **Instant Toggle & Backup**: One-click active-tab protection from the popup, live `ON`/`ERR` badge diagnostics + `Grant Access`, plus bulk add, search, per-provider isolated API Key management (`stayvisible_ai_credentials`, excluded from exports), and JSON import/export in Options.

## Keyboard Shortcuts

| Shortcut | Command | Action |
| :--- | :--- | :--- |
| `Alt+Shift+S` | `toggle-ai-widget` | Open or hide the floating AI window and analyze the active whitelisted tab |
| `Alt+Shift+W` | `whisper-analyze` | Silently analyze the active whitelisted tab and whisper the answer via TTS (window stays hidden) |
| `Alt+Shift+H` | `clear-highlights` | Clear active thin page highlights on the current tab |

Customize shortcuts anytime at `chrome://extensions/shortcuts`.

## Load Unpacked in Chrome

1. Open `chrome://extensions` in Google Chrome (or any Chromium-based browser).
2. Enable **Developer mode** in the top-right corner.
3. Click **Load unpacked** and select this extension folder (`extension`).
4. Ensure **Details → Site access** is set to **On all sites**, and pin **StayVisible** to your toolbar.

## Usage

1. Add your **Google AI Studio** or **OpenAI-Compatible** API Key via the **API Key** button in the toolbar popup or in **Manage** (`options/options.html`), test the connection, and optionally enable **Earphone Whisper**, **Compact Width**, **Opacity**, or **Auto-Hide**.
2. Visit any HTTP/HTTPS site you want to protect.
3. Click the **StayVisible** icon in the toolbar and click **Not Protected** to switch it to **Protected (ON)** (or add a domain manually in the Whitelist form).
4. Click **Reload** in the popup banner if you want full `document_start` hook coverage for visibility, focus, mouse-leave, and anti-copy-paste shields.
5. Press `Alt+Shift+S` on a protected tab to open the AI window, `Alt+Shift+W` for a silent audio whisper, or `Alt+Shift+H` to clear highlights.

## Local Testing & Verification

Run the automated test suite (Node.js `>= 20`, zero external dependencies):

```powershell
node tests/run-tests.mjs
```

To test live in Chrome with `test-page.html`, serve the folder over HTTP:

```powershell
python -m http.server 8080
```

Then open `http://localhost:8080/test-page.html`, toggle `localhost` to **Protected (ON)**, and reload the tab. Note that `localhost` and `127.0.0.1` are whitelisted separately, and `file://` URLs are not supported (serve over HTTP instead). Verify visibility/focus/mouse-leave blocking, text selection/copy/paste/right-click inside the Anti-Copy-Paste zone, and AI shortcuts `Alt+Shift+S` / `Alt+Shift+W` / `Alt+Shift+H`.
