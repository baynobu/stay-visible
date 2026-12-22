# StayVisible — Source of Truth (Canonical Development Context)

> **Purpose:** Single canonical reference for future development ("vibe coding") on **StayVisible**. Read this file before modifying any module, adding AI providers, or changing stealth/DOM behavior.

---

## 1. Project Overview
- **Name:** StayVisible — Visibility & Focus Blocker
- **Platform:** Chrome Extension Manifest V3 (MV3)
- **Current Version:** `1.3.0`
- **Tech Stack:** Zero-build Vanilla ES Modules (`type: "module"`), classic content scripts (`MAIN` / `ISOLATED` world), zero-dependency `node:test` test suite (Node.js `v26+`).
- **Repository:** `https://github.com/baynobu/stay-visible.git` (git root is `extension/`).

---

## 2. Git & Release Workflow
- **`main`:** Always deployable / loadable in Chrome (`chrome://extensions` → Load unpacked).
- **Feature/Fix Branches:** Create `feat/<slug>` or `fix/<slug>` from `main` for every new task.
- **Atomic Commits:** Group changes by layer/concern (`feat(ai-config): ...`, `feat(background): ...`, `feat(ui): ...`, `feat(widget): ...`, `test: ...`, `docs: ...`).
- **Release Tagging:** Use annotated SemVer tags (`vX.Y.Z`) matching `manifest.json` `"version"` whenever user-facing features or fixes are merged into `main`.
- **Pre-Push Gate:** `node tests/run-tests.mjs` MUST pass 100% (`fail: 0`) before merging or tagging.

---

## 3. Architecture & File Map

| File | World / Context | Responsibility |
| :--- | :--- | :--- |
| `manifest.json` | Extension Root | MV3 config, permissions (`activeTab`, `storage`, `scripting`, `tabs`, `webNavigation`, `tts`, `contextMenus`), 3 commands (`Alt+Shift+S`, `Alt+Shift+W`, `Alt+Shift+H`). |
| `shared/config.js` | Shared ESM | Domain/URL normalization (`normalizeDomain`), wildcard matching (`findMatchingRule`), match patterns, `stayvisible_settings` sanitization. |
| `shared/ai-config.js` | Shared ESM | `PROVIDER_PRESETS`, `AI_LIMITS`, `DEFAULT_AI_SETTINGS`, `resolveAiConfig`, `stayvisible_ai_credentials` isolation, payload builders (`smart`, `summary`, `question`, `all-questions`), response parsers, `executeGeminiWithFallback`, `[[HL:...]]` & whisper extractors. |
| `background.js` | MV3 Service Worker | Dynamic script registration (`SCRIPT_ID`, `WIDGET_SCRIPT_ID`), tab badge (`ON`/`ERR`), iframe injection, `captureVisibleTab`, multi-provider REST calls + timeout, `chrome.tts` whisper, context menu, message router. |
| `scripts/block-visibility.js` | `MAIN` (`document_start`) | Spoofs `document.hidden`, `visibilityState`, `screen.isExtended`, `getScreenDetails`, `IdleDetector`; sets bit `1` on `__ctx_state_v2`. |
| `scripts/block-focus.js` | `MAIN` (`document_start`) | Spoofs `hasFocus()`, blocks `blur`/`focus`/exit `focusout`; sets bit `2` on `__ctx_state_v2`. |
| `scripts/block-mouseleave.js` | `MAIN` (`document_start`) | Blocks viewport `mouseleave`/`pointerleave`/`mouseout`/`pointerout`; sets bit `4` on `__ctx_state_v2`. |
| `scripts/block-copypaste.js` | `MAIN` (`document_start`) | Enables selection via `document.adoptedStyleSheets`, blocks copy/paste traps; sets bit `8` on `__ctx_state_v2`. |
| `scripts/ai-widget.js` | `ISOLATED` (`document_idle`) | Closed Shadow DOM floating UI, in-widget model switcher, `Jawaban Cepat` / `Semua Soal` / `Ringkasan` tabs, `autoHideOnAnswerClick` capture listener, viewport-first + KaTeX extractor, single-pass `CSS.highlights` (`::highlight(hl-m)`). |
| `popup/popup.{html,css,js}` | Extension Popup | Quick whitelist toggle, diagnostics & `Grant Access`, 6 feature toggles, quick per-provider API Key input. |
| `options/options.{html,css,js}` | Options Page | Full settings: shields, bulk whitelist import/export (keys excluded), provider presets, Live Models loader, timeout (`15/30/45/60s`), Whisper TTS, Appearance, Thin Page Highlight. |
| `tests/run-tests.mjs` | Node Test Runner | Zero-dependency automated suite (`node tests/run-tests.mjs`). |

---

## 4. AI Provider & Credential Contract
- **Providers (`PROVIDER_PRESETS`):** `gemini`, `openai`, `groq`, `openrouter`, `deepseek`, `mistral`, `cerebras`, `custom`.
- **Locked Base URLs:** All presets except `gemini` (uses `v1beta` `x-goog-api-key`) and `custom` (editable Base URL) automatically lock and inject their official OpenAI-compatible `/v1` Base URL.
- **Credential Isolation:** Keys are stored ONLY in `chrome.storage.local` under `stayvisible_ai_credentials` (`providerKeys` map + legacy `apiKey` / `openaiApiKey` fields). **Never** store keys in `stayvisible_settings` or JSON exports.

---

## 5. Runtime Message Contracts (`chrome.runtime.sendMessage`)
- `AI_GET_STATUS` → returns `buildPublicAiStatus()` (sanitized config, `providerLabel`, `recommendedModels`, `requestTimeoutSeconds`, `autoHideOnAnswerClick`, masked key status).
- `AI_SET_MODEL` → `{ provider, model }` → persists model in `providerModels[provider]` and returns updated status.
- `AI_ANALYZE_PAGE` → `{ title, url, text, selection, mode, customPrompt, captureId }` → runs Vision/text request with `AbortController` timeout (`requestTimeoutSeconds * 1000`).
- `AI_TEST_KEY` / `AI_LIST_MODELS` → `{ provider, openaiBaseUrl?, apiKey?, model? }` → validates key and returns `{ availableModels, modelFound, totalModels }`.
- `WIDGET_TOGGLE`, `WIDGET_EXTRACT_CONTEXT`, `WIDGET_APPLY_HIGHLIGHTS`, `WIDGET_CLEAR_HIGHLIGHTS`, `WIDGET_STATUS_UPDATED`, `WIDGET_UNMOUNT` → background ↔ `ai-widget.js` tab messages.

---

## 6. Non-Negotiable Stealth & Safety Invariants
1. **Zero `stayvisible` Leakage in Page Context:** Never write the string `stayvisible` into `scripts/block-*.js`, `scripts/ai-widget.js` host attributes, or `window` properties. State uses `Symbol.for('__ctx_state_v2')` bitmask (`1|2|4|8`).
2. **Zero Unrequested DOM Mutations:**
   - Anti-copy-paste CSS and `::highlight(hl-m)` MUST prefer `document.adoptedStyleSheets` over `<style>` tags.
   - Thin Page Highlight MUST prefer `CSS.highlights` (`Highlight` + `Range`) so `MutationObserver(childList)` sees 0 DOM changes.
3. **Non-Blocking Exam Answer Auto-Hide:** `handleExamAnswerClick` MUST use `{ capture: true, passive: true }` and never call `preventDefault()` or `stopPropagation()` on page clicks.
4. **Hidden by Default:** `ai-widget.js` MUST mount with `display: none` and MUST NOT trigger `AI_ANALYZE_PAGE` on page load until explicitly invoked by shortcut or context menu.

---

## 7. Known Operational Gotchas
- **Chrome MV3 Service Worker Caching:** Clicking Reload (`↻`) on `chrome://extensions` while `options.html` is open can leave the old `background.js` Service Worker active in memory. Always close Options tabs, toggle the extension Off → On (or Reload), then reopen Options.
- **Vision Payload & Timeout:** `useVision: true` attaches a ~1–3 MB JPEG screenshot; on slow networks or Free Tier queues, increase `Request Timeout` to `45s`–`60s` or switch to `groq` / `cerebras` for sub-second text inference.
