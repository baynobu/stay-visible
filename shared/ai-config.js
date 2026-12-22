// Credentials are isolated in chrome.storage.local and excluded from JSON settings backups.
export const AI_CREDENTIALS_STORAGE_KEY = 'stayvisible_ai_credentials';

// Verified default official Google AI Studio / Gemini REST API v1beta base endpoint.
export const GEMINI_API_BASE_URL = 'https://generativelanguage.googleapis.com/v1beta';

// Default Gemini model when user has not explicitly selected another model.
export const DEFAULT_GEMINI_MODEL = 'gemini-3.5-flash-lite';
export const GEMINI_FALLBACK_MODEL = DEFAULT_GEMINI_MODEL;

export const RECOMMENDED_MODELS = Object.freeze([
  'gemini-3.5-flash-lite',
  'gemini-3.8-flash',
  'gemini-3.6-flash',
  'gemini-3.1-pro-preview',
]);

// Automatic migration map for deprecated Gemini 2.5 model IDs.
export const DEPRECATED_MODEL_MIGRATIONS = Object.freeze({
  'gemini-2.5-flash': 'gemini-3.5-flash-lite',
  'gemini-2.5-flash-lite': 'gemini-3.5-flash-lite',
  'gemini-2.5-pro': 'gemini-3.8-flash',
});

// Default OpenAI-compatible REST endpoint and model.
export const DEFAULT_OPENAI_BASE_URL = 'https://api.openai.com/v1';
export const DEFAULT_OPENAI_MODEL = 'gpt-4o-mini';

// Dedicated provider presets with automatic base URLs and recommended models.
export const PROVIDER_PRESETS = Object.freeze({
  gemini: Object.freeze({
    id: 'gemini',
    label: 'Google Gemini',
    shortLabel: 'Gemini',
    kind: 'gemini',
    defaultBaseUrl: GEMINI_API_BASE_URL,
    defaultModel: DEFAULT_GEMINI_MODEL,
    recommendedModels: Object.freeze([...RECOMMENDED_MODELS]),
    keyPlaceholder: 'AIza... (Google AI Studio API Key)',
    lockedBaseUrl: true,
  }),
  openai: Object.freeze({
    id: 'openai',
    label: 'OpenAI Official',
    shortLabel: 'OpenAI',
    kind: 'openai',
    defaultBaseUrl: 'https://api.openai.com/v1',
    defaultModel: 'gpt-4o-mini',
    recommendedModels: Object.freeze(['gpt-4o-mini', 'gpt-4o', 'o4-mini', 'gpt-4.1-mini']),
    keyPlaceholder: 'sk-... (OpenAI API Key)',
    lockedBaseUrl: true,
  }),
  groq: Object.freeze({
    id: 'groq',
    label: 'Groq (Ultra-Fast)',
    shortLabel: 'Groq',
    kind: 'openai',
    defaultBaseUrl: 'https://api.groq.com/openai/v1',
    defaultModel: 'llama-3.3-70b-versatile',
    recommendedModels: Object.freeze([
      'llama-3.3-70b-versatile',
      'meta-llama/llama-4-scout-17b-16e-instruct',
      'llama-3.1-8b-instant',
      'qwen/qwen3-32b',
    ]),
    keyPlaceholder: 'gsk_... (Groq API Key)',
    lockedBaseUrl: true,
  }),
  openrouter: Object.freeze({
    id: 'openrouter',
    label: 'OpenRouter',
    shortLabel: 'OpenRouter',
    kind: 'openai',
    defaultBaseUrl: 'https://openrouter.ai/api/v1',
    defaultModel: 'google/gemini-2.5-flash',
    recommendedModels: Object.freeze([
      'google/gemini-2.5-flash',
      'openai/gpt-4o-mini',
      'meta-llama/llama-3.3-70b-instruct:free',
      'deepseek/deepseek-chat-v3-0324:free',
    ]),
    keyPlaceholder: 'sk-or-v1-... (OpenRouter API Key)',
    lockedBaseUrl: true,
  }),
  deepseek: Object.freeze({
    id: 'deepseek',
    label: 'DeepSeek',
    shortLabel: 'DeepSeek',
    kind: 'openai',
    defaultBaseUrl: 'https://api.deepseek.com/v1',
    defaultModel: 'deepseek-chat',
    recommendedModels: Object.freeze(['deepseek-chat', 'deepseek-reasoner']),
    keyPlaceholder: 'sk-... (DeepSeek API Key)',
    lockedBaseUrl: true,
  }),
  mistral: Object.freeze({
    id: 'mistral',
    label: 'Mistral AI',
    shortLabel: 'Mistral',
    kind: 'openai',
    defaultBaseUrl: 'https://api.mistral.ai/v1',
    defaultModel: 'mistral-small-latest',
    recommendedModels: Object.freeze([
      'mistral-small-latest',
      'pixtral-12b-2409',
      'mistral-large-latest',
    ]),
    keyPlaceholder: 'Mistral API Key...',
    lockedBaseUrl: true,
  }),
  cerebras: Object.freeze({
    id: 'cerebras',
    label: 'Cerebras (Ultra-Fast)',
    shortLabel: 'Cerebras',
    kind: 'openai',
    defaultBaseUrl: 'https://api.cerebras.ai/v1',
    defaultModel: 'llama-3.3-70b',
    recommendedModels: Object.freeze(['llama-3.3-70b', 'llama3.1-8b', 'qwen-3-32b']),
    keyPlaceholder: 'csk-... (Cerebras API Key)',
    lockedBaseUrl: true,
  }),
  custom: Object.freeze({
    id: 'custom',
    label: 'Custom OpenAI-Compatible',
    shortLabel: 'Custom',
    kind: 'openai',
    defaultBaseUrl: DEFAULT_OPENAI_BASE_URL,
    defaultModel: DEFAULT_OPENAI_MODEL,
    recommendedModels: Object.freeze([DEFAULT_OPENAI_MODEL]),
    keyPlaceholder: 'Bearer API Key...',
    lockedBaseUrl: false,
  }),
});

// Must match the keys in manifest.json "commands".
export const WIDGET_COMMAND_NAME = 'toggle-ai-widget';
export const WHISPER_COMMAND_NAME = 'whisper-analyze';
export const CLEAR_HIGHLIGHTS_COMMAND_NAME = 'clear-highlights';

export const VALID_PROVIDERS = Object.freeze(Object.keys(PROVIDER_PRESETS));
export const VALID_REQUEST_TIMEOUT_SECONDS = Object.freeze([15, 30, 45, 60]);
export const VALID_AUTO_HIDE_SECONDS = Object.freeze([0, 5, 10, 20, 30]);
export const VALID_HIGHLIGHT_STYLES = Object.freeze(['ultra-thin', 'thin', 'soft']);
export const VALID_HIGHLIGHT_COLORS = Object.freeze(['violet', 'indigo', 'amber', 'emerald']);

const PROVIDER_SET = new Set(VALID_PROVIDERS);
const TIMEOUT_SECONDS_SET = new Set(VALID_REQUEST_TIMEOUT_SECONDS);
const AUTO_HIDE_SET = new Set(VALID_AUTO_HIDE_SECONDS);
const HIGHLIGHT_STYLE_SET = new Set(VALID_HIGHLIGHT_STYLES);
const HIGHLIGHT_COLOR_SET = new Set(VALID_HIGHLIGHT_COLORS);

// Default runtime limits for page extraction and LLM REST calls.
export const AI_LIMITS = Object.freeze({
  requestTimeoutMs: 45000,
  testTimeoutMs: 15000,
  maxPageChars: 24000,
  maxSelectionChars: 4000,
  maxCustomPromptChars: 1000,
  maxOutputTokens: 1536,
  maxImageBase64Chars: 4000000,
});

export const DEFAULT_AI_SETTINGS = Object.freeze({
  provider: 'gemini',
  model: DEFAULT_GEMINI_MODEL,
  openaiBaseUrl: DEFAULT_OPENAI_BASE_URL,
  openaiModel: DEFAULT_OPENAI_MODEL,
  providerModels: Object.freeze({}),
  requestTimeoutSeconds: 45,
  autoAnalyze: true,
  startMinimized: false,
  useVision: true,
  language: 'id',
  enableWhisper: false,
  whisperVolume: 0.25,
  whisperRate: 0.95,
  whisperPitch: 0.85,
  whisperVoice: '',
  enableHighlight: false,
  highlightStyle: 'ultra-thin',
  highlightColor: 'violet',
  widgetOpacity: 0.96,
  widgetCompact: false,
  autoHideSeconds: 0,
  autoHideOnAnswerClick: true,
});

function clampNumber(value, min, max, fallback) {
  if (value === null || value === undefined || value === '') {
    return fallback;
  }
  const num = Number(value);
  if (!Number.isFinite(num)) {
    return fallback;
  }
  return Math.min(max, Math.max(min, num));
}

function pickEnum(value, allowedSet, fallback) {
  return allowedSet.has(value) ? value : fallback;
}

/**
 * Normalizes a raw API key string. Returns null when unset or blank.
 */
export function normalizeApiKey(raw) {
  if (typeof raw !== 'string') {
    return null;
  }
  const trimmed = raw.trim();
  return trimmed.length > 0 ? trimmed : null;
}

/**
 * Normalizes provider identifier to one of VALID_PROVIDERS.
 */
export function normalizeProvider(raw) {
  return typeof raw === 'string' && PROVIDER_SET.has(raw.trim().toLowerCase())
    ? raw.trim().toLowerCase()
    : DEFAULT_AI_SETTINGS.provider;
}

/**
 * Returns the preset configuration for a provider ID.
 */
export function getProviderPreset(provider) {
  return PROVIDER_PRESETS[normalizeProvider(provider)] || PROVIDER_PRESETS.gemini;
}

/**
 * Returns true if the provider uses Google Gemini REST format instead of OpenAI-compatible format.
 */
export function isGeminiProvider(provider) {
  return getProviderPreset(provider).kind === 'gemini';
}

/**
 * Returns a redacted preview of an API key for UI display, or null when unset.
 */
export function maskApiKey(raw) {
  const key = normalizeApiKey(raw);
  if (!key) {
    return null;
  }
  if (key.length < 10) {
    return '****';
  }
  return `${key.slice(0, 4)}...${key.slice(-4)}`;
}

/**
 * Normalizes and validates a Gemini model identifier, falling back to DEFAULT_GEMINI_MODEL.
 */
export function normalizeModelId(raw) {
  if (typeof raw !== 'string') {
    return DEFAULT_GEMINI_MODEL;
  }
  const stripped = raw.trim().replace(/^models\//i, '');
  if (!/^[a-z0-9][a-z0-9._-]{1,63}$/i.test(stripped)) {
    return DEFAULT_GEMINI_MODEL;
  }
  const migrated = DEPRECATED_MODEL_MIGRATIONS[stripped.toLowerCase()];
  return migrated || stripped;
}

/**
 * Normalizes an OpenAI-compatible base URL (HTTP/HTTPS only, no trailing slash).
 */
export function normalizeOpenAiBaseUrl(raw) {
  if (typeof raw !== 'string') {
    return DEFAULT_OPENAI_BASE_URL;
  }
  const trimmed = raw.trim().replace(/\/+$/, '');
  if (!trimmed) {
    return DEFAULT_OPENAI_BASE_URL;
  }
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
      return DEFAULT_OPENAI_BASE_URL;
    }
    return parsed.href.replace(/\/+$/, '');
  } catch {
    return DEFAULT_OPENAI_BASE_URL;
  }
}

/**
 * Normalizes an OpenAI-compatible model ID (<= 128 chars, no whitespace).
 */
export function normalizeOpenAiModelId(raw) {
  if (typeof raw !== 'string') {
    return DEFAULT_OPENAI_MODEL;
  }
  const trimmed = raw.trim();
  if (!trimmed || trimmed.length > 128 || /\s/.test(trimmed)) {
    return DEFAULT_OPENAI_MODEL;
  }
  return trimmed;
}

/**
 * Extracts deduplicated generateContent-capable Gemini model IDs from a models.list response.
 */
export function extractAvailableGeminiModels(data) {
  const models = Array.isArray(data?.models) ? data.models : [];
  const seen = new Set();
  const result = [];

  for (const item of models) {
    if (!item || typeof item.name !== 'string') {
      continue;
    }
    const id = item.name.trim().replace(/^models\//i, '');
    if (!/^gemini-[a-z0-9._-]+$/i.test(id)) {
      continue;
    }
    if (
      Array.isArray(item.supportedGenerationMethods) &&
      !item.supportedGenerationMethods.includes('generateContent')
    ) {
      continue;
    }
    const key = id.toLowerCase();
    if (seen.has(key)) {
      continue;
    }
    seen.add(key);
    result.push({
      id,
      displayName:
        typeof item.displayName === 'string' && item.displayName.trim()
          ? item.displayName.trim()
          : id,
    });
  }

  return result;
}

/**
 * Extracts deduplicated model IDs from an OpenAI-compatible GET /models response.
 */
export function extractAvailableOpenAiModels(data) {
  const models = Array.isArray(data?.data) ? data.data : [];
  const seen = new Set();
  const result = [];

  for (const item of models) {
    if (!item || typeof item.id !== 'string') {
      continue;
    }
    const id = item.id.trim();
    if (!id || id.length > 128 || /\s/.test(id)) {
      continue;
    }
    const key = id.toLowerCase();
    if (seen.has(key)) {
      continue;
    }
    seen.add(key);
    result.push({
      id,
      displayName:
        typeof item.name === 'string' && item.name.trim() ? item.name.trim() : id,
    });
  }

  return result;
}

function sanitizeProviderModels(rawMap) {
  const out = {};
  if (!rawMap || typeof rawMap !== 'object') {
    return out;
  }
  for (const key of VALID_PROVIDERS) {
    const val = rawMap[key];
    if (typeof val !== 'string' || !val.trim()) {
      continue;
    }
    out[key] = isGeminiProvider(key) ? normalizeModelId(val) : normalizeOpenAiModelId(val);
  }
  return out;
}

/**
 * Merges and validates non-secret AI settings against defaults.
 */
export function sanitizeAiSettings(raw) {
  const input = raw && typeof raw === 'object' ? raw : {};
  const language = input.language === 'en' ? 'en' : DEFAULT_AI_SETTINGS.language;
  const autoHideCandidate = Number(input.autoHideSeconds);
  const timeoutCandidate = Number(input.requestTimeoutSeconds);

  return {
    provider: normalizeProvider(input.provider),
    model: normalizeModelId(input.model),
    openaiBaseUrl: normalizeOpenAiBaseUrl(input.openaiBaseUrl),
    openaiModel: normalizeOpenAiModelId(input.openaiModel),
    providerModels: sanitizeProviderModels(input.providerModels),
    requestTimeoutSeconds: TIMEOUT_SECONDS_SET.has(timeoutCandidate)
      ? timeoutCandidate
      : DEFAULT_AI_SETTINGS.requestTimeoutSeconds,
    autoAnalyze:
      typeof input.autoAnalyze === 'boolean'
        ? input.autoAnalyze
        : DEFAULT_AI_SETTINGS.autoAnalyze,
    startMinimized:
      typeof input.startMinimized === 'boolean'
        ? input.startMinimized
        : DEFAULT_AI_SETTINGS.startMinimized,
    useVision:
      typeof input.useVision === 'boolean'
        ? input.useVision
        : DEFAULT_AI_SETTINGS.useVision,
    language,
    enableWhisper:
      typeof input.enableWhisper === 'boolean'
        ? input.enableWhisper
        : DEFAULT_AI_SETTINGS.enableWhisper,
    whisperVolume: clampNumber(input.whisperVolume, 0.05, 1.0, DEFAULT_AI_SETTINGS.whisperVolume),
    whisperRate: clampNumber(input.whisperRate, 0.7, 1.5, DEFAULT_AI_SETTINGS.whisperRate),
    whisperPitch: clampNumber(input.whisperPitch, 0.5, 1.3, DEFAULT_AI_SETTINGS.whisperPitch),
    whisperVoice:
      typeof input.whisperVoice === 'string'
        ? input.whisperVoice.trim().slice(0, 120)
        : DEFAULT_AI_SETTINGS.whisperVoice,
    enableHighlight:
      typeof input.enableHighlight === 'boolean'
        ? input.enableHighlight
        : DEFAULT_AI_SETTINGS.enableHighlight,
    highlightStyle: pickEnum(
      input.highlightStyle,
      HIGHLIGHT_STYLE_SET,
      DEFAULT_AI_SETTINGS.highlightStyle
    ),
    highlightColor: pickEnum(
      input.highlightColor,
      HIGHLIGHT_COLOR_SET,
      DEFAULT_AI_SETTINGS.highlightColor
    ),
    widgetOpacity: clampNumber(input.widgetOpacity, 0.35, 1.0, DEFAULT_AI_SETTINGS.widgetOpacity),
    widgetCompact:
      typeof input.widgetCompact === 'boolean'
        ? input.widgetCompact
        : DEFAULT_AI_SETTINGS.widgetCompact,
    autoHideSeconds: AUTO_HIDE_SET.has(autoHideCandidate)
      ? autoHideCandidate
      : DEFAULT_AI_SETTINGS.autoHideSeconds,
    autoHideOnAnswerClick:
      typeof input.autoHideOnAnswerClick === 'boolean'
        ? input.autoHideOnAnswerClick
        : DEFAULT_AI_SETTINGS.autoHideOnAnswerClick,
  };
}

/**
 * Builds the Gemini v1beta generateContent endpoint URL for a model.
 */
export function buildGenerateContentUrl(model) {
  const normalized = normalizeModelId(model);
  return `${GEMINI_API_BASE_URL}/models/${encodeURIComponent(normalized)}:generateContent`;
}

/**
 * Builds the Gemini v1beta models.list endpoint URL.
 */
export function buildListModelsUrl() {
  return `${GEMINI_API_BASE_URL}/models`;
}

/**
 * Builds an OpenAI-compatible /chat/completions endpoint URL.
 */
export function buildOpenAiChatUrl(baseUrl) {
  return `${normalizeOpenAiBaseUrl(baseUrl)}/chat/completions`;
}

/**
 * Builds an OpenAI-compatible /models endpoint URL.
 */
export function buildOpenAiModelsUrl(baseUrl) {
  return `${normalizeOpenAiBaseUrl(baseUrl)}/models`;
}

/**
 * Resolves effective AI runtime config and distinguishes unset state from configured defaults/storage.
 */
export function resolveAiConfig(settings, rawCredentials) {
  const rawAi = settings && typeof settings === 'object' && settings.ai ? settings.ai : {};
  const sanitized = sanitizeAiSettings(rawAi);
  const preset = getProviderPreset(sanitized.provider);
  const geminiApiKey = normalizeApiKey(rawCredentials?.apiKey);
  const openaiApiKey = normalizeApiKey(rawCredentials?.openaiApiKey);
  const providerKeys = { ...(rawCredentials?.providerKeys || {}) };
  if (geminiApiKey && !providerKeys.gemini) {
    providerKeys.gemini = geminiApiKey;
  }
  if (openaiApiKey && !providerKeys.openai) {
    providerKeys.openai = openaiApiKey;
  }

  const isGemini = preset.kind === 'gemini';
  const activeKey = normalizeApiKey(providerKeys[preset.id]);

  let activeModel;
  if (isGemini) {
    activeModel = sanitized.providerModels.gemini || sanitized.model || preset.defaultModel;
  } else if (sanitized.providerModels[preset.id]) {
    activeModel = sanitized.providerModels[preset.id];
  } else if (preset.id === 'openai' || preset.id === 'custom') {
    activeModel = sanitized.openaiModel || preset.defaultModel;
  } else {
    activeModel = preset.defaultModel;
  }

  const endpointBase =
    isGemini
      ? GEMINI_API_BASE_URL
      : preset.lockedBaseUrl
        ? preset.defaultBaseUrl
        : sanitized.openaiBaseUrl;

  return {
    provider: preset.id,
    providerLabel: preset.label,
    providerShortLabel: preset.shortLabel,
    providerKind: preset.kind,
    lockedBaseUrl: preset.lockedBaseUrl,
    recommendedModels: preset.recommendedModels,
    apiKeyStatus: activeKey ? 'set' : 'unset',
    apiKey: activeKey,
    maskedApiKey: maskApiKey(activeKey),
    geminiKeyStatus: geminiApiKey ? 'set' : 'unset',
    maskedGeminiKey: maskApiKey(geminiApiKey),
    openaiKeyStatus: openaiApiKey ? 'set' : 'unset',
    maskedOpenAiKey: maskApiKey(openaiApiKey),
    model: sanitized.model,
    activeModel,
    openaiBaseUrl: endpointBase,
    openaiModel: isGemini ? sanitized.openaiModel : activeModel,
    providerModels: sanitized.providerModels,
    endpointBase,
    requestTimeoutSeconds: sanitized.requestTimeoutSeconds,
    requestTimeoutMs: sanitized.requestTimeoutSeconds * 1000,
    autoAnalyze: sanitized.autoAnalyze,
    startMinimized: sanitized.startMinimized,
    useVision: sanitized.useVision,
    language: sanitized.language,
    enableWhisper: sanitized.enableWhisper,
    whisperVolume: sanitized.whisperVolume,
    whisperRate: sanitized.whisperRate,
    whisperPitch: sanitized.whisperPitch,
    whisperVoice: sanitized.whisperVoice,
    enableHighlight: sanitized.enableHighlight,
    highlightStyle: sanitized.highlightStyle,
    highlightColor: sanitized.highlightColor,
    widgetOpacity: sanitized.widgetOpacity,
    widgetCompact: sanitized.widgetCompact,
    autoHideSeconds: sanitized.autoHideSeconds,
    autoHideOnAnswerClick: sanitized.autoHideOnAnswerClick,
    sources: {
      endpointBase:
        !isGemini && !preset.lockedBaseUrl && typeof rawAi.openaiBaseUrl === 'string' && rawAi.openaiBaseUrl.trim()
          ? 'chrome.storage.local'
          : 'default',
      apiKey: activeKey ? 'chrome.storage.local' : 'unset',
      model:
        sanitized.providerModels[preset.id] ||
        (isGemini
          ? typeof rawAi.model === 'string' && rawAi.model.trim()
          : typeof rawAi.openaiModel === 'string' && rawAi.openaiModel.trim())
          ? 'chrome.storage.local'
          : 'default',
      autoAnalyze:
        typeof rawAi.autoAnalyze === 'boolean' ? 'chrome.storage.local' : 'default',
      startMinimized:
        typeof rawAi.startMinimized === 'boolean' ? 'chrome.storage.local' : 'default',
      useVision:
        typeof rawAi.useVision === 'boolean' ? 'chrome.storage.local' : 'default',
    },
  };
}

/**
 * Parses and validates a base64 data URL image (JPEG/PNG/WebP) within size bounds.
 */
export function parseDataUrlImage(dataUrl) {
  if (typeof dataUrl !== 'string') {
    return null;
  }
  const match = /^data:(image\/(?:jpeg|png|webp));base64,([A-Za-z0-9+/=\s]+)$/i.exec(
    dataUrl.trim()
  );
  if (!match) {
    return null;
  }
  const mimeType = match[1].toLowerCase();
  const data = match[2].replace(/\s+/g, '');
  if (!data || data.length > AI_LIMITS.maxImageBase64Chars) {
    return null;
  }
  return { mimeType, data };
}

function truncateText(value, maxChars) {
  if (typeof value !== 'string') {
    return { value: '', truncated: false, originalLength: 0 };
  }
  const normalized = value.replace(/\r\n/g, '\n').trim();
  if (normalized.length <= maxChars) {
    return { value: normalized, truncated: false, originalLength: normalized.length };
  }
  return {
    value: normalized.slice(0, maxChars),
    truncated: true,
    originalLength: normalized.length,
  };
}

function validateInlineImage(image) {
  if (!image || typeof image !== 'object') {
    return null;
  }
  const mimeType = typeof image.mimeType === 'string' ? image.mimeType.toLowerCase() : '';
  const data = typeof image.data === 'string' ? image.data.replace(/\s+/g, '') : '';
  if (
    (mimeType === 'image/jpeg' || mimeType === 'image/png' || mimeType === 'image/webp') &&
    data.length > 0 &&
    data.length <= AI_LIMITS.maxImageBase64Chars
  ) {
    return { mimeType, data };
  }
  return null;
}

function preparePromptParts({
  title = '',
  url = '',
  text = '',
  selection = '',
  mode = 'smart',
  customPrompt = '',
  language = 'id',
  image = null,
  includeHighlights = false,
} = {}) {
  const normalizedMode =
    mode === 'summary' || mode === 'question' || mode === 'all-questions' || mode === 'smart'
      ? mode
      : 'smart';
  const promptTrimmed = truncateText(customPrompt, AI_LIMITS.maxCustomPromptChars).value;

  if (normalizedMode === 'question' && !promptTrimmed) {
    return {
      ok: false,
      code: 'EMPTY_PROMPT',
      error: 'Pertanyaan tidak boleh kosong.',
    };
  }

  const validImage = validateInlineImage(image);
  const pageText = truncateText(text, AI_LIMITS.maxPageChars);
  const selectionText = truncateText(selection, AI_LIMITS.maxSelectionChars);

  if (!pageText.value && !selectionText.value && !promptTrimmed && !validImage) {
    return {
      ok: false,
      code: 'EMPTY_CONTENT',
      error: 'Tidak ada teks halaman, gambar, atau teks terpilih untuk dianalisis.',
    };
  }

  const langHint =
    language === 'en'
      ? 'Respond in clear English unless the user prompt explicitly asks in another language.'
      : 'Jawab dalam Bahasa Indonesia yang jelas, ringkas, dan akurat (kecuali prompt pengguna secara eksplisit memakai bahasa lain).';

  const highlightRule = includeHighlights
    ? 'Additionally, on the very last line ONLY, append [[HL: exact phrase 1 || exact phrase 2]] containing 1 to 4 short verbatim substrings copied character-for-character from the page text (2-160 chars each) representing the key clue or answer option; omit [[HL: ...]] if no exact match exists in text.'
    : '';

  let systemInstructionParts;
  if (normalizedMode === 'summary') {
    systemInstructionParts = [
      'You are StayVisible AI, a concise webpage reader assistant.',
      'Inspect BOTH the attached screenshot (if present) and extracted webpage text.',
      'Summarize the main content clearly into a short overview followed by key bullet points.',
      'Ignore website navigation, login/paywall banners unless the page contains nothing else.',
      langHint,
    ];
  } else if (normalizedMode === 'question') {
    systemInstructionParts = [
      'You are StayVisible AI, a concise webpage question-answering assistant.',
      'Inspect BOTH the attached screenshot (if present) and extracted text/selection.',
      'Answer the user question directly and accurately on the first line, followed by brief reasoning if needed.',
      'If neither the screenshot nor the text contains sufficient information to answer, state that explicitly rather than guessing.',
      langHint,
    ];
  } else if (normalizedMode === 'all-questions') {
    systemInstructionParts = [
      'You are StayVisible AI, a high-precision batch exam and quiz solver.',
      'Inspect BOTH the extracted webpage text and attached screenshot (if present).',
      'Identify EVERY numbered or distinct question, quiz item, or multiple-choice problem present on the page.',
      'For each question found, output one concise numbered line in order starting with the final answer in bold:',
      '1. **Jawaban: <huruf opsi / nilai tepat>** — <alasan atau langkah singkat 1 kalimat>',
      '2. **Jawaban: <huruf opsi / nilai tepat>** — <alasan atau langkah singkat 1 kalimat>',
      'Format math expressions cleanly in plain Unicode text without raw LaTeX backslashes.',
      'Do not skip questions and do not include introductory filler or website navigation text.',
      langHint,
    ];
  } else {
    systemInstructionParts = [
      'You are StayVisible AI, a direct and concise webpage assistant.',
      'Inspect BOTH the attached page screenshot (if present) and extracted text.',
      'Ignore website navigation, headers, footers, login prompts, and free-tier or upgrade banners.',
      'Whenever ANY question, quiz item, math/logic problem, or multiple-choice options (A/B/C/D/E) are visible on the page or screenshot:',
      'start immediately on line 1 with the exact final answer in bold, e.g. **Jawaban: A** — <nilai/teks opsi yang benar>, with zero introductory filler or website summary,',
      'followed by at most 2 to 4 concise bullet lines showing the key solving steps.',
      'Format math expressions cleanly in plain Unicode text (e.g. 1/q² (p² - 4q), x₁, x₂) without raw LaTeX backslashes.',
      'Only if genuinely no question or problem appears anywhere in the screenshot or text, output a concise 3-bullet summary of the main page content.',
      langHint,
    ];
  }

  if (highlightRule) {
    systemInstructionParts.push(highlightRule);
  }

  const systemInstruction = systemInstructionParts.join(' ');
  const safeTitle = truncateText(title, 300).value || '(tanpa judul)';
  const safeUrl = truncateText(url, 1000).value || '(URL tidak tersedia)';

  const sections = [`Judul Halaman: ${safeTitle}`, `URL: ${safeUrl}`];
  if (selectionText.value) {
    sections.push(`Teks Terpilih (prioritas tinggi):\n${selectionText.value}`);
  }
  if (pageText.value) {
    const truncNote = pageText.truncated
      ? `\n[Catatan: Teks halaman dipotong ke ${AI_LIMITS.maxPageChars} dari ${pageText.originalLength} karakter]`
      : '';
    sections.push(`Konten Halaman:\n${pageText.value}${truncNote}`);
  }
  if (promptTrimmed) {
    sections.push(`Permintaan/Pertanyaan Pengguna:\n${promptTrimmed}`);
  } else if (normalizedMode === 'summary') {
    sections.push('Tugas: Buat ringkasan inti dan poin penting dari halaman ini.');
  } else if (normalizedMode === 'all-questions') {
    sections.push(
      'Tugas: Analisis SELURUH soal/pertanyaan yang ada pada halaman ini dari awal sampai akhir secara berurutan. Tulis jawaban singkat dan tepat untuk setiap nomor.'
    );
  } else {
    sections.push(
      'Tugas: Jika ada soal/pertanyaan pada screenshot atau teks halaman, langsung tulis pilihan/jawaban yang paling benar pada baris pertama lalu penjelasan singkat. Abaikan banner/navigasi situs.'
    );
  }

  return {
    ok: true,
    systemInstruction,
    userText: sections.join('\n\n'),
    validImage,
    analyzedChars: pageText.value.length + selectionText.value.length,
    truncated: pageText.truncated || selectionText.truncated,
  };
}

/**
 * Builds a bounded Gemini generateContent request payload from extracted page context.
 */
export function buildPageAnalysisPayload(options = {}) {
  const prepared = preparePromptParts(options);
  if (!prepared.ok) {
    return prepared;
  }

  const userParts = [{ text: prepared.userText }];
  if (prepared.validImage) {
    userParts.push({
      inline_data: {
        mime_type: prepared.validImage.mimeType,
        data: prepared.validImage.data,
      },
    });
  }

  return {
    ok: true,
    analyzedChars: prepared.analyzedChars,
    truncated: prepared.truncated,
    usedVision: Boolean(prepared.validImage),
    body: {
      system_instruction: {
        parts: [{ text: prepared.systemInstruction }],
      },
      contents: [
        {
          role: 'user',
          parts: userParts,
        },
      ],
      generationConfig: {
        temperature: 0.1,
        maxOutputTokens: AI_LIMITS.maxOutputTokens,
      },
    },
  };
}

/**
 * Builds a bounded OpenAI-compatible /chat/completions request payload.
 */
export function buildOpenAiAnalysisPayload(options = {}) {
  const prepared = preparePromptParts(options);
  if (!prepared.ok) {
    return prepared;
  }

  const model = normalizeOpenAiModelId(options?.model);
  const userContent = prepared.validImage
    ? [
        { type: 'text', text: prepared.userText },
        {
          type: 'image_url',
          image_url: {
            url: `data:${prepared.validImage.mimeType};base64,${prepared.validImage.data}`,
          },
        },
      ]
    : prepared.userText;

  return {
    ok: true,
    analyzedChars: prepared.analyzedChars,
    truncated: prepared.truncated,
    usedVision: Boolean(prepared.validImage),
    body: {
      model,
      messages: [
        { role: 'system', content: prepared.systemInstruction },
        { role: 'user', content: userContent },
      ],
      temperature: 0.1,
      max_tokens: AI_LIMITS.maxOutputTokens,
    },
  };
}

/**
 * Parses a Gemini REST generateContent JSON payload into a normalized result object.
 */
export function parseGeminiResponse(data) {
  if (!data || typeof data !== 'object') {
    return {
      ok: false,
      code: 'INVALID_RESPONSE',
      error: 'Respons dari Gemini API tidak valid.',
    };
  }

  if (data.error && typeof data.error === 'object') {
    return {
      ok: false,
      code: typeof data.error.status === 'string' ? data.error.status : 'API_ERROR',
      error:
        typeof data.error.message === 'string' && data.error.message.trim()
          ? data.error.message.trim()
          : 'Permintaan Gemini API gagal.',
    };
  }

  if (data.promptFeedback?.blockReason) {
    return {
      ok: false,
      code: 'PROMPT_BLOCKED',
      error: `Permintaan diblokir oleh filter keamanan (${data.promptFeedback.blockReason}).`,
    };
  }

  const candidates = Array.isArray(data.candidates) ? data.candidates : [];
  if (candidates.length === 0) {
    return {
      ok: false,
      code: 'NO_CANDIDATES',
      error: 'Model tidak mengembalikan kandidat jawaban.',
    };
  }

  const first = candidates[0];
  const parts = Array.isArray(first?.content?.parts) ? first.content.parts : [];
  const text = parts
    .map((part) => (typeof part?.text === 'string' ? part.text : ''))
    .join('')
    .trim();

  if (!text) {
    const reason = first?.finishReason ? ` (finishReason: ${first.finishReason})` : '';
    return {
      ok: false,
      code: 'EMPTY_TEXT',
      error: `Model tidak mengembalikan teks jawaban${reason}.`,
    };
  }

  return {
    ok: true,
    text,
    finishReason: typeof first?.finishReason === 'string' ? first.finishReason : null,
    usage: data.usageMetadata && typeof data.usageMetadata === 'object' ? data.usageMetadata : null,
  };
}

/**
 * Parses an OpenAI-compatible /chat/completions JSON payload into a normalized result object.
 */
export function parseOpenAiResponse(data) {
  if (!data || typeof data !== 'object') {
    return {
      ok: false,
      code: 'INVALID_RESPONSE',
      error: 'Respons dari API OpenAI-compatible tidak valid.',
    };
  }

  if (data.error && typeof data.error === 'object') {
    return {
      ok: false,
      code: typeof data.error.code === 'string' ? data.error.code : 'API_ERROR',
      error:
        typeof data.error.message === 'string' && data.error.message.trim()
          ? data.error.message.trim()
          : 'Permintaan ke API OpenAI-compatible gagal.',
    };
  }

  const choices = Array.isArray(data.choices) ? data.choices : [];
  if (choices.length === 0) {
    return {
      ok: false,
      code: 'NO_CANDIDATES',
      error: 'Model tidak mengembalikan pilihan jawaban.',
    };
  }

  const first = choices[0];
  const message = first?.message;
  if (typeof message?.refusal === 'string' && message.refusal.trim()) {
    return {
      ok: false,
      code: 'REFUSAL',
      error: `Permintaan ditolak oleh model: ${message.refusal.trim()}`,
    };
  }

  let text = '';
  const content = message?.content;
  if (typeof content === 'string') {
    text = content.trim();
  } else if (Array.isArray(content)) {
    text = content
      .map((part) => (typeof part?.text === 'string' ? part.text : ''))
      .join('')
      .trim();
  }

  if (!text) {
    const reason = first?.finish_reason ? ` (finish_reason: ${first.finish_reason})` : '';
    return {
      ok: false,
      code: 'EMPTY_TEXT',
      error: `Model tidak mengembalikan teks jawaban${reason}.`,
    };
  }

  return {
    ok: true,
    text,
    finishReason: typeof first?.finish_reason === 'string' ? first.finish_reason : null,
    usage: data.usage && typeof data.usage === 'object' ? data.usage : null,
  };
}

/**
 * Extracts and strips trailing `[[HL: phrase1 || phrase2]]` highlight markers from AI output.
 */
export function extractHighlightMarkers(rawText) {
  const input = typeof rawText === 'string' ? rawText : '';
  if (!input.trim()) {
    return { cleanText: '', highlights: [] };
  }

  const seen = new Set();
  const highlights = [];

  const cleanText = input
    .replace(/\[\[HL:\s*([^\]]+?)\s*\]\]/gi, (_full, inner) => {
      const parts = String(inner || '').split('||');
      for (const rawPart of parts) {
        const cleaned = rawPart.replace(/\s+/g, ' ').trim();
        if (cleaned.length < 2 || cleaned.length > 160) {
          continue;
        }
        const key = cleaned.toLowerCase();
        if (seen.has(key)) {
          continue;
        }
        seen.add(key);
        highlights.push(cleaned);
        if (highlights.length >= 6) {
          break;
        }
      }
      return '';
    })
    .replace(/\n{3,}/g, '\n\n')
    .trim();

  return { cleanText, highlights };
}

/**
 * Produces a concise plain-text spoken summary suitable for TTS whispering.
 */
export function extractWhisperSummary(rawText) {
  const { cleanText } = extractHighlightMarkers(rawText);
  if (!cleanText) {
    return '';
  }

  const withoutCode = cleanText.replace(/```[\s\S]*?```/g, ' ');
  const lines = withoutCode
    .replace(/\r\n/g, '\n')
    .split('\n')
    .map((line) =>
      line
        .replace(/^#{1,6}\s+/, '')
        .replace(/^[-*•]\s+/, '')
        .replace(/^\d+[.)]\s+/, '')
        .replace(/\*\*/g, '')
        .replace(/[`*_~]/g, '')
        .replace(/\s+/g, ' ')
        .trim()
    )
    .filter(Boolean);

  if (lines.length === 0) {
    return '';
  }

  let spoken = lines[0];
  if (spoken.length < 90 && lines.length > 1) {
    spoken = `${spoken}. ${lines[1]}`;
  }

  if (spoken.length > 220) {
    const cut = spoken.slice(0, 217).replace(/\s+\S*$/, '').trim();
    spoken = `${cut || spoken.slice(0, 217).trim()}...`;
  }

  return spoken;
}

/**
 * Reads persisted AI credentials from chrome.storage.local.
 */
export async function getAiCredentials() {
  const stored = await chrome.storage.local.get(AI_CREDENTIALS_STORAGE_KEY);
  const raw = stored?.[AI_CREDENTIALS_STORAGE_KEY];
  const apiKey = normalizeApiKey(raw?.apiKey);
  const openaiApiKey = normalizeApiKey(raw?.openaiApiKey);
  const providerKeys = {};
  if (raw?.providerKeys && typeof raw.providerKeys === 'object') {
    for (const key of VALID_PROVIDERS) {
      const normalized = normalizeApiKey(raw.providerKeys[key]);
      if (normalized) {
        providerKeys[key] = normalized;
      }
    }
  }
  if (apiKey && !providerKeys.gemini) {
    providerKeys.gemini = apiKey;
  }
  if (openaiApiKey && !providerKeys.openai) {
    providerKeys.openai = openaiApiKey;
  }
  return {
    apiKey,
    openaiApiKey,
    providerKeys,
    updatedAt: typeof raw?.updatedAt === 'string' ? raw.updatedAt : null,
  };
}

/**
 * Saves or clears the API key for a given provider in chrome.storage.local.
 */
export async function saveAiApiKey(rawKey, provider = 'gemini') {
  const targetProvider = normalizeProvider(provider);
  const normalized = normalizeApiKey(rawKey);
  const current = await getAiCredentials();

  const nextProviderKeys = { ...(current.providerKeys || {}) };
  if (normalized) {
    nextProviderKeys[targetProvider] = normalized;
  } else {
    delete nextProviderKeys[targetProvider];
  }

  const nextGemini = targetProvider === 'gemini' ? normalized : current.apiKey;
  const nextOpenAi = targetProvider === 'openai' ? normalized : current.openaiApiKey;
  const hasAnyKey = Boolean(nextGemini || nextOpenAi || Object.keys(nextProviderKeys).length > 0);

  if (!hasAnyKey) {
    await chrome.storage.local.remove(AI_CREDENTIALS_STORAGE_KEY);
  } else {
    const record = { updatedAt: new Date().toISOString() };
    if (nextGemini) {
      record.apiKey = nextGemini;
    }
    if (nextOpenAi) {
      record.openaiApiKey = nextOpenAi;
    }
    if (Object.keys(nextProviderKeys).length > 0) {
      record.providerKeys = nextProviderKeys;
    }
    await chrome.storage.local.set({ [AI_CREDENTIALS_STORAGE_KEY]: record });
  }

  const activeKey = nextProviderKeys[targetProvider] || null;
  return {
    provider: targetProvider,
    apiKeyStatus: activeKey ? 'set' : 'unset',
    maskedApiKey: maskApiKey(activeKey),
    geminiKeyStatus: nextGemini ? 'set' : 'unset',
    maskedGeminiKey: maskApiKey(nextGemini),
    openaiKeyStatus: nextOpenAi ? 'set' : 'unset',
    maskedOpenAiKey: maskApiKey(nextOpenAi),
  };
}

/**
 * Returns true when a Gemini error result represents a transient upstream server overload/error.
 */
export function isRetryableGeminiError(result) {
  return Boolean(
    result && !result.ok && (result.status === 503 || result.status === 502 || result.status === 504)
  );
}

function createAbortError() {
  if (typeof DOMException === 'function') {
    return new DOMException('Aborted', 'AbortError');
  }
  return Object.assign(new Error('Aborted'), { name: 'AbortError' });
}

function waitWithSignal(ms, signal) {
  if (ms <= 0) {
    return Promise.resolve();
  }
  if (signal?.aborted) {
    return Promise.reject(createAbortError());
  }
  return new Promise((resolve, reject) => {
    let timer = null;
    const onAbort = () => {
      if (timer !== null) {
        clearTimeout(timer);
      }
      signal?.removeEventListener?.('abort', onAbort);
      reject(createAbortError());
    };
    timer = setTimeout(() => {
      signal?.removeEventListener?.('abort', onAbort);
      resolve();
    }, ms);
    signal?.addEventListener?.('abort', onAbort, { once: true });
  });
}

/**
 * Retries transient Gemini 502/503/504 errors once after a short backoff and falls back
 * to GEMINI_FALLBACK_MODEL when the primary model stays overloaded.
 */
export async function executeGeminiWithFallback({
  model,
  requestFn,
  fallbackModel = GEMINI_FALLBACK_MODEL,
  retryDelayMs = 600,
  signal = null,
  waitFn = waitWithSignal,
}) {
  const primaryModel = normalizeModelId(model);
  const targetFallback = normalizeModelId(fallbackModel);

  const first = await requestFn(primaryModel);
  if (first?.ok || !isRetryableGeminiError(first)) {
    return {
      ...first,
      usedModel: primaryModel,
      retried: false,
      fallbackFrom: null,
    };
  }

  await waitFn(retryDelayMs, signal);

  const retryRes = await requestFn(primaryModel);
  if (retryRes?.ok || !isRetryableGeminiError(retryRes)) {
    return {
      ...retryRes,
      usedModel: primaryModel,
      retried: true,
      fallbackFrom: null,
    };
  }

  if (primaryModel.toLowerCase() !== targetFallback.toLowerCase()) {
    const fallbackRes = await requestFn(targetFallback);
    return {
      ...fallbackRes,
      usedModel: targetFallback,
      retried: true,
      fallbackFrom: primaryModel,
    };
  }

  return {
    ...retryRes,
    usedModel: primaryModel,
    retried: true,
    fallbackFrom: null,
  };
}

/**
 * Clears the stored API key for the specified provider ('gemini' or 'openai').
 */
export async function clearAiApiKey(provider = 'gemini') {
  return saveAiApiKey('', provider);
}
