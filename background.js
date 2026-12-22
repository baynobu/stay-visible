import {
  SCRIPT_ID,
  STORAGE_KEY,
  WIDGET_SCRIPT_ID,
  buildMatchPatterns,
  extractRawHostname,
  findMatchingRule,
  getEnabledScriptFiles,
  getSettings,
  saveSettings,
} from './shared/config.js';
import {
  AI_CREDENTIALS_STORAGE_KEY,
  AI_LIMITS,
  CLEAR_HIGHLIGHTS_COMMAND_NAME,
  WHISPER_COMMAND_NAME,
  WIDGET_COMMAND_NAME,
  buildGenerateContentUrl,
  buildListModelsUrl,
  buildOpenAiAnalysisPayload,
  buildOpenAiChatUrl,
  buildOpenAiModelsUrl,
  buildPageAnalysisPayload,
  executeGeminiWithFallback,
  extractAvailableGeminiModels,
  extractAvailableOpenAiModels,
  extractHighlightMarkers,
  extractWhisperSummary,
  getAiCredentials,
  getProviderPreset,
  isGeminiProvider,
  normalizeApiKey,
  normalizeModelId,
  normalizeOpenAiBaseUrl,
  normalizeOpenAiModelId,
  normalizeProvider,
  parseDataUrlImage,
  parseGeminiResponse,
  parseOpenAiResponse,
  resolveAiConfig,
} from './shared/ai-config.js';

const CONTEXT_MENU_ID = 'stayvisible-analyze-ai';
const STEALTH_STATE_SYM_KEY = '__ctx_state_v2';

let syncQueue = Promise.resolve();
let lastSyncError = null;
const captureCache = new Map();
const lastWhisperByTab = new Map();
const CAPTURE_TTL_MS = 30000;
const MAX_CAPTURE_CACHE = 5;

function pruneCaptureCache() {
  const now = Date.now();
  for (const [key, entry] of captureCache.entries()) {
    if (now - entry.createdAt > CAPTURE_TTL_MS) {
      captureCache.delete(key);
    }
  }
  while (captureCache.size > MAX_CAPTURE_CACHE) {
    const oldestKey = captureCache.keys().next().value;
    if (oldestKey === undefined) {
      break;
    }
    captureCache.delete(oldestKey);
  }
}

function storeCapture(image) {
  pruneCaptureCache();
  const id = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
  captureCache.set(id, { image, createdAt: Date.now() });
  return id;
}

function takeCapture(id) {
  pruneCaptureCache();
  if (typeof id !== 'string' || !captureCache.has(id)) {
    return null;
  }
  const entry = captureCache.get(id);
  captureCache.delete(id);
  return entry?.image || null;
}

async function setLastWhisper(tabId, text) {
  if (typeof tabId !== 'number' || tabId < 0 || !text) {
    return;
  }
  lastWhisperByTab.set(tabId, text);
  if (chrome.storage?.session) {
    try {
      await chrome.storage.session.set({ [`lastWhisper_${tabId}`]: text });
    } catch {
      // Ignore session storage errors
    }
  }
}

async function getLastWhisper(tabId) {
  if (typeof tabId !== 'number' || tabId < 0) {
    return null;
  }
  if (lastWhisperByTab.has(tabId)) {
    return lastWhisperByTab.get(tabId);
  }
  if (chrome.storage?.session) {
    try {
      const key = `lastWhisper_${tabId}`;
      const stored = await chrome.storage.session.get(key);
      if (typeof stored?.[key] === 'string' && stored[key]) {
        lastWhisperByTab.set(tabId, stored[key]);
        return stored[key];
      }
    } catch {
      // Ignore session storage errors
    }
  }
  return null;
}

/**
 * Serializes content script registration updates to prevent concurrent races.
 */
function enqueueSync() {
  syncQueue = syncQueue
    .catch(() => {})
    .then(() => syncRegisteredScripts());
  return syncQueue;
}

/**
 * Reads assigned Chrome keyboard shortcuts for StayVisible AI commands.
 */
async function getWidgetShortcuts() {
  const shortcuts = {
    toggle: '',
    whisper: '',
    clearHighlights: '',
  };
  try {
    const commands = await chrome.commands.getAll();
    for (const cmd of commands) {
      if (cmd.name === WIDGET_COMMAND_NAME) {
        shortcuts.toggle = cmd.shortcut || '';
      } else if (cmd.name === WHISPER_COMMAND_NAME) {
        shortcuts.whisper = cmd.shortcut || '';
      } else if (cmd.name === CLEAR_HIGHLIGHTS_COMMAND_NAME) {
        shortcuts.clearHighlights = cmd.shortcut || '';
      }
    }
  } catch {
    // Ignore commands API failures
  }
  return shortcuts;
}

/**
 * Builds a non-secret AI status object safe to pass to content scripts and UI views.
 */
function buildPublicAiStatus(settings, credentials, shortcuts) {
  const resolved = resolveAiConfig(settings, credentials);
  const shortcutMap =
    shortcuts && typeof shortcuts === 'object'
      ? shortcuts
      : { toggle: typeof shortcuts === 'string' ? shortcuts : '', whisper: '', clearHighlights: '' };

  return {
    ok: true,
    provider: resolved.provider,
    providerLabel: resolved.providerLabel,
    providerShortLabel: resolved.providerShortLabel,
    providerKind: resolved.providerKind,
    lockedBaseUrl: resolved.lockedBaseUrl,
    recommendedModels: resolved.recommendedModels,
    apiKeyStatus: resolved.apiKeyStatus,
    maskedApiKey: resolved.maskedApiKey,
    geminiKeyStatus: resolved.geminiKeyStatus,
    maskedGeminiKey: resolved.maskedGeminiKey,
    openaiKeyStatus: resolved.openaiKeyStatus,
    maskedOpenAiKey: resolved.maskedOpenAiKey,
    model: resolved.model,
    activeModel: resolved.activeModel,
    openaiBaseUrl: resolved.openaiBaseUrl,
    openaiModel: resolved.openaiModel,
    providerModels: resolved.providerModels,
    requestTimeoutSeconds: resolved.requestTimeoutSeconds,
    autoAnalyze: resolved.autoAnalyze,
    startMinimized: resolved.startMinimized,
    useVision: resolved.useVision,
    language: resolved.language,
    enableWhisper: resolved.enableWhisper,
    whisperVolume: resolved.whisperVolume,
    whisperRate: resolved.whisperRate,
    whisperPitch: resolved.whisperPitch,
    whisperVoice: resolved.whisperVoice,
    enableHighlight: resolved.enableHighlight,
    highlightStyle: resolved.highlightStyle,
    highlightColor: resolved.highlightColor,
    widgetOpacity: resolved.widgetOpacity,
    widgetCompact: resolved.widgetCompact,
    autoHideSeconds: resolved.autoHideSeconds,
    autoHideOnAnswerClick: resolved.autoHideOnAnswerClick,
    shortcut: shortcutMap.toggle || '',
    shortcuts: {
      toggle: shortcutMap.toggle || '',
      whisper: shortcutMap.whisper || '',
      clearHighlights: shortcutMap.clearHighlights || '',
    },
    endpointBase: resolved.endpointBase,
    sources: resolved.sources,
  };
}

/**
 * Updates the toolbar badge for a single tab.
 */
async function updateTabBadge(tabId, url, settings) {
  if (typeof tabId !== 'number' || tabId < 0) {
    return;
  }
  const activeSettings = settings || (await getSettings());
  const host = extractRawHostname(url);
  const files = getEnabledScriptFiles(activeSettings.features);
  const hasAnyFeature = files.length > 0 || Boolean(activeSettings.features.aiAssistant);
  const isProtected = Boolean(
    host && hasAnyFeature && findMatchingRule(host, activeSettings.whitelist)
  );

  try {
    if (isProtected) {
      await chrome.action.setBadgeText({ tabId, text: 'ON' });
      await chrome.action.setBadgeBackgroundColor({ tabId, color: '#10b981' });
      if (typeof chrome.action.setBadgeTextColor === 'function') {
        await chrome.action.setBadgeTextColor({ tabId, color: '#ffffff' });
      }
    } else {
      await chrome.action.setBadgeText({ tabId, text: '' });
    }
  } catch {
    // Tab may have closed or be restricted
  }
}

/**
 * Refreshes badges and broadcasts widget status/unmount across all open tabs.
 */
async function syncOpenTabsState(settings) {
  const [credentials, shortcuts] = await Promise.all([getAiCredentials(), getWidgetShortcuts()]);
  const publicStatus = buildPublicAiStatus(settings, credentials, shortcuts);

  try {
    const tabs = await chrome.tabs.query({});
    await Promise.all(
      tabs.map(async (tab) => {
        await updateTabBadge(tab.id, tab.url, settings);
        if (typeof tab.id !== 'number' || tab.id < 0) {
          return;
        }
        const host = extractRawHostname(tab.url);
        const shouldHaveWidget = Boolean(
          host &&
            settings.features.aiAssistant &&
            findMatchingRule(host, settings.whitelist)
        );
        try {
          if (shouldHaveWidget) {
            await chrome.tabs.sendMessage(tab.id, {
              type: 'WIDGET_STATUS_UPDATED',
              status: publicStatus,
            });
          } else {
            await chrome.tabs.sendMessage(tab.id, { type: 'WIDGET_UNMOUNT' });
          }
        } catch {
          // Tab does not have widget mounted or cannot receive messages
        }
      })
    );
  } catch {
    // Ignore tab query errors during startup/shutdown
  }
}

/**
 * Marks a tab badge as ERR when script injection is blocked by the browser.
 */
async function setTabBlockedBadge(tabId) {
  if (typeof tabId !== 'number' || tabId < 0) {
    return;
  }
  try {
    await chrome.action.setBadgeText({ tabId, text: 'ERR' });
    await chrome.action.setBadgeBackgroundColor({ tabId, color: '#ef4444' });
    if (typeof chrome.action.setBadgeTextColor === 'function') {
      await chrome.action.setBadgeTextColor({ tabId, color: '#ffffff' });
    }
  } catch {
    // Tab may have closed or be restricted
  }
}

/**
 * Synchronizes dynamic MAIN-world shield scripts and ISOLATED-world AI widget script.
 */
async function syncRegisteredScripts() {
  lastSyncError = null;
  const settings = await getSettings();
  const matches = buildMatchPatterns(settings.whitelist);
  const files = getEnabledScriptFiles(settings.features);

  try {
    const existing = await chrome.scripting.getRegisteredContentScripts({
      ids: [SCRIPT_ID, WIDGET_SCRIPT_ID],
    });
    if (existing.length > 0) {
      await chrome.scripting.unregisterContentScripts({
        ids: existing.map((item) => item.id),
      });
    }
  } catch {
    // Ignore if scripts were not registered
  }

  if (matches.length > 0 && files.length > 0) {
    const baseSpec = {
      id: SCRIPT_ID,
      js: files,
      matches,
      runAt: 'document_start',
      world: 'MAIN',
      allFrames: Boolean(settings.features.iframes),
      persistAcrossSessions: true,
    };

    try {
      await chrome.scripting.registerContentScripts([
        {
          ...baseSpec,
          matchOriginAsFallback: Boolean(settings.features.iframes),
        },
      ]);
    } catch {
      try {
        await chrome.scripting.registerContentScripts([baseSpec]);
      } catch (err) {
        lastSyncError = String(err);
        console.warn('[StayVisible] Failed to register content scripts:', err);
      }
    }
  }

  if (matches.length > 0 && settings.features.aiAssistant) {
    try {
      await chrome.scripting.registerContentScripts([
        {
          id: WIDGET_SCRIPT_ID,
          js: ['scripts/ai-widget.js'],
          matches,
          runAt: 'document_idle',
          allFrames: false,
          persistAcrossSessions: true,
        },
      ]);
    } catch (err) {
      if (!lastSyncError) {
        lastSyncError = String(err);
      }
      console.warn('[StayVisible] Failed to register AI widget script:', err);
    }
  }

  await syncOpenTabsState(settings);
}

/**
 * Injects the floating AI widget into the top frame's default isolated world.
 */
async function injectWidgetIntoTab(tabId) {
  await chrome.scripting.executeScript({
    target: { tabId, allFrames: false },
    files: ['scripts/ai-widget.js'],
  });
}

async function ensureWidgetMounted(tabId) {
  try {
    const ping = await chrome.tabs.sendMessage(tabId, { type: 'WIDGET_PING' });
    if (ping?.mounted) {
      return { injected: false };
    }
  } catch {
    // Widget not yet mounted; inject below
  }
  await injectWidgetIntoTab(tabId);
  return { injected: true };
}

/**
 * Probes whether shields and AI widget are actually injected on a tab.
 */
async function getTabDiagnostics(tabId) {
  if (typeof tabId !== 'number' || tabId < 0) {
    return { ok: false, error: 'Invalid tabId' };
  }

  let tab;
  try {
    tab = await chrome.tabs.get(tabId);
  } catch {
    return { ok: false, error: 'Tab tidak ditemukan.' };
  }

  const settings = await getSettings();
  const host = extractRawHostname(tab?.url);
  const matchedRule = host ? findMatchingRule(host, settings.whitelist) : null;
  const whitelisted = Boolean(matchedRule);

  let originPattern = null;
  let hasOriginPermission = null;
  try {
    if (tab?.url && (tab.url.startsWith('http://') || tab.url.startsWith('https://'))) {
      const parsed = new URL(tab.url);
      originPattern = `${parsed.origin}/*`;
      if (chrome.permissions?.contains) {
        hasOriginPermission = await chrome.permissions.contains({ origins: [originPattern] });
      }
    }
  } catch {
    hasOriginPermission = null;
  }

  let activeShields = {
    visibility: false,
    focus: false,
    mouseLeave: false,
    copyPaste: false,
  };
  let widgetMounted = false;
  let probeError = null;

  if (whitelisted) {
    try {
      const ping = await chrome.tabs.sendMessage(tabId, { type: 'WIDGET_PING' });
      widgetMounted = Boolean(ping && ping.mounted);
    } catch {
      widgetMounted = false;
    }

    try {
      const results = await chrome.scripting.executeScript({
        target: { tabId, allFrames: false },
        world: 'MAIN',
        func: (symKey) => {
          const flags = window[Symbol.for(symKey)]?.flags || 0;
          return {
            visibility: Boolean(flags & 1),
            focus: Boolean(flags & 2),
            mouseLeave: Boolean(flags & 4),
            copyPaste: Boolean(flags & 8),
          };
        },
        args: [STEALTH_STATE_SYM_KEY],
      });
      if (results?.[0]?.result) {
        activeShields = results[0].result;
      }
      await updateTabBadge(tabId, tab.url, settings);
    } catch (err) {
      probeError = String(err);
      await setTabBlockedBadge(tabId);
    }
  }

  return {
    ok: true,
    whitelisted,
    matchedRule,
    originPattern,
    hasOriginPermission,
    activeShields,
    widgetMounted,
    probeError,
    lastSyncError,
  };
}

/**
 * Toggles (or injects and opens) the floating AI widget on a whitelisted tab.
 */
async function toggleWidgetOnTab(tabId, forceOpen = false, options = {}) {
  if (typeof tabId !== 'number' || tabId < 0) {
    return { ok: false, error: 'Tab tidak valid.' };
  }

  let tab;
  try {
    tab = await chrome.tabs.get(tabId);
  } catch {
    return { ok: false, error: 'Tab tidak ditemukan.' };
  }

  const settings = await getSettings();
  const host = extractRawHostname(tab?.url);
  if (!host || !findMatchingRule(host, settings.whitelist)) {
    return {
      ok: false,
      code: 'NOT_WHITELISTED',
      error: 'Aktifkan perlindungan StayVisible untuk situs ini terlebih dahulu.',
    };
  }

  if (!settings.features.aiAssistant) {
    return {
      ok: false,
      code: 'AI_DISABLED',
      error: 'Fitur AI Page Assistant sedang dinonaktifkan.',
    };
  }

  const selectionText =
    typeof options.selectionText === 'string' ? options.selectionText : '';

  try {
    const res = await chrome.tabs.sendMessage(tabId, {
      type: 'WIDGET_TOGGLE',
      forceOpen,
      selectionText,
    });
    return { ok: true, uiState: res?.uiState || 'hidden' };
  } catch {
    try {
      await injectWidgetIntoTab(tabId);
      const retryRes = await chrome.tabs
        .sendMessage(tabId, {
          type: 'WIDGET_TOGGLE',
          forceOpen: true,
          selectionText,
        })
        .catch(() => null);
      return { ok: true, uiState: retryRes?.uiState || 'open', injected: true };
    } catch (err) {
      await setTabBlockedBadge(tabId);
      return {
        ok: false,
        code: 'INJECTION_BLOCKED',
        error: String(err),
      };
    }
  }
}

function formatProviderHttpError(provider, statusCode, data) {
  const apiMessage =
    typeof data?.error?.message === 'string' && data.error.message.trim()
      ? data.error.message.trim()
      : typeof data?.message === 'string' && data.message.trim()
        ? data.message.trim()
        : '';

  const preset = getProviderPreset(provider);
  const providerLabel = preset.label;

  if (statusCode === 400) {
    return apiMessage
      ? `Permintaan tidak valid (400): ${apiMessage}`
      : `Permintaan tidak valid ke ${providerLabel} (400).`;
  }
  if (statusCode === 401 || statusCode === 403) {
    return apiMessage
      ? `API Key tidak valid atau akses ditolak (${statusCode}): ${apiMessage}`
      : `API Key ${providerLabel} ditolak (${statusCode}). Periksa kembali key Anda.`;
  }
  if (statusCode === 404) {
    return apiMessage
      ? `Model atau endpoint tidak ditemukan (404): ${apiMessage}`
      : `Model atau endpoint ${providerLabel} tidak ditemukan (404).`;
  }
  if (statusCode === 429) {
    if (provider === 'gemini' && /limit:\s*0/i.test(apiMessage) && /free_tier/i.test(apiMessage)) {
      return 'Kuota Free Tier untuk model ini bernilai 0 (429). Ganti ke model Free Tier seperti gemini-3.5-flash-lite atau beralih ke provider OpenAI-compatible di Options.';
    }
    return apiMessage
      ? `Kuota atau batas rate terlampaui (429): ${apiMessage}`
      : `Batas permintaan / kuota ${providerLabel} terlampaui (429).`;
  }
  if (statusCode >= 500) {
    return `Server ${providerLabel} sedang bermasalah (${statusCode}). Coba lagi sebentar.`;
  }
  return apiMessage ? `HTTP ${statusCode}: ${apiMessage}` : `Permintaan gagal dengan status HTTP ${statusCode}.`;
}

/**
 * Speaks concise whisper text via chrome.tts with speechSynthesis content-script fallback.
 */
function speakWhisper(text, config, tabId = null) {
  const spoken = typeof text === 'string' ? text.trim() : '';
  if (!spoken) {
    return Promise.resolve({ ok: false, error: 'Teks bisikan kosong.' });
  }

  const volume = Number.isFinite(Number(config?.whisperVolume))
    ? Math.min(1, Math.max(0.05, Number(config.whisperVolume)))
    : 0.25;
  const rate = Number.isFinite(Number(config?.whisperRate))
    ? Math.min(1.5, Math.max(0.7, Number(config.whisperRate)))
    : 0.95;
  const pitch = Number.isFinite(Number(config?.whisperPitch))
    ? Math.min(1.3, Math.max(0.5, Number(config.whisperPitch)))
    : 0.85;
  const lang = config?.language === 'en' ? 'en-US' : 'id-ID';

  const triggerFallback = (fallbackErrMsg) => {
    if (typeof tabId !== 'number' || tabId < 0) {
      return Promise.resolve({ ok: false, error: fallbackErrMsg || 'TTS gagal.' });
    }
    return chrome.tabs
      .sendMessage(tabId, {
        type: 'SPEAK_FALLBACK',
        text: spoken,
        config: {
          whisperVolume: volume,
          whisperRate: rate,
          whisperPitch: pitch,
          language: config?.language || 'id',
        },
      })
      .then(() => ({ ok: true, engine: 'speechSynthesis' }))
      .catch(() => ({ ok: false, error: fallbackErrMsg || 'TTS gagal.' }));
  };

  return new Promise((resolve) => {
    try {
      if (!chrome.tts || typeof chrome.tts.speak !== 'function') {
        triggerFallback('chrome.tts tidak tersedia.').then(resolve);
        return;
      }
      if (typeof chrome.tts.stop === 'function') {
        chrome.tts.stop();
      }

      const options = { volume, rate, pitch, lang };
      if (typeof config?.whisperVoice === 'string' && config.whisperVoice.trim()) {
        options.voiceName = config.whisperVoice.trim();
      }

      chrome.tts.speak(spoken, options, () => {
        const lastErr = chrome.runtime.lastError;
        if (!lastErr) {
          resolve({ ok: true, engine: 'chrome.tts' });
          return;
        }
        triggerFallback(lastErr.message).then(resolve);
      });
    } catch (err) {
      triggerFallback(err?.message || 'TTS gagal.').then(resolve);
    }
  });
}

async function stopWhisper(tabId = null) {
  try {
    if (chrome.tts && typeof chrome.tts.stop === 'function') {
      chrome.tts.stop();
    }
  } catch {
    // Ignore stop errors
  }

  if (typeof tabId === 'number' && tabId >= 0) {
    try {
      await chrome.tabs.sendMessage(tabId, { type: 'STOP_SPEAK_FALLBACK' });
    } catch {
      // Tab may not have content script mounted
    }
  }
}

async function handleCaptureVisibleTab(sender) {
  const windowId = sender?.tab?.windowId;
  if (typeof windowId !== 'number') {
    return { ok: false, error: 'Window tab tidak tersedia.' };
  }
  try {
    const dataUrl = await chrome.tabs.captureVisibleTab(windowId, {
      format: 'jpeg',
      quality: 78,
    });
    const image = parseDataUrlImage(dataUrl);
    if (!image) {
      return { ok: false, error: 'Gagal memvalidasi hasil tangkapan layar.' };
    }
    const captureId = storeCapture(image);
    return { ok: true, captureId };
  } catch (err) {
    return { ok: false, error: String(err) };
  }
}

async function requestGeminiCompletion(config, payloadBody, signal, modelOverride = null) {
  const targetModel = modelOverride || config.model;
  const response = await fetch(buildGenerateContentUrl(targetModel), {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'x-goog-api-key': config.apiKey,
    },
    body: JSON.stringify(payloadBody),
    signal,
  });
  const data = await response.json().catch(() => null);
  if (!response.ok) {
    return {
      ok: false,
      status: response.status,
      code: `HTTP_${response.status}`,
      error: formatProviderHttpError('gemini', response.status, data),
    };
  }
  return parseGeminiResponse(data);
}

async function requestOpenAiCompletion(config, payloadBody, signal) {
  const response = await fetch(buildOpenAiChatUrl(config.endpointBase), {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${config.apiKey}`,
    },
    body: JSON.stringify(payloadBody),
    signal,
  });
  const data = await response.json().catch(() => null);
  if (!response.ok) {
    return {
      ok: false,
      status: response.status,
      rawErrorMessage: typeof data?.error?.message === 'string' ? data.error.message : '',
      code: `HTTP_${response.status}`,
      error: formatProviderHttpError(config.provider, response.status, data),
    };
  }
  return parseOpenAiResponse(data);
}

function isOpenAiVisionUnsupportedError(res) {
  if (!res || res.ok || res.status !== 400) {
    return false;
  }
  const msg = `${res.rawErrorMessage || ''} ${res.error || ''}`;
  return /image|vision|multimodal|image_url|content.*type|unsupported/i.test(msg);
}

async function handleAnalyzePage(message, sender) {
  const [settings, credentials] = await Promise.all([getSettings(), getAiCredentials()]);
  const config = resolveAiConfig(settings, credentials);

  if (config.apiKeyStatus !== 'set' || !config.apiKey) {
    return {
      ok: false,
      code: 'API_KEY_UNSET',
      error: `API Key ${config.providerLabel} belum diatur.`,
    };
  }

  let image = null;
  if (config.useVision) {
    image = takeCapture(message.captureId);
    if (!image && sender?.tab?.active && typeof sender?.tab?.windowId === 'number') {
      try {
        const dataUrl = await chrome.tabs.captureVisibleTab(sender.tab.windowId, {
          format: 'jpeg',
          quality: 78,
        });
        image = parseDataUrlImage(dataUrl);
      } catch {
        // Fallback to text-only if capture is blocked
      }
    }
  }

  const promptInputArgs = {
    title: message.title,
    url: message.url,
    text: message.text,
    selection: message.selection,
    mode: message.mode,
    customPrompt: message.customPrompt,
    language: config.language,
    image,
    includeHighlights: Boolean(config.enableHighlight),
  };

  const isOpenAiKind = config.providerKind === 'openai';
  const built = isOpenAiKind
    ? buildOpenAiAnalysisPayload({ ...promptInputArgs, model: config.activeModel })
    : buildPageAnalysisPayload(promptInputArgs);

  if (!built.ok) {
    return { ok: false, code: built.code, error: built.error };
  }

  const timeoutMs = config.requestTimeoutMs || AI_LIMITS.requestTimeoutMs;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);

  try {
    let usedVision = built.usedVision;
    let analyzedChars = built.analyzedChars;
    let truncated = built.truncated;
    let effectiveModel = config.activeModel;
    let fallbackFrom = null;
    let result;

    if (isOpenAiKind) {
      result = await requestOpenAiCompletion(config, built.body, controller.signal);
      if (usedVision && isOpenAiVisionUnsupportedError(result)) {
        const fallbackBuilt = buildOpenAiAnalysisPayload({
          ...promptInputArgs,
          image: null,
          model: config.activeModel,
        });
        if (fallbackBuilt.ok) {
          usedVision = false;
          analyzedChars = fallbackBuilt.analyzedChars;
          truncated = fallbackBuilt.truncated;
          result = await requestOpenAiCompletion(config, fallbackBuilt.body, controller.signal);
        }
      }
    } else {
      result = await executeGeminiWithFallback({
        model: config.activeModel,
        signal: controller.signal,
        requestFn: (targetModel) =>
          requestGeminiCompletion(config, built.body, controller.signal, targetModel),
      });
      effectiveModel = result.usedModel || config.activeModel;
      fallbackFrom = result.fallbackFrom || null;
    }

    if (!result.ok) {
      return { ok: false, code: result.code, error: result.error };
    }

    const { cleanText, highlights } = extractHighlightMarkers(result.text);
    const whisperText = extractWhisperSummary(cleanText);
    const targetTabId =
      typeof sender?.tab?.id === 'number'
        ? sender.tab.id
        : typeof message.tabId === 'number'
          ? message.tabId
          : null;

    if (targetTabId !== null && whisperText) {
      await setLastWhisper(targetTabId, whisperText);
    }

    if ((config.enableWhisper || message.forceWhisper) && whisperText) {
      void speakWhisper(whisperText, config, targetTabId);
    }

    return {
      ok: true,
      text: cleanText,
      highlights,
      whisperText,
      provider: config.provider,
      model: effectiveModel,
      fallbackFrom,
      retried: Boolean(result.retried),
      finishReason: result.finishReason,
      usage: result.usage,
      analyzedChars,
      truncated,
      usedVision,
    };
  } catch (err) {
    const providerLabel = config.providerLabel || 'AI Provider';
    if (err && err.name === 'AbortError') {
      return {
        ok: false,
        code: 'TIMEOUT',
        error: `Permintaan ke ${providerLabel} timeout (${Math.round(timeoutMs / 1000)} detik).`,
      };
    }
    return {
      ok: false,
      code: 'NETWORK_ERROR',
      error: `Gagal menghubungi ${providerLabel}: ${err?.message || String(err)}`,
    };
  } finally {
    clearTimeout(timer);
  }
}

async function handleTestApiKey(message) {
  const [settings, credentials] = await Promise.all([getSettings(), getAiCredentials()]);
  const provider = normalizeProvider(message.provider || settings.ai?.provider);
  const preset = getProviderPreset(provider);
  const isGemini = preset.kind === 'gemini';

  const storedKey =
    credentials.providerKeys?.[provider] ||
    (provider === 'gemini' ? credentials.apiKey : provider === 'openai' ? credentials.openaiApiKey : null);
  const candidateKey = normalizeApiKey(message.apiKey) || storedKey;

  if (!candidateKey) {
    return {
      ok: false,
      code: 'API_KEY_UNSET',
      error: `Masukkan API Key ${preset.label} terlebih dahulu.`,
    };
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), AI_LIMITS.testTimeoutMs);

  try {
    if (!isGemini) {
      const baseUrl = preset.lockedBaseUrl
        ? preset.defaultBaseUrl
        : normalizeOpenAiBaseUrl(message.openaiBaseUrl || settings.ai?.openaiBaseUrl);
      const targetModel = normalizeOpenAiModelId(
        message.model || settings.ai?.providerModels?.[provider] || preset.defaultModel
      );
      const response = await fetch(buildOpenAiModelsUrl(baseUrl), {
        method: 'GET',
        headers: {
          Authorization: `Bearer ${candidateKey}`,
        },
        signal: controller.signal,
      });

      const data = await response.json().catch(() => null);
      if (!response.ok) {
        return {
          ok: false,
          provider,
          status: response.status,
          error: formatProviderHttpError(provider, response.status, data),
        };
      }

      const availableModels = extractAvailableOpenAiModels(data);
      const modelFound = availableModels.some(
        (item) => item.id.toLowerCase() === targetModel.toLowerCase()
      );

      return {
        ok: true,
        provider,
        model: targetModel,
        modelFound,
        totalModels: availableModels.length,
        availableModels,
      };
    }

    const targetModel = normalizeModelId(message.model || settings.ai?.model);
    const response = await fetch(buildListModelsUrl(), {
      method: 'GET',
      headers: {
        'x-goog-api-key': candidateKey,
      },
      signal: controller.signal,
    });

    const data = await response.json().catch(() => null);
    if (!response.ok) {
      return {
        ok: false,
        provider,
        status: response.status,
        error: formatProviderHttpError('gemini', response.status, data),
      };
    }

    const models = Array.isArray(data?.models) ? data.models : [];
    const availableModels = extractAvailableGeminiModels(data);
    const modelFound = models.some(
      (item) =>
        item &&
        (item.name === `models/${targetModel}` || item.name === targetModel)
    );

    return {
      ok: true,
      provider,
      model: targetModel,
      modelFound,
      totalModels: models.length,
      availableModels,
    };
  } catch (err) {
    if (err && err.name === 'AbortError') {
      return {
        ok: false,
        error: `Koneksi uji ke ${preset.label} timeout.`,
      };
    }
    return {
      ok: false,
      error: `Gagal menguji API Key: ${err?.message || String(err)}`,
    };
  } finally {
    clearTimeout(timer);
  }
}

/**
 * Runs silent analysis + earphone whisper + optional thin highlight on a whitelisted tab
 * without popping up the AI window.
 */
async function runSilentWhisperOnTab(tabId) {
  if (typeof tabId !== 'number' || tabId < 0) {
    return { ok: false, error: 'Tab tidak valid.' };
  }

  let tab;
  try {
    tab = await chrome.tabs.get(tabId);
  } catch {
    return { ok: false, error: 'Tab tidak ditemukan.' };
  }

  const [settings, credentials] = await Promise.all([getSettings(), getAiCredentials()]);
  const host = extractRawHostname(tab?.url);
  if (!host || !findMatchingRule(host, settings.whitelist) || !settings.features.aiAssistant) {
    return { ok: false, code: 'NOT_WHITELISTED' };
  }

  const config = resolveAiConfig(settings, credentials);
  if (config.apiKeyStatus !== 'set' || !config.apiKey) {
    return { ok: false, code: 'API_KEY_UNSET' };
  }

  try {
    await ensureWidgetMounted(tabId);
  } catch (err) {
    await setTabBlockedBadge(tabId);
    return { ok: false, code: 'INJECTION_BLOCKED', error: String(err) };
  }

  let captureId = null;
  if (config.useVision && typeof tab.windowId === 'number') {
    try {
      const dataUrl = await chrome.tabs.captureVisibleTab(tab.windowId, {
        format: 'jpeg',
        quality: 78,
      });
      const image = parseDataUrlImage(dataUrl);
      if (image) {
        captureId = storeCapture(image);
      }
    } catch {
      // Fallback to text-only
    }
  }

  let context = { title: tab.title || '', url: tab.url || '', text: '', selection: '' };
  try {
    const extracted = await chrome.tabs.sendMessage(tabId, { type: 'WIDGET_EXTRACT_CONTEXT' });
    if (extracted && typeof extracted === 'object') {
      context = {
        title: extracted.title || tab.title || '',
        url: extracted.url || tab.url || '',
        text: extracted.text || '',
        selection: extracted.selection || '',
      };
    }
  } catch {
    // Proceed with fallback title/url/screenshot
  }

  const res = await handleAnalyzePage(
    {
      ...context,
      mode: 'smart',
      captureId,
      forceWhisper: true,
      tabId,
    },
    { tab }
  );

  if (res?.ok && config.enableHighlight && Array.isArray(res.highlights) && res.highlights.length > 0) {
    try {
      await chrome.tabs.sendMessage(tabId, {
        type: 'WIDGET_APPLY_HIGHLIGHTS',
        highlights: res.highlights,
        style: config.highlightStyle,
        color: config.highlightColor,
      });
    } catch {
      // Ignore highlight dispatch errors
    }
  }

  return res;
}

function registerContextMenu() {
  if (!chrome.contextMenus || typeof chrome.contextMenus.create !== 'function') {
    return;
  }
  try {
    chrome.contextMenus.removeAll(() => {
      try {
        chrome.contextMenus.create({
          id: CONTEXT_MENU_ID,
          title: 'Analisis dengan StayVisible AI',
          contexts: ['selection', 'page'],
        });
      } catch {
        // Ignore duplicate context menu creation errors
      }
    });
  } catch {
    // Ignore contextMenus errors
  }
}

/**
 * Injects enabled blocker scripts into cross-origin iframes whose parent tab is whitelisted.
 */
chrome.webNavigation.onCommitted.addListener(async (details) => {
  if (details.frameId <= 0) {
    return;
  }
  if (!details.url || (!details.url.startsWith('http://') && !details.url.startsWith('https://'))) {
    return;
  }

  const settings = await getSettings();
  if (!settings.features.iframes) {
    return;
  }

  const files = getEnabledScriptFiles(settings.features);
  if (files.length === 0) {
    return;
  }

  let tab;
  try {
    tab = await chrome.tabs.get(details.tabId);
  } catch {
    return;
  }

  const topHost = extractRawHostname(tab?.url);
  if (!topHost || !findMatchingRule(topHost, settings.whitelist)) {
    return;
  }

  const frameHost = extractRawHostname(details.url);
  if (frameHost && findMatchingRule(frameHost, settings.whitelist)) {
    // Already covered by registered content scripts
    return;
  }

  try {
    await chrome.scripting.executeScript({
      target: { tabId: details.tabId, frameIds: [details.frameId] },
      world: 'MAIN',
      injectImmediately: true,
      files,
    });
  } catch {
    // Frame may have navigated away or belong to a restricted origin
  }
});

if (chrome.contextMenus?.onClicked) {
  chrome.contextMenus.onClicked.addListener(async (info, tab) => {
    if (info.menuItemId !== CONTEXT_MENU_ID || typeof tab?.id !== 'number') {
      return;
    }
    await toggleWidgetOnTab(tab.id, true, {
      selectionText: typeof info.selectionText === 'string' ? info.selectionText : '',
    });
  });
}

chrome.commands.onCommand.addListener(async (command) => {
  try {
    const [activeTab] = await chrome.tabs.query({ active: true, currentWindow: true });
    if (!activeTab || typeof activeTab.id !== 'number') {
      return;
    }

    if (command === WIDGET_COMMAND_NAME) {
      await toggleWidgetOnTab(activeTab.id);
    } else if (command === WHISPER_COMMAND_NAME) {
      await runSilentWhisperOnTab(activeTab.id);
    } else if (command === CLEAR_HIGHLIGHTS_COMMAND_NAME) {
      await chrome.tabs
        .sendMessage(activeTab.id, { type: 'WIDGET_CLEAR_HIGHLIGHTS' })
        .catch(() => {});
    }
  } catch {
    // Ignore restricted/missing active tab
  }
});

chrome.tabs.onActivated.addListener(async (activeInfo) => {
  try {
    const tab = await chrome.tabs.get(activeInfo.tabId);
    const settings = await getSettings();
    await updateTabBadge(activeInfo.tabId, tab?.url, settings);
  } catch {
    // Ignore closed tabs
  }
});

chrome.tabs.onUpdated.addListener(async (tabId, changeInfo, tab) => {
  if (!changeInfo.url && changeInfo.status !== 'loading') {
    return;
  }
  const settings = await getSettings();
  await updateTabBadge(tabId, changeInfo.url || tab?.url, settings);
});

chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  if (!message || typeof message !== 'object') {
    return false;
  }

  if (message.type === 'SYNC_NOW') {
    enqueueSync()
      .then(() => sendResponse({ ok: true }))
      .catch((err) => sendResponse({ ok: false, error: String(err) }));
    return true;
  }

  if (message.type === 'INJECT_TAB') {
    (async () => {
      const tabId = message.tabId;
      if (typeof tabId !== 'number' || tabId < 0) {
        sendResponse({ ok: false, error: 'Invalid tabId' });
        return;
      }
      const settings = await getSettings();
      const files = getEnabledScriptFiles(settings.features);
      let injectedAny = false;

      try {
        if (files.length > 0) {
          await chrome.scripting.executeScript({
            target: { tabId, allFrames: Boolean(settings.features.iframes) },
            world: 'MAIN',
            injectImmediately: true,
            files,
          });
          injectedAny = true;
        }
        if (settings.features.aiAssistant) {
          await injectWidgetIntoTab(tabId);
          injectedAny = true;
        }
        const tab = await chrome.tabs.get(tabId).catch(() => null);
        if (tab?.url) {
          await updateTabBadge(tabId, tab.url, settings);
        }
        sendResponse({ ok: true, injected: injectedAny });
      } catch (err) {
        await setTabBlockedBadge(tabId);
        sendResponse({
          ok: false,
          code: 'INJECTION_BLOCKED',
          error: String(err),
        });
      }
    })();
    return true;
  }

  if (message.type === 'GET_TAB_DIAGNOSTICS') {
    getTabDiagnostics(message.tabId)
      .then((res) => sendResponse(res))
      .catch((err) => sendResponse({ ok: false, error: String(err) }));
    return true;
  }

  if (message.type === 'AI_GET_STATUS') {
    Promise.all([getSettings(), getAiCredentials(), getWidgetShortcuts()])
      .then(([settings, credentials, shortcuts]) => {
        sendResponse(buildPublicAiStatus(settings, credentials, shortcuts));
      })
      .catch((err) => sendResponse({ ok: false, error: String(err) }));
    return true;
  }

  if (message.type === 'AI_SET_MODEL') {
    (async () => {
      const settings = await getSettings();
      const provider = normalizeProvider(message.provider || settings.ai?.provider);
      const isGemini = isGeminiProvider(provider);
      const nextModel = isGemini
        ? normalizeModelId(message.model)
        : normalizeOpenAiModelId(message.model);

      const nextProviderModels = {
        ...(settings.ai?.providerModels || {}),
        [provider]: nextModel,
      };
      const aiPatch = {
        providerModels: nextProviderModels,
        ...(isGemini ? { model: nextModel } : { openaiModel: nextModel }),
      };
      const updatedSettings = await saveSettings({ ai: aiPatch });
      const [credentials, shortcuts] = await Promise.all([
        getAiCredentials(),
        getWidgetShortcuts(),
      ]);
      sendResponse(buildPublicAiStatus(updatedSettings, credentials, shortcuts));
    })().catch((err) => sendResponse({ ok: false, error: String(err) }));
    return true;
  }

  if (message.type === 'AI_CAPTURE_VISIBLE_TAB') {
    handleCaptureVisibleTab(sender)
      .then((res) => sendResponse(res))
      .catch((err) => sendResponse({ ok: false, error: String(err) }));
    return true;
  }

  if (message.type === 'AI_ANALYZE_PAGE') {
    handleAnalyzePage(message, sender)
      .then((res) => sendResponse(res))
      .catch((err) => sendResponse({ ok: false, error: String(err) }));
    return true;
  }

  if (message.type === 'AI_TEST_KEY' || message.type === 'AI_LIST_MODELS') {
    handleTestApiKey(message)
      .then((res) => sendResponse(res))
      .catch((err) => sendResponse({ ok: false, error: String(err) }));
    return true;
  }

  if (message.type === 'AI_WHISPER_REPLAY') {
    (async () => {
      let tabId = typeof sender?.tab?.id === 'number' ? sender.tab.id : null;
      if (tabId === null) {
        const [activeTab] = await chrome.tabs.query({ active: true, currentWindow: true });
        tabId = typeof activeTab?.id === 'number' ? activeTab.id : null;
      }
      if (tabId === null) {
        sendResponse({ ok: false, error: 'Tab tidak ditemukan.' });
        return;
      }
      const lastText =
        typeof message.text === 'string' && message.text.trim()
          ? message.text.trim()
          : await getLastWhisper(tabId);
      if (!lastText) {
        sendResponse({ ok: false, error: 'Belum ada jawaban untuk diputar ulang.' });
        return;
      }
      const [settings, credentials] = await Promise.all([getSettings(), getAiCredentials()]);
      const config = resolveAiConfig(settings, credentials);
      const res = await speakWhisper(lastText, config, tabId);
      sendResponse(res);
    })().catch((err) => sendResponse({ ok: false, error: String(err) }));
    return true;
  }

  if (message.type === 'AI_WHISPER_STOP') {
    (async () => {
      let tabId = typeof sender?.tab?.id === 'number' ? sender.tab.id : null;
      if (tabId === null) {
        const [activeTab] = await chrome.tabs.query({ active: true, currentWindow: true });
        tabId = typeof activeTab?.id === 'number' ? activeTab.id : null;
      }
      await stopWhisper(tabId);
      sendResponse({ ok: true });
    })().catch((err) => sendResponse({ ok: false, error: String(err) }));
    return true;
  }

  if (message.type === 'AI_WHISPER_TEST') {
    (async () => {
      const [settings, credentials, tabs] = await Promise.all([
        getSettings(),
        getAiCredentials(),
        chrome.tabs.query({ active: true, currentWindow: true }),
      ]);
      const baseConfig = resolveAiConfig(settings, credentials);
      const draft = message.whisper && typeof message.whisper === 'object' ? message.whisper : {};
      const testConfig = {
        ...baseConfig,
        whisperVolume: draft.whisperVolume ?? baseConfig.whisperVolume,
        whisperRate: draft.whisperRate ?? baseConfig.whisperRate,
        whisperPitch: draft.whisperPitch ?? baseConfig.whisperPitch,
        whisperVoice:
          typeof draft.whisperVoice === 'string' ? draft.whisperVoice : baseConfig.whisperVoice,
        language: draft.language || baseConfig.language,
      };
      const sampleText =
        typeof message.text === 'string' && message.text.trim()
          ? message.text.trim()
          : testConfig.language === 'en'
            ? 'Whisper check. Audio is playing softly into your earphone.'
            : 'Tes bisikan. Suara jawaban terdengar pelan di earphone Anda.';
      const tabId = typeof tabs?.[0]?.id === 'number' ? tabs[0].id : null;
      const res = await speakWhisper(sampleText, testConfig, tabId);
      sendResponse(res);
    })().catch((err) => sendResponse({ ok: false, error: String(err) }));
    return true;
  }

  if (message.type === 'AI_GET_VOICES') {
    try {
      if (!chrome.tts || typeof chrome.tts.getVoices !== 'function') {
        sendResponse({ ok: true, voices: [] });
        return false;
      }
      chrome.tts.getVoices((voices) => {
        const list = Array.isArray(voices)
          ? voices
              .filter((v) => v && v.voiceName)
              .map((v) => ({
                voiceName: v.voiceName,
                lang: v.lang || '',
              }))
          : [];
        sendResponse({ ok: true, voices: list });
      });
      return true;
    } catch {
      sendResponse({ ok: true, voices: [] });
      return false;
    }
  }

  if (message.type === 'WIDGET_TOGGLE_TAB') {
    toggleWidgetOnTab(message.tabId, Boolean(message.forceOpen))
      .then((res) => sendResponse(res))
      .catch((err) => sendResponse({ ok: false, error: String(err) }));
    return true;
  }

  if (message.type === 'OPEN_OPTIONS') {
    chrome.runtime
      .openOptionsPage()
      .then(() => sendResponse({ ok: true }))
      .catch((err) => sendResponse({ ok: false, error: String(err) }));
    return true;
  }

  return false;
});

chrome.runtime.onInstalled.addListener(() => {
  registerContextMenu();
  enqueueSync();
});

chrome.runtime.onStartup.addListener(() => {
  enqueueSync();
});

chrome.storage.onChanged.addListener((changes, areaName) => {
  if (areaName !== 'local') {
    return;
  }
  if (Object.prototype.hasOwnProperty.call(changes, STORAGE_KEY)) {
    enqueueSync();
  } else if (Object.prototype.hasOwnProperty.call(changes, AI_CREDENTIALS_STORAGE_KEY)) {
    syncQueue = syncQueue
      .catch(() => {})
      .then(async () => {
        const settings = await getSettings();
        await syncOpenTabsState(settings);
      });
  }
});
