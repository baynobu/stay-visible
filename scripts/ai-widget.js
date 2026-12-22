(() => {
  'use strict';

  const MOUNT_FLAG = '__svUiMounted';

  if (window[MOUNT_FLAG]) {
    return;
  }
  window[MOUNT_FLAG] = true;

  const HL_NAME = 'hl-m';
  const HL_STYLE_COLORS = {
    violet: {
      line: 'rgba(139, 92, 246, 0.52)',
      ultra: 'rgba(139, 92, 246, 0.06)',
      thin: 'rgba(139, 92, 246, 0.11)',
      soft: 'rgba(139, 92, 246, 0.17)',
    },
    indigo: {
      line: 'rgba(99, 102, 241, 0.52)',
      ultra: 'rgba(99, 102, 241, 0.06)',
      thin: 'rgba(99, 102, 241, 0.11)',
      soft: 'rgba(99, 102, 241, 0.17)',
    },
    amber: {
      line: 'rgba(217, 119, 6, 0.55)',
      ultra: 'rgba(245, 158, 11, 0.06)',
      thin: 'rgba(245, 158, 11, 0.11)',
      soft: 'rgba(245, 158, 11, 0.18)',
    },
    emerald: {
      line: 'rgba(16, 185, 129, 0.52)',
      ultra: 'rgba(16, 185, 129, 0.06)',
      thin: 'rgba(16, 185, 129, 0.11)',
      soft: 'rgba(16, 185, 129, 0.17)',
    },
  };

  let unmounted = false;
  let uiState = 'hidden'; // 'hidden' | 'open'
  let activeMode = 'smart'; // 'smart' | 'summary' | 'question'
  let loading = false;
  let errorText = null;
  let resultData = null; // { text, whisperText, highlights, model, analyzedChars, truncated, usedVision, mode }
  let highlightCount = 0;
  let requestSeq = 0;
  let copyTimer = null;
  let autoHideTimer = null;
  let isHoveringPanel = false;
  let isInputFocused = false;
  let currentUrl = location.href;
  let lastAnalyzedUrl = null;
  let urlChanged = false;
  let selectedText = '';

  let hlAdoptedSheet = null;
  let hlFallbackStyleEl = null;

  let status = {
    provider: 'gemini',
    apiKeyStatus: 'unset',
    maskedApiKey: null,
    model: 'gemini-3.5-flash-lite',
    activeModel: 'gemini-3.5-flash-lite',
    autoAnalyze: true,
    useVision: true,
    language: 'id',
    enableWhisper: false,
    whisperVolume: 0.25,
    whisperRate: 0.95,
    whisperPitch: 0.85,
    enableHighlight: false,
    highlightStyle: 'ultra-thin',
    highlightColor: 'violet',
    widgetOpacity: 0.96,
    widgetCompact: false,
    autoHideSeconds: 0,
    autoHideOnAnswerClick: true,
    recommendedModels: ['gemini-3.5-flash-lite', 'gemini-3.8-flash', 'gemini-3.6-flash', 'gemini-3.1-pro-preview'],
    shortcut: 'Alt+Shift+S',
  };

  const host = document.createElement('div');
  host.style.display = 'none';
  const shadow = host.attachShadow({ mode: 'closed' });

  const styleEl = document.createElement('style');
  styleEl.textContent = `
    :host {
      all: initial;
      position: fixed;
      right: 16px;
      bottom: 16px;
      z-index: 2147483647;
      font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Inter, sans-serif;
      font-size: 13px;
      line-height: 1.45;
      color: #e2e8f0;
    }
    *, *::before, *::after {
      box-sizing: border-box;
    }
    [hidden] {
      display: none !important;
    }
    .sv-shell {
      position: relative;
      display: flex;
      flex-direction: column;
      align-items: flex-end;
    }
    .sv-dot {
      width: 8px;
      height: 8px;
      border-radius: 50%;
      background: #8b5cf6;
      box-shadow: 0 0 8px rgba(139, 92, 246, 0.75);
      flex-shrink: 0;
    }
    .sv-dot.is-unset {
      background: #f59e0b;
      box-shadow: 0 0 8px rgba(245, 158, 11, 0.65);
    }
    .sv-dot.is-busy {
      background: #a78bfa;
      box-shadow: 0 0 8px rgba(167, 139, 250, 0.8);
    }
    .sv-kbd {
      font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
      font-size: 10px;
      font-weight: 600;
      padding: 1px 6px;
      border-radius: 5px;
      background: rgba(18, 22, 38, var(--sv-opacity, 0.96));
      border: 1px solid #252c44;
      color: #8b95ad;
    }
    .sv-panel {
      width: 356px;
      max-width: calc(100vw - 24px);
      max-height: min(475px, calc(100vh - 32px));
      display: flex;
      flex-direction: column;
      background: rgba(17, 21, 36, var(--sv-opacity, 0.96));
      backdrop-filter: blur(10px);
      -webkit-backdrop-filter: blur(10px);
      border: 1px solid #252c44;
      border-radius: 12px;
      box-shadow: 0 14px 34px rgba(4, 7, 15, 0.65);
      overflow: hidden;
    }
    .sv-panel.is-compact {
      width: 268px;
      max-height: min(380px, calc(100vh - 32px));
    }
    .sv-header {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 6px;
      padding: 9px 11px;
      background: rgba(22, 27, 46, var(--sv-opacity, 0.96));
      border-bottom: 1px solid #252c44;
    }
    .sv-panel.is-compact .sv-header {
      padding: 7px 9px;
    }
    .sv-brand {
      display: flex;
      align-items: center;
      gap: 7px;
      min-width: 0;
    }
    .sv-title {
      font-size: 13px;
      font-weight: 700;
      color: #f8fafc;
      white-space: nowrap;
    }
    .sv-panel.is-compact .sv-title {
      font-size: 12px;
    }
    .sv-model-pill {
      font-size: 10px;
      font-weight: 600;
      color: #c4b5fd;
      background: rgba(124, 58, 237, 0.18);
      border: 1px solid rgba(139, 92, 246, 0.42);
      border-radius: 999px;
      padding: 1px 7px;
      max-width: 112px;
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
    }
    .sv-panel.is-compact .sv-model-pill {
      max-width: 72px;
    }
    .sv-panel.is-compact .sv-kbd {
      display: none;
    }
    .sv-header-actions {
      display: flex;
      align-items: center;
      gap: 3px;
      flex-shrink: 0;
    }
    .sv-icon-btn {
      min-width: 24px;
      height: 24px;
      display: inline-flex;
      align-items: center;
      justify-content: center;
      border-radius: 6px;
      border: 1px solid transparent;
      background: transparent;
      color: #8b95ad;
      font-size: 13px;
      line-height: 1;
      cursor: pointer;
      padding: 0 4px;
      font-family: inherit;
    }
    .sv-icon-btn-wide {
      font-size: 10px;
      font-weight: 700;
    }
    .sv-icon-btn:hover {
      background: #1a2036;
      border-color: #2e3754;
      color: #e2e8f0;
    }
    .sv-toolbar {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 6px;
      padding: 7px 11px;
      background: rgba(18, 22, 38, var(--sv-opacity, 0.96));
      border-bottom: 1px solid rgba(37, 44, 68, 0.85);
      flex-wrap: wrap;
    }
    .sv-panel.is-compact .sv-toolbar {
      padding: 5px 9px;
    }
    .sv-tabs {
      display: flex;
      gap: 5px;
    }
    .sv-tab {
      border: 1px solid #252c44;
      background: #0e1220;
      color: #8b95ad;
      font-family: inherit;
      font-size: 11px;
      font-weight: 600;
      padding: 3px 9px;
      border-radius: 999px;
      cursor: pointer;
    }
    .sv-tab:hover {
      color: #e2e8f0;
      border-color: #2e3754;
    }
    .sv-tab.is-active {
      background: rgba(124, 58, 237, 0.18);
      border-color: rgba(139, 92, 246, 0.42);
      color: #c4b5fd;
    }
    .sv-sel-chip {
      font-size: 10.5px;
      font-weight: 600;
      color: #c4b5fd;
      background: rgba(124, 58, 237, 0.18);
      border: 1px solid rgba(139, 92, 246, 0.42);
      border-radius: 999px;
      padding: 1px 7px;
      white-space: nowrap;
    }
    .sv-banner {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 8px;
      padding: 6px 11px;
      background: rgba(124, 58, 237, 0.14);
      border-bottom: 1px solid rgba(139, 92, 246, 0.35);
      color: #c4b5fd;
      font-size: 11.5px;
    }
    .sv-banner-btn {
      padding: 3px 8px;
      border-radius: 6px;
      border: 1px solid rgba(139, 92, 246, 0.5);
      background: rgba(124, 58, 237, 0.28);
      color: #f8fafc;
      font-family: inherit;
      font-size: 11px;
      font-weight: 600;
      cursor: pointer;
      flex-shrink: 0;
    }
    .sv-body {
      flex: 1;
      min-height: 110px;
      overflow-y: auto;
      padding: 11px 12px;
      background: rgba(14, 18, 32, var(--sv-opacity, 0.96));
      color: #e2e8f0;
      font-size: 12.5px;
      line-height: 1.5;
    }
    .sv-panel.is-compact .sv-body {
      padding: 9px 10px;
      font-size: 12px;
    }
    .sv-state-box {
      display: flex;
      flex-direction: column;
      align-items: flex-start;
      gap: 9px;
      padding: 11px;
      border-radius: 9px;
      background: #161b2e;
      border: 1px solid #262e47;
      max-width: 100%;
      overflow-wrap: anywhere;
      word-break: break-word;
    }
    .sv-state-box.is-error {
      background: rgba(248, 113, 113, 0.1);
      border-color: rgba(248, 113, 113, 0.35);
      color: #fecaca;
    }
    .sv-state-title {
      font-weight: 700;
      color: #f8fafc;
      font-size: 13px;
    }
    .sv-state-desc {
      color: #8b95ad;
      font-size: 12px;
      margin: 0;
      max-width: 100%;
      overflow-wrap: anywhere;
      word-break: break-word;
    }
    .sv-btn-primary {
      padding: 6px 11px;
      border-radius: 7px;
      border: 1px solid rgba(139, 92, 246, 0.55);
      background: #7c3aed;
      color: #ffffff;
      font-family: inherit;
      font-size: 12px;
      font-weight: 700;
      cursor: pointer;
    }
    .sv-btn-primary:hover {
      background: #8b5cf6;
    }
    .sv-btn-secondary {
      padding: 5px 10px;
      border-radius: 7px;
      border: 1px solid #2e3754;
      background: #1a2036;
      color: #cbd5e1;
      font-family: inherit;
      font-size: 11.5px;
      font-weight: 600;
      cursor: pointer;
    }
    .sv-btn-secondary:hover {
      background: #232b47;
      color: #f8fafc;
    }
    .sv-loading {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 10px;
      padding: 12px;
      border-radius: 9px;
      background: #161b2e;
      border: 1px solid #262e47;
    }
    .sv-loading-left {
      display: flex;
      align-items: center;
      gap: 9px;
      color: #cbd5e1;
      font-size: 12.5px;
    }
    .sv-spinner {
      width: 16px;
      height: 16px;
      border: 2px solid #252c44;
      border-top-color: #8b5cf6;
      border-radius: 50%;
      animation: sv-spin 0.8s linear infinite;
      flex-shrink: 0;
    }
    @keyframes sv-spin {
      to { transform: rotate(360deg); }
    }
    .sv-answer {
      max-width: 100%;
      overflow-wrap: anywhere;
      word-break: break-word;
    }
    .sv-answer p {
      margin: 0 0 8px;
    }
    .sv-answer p:last-child {
      margin-bottom: 0;
    }
    .sv-answer .sv-h {
      font-weight: 700;
      color: #f8fafc;
      margin: 10px 0 5px;
      font-size: 13px;
    }
    .sv-answer .sv-h:first-child {
      margin-top: 0;
    }
    .sv-answer ul,
    .sv-answer ol {
      margin: 4px 0 8px;
      padding-left: 18px;
    }
    .sv-answer li {
      margin-bottom: 4px;
    }
    .sv-answer code {
      font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
      font-size: 11.5px;
      background: #1b2138;
      border: 1px solid #2c3554;
      border-radius: 4px;
      padding: 0 4px;
      color: #c4b5fd;
    }
    .sv-answer pre {
      margin: 6px 0 8px;
      padding: 8px 10px;
      border-radius: 7px;
      background: #090c17;
      border: 1px solid #252c44;
      overflow-x: auto;
    }
    .sv-answer pre code {
      background: none;
      border: none;
      padding: 0;
      color: #e2e8f0;
      font-size: 11.5px;
    }
    .sv-meta-bar {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 8px;
      padding: 5px 11px;
      border-top: 1px solid rgba(37, 44, 68, 0.85);
      background: rgba(18, 22, 38, var(--sv-opacity, 0.96));
      font-size: 11px;
      color: #8b95ad;
    }
    .sv-meta-text {
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
    }
    .sv-copy-btn {
      padding: 3px 8px;
      border-radius: 6px;
      border: 1px solid #2e3754;
      background: #1a2036;
      color: #cbd5e1;
      font-family: inherit;
      font-size: 11px;
      font-weight: 600;
      cursor: pointer;
      flex-shrink: 0;
    }
    .sv-copy-btn:hover {
      border-color: #8b5cf6;
      color: #f8fafc;
    }
    .sv-prompt-form {
      display: flex;
      gap: 6px;
      padding: 8px 10px;
      background: rgba(22, 27, 46, var(--sv-opacity, 0.96));
      border-top: 1px solid #252c44;
    }
    .sv-panel.is-compact .sv-prompt-form {
      padding: 6px 8px;
    }
    .sv-prompt-input {
      flex: 1;
      min-width: 0;
      padding: 6px 9px;
      border-radius: 7px;
      border: 1px solid #2a324d;
      background: #0d111e;
      color: #e2e8f0;
      font-family: inherit;
      font-size: 12px;
    }
    .sv-prompt-input::placeholder {
      color: #8b95ad;
    }
    .sv-prompt-input:focus {
      outline: 1px solid #8b5cf6;
      border-color: #8b5cf6;
    }
    .sv-send-btn {
      padding: 6px 11px;
      border-radius: 7px;
      border: 1px solid rgba(139, 92, 246, 0.55);
      background: #7c3aed;
      color: #ffffff;
      font-family: inherit;
      font-size: 12px;
      font-weight: 700;
      cursor: pointer;
      flex-shrink: 0;
    }
    .sv-send-btn:hover:not(:disabled) {
      background: #8b5cf6;
    }
    .sv-send-btn:disabled {
      opacity: 0.45;
      cursor: not-allowed;
    }
    .sv-model-select {
      max-width: 140px;
      padding: 2px 6px;
      border-radius: 999px;
      border: 1px solid #2b3452;
      background: #171d33;
      color: #c4b5fd;
      font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
      font-size: 10px;
      font-weight: 600;
      cursor: pointer;
      outline: none;
      text-overflow: ellipsis;
    }
    .sv-model-select:focus {
      border-color: #8b5cf6;
    }
    .sv-panel.is-compact .sv-model-select {
      max-width: 104px;
    }
  `;
  shadow.appendChild(styleEl);

  const shell = document.createElement('div');
  shell.className = 'sv-shell';
  shadow.appendChild(shell);

  // Expanded panel (hidden by default; triggered strictly by keyboard shortcut or context menu)
  const panel = document.createElement('section');
  panel.className = 'sv-panel';
  panel.setAttribute('aria-label', 'Page Assistant');
  panel.hidden = true;

  // Header
  const header = document.createElement('header');
  header.className = 'sv-header';
  const brand = document.createElement('div');
  brand.className = 'sv-brand';
  const headerDot = document.createElement('span');
  headerDot.className = 'sv-dot';
  const headerTitle = document.createElement('span');
  headerTitle.className = 'sv-title';
  headerTitle.textContent = 'Assistant';
  const modelSelect = document.createElement('select');
  modelSelect.className = 'sv-model-select';
  modelSelect.title = 'Ganti model AI';
  modelSelect.setAttribute('aria-label', 'Pilih model AI');
  brand.append(headerDot, headerTitle, modelSelect);

  const headerActions = document.createElement('div');
  headerActions.className = 'sv-header-actions';
  const shortcutBadge = document.createElement('span');
  shortcutBadge.className = 'sv-kbd';

  const whisperReplayBtn = document.createElement('button');
  whisperReplayBtn.type = 'button';
  whisperReplayBtn.className = 'sv-icon-btn';
  whisperReplayBtn.textContent = '🔊';
  whisperReplayBtn.title = 'Putar ulang bisikan audio';
  whisperReplayBtn.setAttribute('aria-label', 'Putar ulang bisikan audio');
  whisperReplayBtn.hidden = true;

  const whisperStopBtn = document.createElement('button');
  whisperStopBtn.type = 'button';
  whisperStopBtn.className = 'sv-icon-btn';
  whisperStopBtn.textContent = '■';
  whisperStopBtn.title = 'Hentikan suara bisikan';
  whisperStopBtn.setAttribute('aria-label', 'Hentikan suara bisikan');
  whisperStopBtn.hidden = true;

  const clearHlBtn = document.createElement('button');
  clearHlBtn.type = 'button';
  clearHlBtn.className = 'sv-icon-btn sv-icon-btn-wide';
  clearHlBtn.textContent = '✕HL';
  clearHlBtn.title = 'Hapus sorotan tipis pada halaman';
  clearHlBtn.setAttribute('aria-label', 'Hapus sorotan tipis');
  clearHlBtn.hidden = true;

  const refreshBtn = document.createElement('button');
  refreshBtn.type = 'button';
  refreshBtn.className = 'sv-icon-btn';
  refreshBtn.textContent = '↻';
  refreshBtn.title = 'Analisis ulang halaman';
  refreshBtn.setAttribute('aria-label', 'Analisis ulang halaman');

  const hideBtn = document.createElement('button');
  hideBtn.type = 'button';
  hideBtn.className = 'sv-icon-btn';
  hideBtn.textContent = '×';
  hideBtn.title = 'Tutup jendela (Esc atau shortcut)';
  hideBtn.setAttribute('aria-label', 'Tutup jendela');

  headerActions.append(
    shortcutBadge,
    whisperReplayBtn,
    whisperStopBtn,
    clearHlBtn,
    refreshBtn,
    hideBtn
  );
  header.append(brand, headerActions);

  // Toolbar
  const toolbar = document.createElement('div');
  toolbar.className = 'sv-toolbar';
  const tabs = document.createElement('div');
  tabs.className = 'sv-tabs';

  const smartTabBtn = document.createElement('button');
  smartTabBtn.type = 'button';
  smartTabBtn.className = 'sv-tab';
  smartTabBtn.textContent = 'Jawaban Cepat';

  const summaryTabBtn = document.createElement('button');
  summaryTabBtn.type = 'button';
  summaryTabBtn.className = 'sv-tab';
  summaryTabBtn.textContent = 'Ringkasan';

  const allQuestionsTabBtn = document.createElement('button');
  allQuestionsTabBtn.type = 'button';
  allQuestionsTabBtn.className = 'sv-tab';
  allQuestionsTabBtn.textContent = 'Semua Soal';

  tabs.append(smartTabBtn, allQuestionsTabBtn, summaryTabBtn);

  const selectionChip = document.createElement('span');
  selectionChip.className = 'sv-sel-chip';
  selectionChip.hidden = true;

  toolbar.append(tabs, selectionChip);

  // URL changed banner
  const urlBanner = document.createElement('div');
  urlBanner.className = 'sv-banner';
  urlBanner.hidden = true;
  const urlBannerText = document.createElement('span');
  urlBannerText.textContent = 'Halaman berubah sejak analisis terakhir.';
  const urlReanalyzeBtn = document.createElement('button');
  urlReanalyzeBtn.type = 'button';
  urlReanalyzeBtn.className = 'sv-banner-btn';
  urlReanalyzeBtn.textContent = 'Analisis ulang';
  urlBanner.append(urlBannerText, urlReanalyzeBtn);

  // Body
  const bodyEl = document.createElement('div');
  bodyEl.className = 'sv-body';

  // Meta bar
  const metaBar = document.createElement('div');
  metaBar.className = 'sv-meta-bar';
  metaBar.hidden = true;
  const metaText = document.createElement('span');
  metaText.className = 'sv-meta-text';
  const copyBtn = document.createElement('button');
  copyBtn.type = 'button';
  copyBtn.className = 'sv-copy-btn';
  copyBtn.textContent = 'Salin';
  metaBar.append(metaText, copyBtn);

  // Prompt form
  const promptForm = document.createElement('form');
  promptForm.className = 'sv-prompt-form';
  const promptInput = document.createElement('input');
  promptInput.type = 'text';
  promptInput.className = 'sv-prompt-input';
  promptInput.placeholder = 'Tanya soal halaman ini...';
  promptInput.autocomplete = 'off';
  const sendBtn = document.createElement('button');
  sendBtn.type = 'submit';
  sendBtn.className = 'sv-send-btn';
  sendBtn.textContent = 'Kirim';
  promptForm.append(promptInput, sendBtn);

  panel.append(header, toolbar, urlBanner, bodyEl, metaBar, promptForm);
  shell.append(panel);

  async function sendRuntimeMessage(message) {
    try {
      return await chrome.runtime.sendMessage(message);
    } catch {
      return {
        ok: false,
        code: 'RUNTIME_DISCONNECTED',
        error: 'Koneksi ekstensi terputus. Muat ulang halaman ini.',
      };
    }
  }

  function speakFallback(text, cfg = {}) {
    if (typeof window === 'undefined' || !('speechSynthesis' in window) || !text) {
      return;
    }
    try {
      window.speechSynthesis.cancel();
      const utterance = new SpeechSynthesisUtterance(text);
      utterance.volume = Number.isFinite(Number(cfg.whisperVolume))
        ? Math.min(1, Math.max(0.05, Number(cfg.whisperVolume)))
        : 0.25;
      utterance.rate = Number.isFinite(Number(cfg.whisperRate))
        ? Math.min(1.5, Math.max(0.7, Number(cfg.whisperRate)))
        : 0.95;
      utterance.pitch = Number.isFinite(Number(cfg.whisperPitch))
        ? Math.min(1.3, Math.max(0.5, Number(cfg.whisperPitch)))
        : 0.85;
      utterance.lang = cfg.language === 'en' ? 'en-US' : 'id-ID';
      window.speechSynthesis.speak(utterance);
    } catch {
      // Ignore speechSynthesis errors on restricted pages
    }
  }

  function stopFallbackSpeech() {
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      try {
        window.speechSynthesis.cancel();
      } catch {
        // Ignore cancel errors
      }
    }
  }

  function clearAutoHideTimer() {
    if (autoHideTimer) {
      clearTimeout(autoHideTimer);
      autoHideTimer = null;
    }
  }

  function scheduleAutoHide() {
    clearAutoHideTimer();
    const seconds = Number(status.autoHideSeconds);
    if (!Number.isFinite(seconds) || seconds <= 0 || uiState !== 'open' || loading || !resultData) {
      return;
    }
    autoHideTimer = setTimeout(() => {
      autoHideTimer = null;
      if (unmounted || uiState !== 'open') {
        return;
      }
      if (isHoveringPanel || isInputFocused) {
        scheduleAutoHide();
        return;
      }
      hideWidget();
    }, seconds * 1000);
  }

  function appendInlineFormatted(parent, text) {
    const tokenRegex = /(\*\*[^*]+\*\*|`[^`]+`)/g;
    let lastIndex = 0;
    let match;

    while ((match = tokenRegex.exec(text)) !== null) {
      if (match.index > lastIndex) {
        parent.appendChild(document.createTextNode(text.slice(lastIndex, match.index)));
      }
      const token = match[0];
      if (token.startsWith('**') && token.endsWith('**') && token.length > 4) {
        const strong = document.createElement('strong');
        strong.textContent = token.slice(2, -2);
        parent.appendChild(strong);
      } else if (token.startsWith('`') && token.endsWith('`') && token.length > 2) {
        const code = document.createElement('code');
        code.textContent = token.slice(1, -1);
        parent.appendChild(code);
      } else {
        parent.appendChild(document.createTextNode(token));
      }
      lastIndex = tokenRegex.lastIndex;
    }

    if (lastIndex < text.length) {
      parent.appendChild(document.createTextNode(text.slice(lastIndex)));
    }
  }

  function renderFormattedText(container, rawText) {
    container.textContent = '';
    const wrapper = document.createElement('div');
    wrapper.className = 'sv-answer';

    const segments = String(rawText || '').split(/```/);
    for (let i = 0; i < segments.length; i += 1) {
      const seg = segments[i];
      if (i % 2 === 1) {
        const pre = document.createElement('pre');
        const code = document.createElement('code');
        const firstNewline = seg.indexOf('\n');
        const codeBody = firstNewline !== -1 ? seg.slice(firstNewline + 1) : seg;
        code.textContent = codeBody.replace(/\n$/, '');
        pre.appendChild(code);
        wrapper.appendChild(pre);
        continue;
      }

      const lines = seg.replace(/\r\n/g, '\n').split('\n');
      let listEl = null;
      let listType = null;

      const flushList = () => {
        if (listEl) {
          wrapper.appendChild(listEl);
          listEl = null;
          listType = null;
        }
      };

      for (const rawLine of lines) {
        const line = rawLine.trim();
        if (!line) {
          flushList();
          continue;
        }

        const headingMatch = /^#{1,4}\s+(.+)$/.exec(line);
        if (headingMatch) {
          flushList();
          const h = document.createElement('div');
          h.className = 'sv-h';
          appendInlineFormatted(h, headingMatch[1]);
          wrapper.appendChild(h);
          continue;
        }

        const ulMatch = /^[-*•]\s+(.+)$/.exec(line);
        if (ulMatch) {
          if (listType !== 'ul') {
            flushList();
            listEl = document.createElement('ul');
            listType = 'ul';
          }
          const li = document.createElement('li');
          appendInlineFormatted(li, ulMatch[1]);
          listEl.appendChild(li);
          continue;
        }

        const olMatch = /^\d+[.)]\s+(.+)$/.exec(line);
        if (olMatch) {
          if (listType !== 'ol') {
            flushList();
            listEl = document.createElement('ol');
            listType = 'ol';
          }
          const li = document.createElement('li');
          appendInlineFormatted(li, olMatch[1]);
          listEl.appendChild(li);
          continue;
        }

        flushList();
        const p = document.createElement('p');
        appendInlineFormatted(p, line);
        wrapper.appendChild(p);
      }
      flushList();
    }

    container.appendChild(wrapper);
  }

  const SKIP_TEXT_TAGS = new Set([
    'SCRIPT',
    'STYLE',
    'NOSCRIPT',
    'SVG',
    'CANVAS',
    'VIDEO',
    'AUDIO',
    'IFRAME',
  ]);

  function isElementVisible(el) {
    if (!el || el.nodeType !== 1) {
      return false;
    }
    if (el === host || (typeof host.contains === 'function' && host.contains(el))) {
      return false;
    }
    if (SKIP_TEXT_TAGS.has(el.tagName)) {
      return false;
    }
    if (typeof window.getComputedStyle === 'function') {
      try {
        const style = window.getComputedStyle(el);
        if (
          style &&
          (style.display === 'none' ||
            style.visibility === 'hidden' ||
            parseFloat(style.opacity) === 0)
        ) {
          return false;
        }
      } catch {
        // Ignore computed style errors
      }
    }
    return true;
  }

  function findPrimaryContainer() {
    if (typeof document.querySelector === 'function') {
      const selectors = [
        'main',
        'article',
        '[role="main"]',
        '.question',
        '.quiz',
        '.exam',
        '[class*="soal"]',
        '[class*="question"]',
        'form',
      ];
      for (const sel of selectors) {
        try {
          const candidate = document.querySelector(sel);
          if (candidate && isElementVisible(candidate)) {
            const len = String(candidate.innerText || candidate.textContent || '').trim().length;
            if (len >= 25) {
              return candidate;
            }
          }
        } catch {
          // Ignore selector issues
        }
      }
    }
    return document.body || document.documentElement;
  }

  function collectViewportPrioritizedText(root, fullPage = false) {
    if (!root) {
      return '';
    }
    if (typeof document.createTreeWalker !== 'function' || typeof NodeFilter === 'undefined') {
      return String(root.innerText || root.textContent || '')
        .replace(/\n{3,}/g, '\n\n')
        .trim();
    }

    const viewportH = window.innerHeight || 800;
    const nearViewport = [];
    const fallbackChunks = [];

    try {
      const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT, {
        acceptNode(node) {
          if (!node || !node.nodeValue || !node.nodeValue.trim()) {
            return NodeFilter.FILTER_REJECT;
          }
          const parent = node.parentElement;
          if (!parent || !isElementVisible(parent)) {
            return NodeFilter.FILTER_REJECT;
          }
          return NodeFilter.FILTER_ACCEPT;
        },
      });

      let current;
      let previousChunk = null;
      while ((current = walker.nextNode())) {
        const parent = current.parentElement;
        if (previousChunk && previousChunk.parent === parent) {
          previousChunk.text += current.nodeValue;
          continue;
        }

        const chunk = { parent, text: current.nodeValue };
        if (fullPage) {
          nearViewport.push(chunk);
          previousChunk = chunk;
          continue;
        }
        let isNear = false;
        if (typeof parent.getBoundingClientRect === 'function') {
          try {
            const rect = parent.getBoundingClientRect();
            if (rect && rect.height > 0 && rect.bottom >= -120 && rect.top <= viewportH + 240) {
              isNear = true;
            }
          } catch {
            isNear = false;
          }
        }
        if (isNear) {
          nearViewport.push(chunk);
        } else {
          fallbackChunks.push(chunk);
        }
        previousChunk = chunk;
      }

      const formatChunks = (chunks) =>
        chunks
          .map(({ text }) => text.replace(/\s+/g, ' ').trim())
          .filter(Boolean)
          .join('\n');

      if (fullPage) {
        const fullText = formatChunks(nearViewport);
        if (fullText) {
          return fullText;
        }
      } else {
        const visible = formatChunks(nearViewport);
        if (visible.length >= 40) {
          return visible;
        }
        const combined = formatChunks([...nearViewport, ...fallbackChunks]);
        if (combined) {
          return combined;
        }
      }
    } catch {
      // Fall back to innerText below
    }

    return String(root.innerText || root.textContent || '')
      .replace(/\n{3,}/g, '\n\n')
      .trim();
  }

  function extractPageContext(preferredSelection = '', mode = 'smart') {
    const preferred =
      typeof preferredSelection === 'string' ? preferredSelection.trim() : '';
    const liveSelection = window.getSelection ? window.getSelection().toString().trim() : '';
    const selection = preferred || liveSelection;

    const fullPage = mode === 'all-questions';
    const root = fullPage ? (document.body || findPrimaryContainer()) : findPrimaryContainer();
    let text = collectViewportPrioritizedText(root, fullPage);

    try {
      if (typeof document.querySelectorAll === 'function') {
        const annotations = document.querySelectorAll('annotation[encoding="application/x-tex"]');
        if (annotations.length > 0) {
          const seenTex = new Set();
          const formulas = [];
          for (const el of annotations) {
            const tex = (el.textContent || '').trim();
            if (tex && !seenTex.has(tex)) {
              seenTex.add(tex);
              formulas.push(tex);
              if (formulas.length >= 30) {
                break;
              }
            }
          }
          if (formulas.length > 0) {
            const formulaBlock = formulas.join('\n').slice(0, 3000);
            text = text ? `${text}\n\n[Formula TeX Terdeteksi]\n${formulaBlock}` : formulaBlock;
          }
        }
      }
    } catch {
      // Ignore MathML/KaTeX annotation extraction errors
    }

    return {
      title: document.title || '',
      url: location.href,
      selection,
      text,
    };
  }

  const HL_SKIP_TAGS = new Set([
    'SCRIPT',
    'STYLE',
    'NOSCRIPT',
    'TEXTAREA',
    'INPUT',
    'SELECT',
    'OPTION',
    'SVG',
  ]);

  function escapeRegex(str) {
    return str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  }

  function phraseToRegexSource(phrase) {
    const normalized = String(phrase || '')
      .replace(/\u00a0/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();
    if (normalized.length < 2) {
      return null;
    }
    return normalized
      .split(' ')
      .map((token) =>
        escapeRegex(token)
          .replace(/['’‘]/g, "['’‘]")
          .replace(/["”“]/g, '["”“]')
      )
      .join('\\s+');
  }

  function buildCombinedPhraseRegex(phrases) {
    const sources = [];
    for (const phrase of phrases) {
      const src = phraseToRegexSource(phrase);
      if (src) {
        sources.push(src);
      }
    }
    if (sources.length === 0) {
      return null;
    }
    return new RegExp(`(?:${sources.join('|')})`, 'gi');
  }

  function buildPhraseRegex(phrase) {
    const src = phraseToRegexSource(phrase);
    return src ? new RegExp(src, 'gi') : null;
  }

  function isHighlightableTextNode(node) {
    if (!node || !node.nodeValue || !node.nodeValue.trim()) {
      return false;
    }
    const parent = node.parentElement;
    if (!parent) {
      return false;
    }
    if (HL_SKIP_TAGS.has(parent.tagName)) {
      return false;
    }
    if (parent === host || (typeof host.contains === 'function' && host.contains(parent))) {
      return false;
    }
    if (
      parent.isContentEditable ||
      (typeof parent.closest === 'function' &&
        (parent.closest('[contenteditable="true"]') || parent.closest('[data-hl="1"]')))
    ) {
      return false;
    }
    return true;
  }

  function buildHighlightCss(styleKey, colorKey) {
    const palette = HL_STYLE_COLORS[colorKey] || HL_STYLE_COLORS.violet;
    const bg =
      styleKey === 'soft'
        ? palette.soft
        : styleKey === 'thin'
          ? palette.thin
          : palette.ultra;
    const decStyle = styleKey === 'soft' ? 'dashed' : 'solid';
    const thickness = styleKey === 'ultra-thin' ? '1px' : '1.5px';
    const borderCss =
      styleKey === 'soft'
        ? `border-bottom: 1.5px dashed ${palette.line};`
        : styleKey === 'thin'
          ? `border-bottom: 1.5px solid ${palette.line}; border-radius: 2px;`
          : `border-bottom: 1px solid ${palette.line};`;

    return [
      `::highlight(${HL_NAME}) {`,
      `  background-color: ${bg};`,
      `  text-decoration-line: underline;`,
      `  text-decoration-style: ${decStyle};`,
      `  text-decoration-color: ${palette.line};`,
      `  text-decoration-thickness: ${thickness};`,
      `  text-underline-offset: 2px;`,
      `}`,
      `span[data-hl="1"] {`,
      `  display: inline;`,
      `  padding: 0;`,
      `  margin: 0;`,
      `  background-color: ${bg};`,
      `  ${borderCss}`,
      `  box-decoration-break: clone;`,
      `  -webkit-box-decoration-break: clone;`,
      `}`,
    ].join('\n');
  }

  function ensureHighlightStyles(styleKey, colorKey) {
    const cssText = buildHighlightCss(styleKey, colorKey);
    if (
      typeof CSSStyleSheet === 'function' &&
      document.adoptedStyleSheets != null &&
      typeof document.adoptedStyleSheets[Symbol.iterator] === 'function'
    ) {
      try {
        if (!hlAdoptedSheet) {
          hlAdoptedSheet = new CSSStyleSheet();
        }
        if (typeof hlAdoptedSheet.replaceSync === 'function') {
          hlAdoptedSheet.replaceSync(cssText);
          if (!Array.from(document.adoptedStyleSheets).includes(hlAdoptedSheet)) {
            document.adoptedStyleSheets = [...document.adoptedStyleSheets, hlAdoptedSheet];
          }
          return;
        }
      } catch {
        // Fall back to style tag below
      }
    }

    const root = document.head || document.documentElement;
    if (!root || typeof document.createElement !== 'function') {
      return;
    }
    if (!hlFallbackStyleEl || (!hlFallbackStyleEl.isConnected && !hlFallbackStyleEl.parentNode)) {
      hlFallbackStyleEl = document.createElement('style');
      root.appendChild(hlFallbackStyleEl);
    }
    hlFallbackStyleEl.textContent = cssText;
  }

  function clearFallbackHighlightSpans() {
    if (typeof document.querySelectorAll !== 'function') {
      return 0;
    }
    const spans = document.querySelectorAll('span[data-hl="1"]');
    let removed = 0;
    for (const span of spans) {
      const parent = span.parentNode;
      if (!parent) {
        continue;
      }
      while (span.firstChild) {
        parent.insertBefore(span.firstChild, span);
      }
      parent.removeChild(span);
      if (typeof parent.normalize === 'function') {
        parent.normalize();
      }
      removed += 1;
    }
    return removed;
  }

  function clearThinHighlights() {
    let removed = 0;
    try {
      if (typeof CSS !== 'undefined' && CSS.highlights && typeof CSS.highlights.delete === 'function') {
        const prev = typeof CSS.highlights.get === 'function' ? CSS.highlights.get(HL_NAME) : null;
        if (prev && typeof prev.size === 'number') {
          removed += prev.size;
        }
        if (CSS.highlights.delete(HL_NAME) && removed === 0) {
          removed = 1;
        }
      }
    } catch {
      // Ignore CSS.highlights errors
    }
    removed += clearFallbackHighlightSpans();
    return removed;
  }

  function collectTextNodes(root) {
    const nodes = [];
    if (!root || typeof document.createTreeWalker !== 'function' || typeof NodeFilter === 'undefined') {
      return nodes;
    }
    const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT, {
      acceptNode(node) {
        return isHighlightableTextNode(node) ? NodeFilter.FILTER_ACCEPT : NodeFilter.FILTER_REJECT;
      },
    });
    let current;
    while ((current = walker.nextNode())) {
      nodes.push(current);
    }
    return nodes;
  }

  function applyRegexToTextNodeSpan(textNode, regex) {
    const text = textNode.nodeValue;
    regex.lastIndex = 0;
    const matches = [];
    let match;
    while ((match = regex.exec(text)) !== null) {
      if (!match[0]) {
        regex.lastIndex += 1;
        continue;
      }
      matches.push({ start: match.index, end: match.index + match[0].length, value: match[0] });
    }
    if (matches.length === 0 || !textNode.parentNode) {
      return 0;
    }
    const fragment = document.createDocumentFragment();
    let cursor = 0;
    for (const item of matches) {
      if (item.start > cursor) {
        fragment.appendChild(document.createTextNode(text.slice(cursor, item.start)));
      }
      const span = document.createElement('span');
      span.setAttribute('data-hl', '1');
      span.textContent = item.value;
      fragment.appendChild(span);
      cursor = item.end;
    }
    if (cursor < text.length) {
      fragment.appendChild(document.createTextNode(text.slice(cursor)));
    }
    textNode.parentNode.replaceChild(fragment, textNode);
    return matches.length;
  }

  function applyThinHighlights(phrases, styleKey = 'ultra-thin', colorKey = 'violet') {
    clearThinHighlights();
    if (!Array.isArray(phrases) || phrases.length === 0 || !document.body) {
      return 0;
    }

    ensureHighlightStyles(styleKey, colorKey);

    const sorted = [...phrases]
      .filter((p) => typeof p === 'string' && p.trim().length >= 2)
      .sort((a, b) => b.length - a.length);

    const combinedRegex = buildCombinedPhraseRegex(sorted);
    if (!combinedRegex) {
      return 0;
    }

    const primaryRoot = findPrimaryContainer();
    const scanRoots =
      primaryRoot && primaryRoot !== document.body
        ? [primaryRoot, document.body]
        : [document.body];

    const supportsCustomHighlight =
      typeof CSS !== 'undefined' &&
      CSS.highlights &&
      typeof CSS.highlights.set === 'function' &&
      typeof Highlight === 'function' &&
      typeof document.createRange === 'function';

    if (supportsCustomHighlight) {
      try {
        const ranges = [];
        for (const root of scanRoots) {
          const textNodes = collectTextNodes(root);
          for (const node of textNodes) {
            const text = node.nodeValue;
            combinedRegex.lastIndex = 0;
            let match;
            while ((match = combinedRegex.exec(text)) !== null) {
              if (!match[0]) {
                combinedRegex.lastIndex += 1;
                continue;
              }
              const range = document.createRange();
              range.setStart(node, match.index);
              range.setEnd(node, match.index + match[0].length);
              ranges.push(range);
              if (ranges.length >= 60) {
                break;
              }
            }
            if (ranges.length >= 60) {
              break;
            }
          }
          if (ranges.length > 0) {
            break;
          }
        }
        if (ranges.length > 0) {
          CSS.highlights.set(HL_NAME, new Highlight(...ranges));
        }
        return ranges.length;
      } catch {
        // Fall through to DOM span fallback
      }
    }

    let totalApplied = 0;
    for (const root of scanRoots) {
      const textNodes = collectTextNodes(root);
      for (const node of textNodes) {
        if (!node.parentNode) {
          continue;
        }
        totalApplied += applyRegexToTextNodeSpan(node, combinedRegex);
      }
      if (totalApplied > 0) {
        break;
      }
    }
    return totalApplied;
  }

  async function captureCleanScreenshot() {
    const wasHidden = uiState === 'hidden';
    if (!wasHidden) {
      host.style.opacity = '0';
      host.style.pointerEvents = 'none';
    }
    try {
      if (!wasHidden && typeof requestAnimationFrame === 'function') {
        await new Promise((resolve) =>
          requestAnimationFrame(() => requestAnimationFrame(resolve))
        );
      }
      const res = await sendRuntimeMessage({ type: 'AI_CAPTURE_VISIBLE_TAB' });
      return res && res.ok && res.captureId ? res.captureId : null;
    } catch {
      return null;
    } finally {
      if (!wasHidden) {
        host.style.opacity = '';
        host.style.pointerEvents = '';
      }
    }
  }

  function refreshSelectionChip() {
    const raw = window.getSelection ? window.getSelection().toString().trim() : '';
    selectedText = raw;
    if (selectedText) {
      selectionChip.textContent = `Teks terpilih (${selectedText.length})`;
      selectionChip.hidden = false;
    } else {
      selectionChip.hidden = true;
    }
  }

  function render() {
    if (unmounted) {
      return;
    }

    const isOpen = uiState === 'open';
    host.style.display = isOpen ? '' : 'none';
    panel.hidden = !isOpen;
    if (!isOpen) {
      return;
    }

    const rawOpacity = Number(status.widgetOpacity);
    const clampedOpacity = Number.isFinite(rawOpacity)
      ? Math.min(1, Math.max(0.35, rawOpacity))
      : 0.96;
    panel.style.setProperty('--sv-opacity', String(clampedOpacity));
    panel.classList.toggle('is-compact', Boolean(status.widgetCompact));

    const isKeySet = status.apiKeyStatus === 'set';
    const shortcutText = status.shortcut || 'Alt+Shift+S';
    const activeModel = status.activeModel || status.model || 'gemini-3.5-flash-lite';

    headerDot.className = 'sv-dot';
    if (loading) {
      headerDot.classList.add('is-busy');
    } else if (!isKeySet) {
      headerDot.classList.add('is-unset');
    }

    const modelOptions = [];
    const seenModels = new Set();
    const candidates = [
      activeModel,
      ...(Array.isArray(status.recommendedModels) ? status.recommendedModels : []),
    ];
    for (const id of candidates) {
      if (typeof id === 'string' && id.trim() && !seenModels.has(id.trim())) {
        seenModels.add(id.trim());
        modelOptions.push(id.trim());
      }
    }
    modelSelect.textContent = '';
    for (const id of modelOptions) {
      const opt = document.createElement('option');
      opt.value = id;
      opt.textContent = id;
      modelSelect.appendChild(opt);
    }
    modelSelect.value = activeModel;
    modelSelect.disabled = loading;
    modelSelect.title = `${status.providerLabel || status.provider} • ${activeModel}`;

    shortcutBadge.textContent = shortcutText;
    shortcutBadge.hidden = !status.shortcut;

    const showAudioControls = Boolean(status.enableWhisper || resultData?.whisperText);
    whisperReplayBtn.hidden = !showAudioControls;
    whisperStopBtn.hidden = !showAudioControls;
    clearHlBtn.hidden = highlightCount <= 0;

    smartTabBtn.classList.toggle('is-active', activeMode === 'smart');
    allQuestionsTabBtn.classList.toggle('is-active', activeMode === 'all-questions');
    summaryTabBtn.classList.toggle('is-active', activeMode === 'summary');
    urlBanner.hidden = !urlChanged;

    refreshSelectionChip();

    sendBtn.disabled = loading || !isKeySet;
    promptInput.disabled = !isKeySet;

    bodyEl.textContent = '';

    if (!isKeySet) {
      metaBar.hidden = true;
      const box = document.createElement('div');
      box.className = 'sv-state-box';
      const title = document.createElement('div');
      title.className = 'sv-state-title';
      title.textContent = `API Key ${status.providerLabel || (status.provider === 'gemini' ? 'Google Gemini' : 'AI Provider')} Belum Diatur`;
      const desc = document.createElement('p');
      desc.className = 'sv-state-desc';
      desc.textContent =
        'Tambahkan API Key di halaman pengaturan atau popup ekstensi untuk menampilkan kesimpulan dan jawaban halaman ini.';
      const openBtn = document.createElement('button');
      openBtn.type = 'button';
      openBtn.className = 'sv-btn-primary';
      openBtn.textContent = 'Buka Pengaturan API Key';
      openBtn.addEventListener('click', () => {
        sendRuntimeMessage({ type: 'OPEN_OPTIONS' });
      });
      box.append(title, desc, openBtn);
      bodyEl.appendChild(box);
      return;
    }

    if (loading) {
      metaBar.hidden = true;
      const box = document.createElement('div');
      box.className = 'sv-loading';
      const left = document.createElement('div');
      left.className = 'sv-loading-left';
      const spinner = document.createElement('span');
      spinner.className = 'sv-spinner';
      const label = document.createElement('span');
      label.textContent =
        activeMode === 'summary'
          ? 'Merangkum halaman...'
          : activeMode === 'question'
            ? 'Menjawab pertanyaan...'
            : 'Menganalisis halaman...';
      left.append(spinner, label);

      const cancelBtn = document.createElement('button');
      cancelBtn.type = 'button';
      cancelBtn.className = 'sv-btn-secondary';
      cancelBtn.textContent = 'Batal';
      cancelBtn.addEventListener('click', () => {
        requestSeq += 1;
        loading = false;
        render();
      });

      box.append(left, cancelBtn);
      bodyEl.appendChild(box);
      return;
    }

    if (errorText) {
      metaBar.hidden = true;
      const box = document.createElement('div');
      box.className = 'sv-state-box is-error';
      const title = document.createElement('div');
      title.className = 'sv-state-title';
      title.textContent = 'Gagal Memproses Halaman';
      const desc = document.createElement('p');
      desc.className = 'sv-state-desc';
      desc.style.color = '#fecaca';
      desc.textContent = errorText;
      const retryBtn = document.createElement('button');
      retryBtn.type = 'button';
      retryBtn.className = 'sv-btn-secondary';
      retryBtn.textContent = 'Coba Lagi';
      retryBtn.addEventListener('click', () =>
        analyzePage(activeMode === 'question' ? 'smart' : activeMode)
      );
      box.append(title, desc, retryBtn);
      bodyEl.appendChild(box);
      return;
    }

    if (resultData) {
      renderFormattedText(bodyEl, resultData.text);
      const displayedModel = resultData.model || activeModel;
      const modelMeta = resultData.fallbackFrom
        ? `${displayedModel} (fallback dari ${resultData.fallbackFrom})`
        : displayedModel;
      const parts = [modelMeta];
      if (resultData.usedVision) {
        parts.push('Vision');
      }
      if (highlightCount > 0) {
        parts.push(`${highlightCount} sorotan`);
      }
      if (typeof resultData.analyzedChars === 'number') {
        parts.push(`${resultData.analyzedChars.toLocaleString()} karakter`);
      }
      if (resultData.truncated) {
        parts.push('terpotong');
      }
      metaText.textContent = parts.join(' • ');
      metaBar.hidden = false;
      return;
    }

    metaBar.hidden = true;
    const readyBox = document.createElement('div');
    readyBox.className = 'sv-state-box';
    const readyTitle = document.createElement('div');
    readyTitle.className = 'sv-state-title';
    readyTitle.textContent = 'Siap Menganalisis Halaman';
    const readyDesc = document.createElement('p');
    readyDesc.className = 'sv-state-desc';
    readyDesc.textContent =
      'Klik Analisis Sekarang untuk mendapatkan jawaban atau kesimpulan dari halaman ini, atau ketik pertanyaan di bawah.';
    const analyzeBtn = document.createElement('button');
    analyzeBtn.type = 'button';
    analyzeBtn.className = 'sv-btn-primary';
    analyzeBtn.textContent = 'Analisis Sekarang';
    analyzeBtn.addEventListener('click', () => analyzePage(activeMode));
    readyBox.append(readyTitle, readyDesc, analyzeBtn);
    bodyEl.appendChild(readyBox);
  }

  async function analyzePage(mode = 'smart', customPrompt = '', preCaptured = undefined, preferredSelection = '') {
    if (unmounted) {
      return;
    }
    if (status.apiKeyStatus !== 'set') {
      errorText = null;
      render();
      return;
    }

    clearAutoHideTimer();
    const seq = ++requestSeq;
    activeMode = mode;
    loading = true;
    errorText = null;
    urlChanged = false;
    render();

    const context = extractPageContext(preferredSelection, mode);
    let captureId = null;
    if (preCaptured && typeof preCaptured === 'object') {
      captureId = preCaptured.captureId || null;
    } else if (status.useVision !== false) {
      captureId = await captureCleanScreenshot();
      if (unmounted || seq !== requestSeq) {
        return;
      }
    }

    const response = await sendRuntimeMessage({
      type: 'AI_ANALYZE_PAGE',
      title: context.title,
      url: context.url,
      text: context.text,
      selection: context.selection,
      mode,
      customPrompt,
      captureId,
    });

    if (unmounted || seq !== requestSeq) {
      return;
    }

    loading = false;
    if (!response || !response.ok) {
      if (response?.code === 'API_KEY_UNSET') {
        status = { ...status, apiKeyStatus: 'unset' };
        errorText = null;
      } else {
        errorText = response?.error || 'Tidak dapat terhubung ke layanan AI.';
      }
      render();
      return;
    }

    lastAnalyzedUrl = context.url;
    urlChanged = false;
    const responseHighlights = Array.isArray(response.highlights) ? response.highlights : [];

    if (status.enableHighlight && responseHighlights.length > 0) {
      highlightCount = applyThinHighlights(
        responseHighlights,
        status.highlightStyle,
        status.highlightColor
      );
    } else if (highlightCount > 0) {
      clearThinHighlights();
      highlightCount = 0;
    }

    resultData = {
      text: response.text,
      whisperText: response.whisperText || '',
      highlights: responseHighlights,
      model: response.model || status.activeModel || status.model,
      fallbackFrom: response.fallbackFrom || null,
      analyzedChars: response.analyzedChars,
      truncated: Boolean(response.truncated),
      usedVision: Boolean(response.usedVision),
      mode,
    };
    render();
    scheduleAutoHide();
  }

  function hideWidget() {
    clearAutoHideTimer();
    requestSeq += 1;
    loading = false;
    uiState = 'hidden';
    render();
  }

  async function openAndAnalyzeViaShortcut(selectionText = '', forceAnalyze = false) {
    if (unmounted) {
      return;
    }
    const cleanSelection = typeof selectionText === 'string' ? selectionText.trim() : '';
    const shouldAnalyze =
      status.apiKeyStatus === 'set' && (status.autoAnalyze || (forceAnalyze && Boolean(cleanSelection)));

    if (shouldAnalyze) {
      let captureId = null;
      if (status.useVision !== false) {
        captureId = await captureCleanScreenshot();
        if (unmounted) {
          return;
        }
      }
      uiState = 'open';
      analyzePage(activeMode === 'question' ? 'smart' : activeMode, '', { captureId }, cleanSelection);
    } else {
      uiState = 'open';
      render();
      if (resultData) {
        scheduleAutoHide();
      }
    }
  }

  // Event listeners inside Shadow DOM
  panel.addEventListener('pointerenter', () => {
    isHoveringPanel = true;
    clearAutoHideTimer();
  });

  panel.addEventListener('pointerleave', () => {
    isHoveringPanel = false;
    if (uiState === 'open' && resultData && !loading) {
      scheduleAutoHide();
    }
  });

  promptInput.addEventListener('focus', () => {
    isInputFocused = true;
    clearAutoHideTimer();
  });

  promptInput.addEventListener('blur', () => {
    isInputFocused = false;
    if (uiState === 'open' && resultData && !loading) {
      scheduleAutoHide();
    }
  });

  whisperReplayBtn.addEventListener('click', () => {
    sendRuntimeMessage({
      type: 'AI_WHISPER_REPLAY',
      text: resultData?.whisperText || '',
    });
  });

  whisperStopBtn.addEventListener('click', () => {
    stopFallbackSpeech();
    sendRuntimeMessage({ type: 'AI_WHISPER_STOP' });
  });

  clearHlBtn.addEventListener('click', () => {
    clearThinHighlights();
    highlightCount = 0;
    render();
  });

  hideBtn.addEventListener('click', hideWidget);

  refreshBtn.addEventListener('click', () => {
    analyzePage(activeMode === 'question' ? 'smart' : activeMode);
  });

  modelSelect.addEventListener('change', async () => {
    const nextModel = modelSelect.value;
    if (!nextModel) {
      return;
    }
    const res = await sendRuntimeMessage({
      type: 'AI_SET_MODEL',
      provider: status.provider,
      model: nextModel,
    });
    if (res && res.ok) {
      status = { ...status, ...res };
      if (resultData) {
        analyzePage(activeMode === 'question' ? 'smart' : activeMode);
      } else {
        render();
      }
    }
  });

  smartTabBtn.addEventListener('click', () => {
    if (activeMode === 'smart' && resultData && !urlChanged) {
      return;
    }
    analyzePage('smart');
  });

  allQuestionsTabBtn.addEventListener('click', () => {
    if (activeMode === 'all-questions' && resultData && !urlChanged) {
      return;
    }
    analyzePage('all-questions');
  });

  summaryTabBtn.addEventListener('click', () => {
    if (activeMode === 'summary' && resultData && !urlChanged) {
      return;
    }
    analyzePage('summary');
  });

  urlReanalyzeBtn.addEventListener('click', () => {
    analyzePage(activeMode === 'question' ? 'smart' : activeMode);
  });

  copyBtn.addEventListener('click', async () => {
    if (!resultData?.text) {
      return;
    }
    let copied = false;
    try {
      await navigator.clipboard.writeText(resultData.text);
      copied = true;
    } catch {
      try {
        const ta = document.createElement('textarea');
        ta.value = resultData.text;
        ta.style.position = 'fixed';
        ta.style.opacity = '0';
        shadow.appendChild(ta);
        ta.focus();
        ta.select();
        copied = document.execCommand('copy');
        ta.remove();
      } catch {
        copied = false;
      }
    }
    if (copied) {
      clearTimeout(copyTimer);
      copyBtn.textContent = 'Tersalin!';
      copyTimer = setTimeout(() => {
        copyBtn.textContent = 'Salin';
      }, 1800);
    }
  });

  promptForm.addEventListener('submit', (event) => {
    event.preventDefault();
    const question = promptInput.value.trim();
    if (!question || loading) {
      return;
    }
    promptInput.value = '';
    analyzePage('question', question);
  });

  // Prevent host site key shortcuts from intercepting typing inside the widget input
  for (const evtName of ['keydown', 'keyup', 'keypress']) {
    promptInput.addEventListener(evtName, (event) => {
      if (event.key === 'Escape' && evtName === 'keydown') {
        event.preventDefault();
        event.stopPropagation();
        hideWidget();
        return;
      }
      event.stopPropagation();
    });
  }

  shadow.addEventListener(
    'keydown',
    (event) => {
      if (event.key === 'Escape' && uiState === 'open') {
        event.preventDefault();
        event.stopPropagation();
        hideWidget();
      }
    },
    { capture: true }
  );

  function isExamAnswerElement(target) {
    if (!target || typeof target.matches !== 'function') {
      return false;
    }
    if (target === host || (typeof host.contains === 'function' && host.contains(target))) {
      return false;
    }
    if (target.matches('input[type="radio"], input[type="checkbox"]')) {
      return true;
    }
    if (typeof target.closest === 'function') {
      if (
        target.closest(
          'input[type="radio"], input[type="checkbox"], [role="radio"], [role="checkbox"], [data-option], [data-choice]'
        )
      ) {
        return true;
      }
      const labelEl = target.closest('label');
      if (labelEl && labelEl.querySelector('input[type="radio"], input[type="checkbox"]')) {
        return true;
      }
      if (
        target.closest(
          '.option, .answer, .choice, [class*="pilihan"], [class*="opsi"], [class*="jawaban"]'
        )
      ) {
        return true;
      }
    }
    return false;
  }

  const handleExamAnswerClick = (event) => {
    if (uiState !== 'open' || status.autoHideOnAnswerClick === false) {
      return;
    }
    if (isExamAnswerElement(event.target)) {
      hideWidget();
    }
  };
  document.addEventListener('click', handleExamAnswerClick, { capture: true, passive: true });

  const handleSelectionChange = () => {
    if (uiState === 'open') {
      refreshSelectionChip();
    }
  };
  document.addEventListener('selectionchange', handleSelectionChange);

  const checkUrlChange = () => {
    if (location.href !== currentUrl) {
      currentUrl = location.href;
      if (lastAnalyzedUrl && currentUrl !== lastAnalyzedUrl) {
        urlChanged = true;
        if (uiState === 'open') {
          render();
        }
      }
    }
  };
  window.addEventListener('popstate', checkUrlChange);
  window.addEventListener('hashchange', checkUrlChange);
  const urlPollTimer = setInterval(checkUrlChange, 2000);

  function cleanup() {
    if (unmounted) {
      return;
    }
    unmounted = true;
    clearAutoHideTimer();
    clearInterval(urlPollTimer);
    clearTimeout(copyTimer);
    clearThinHighlights();
    stopFallbackSpeech();
    document.removeEventListener('click', handleExamAnswerClick, { capture: true });
    document.removeEventListener('selectionchange', handleSelectionChange);
    window.removeEventListener('popstate', checkUrlChange);
    window.removeEventListener('hashchange', checkUrlChange);
    chrome.runtime.onMessage.removeListener(handleRuntimeMessage);
    host.remove();
    delete window[MOUNT_FLAG];
  }

  function handleRuntimeMessage(message, _sender, sendResponse) {
    if (unmounted || !message || typeof message !== 'object') {
      return false;
    }

    if (message.type === 'WIDGET_PING') {
      sendResponse({ ok: true, mounted: true, uiState });
      return false;
    }

    if (message.type === 'WIDGET_TOGGLE') {
      if (uiState === 'open' && !message.forceOpen) {
        hideWidget();
        sendResponse({ ok: true, uiState: 'hidden' });
      } else {
        openAndAnalyzeViaShortcut(message.selectionText || '', Boolean(message.forceOpen));
        sendResponse({ ok: true, uiState: 'open' });
      }
      return false;
    }

    if (message.type === 'WIDGET_STATUS_UPDATED') {
      if (message.status && typeof message.status === 'object') {
        status = { ...status, ...message.status };
      }
      if (!status.enableHighlight && highlightCount > 0) {
        clearThinHighlights();
        highlightCount = 0;
      }
      if (uiState === 'open') {
        render();
      }
      sendResponse({ ok: true });
      return false;
    }

    if (message.type === 'WIDGET_EXTRACT_CONTEXT') {
      const ctx = extractPageContext(message.selectionText || '');
      sendResponse({ ok: true, ...ctx });
      return false;
    }

    if (message.type === 'WIDGET_APPLY_HIGHLIGHTS') {
      const list = Array.isArray(message.highlights) ? message.highlights : [];
      highlightCount = applyThinHighlights(
        list,
        message.style || status.highlightStyle,
        message.color || status.highlightColor
      );
      if (uiState === 'open') {
        render();
      }
      sendResponse({ ok: true, highlightCount });
      return false;
    }

    if (message.type === 'WIDGET_CLEAR_HIGHLIGHTS') {
      const removed = clearThinHighlights();
      highlightCount = 0;
      if (uiState === 'open') {
        render();
      }
      sendResponse({ ok: true, removed });
      return false;
    }

    if (message.type === 'SPEAK_FALLBACK') {
      speakFallback(message.text, message.config || status);
      sendResponse({ ok: true });
      return false;
    }

    if (message.type === 'STOP_SPEAK_FALLBACK') {
      stopFallbackSpeech();
      sendResponse({ ok: true });
      return false;
    }

    if (message.type === 'WIDGET_UNMOUNT') {
      cleanup();
      sendResponse({ ok: true });
      return false;
    }

    return false;
  }

  chrome.runtime.onMessage.addListener(handleRuntimeMessage);

  async function init() {
    const parent = document.documentElement || document.body;
    if (!parent) {
      cleanup();
      return;
    }
    parent.appendChild(host);

    const res = await sendRuntimeMessage({ type: 'AI_GET_STATUS' });
    if (unmounted) {
      return;
    }
    if (res && res.ok) {
      status = { ...status, ...res };
    }
    uiState = 'hidden';
    render();
  }

  init();
})();
