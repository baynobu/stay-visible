import {
  STORAGE_KEY,
  getSettings,
  hostnameToMatchPatterns,
  normalizeDomain,
  saveSettings,
} from '../shared/config.js';
import {
  AI_CREDENTIALS_STORAGE_KEY,
  CLEAR_HIGHLIGHTS_COMMAND_NAME,
  DEFAULT_GEMINI_MODEL,
  DEFAULT_OPENAI_BASE_URL,
  DEFAULT_OPENAI_MODEL,
  RECOMMENDED_MODELS,
  WHISPER_COMMAND_NAME,
  WIDGET_COMMAND_NAME,
  clearAiApiKey,
  getAiCredentials,
  getProviderPreset,
  isGeminiProvider,
  maskApiKey,
  normalizeApiKey,
  normalizeModelId,
  normalizeOpenAiBaseUrl,
  normalizeOpenAiModelId,
  normalizeProvider,
  saveAiApiKey,
} from '../shared/ai-config.js';

const featureCheckboxes = Array.from(document.querySelectorAll('input[data-feature]'));
const bulkForm = document.getElementById('bulk-form');
const bulkInput = document.getElementById('bulk-input');
const bulkFeedback = document.getElementById('bulk-feedback');
const exportBtn = document.getElementById('export-btn');
const importBtn = document.getElementById('import-btn');
const importFileInput = document.getElementById('import-file-input');
const searchInput = document.getElementById('search-input');
const clearAllBtn = document.getElementById('clear-all-btn');
const whitelistCountEl = document.getElementById('whitelist-count');
const whitelistTbody = document.getElementById('whitelist-tbody');
const whitelistEmptyEl = document.getElementById('whitelist-empty');
const statusToast = document.getElementById('status-toast');

const aiKeyStatusEl = document.getElementById('ai-key-status');
const aiKeyForm = document.getElementById('ai-key-form');
const aiProviderSelect = document.getElementById('ai-provider-select');
const aiOpenAiUrlWrap = document.getElementById('ai-openai-url-wrap');
const aiOpenAiUrlInput = document.getElementById('ai-openai-url-input');
const applyOpenAiUrlBtn = document.getElementById('apply-openai-url-btn');
const aiApiKeyLabel = document.getElementById('ai-api-key-label');
const aiApiKeyInput = document.getElementById('ai-api-key-input');
const toggleKeyVisBtn = document.getElementById('toggle-key-vis-btn');
const testKeyBtn = document.getElementById('test-key-btn');
const clearKeyBtn = document.getElementById('clear-key-btn');
const aiKeyFeedback = document.getElementById('ai-key-feedback');

const aiGeminiModelWrap = document.getElementById('ai-gemini-model-wrap');
const aiModelSelect = document.getElementById('ai-model-select');
const loadModelsBtn = document.getElementById('load-models-btn');
const aiCustomModelWrap = document.getElementById('ai-custom-model-wrap');
const aiCustomModelInput = document.getElementById('ai-custom-model-input');
const applyCustomModelBtn = document.getElementById('apply-custom-model-btn');

const aiOpenAiModelWrap = document.getElementById('ai-openai-model-wrap');
const aiOpenAiModelInput = document.getElementById('ai-openai-model-input');
const applyOpenAiModelBtn = document.getElementById('apply-openai-model-btn');
const loadOpenAiModelsBtn = document.getElementById('load-openai-models-btn');
const aiOpenAiLiveWrap = document.getElementById('ai-openai-live-wrap');
const aiOpenAiLiveSelect = document.getElementById('ai-openai-live-select');

const aiLanguageSelect = document.getElementById('ai-language-select');
const aiRequestTimeoutSelect = document.getElementById('ai-request-timeout');
const aiAutoAnalyzeCheckbox = document.getElementById('ai-auto-analyze');
const aiUseVisionCheckbox = document.getElementById('ai-use-vision');

const aiEnableWhisperCheckbox = document.getElementById('ai-enable-whisper');
const aiWhisperVolumeRange = document.getElementById('ai-whisper-volume');
const aiWhisperVolumeLabel = document.getElementById('ai-whisper-volume-label');
const aiWhisperRateRange = document.getElementById('ai-whisper-rate');
const aiWhisperRateLabel = document.getElementById('ai-whisper-rate-label');
const aiWhisperPitchRange = document.getElementById('ai-whisper-pitch');
const aiWhisperPitchLabel = document.getElementById('ai-whisper-pitch-label');
const aiWhisperVoiceSelect = document.getElementById('ai-whisper-voice');
const testWhisperBtn = document.getElementById('test-whisper-btn');
const stopWhisperBtn = document.getElementById('stop-whisper-btn');

const aiWidgetOpacityRange = document.getElementById('ai-widget-opacity');
const aiWidgetOpacityLabel = document.getElementById('ai-widget-opacity-label');
const aiWidgetCompactCheckbox = document.getElementById('ai-widget-compact');
const aiAutoHideSelect = document.getElementById('ai-auto-hide');
const aiAutoHideOnAnswerClickCheckbox = document.getElementById('ai-auto-hide-on-answer-click');

const aiEnableHighlightCheckbox = document.getElementById('ai-enable-highlight');
const aiHighlightStyleSelect = document.getElementById('ai-highlight-style');
const aiHighlightColorSelect = document.getElementById('ai-highlight-color');

const shortcutDisplay = document.getElementById('shortcut-display');
const shortcutWhisperDisplay = document.getElementById('shortcut-whisper-display');
const shortcutClearHlDisplay = document.getElementById('shortcut-clear-hl-display');
const openShortcutsBtn = document.getElementById('open-shortcuts-btn');

let currentSettings = null;
let currentCredentials = null;
let shortcuts = {
  toggle: '',
  whisper: '',
  clearHighlights: '',
};
let toastTimer = null;

function showToast(message, isError = false) {
  clearTimeout(toastTimer);
  statusToast.textContent = message;
  statusToast.classList.toggle('is-error', isError);
  statusToast.hidden = false;
  toastTimer = setTimeout(() => {
    statusToast.hidden = true;
  }, 3200);
}

function showKeyFeedback(message, isWarning = false) {
  if (!message) {
    aiKeyFeedback.hidden = true;
    aiKeyFeedback.textContent = '';
    aiKeyFeedback.classList.remove('is-warning');
    return;
  }
  aiKeyFeedback.textContent = message;
  aiKeyFeedback.classList.toggle('is-warning', isWarning);
  aiKeyFeedback.hidden = false;
}

async function notifySync() {
  try {
    await chrome.runtime.sendMessage({ type: 'SYNC_NOW' });
  } catch {
    // Background worker syncs via storage.onChanged too
  }
}

async function loadShortcuts() {
  try {
    const commands = await chrome.commands.getAll();
    const map = { toggle: '', whisper: '', clearHighlights: '' };
    for (const cmd of commands) {
      if (cmd.name === WIDGET_COMMAND_NAME) {
        map.toggle = cmd.shortcut || '';
      } else if (cmd.name === WHISPER_COMMAND_NAME) {
        map.whisper = cmd.shortcut || '';
      } else if (cmd.name === CLEAR_HIGHLIGHTS_COMMAND_NAME) {
        map.clearHighlights = cmd.shortcut || '';
      }
    }
    shortcuts = map;
  } catch {
    shortcuts = { toggle: '', whisper: '', clearHighlights: '' };
  }
}

async function loadTtsVoices() {
  try {
    const res = await chrome.runtime.sendMessage({ type: 'AI_GET_VOICES' });
    const voices = Array.isArray(res?.voices) ? res.voices : [];
    aiWhisperVoiceSelect.textContent = '';
    const defaultOpt = document.createElement('option');
    defaultOpt.value = '';
    defaultOpt.textContent = 'Automatic';
    aiWhisperVoiceSelect.appendChild(defaultOpt);

    for (const v of voices) {
      if (!v || !v.voiceName) {
        continue;
      }
      const opt = document.createElement('option');
      opt.value = v.voiceName;
      opt.textContent = v.lang ? `${v.voiceName} (${v.lang})` : v.voiceName;
      aiWhisperVoiceSelect.appendChild(opt);
    }
  } catch {
    // Keep Automatic option if voices cannot be loaded
  }
}

function renderFeatures() {
  for (const checkbox of featureCheckboxes) {
    const key = checkbox.dataset.feature;
    checkbox.checked = Boolean(currentSettings.features[key]);
  }
}

function populateLiveGeminiModels(availableModels) {
  const existingGroup = document.getElementById('live-models-group');
  if (existingGroup) {
    existingGroup.remove();
  }
  if (!Array.isArray(availableModels) || availableModels.length === 0) {
    return 0;
  }

  const presetSet = new Set(RECOMMENDED_MODELS);
  const extras = availableModels.filter((item) => item && item.id && !presetSet.has(item.id));
  if (extras.length === 0) {
    return 0;
  }

  const group = document.createElement('optgroup');
  group.id = 'live-models-group';
  group.label = 'Available on Your API Key';
  for (const item of extras) {
    const opt = document.createElement('option');
    opt.value = item.id;
    opt.textContent =
      item.displayName && item.displayName !== item.id
        ? `${item.id} — ${item.displayName}`
        : item.id;
    group.appendChild(opt);
  }

  const customOpt = aiModelSelect.querySelector('option[value="custom"]');
  aiModelSelect.insertBefore(group, customOpt || null);
  return extras.length;
}

function populateLiveOpenAiModels(availableModels) {
  aiOpenAiLiveSelect.textContent = '';
  if (!Array.isArray(availableModels) || availableModels.length === 0) {
    aiOpenAiLiveWrap.hidden = true;
    return 0;
  }

  const placeholderOpt = document.createElement('option');
  placeholderOpt.value = '';
  placeholderOpt.textContent = `Select from ${availableModels.length} live model(s)...`;
  aiOpenAiLiveSelect.appendChild(placeholderOpt);

  for (const item of availableModels) {
    if (!item?.id) {
      continue;
    }
    const opt = document.createElement('option');
    opt.value = item.id;
    opt.textContent =
      item.displayName && item.displayName !== item.id
        ? `${item.id} — ${item.displayName}`
        : item.id;
    aiOpenAiLiveSelect.appendChild(opt);
  }

  aiOpenAiLiveWrap.hidden = false;
  return availableModels.length;
}

function syncRangeLabels() {
  aiWhisperVolumeLabel.textContent = `${Math.round(Number(aiWhisperVolumeRange.value) * 100)}%`;
  aiWhisperRateLabel.textContent = `${Number(aiWhisperRateRange.value).toFixed(2)}x`;
  aiWhisperPitchLabel.textContent = Number(aiWhisperPitchRange.value).toFixed(2);
  aiWidgetOpacityLabel.textContent = `${Math.round(Number(aiWidgetOpacityRange.value) * 100)}%`;
}

function getProviderApiKey(provider, credentials) {
  if (!credentials) {
    return null;
  }
  if (credentials.providerKeys?.[provider]) {
    return credentials.providerKeys[provider];
  }
  if (provider === 'gemini') {
    return credentials.apiKey || null;
  }
  if (provider === 'openai') {
    return credentials.openaiApiKey || null;
  }
  return null;
}

function getEffectiveProviderModel(provider, ai) {
  const preset = getProviderPreset(provider);
  if (ai.providerModels?.[provider]) {
    return ai.providerModels[provider];
  }
  if (preset.kind === 'gemini') {
    return ai.model || DEFAULT_GEMINI_MODEL;
  }
  if (provider === 'openai' || provider === 'custom') {
    return ai.openaiModel || preset.defaultModel;
  }
  return preset.defaultModel;
}

function renderAiSection() {
  const ai = currentSettings.ai || {};
  const provider = normalizeProvider(ai.provider);
  const preset = getProviderPreset(provider);
  const isGemini = preset.kind === 'gemini';

  aiProviderSelect.value = provider;
  aiOpenAiUrlWrap.hidden = isGemini;
  aiOpenAiUrlInput.value = preset.lockedBaseUrl
    ? preset.defaultBaseUrl
    : ai.openaiBaseUrl || DEFAULT_OPENAI_BASE_URL;
  aiOpenAiUrlInput.readOnly = preset.lockedBaseUrl;
  applyOpenAiUrlBtn.hidden = preset.lockedBaseUrl;

  aiApiKeyLabel.textContent = `${preset.label} API Key`;
  aiApiKeyInput.placeholder = preset.keyPlaceholder;

  const activeRawKey = getProviderApiKey(provider, currentCredentials);
  const masked = maskApiKey(activeRawKey);
  const isSet = Boolean(masked);

  aiKeyStatusEl.textContent = isSet
    ? `${preset.shortLabel} (${masked})`
    : `${preset.shortLabel} Not Set`;
  aiKeyStatusEl.classList.toggle('is-set', isSet);
  aiKeyStatusEl.classList.toggle('is-unset', !isSet);
  clearKeyBtn.disabled = !isSet;

  aiGeminiModelWrap.hidden = !isGemini;
  aiOpenAiModelWrap.hidden = isGemini;

  const geminiModel = getEffectiveProviderModel('gemini', ai);
  const hasOption = Array.from(aiModelSelect.options).some(
    (opt) => opt.value !== 'custom' && opt.value === geminiModel
  );
  if (hasOption) {
    aiModelSelect.value = geminiModel;
    aiCustomModelWrap.hidden = true;
  } else {
    aiModelSelect.value = 'custom';
    aiCustomModelWrap.hidden = false;
    aiCustomModelInput.value = geminiModel;
  }

  aiOpenAiModelInput.value = getEffectiveProviderModel(provider, ai);

  if (!isGemini && aiOpenAiLiveSelect.options.length === 0 && preset.recommendedModels?.length > 0) {
    populateLiveOpenAiModels(
      preset.recommendedModels.map((id) => ({ id, displayName: `${id} (Recommended)` }))
    );
  }

  aiLanguageSelect.value = ai.language === 'en' ? 'en' : 'id';
  aiRequestTimeoutSelect.value = String(ai.requestTimeoutSeconds ?? 45);
  aiAutoAnalyzeCheckbox.checked = Boolean(ai.autoAnalyze);
  aiUseVisionCheckbox.checked = ai.useVision !== false;

  aiEnableWhisperCheckbox.checked = Boolean(ai.enableWhisper);
  aiWhisperVolumeRange.value = String(ai.whisperVolume ?? 0.25);
  aiWhisperRateRange.value = String(ai.whisperRate ?? 0.95);
  aiWhisperPitchRange.value = String(ai.whisperPitch ?? 0.85);
  aiWhisperVoiceSelect.value = ai.whisperVoice || '';

  aiWidgetOpacityRange.value = String(ai.widgetOpacity ?? 0.96);
  aiWidgetCompactCheckbox.checked = Boolean(ai.widgetCompact);
  aiAutoHideSelect.value = String(ai.autoHideSeconds ?? 0);
  aiAutoHideOnAnswerClickCheckbox.checked = ai.autoHideOnAnswerClick !== false;

  aiEnableHighlightCheckbox.checked = Boolean(ai.enableHighlight);
  aiHighlightStyleSelect.value = ai.highlightStyle || 'ultra-thin';
  aiHighlightColorSelect.value = ai.highlightColor || 'violet';

  syncRangeLabels();

  shortcutDisplay.textContent = shortcuts.toggle || 'Not assigned';
  shortcutWhisperDisplay.textContent = shortcuts.whisper || 'Not assigned';
  shortcutClearHlDisplay.textContent = shortcuts.clearHighlights || 'Not assigned';
}

function renderWhitelistTable() {
  const query = searchInput.value.trim().toLowerCase();
  const list = currentSettings.whitelist;
  const filtered = query ? list.filter((domain) => domain.includes(query)) : list;

  whitelistCountEl.textContent = `${list.length} ${list.length === 1 ? 'site' : 'sites'}`;
  clearAllBtn.disabled = list.length === 0;
  whitelistTbody.textContent = '';

  if (filtered.length === 0) {
    whitelistEmptyEl.textContent =
      list.length === 0
        ? 'Your whitelist is empty. Add domains above or from the toolbar popup.'
        : 'No whitelisted domains match your filter.';
    whitelistEmptyEl.hidden = false;
    return;
  }

  whitelistEmptyEl.hidden = true;

  for (const domain of filtered) {
    const tr = document.createElement('tr');

    const tdDomain = document.createElement('td');
    tdDomain.textContent = domain;

    const tdPatterns = document.createElement('td');
    const wrap = document.createElement('div');
    wrap.className = 'patterns-cell';
    for (const pattern of hostnameToMatchPatterns(domain)) {
      const code = document.createElement('code');
      code.textContent = pattern;
      wrap.appendChild(code);
    }
    tdPatterns.appendChild(wrap);

    const tdAction = document.createElement('td');
    tdAction.className = 'col-actions';
    const removeBtn = document.createElement('button');
    removeBtn.type = 'button';
    removeBtn.className = 'btn btn-danger btn-sm';
    removeBtn.textContent = 'Remove';
    removeBtn.addEventListener('click', () => handleRemoveDomain(domain));
    tdAction.appendChild(removeBtn);

    tr.appendChild(tdDomain);
    tr.appendChild(tdPatterns);
    tr.appendChild(tdAction);
    whitelistTbody.appendChild(tr);
  }
}

function renderAll() {
  renderFeatures();
  renderAiSection();
  renderWhitelistTable();
}

async function saveAiPatch(aiPatch, toastMessage) {
  currentSettings = await saveSettings({ ai: aiPatch });
  await notifySync();
  renderAiSection();
  if (toastMessage) {
    showToast(toastMessage);
  }
}

async function handleFeatureChange(event) {
  const checkbox = event.currentTarget;
  const key = checkbox.dataset.feature;
  currentSettings = await saveSettings({
    features: { [key]: checkbox.checked },
  });
  await notifySync();
  showToast('Shield settings saved.');
}

async function handleProviderChange() {
  showKeyFeedback('');
  aiApiKeyInput.value = '';
  aiOpenAiLiveSelect.textContent = '';
  aiOpenAiLiveWrap.hidden = true;
  const provider = normalizeProvider(aiProviderSelect.value);
  const preset = getProviderPreset(provider);
  const aiPatch = { provider };
  if (preset.lockedBaseUrl && preset.kind !== 'gemini') {
    aiPatch.openaiBaseUrl = preset.defaultBaseUrl;
  }
  await saveAiPatch(aiPatch, `AI provider switched to ${preset.label}.`);
}

async function handleApplyOpenAiBaseUrl() {
  const openaiBaseUrl = normalizeOpenAiBaseUrl(aiOpenAiUrlInput.value);
  await saveAiPatch({ openaiBaseUrl }, `Base URL set to ${openaiBaseUrl}.`);
}

async function handleSaveApiKey(event) {
  event.preventDefault();
  showKeyFeedback('');

  const provider = normalizeProvider(aiProviderSelect.value);
  const preset = getProviderPreset(provider);
  const normalized = normalizeApiKey(aiApiKeyInput.value);
  if (!normalized) {
    showKeyFeedback(`Masukkan API Key ${preset.label} yang valid.`, true);
    return;
  }

  await saveAiApiKey(normalized, provider);
  currentCredentials = await getAiCredentials();
  aiApiKeyInput.value = '';
  await notifySync();
  renderAiSection();
  showKeyFeedback(`API Key ${preset.shortLabel} tersimpan (${maskApiKey(normalized)}).`);
  showToast('API Key saved.');
}

async function handleClearApiKey() {
  const provider = normalizeProvider(aiProviderSelect.value);
  await clearAiApiKey(provider);
  currentCredentials = await getAiCredentials();
  aiApiKeyInput.value = '';
  await notifySync();
  renderAiSection();
  showKeyFeedback('API Key dihapus dari penyimpanan lokal.');
  showToast('API Key cleared.');
}

async function handleTestConnection() {
  showKeyFeedback('');
  const provider = normalizeProvider(aiProviderSelect.value);
  const preset = getProviderPreset(provider);
  const isGemini = preset.kind === 'gemini';
  const draftKey = normalizeApiKey(aiApiKeyInput.value);
  const selectedModel = !isGemini
    ? normalizeOpenAiModelId(aiOpenAiModelInput.value)
    : aiModelSelect.value === 'custom'
      ? normalizeModelId(aiCustomModelInput.value)
      : aiModelSelect.value;

  testKeyBtn.disabled = true;
  testKeyBtn.textContent = 'Testing...';

  try {
    const res = await chrome.runtime.sendMessage({
      type: 'AI_TEST_KEY',
      provider,
      openaiBaseUrl: !isGemini
        ? preset.lockedBaseUrl
          ? preset.defaultBaseUrl
          : normalizeOpenAiBaseUrl(aiOpenAiUrlInput.value)
        : undefined,
      apiKey: draftKey || undefined,
      model: selectedModel,
    });
    if (!res || !res.ok) {
      showKeyFeedback(res?.error || 'Koneksi gagal.', true);
      return;
    }
    if (!isGemini) {
      populateLiveOpenAiModels(res.availableModels);
    } else {
      populateLiveGeminiModels(res.availableModels);
    }
    renderAiSection();
    const modelNote = res.modelFound
      ? `Model ${res.model} tersedia.`
      : `Terhubung (${res.totalModels} model ditemukan), namun ${res.model} tidak tercantum di daftar.`;
    showKeyFeedback(`Koneksi ${preset.label} berhasil. ${modelNote}`, !res.modelFound);
  } catch (err) {
    showKeyFeedback(`Gagal menguji koneksi: ${String(err)}`, true);
  } finally {
    testKeyBtn.disabled = false;
    testKeyBtn.textContent = 'Test Connection';
  }
}

async function handleLoadLiveModels() {
  showKeyFeedback('');
  const provider = normalizeProvider(aiProviderSelect.value);
  const preset = getProviderPreset(provider);
  const isGemini = preset.kind === 'gemini';
  const draftKey = normalizeApiKey(aiApiKeyInput.value);
  const selectedModel = !isGemini
    ? normalizeOpenAiModelId(aiOpenAiModelInput.value)
    : aiModelSelect.value === 'custom'
      ? normalizeModelId(aiCustomModelInput.value)
      : aiModelSelect.value;

  const activeBtn = !isGemini ? loadOpenAiModelsBtn : loadModelsBtn;
  activeBtn.disabled = true;
  activeBtn.textContent = 'Loading...';

  try {
    const res = await chrome.runtime.sendMessage({
      type: 'AI_LIST_MODELS',
      provider,
      openaiBaseUrl: !isGemini
        ? preset.lockedBaseUrl
          ? preset.defaultBaseUrl
          : normalizeOpenAiBaseUrl(aiOpenAiUrlInput.value)
        : undefined,
      apiKey: draftKey || undefined,
      model: selectedModel,
    });
    if (!res || !res.ok) {
      showKeyFeedback(res?.error || 'Gagal memuat daftar model.', true);
      return;
    }
    const total = Array.isArray(res.availableModels) ? res.availableModels.length : 0;
    if (!isGemini) {
      populateLiveOpenAiModels(res.availableModels);
      showKeyFeedback(`Ditemukan ${total} model ${preset.shortLabel} aktif.`);
    } else {
      const extraCount = populateLiveGeminiModels(res.availableModels);
      showKeyFeedback(
        `Ditemukan ${total} model Gemini aktif (${extraCount} model tambahan dimasukkan ke dropdown).`
      );
    }
    renderAiSection();
    showToast('Live models loaded.');
  } catch (err) {
    showKeyFeedback(`Gagal memuat daftar model: ${String(err)}`, true);
  } finally {
    activeBtn.disabled = false;
    activeBtn.textContent = 'Load Live Models';
  }
}

async function handleModelChange() {
  if (aiModelSelect.value === 'custom') {
    aiCustomModelWrap.hidden = false;
    aiCustomModelInput.value = getEffectiveProviderModel('gemini', currentSettings.ai || {});
    aiCustomModelInput.focus();
    return;
  }
  aiCustomModelWrap.hidden = true;
  const model = aiModelSelect.value;
  await saveAiPatch(
    {
      model,
      providerModels: { ...(currentSettings.ai?.providerModels || {}), gemini: model },
    },
    `Model set to ${model}.`
  );
}

async function handleApplyCustomModel() {
  const model = normalizeModelId(aiCustomModelInput.value);
  await saveAiPatch(
    {
      model,
      providerModels: { ...(currentSettings.ai?.providerModels || {}), gemini: model },
    },
    `Model set to ${model}.`
  );
}

async function handleApplyOpenAiModel() {
  const provider = normalizeProvider(aiProviderSelect.value);
  const openaiModel = normalizeOpenAiModelId(aiOpenAiModelInput.value);
  await saveAiPatch(
    {
      openaiModel,
      providerModels: { ...(currentSettings.ai?.providerModels || {}), [provider]: openaiModel },
    },
    `${getProviderPreset(provider).shortLabel} model set to ${openaiModel}.`
  );
}

async function handleOpenAiLiveModelPick() {
  const picked = aiOpenAiLiveSelect.value;
  if (!picked) {
    return;
  }
  aiOpenAiModelInput.value = picked;
  await handleApplyOpenAiModel();
}

async function handleAnalysisSettingsChange() {
  await saveAiPatch(
    {
      language: aiLanguageSelect.value === 'en' ? 'en' : 'id',
      requestTimeoutSeconds: Number(aiRequestTimeoutSelect.value),
      autoAnalyze: aiAutoAnalyzeCheckbox.checked,
      useVision: aiUseVisionCheckbox.checked,
    },
    'Analysis behavior saved.'
  );
}

async function handleWhisperSettingsChange() {
  syncRangeLabels();
  await saveAiPatch(
    {
      enableWhisper: aiEnableWhisperCheckbox.checked,
      whisperVolume: Number(aiWhisperVolumeRange.value),
      whisperRate: Number(aiWhisperRateRange.value),
      whisperPitch: Number(aiWhisperPitchRange.value),
      whisperVoice: aiWhisperVoiceSelect.value,
    },
    'Whisper TTS settings saved.'
  );
}

async function handleAppearanceSettingsChange() {
  syncRangeLabels();
  await saveAiPatch(
    {
      widgetOpacity: Number(aiWidgetOpacityRange.value),
      widgetCompact: aiWidgetCompactCheckbox.checked,
      autoHideSeconds: Number(aiAutoHideSelect.value),
      autoHideOnAnswerClick: aiAutoHideOnAnswerClickCheckbox.checked,
    },
    'Widget appearance saved.'
  );
}

async function handleHighlightSettingsChange() {
  await saveAiPatch(
    {
      enableHighlight: aiEnableHighlightCheckbox.checked,
      highlightStyle: aiHighlightStyleSelect.value,
      highlightColor: aiHighlightColorSelect.value,
    },
    'Highlight settings saved.'
  );
}

async function handleTestWhisper() {
  try {
    const res = await chrome.runtime.sendMessage({
      type: 'AI_WHISPER_TEST',
      whisper: {
        whisperVolume: Number(aiWhisperVolumeRange.value),
        whisperRate: Number(aiWhisperRateRange.value),
        whisperPitch: Number(aiWhisperPitchRange.value),
        whisperVoice: aiWhisperVoiceSelect.value,
        language: aiLanguageSelect.value === 'en' ? 'en' : 'id',
      },
    });
    if (!res?.ok) {
      showToast(res?.error || 'Failed to play whisper test.', true);
      return;
    }
    showToast('Playing whisper audio check...');
  } catch (err) {
    showToast(`Whisper error: ${String(err)}`, true);
  }
}

async function handleStopWhisper() {
  await chrome.runtime.sendMessage({ type: 'AI_WHISPER_STOP' }).catch(() => {});
  showToast('Whisper audio stopped.');
}

async function handleRemoveDomain(domain) {
  const nextWhitelist = currentSettings.whitelist.filter((item) => item !== domain);
  currentSettings = await saveSettings({ whitelist: nextWhitelist });
  await notifySync();
  renderAll();
  showToast(`Removed ${domain}.`);
}

async function handleBulkAdd(event) {
  event.preventDefault();
  bulkFeedback.hidden = true;

  const lines = bulkInput.value
    .split(/\r?\n|,/)
    .map((line) => line.trim())
    .filter(Boolean);

  if (lines.length === 0) {
    bulkFeedback.textContent = 'Enter at least one domain or URL.';
    bulkFeedback.classList.add('is-warning');
    bulkFeedback.hidden = false;
    return;
  }

  const existing = new Set(currentSettings.whitelist);
  const added = [];
  let duplicates = 0;
  let invalid = 0;

  for (const line of lines) {
    const normalized = normalizeDomain(line);
    if (!normalized) {
      invalid += 1;
      continue;
    }
    if (existing.has(normalized)) {
      duplicates += 1;
      continue;
    }
    existing.add(normalized);
    added.push(normalized);
  }

  if (added.length > 0) {
    currentSettings = await saveSettings({
      whitelist: [...added, ...currentSettings.whitelist],
    });
    await notifySync();
    bulkInput.value = '';
    renderAll();
  }

  const parts = [`Added ${added.length}`];
  if (duplicates > 0) {
    parts.push(`${duplicates} already present`);
  }
  if (invalid > 0) {
    parts.push(`${invalid} invalid`);
  }
  bulkFeedback.textContent = parts.join(' • ');
  bulkFeedback.classList.toggle('is-warning', added.length === 0 || invalid > 0);
  bulkFeedback.hidden = false;
}

function handleExportJson() {
  // Intentionally excludes API key credentials from exported backup files.
  const payload = {
    app: 'StayVisible',
    version: 2,
    exportedAt: new Date().toISOString(),
    whitelist: currentSettings.whitelist,
    features: currentSettings.features,
    ai: currentSettings.ai,
  };
  const blob = new Blob([JSON.stringify(payload, null, 2)], {
    type: 'application/json',
  });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = 'stayvisible-whitelist.json';
  document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
  showToast('Exported stayvisible-whitelist.json (API keys excluded).');
}

async function handleImportFile(event) {
  const file = event.target.files?.[0];
  importFileInput.value = '';
  if (!file) {
    return;
  }

  let parsed;
  try {
    parsed = JSON.parse(await file.text());
  } catch {
    showToast('Invalid JSON file.', true);
    return;
  }

  const rawList = Array.isArray(parsed)
    ? parsed
    : Array.isArray(parsed?.whitelist)
      ? parsed.whitelist
      : null;

  if (!rawList) {
    showToast('JSON must contain a whitelist array.', true);
    return;
  }

  const merged = new Set(currentSettings.whitelist);
  let addedCount = 0;
  let invalidCount = 0;

  for (const item of rawList) {
    const normalized = normalizeDomain(typeof item === 'string' ? item : '');
    if (!normalized) {
      invalidCount += 1;
      continue;
    }
    if (!merged.has(normalized)) {
      merged.add(normalized);
      addedCount += 1;
    }
  }

  const nextFeatures = { ...currentSettings.features };
  if (parsed && typeof parsed === 'object' && !Array.isArray(parsed) && parsed.features) {
    for (const key of [
      'visibility',
      'focus',
      'mouseLeave',
      'copyPaste',
      'iframes',
      'aiAssistant',
    ]) {
      if (typeof parsed.features[key] === 'boolean') {
        nextFeatures[key] = parsed.features[key];
      }
    }
  }

  const nextAi =
    parsed && typeof parsed === 'object' && !Array.isArray(parsed) && parsed.ai
      ? { ...currentSettings.ai, ...parsed.ai }
      : currentSettings.ai;

  currentSettings = await saveSettings({
    whitelist: Array.from(merged),
    features: nextFeatures,
    ai: nextAi,
  });
  await notifySync();
  renderAll();
  showToast(
    invalidCount > 0
      ? `Imported ${addedCount} domains (${invalidCount} skipped).`
      : `Imported ${addedCount} new domain(s).`
  );
}

async function handleClearAll() {
  if (currentSettings.whitelist.length === 0) {
    return;
  }
  const confirmed = window.confirm(
    `Remove all ${currentSettings.whitelist.length} domain(s) from the whitelist?`
  );
  if (!confirmed) {
    return;
  }
  currentSettings = await saveSettings({ whitelist: [] });
  await notifySync();
  renderAll();
  showToast('Whitelist cleared.');
}

async function init() {
  [currentSettings, currentCredentials] = await Promise.all([
    getSettings(),
    getAiCredentials(),
    loadShortcuts(),
    loadTtsVoices(),
  ]);

  for (const checkbox of featureCheckboxes) {
    checkbox.addEventListener('change', handleFeatureChange);
  }

  aiProviderSelect.addEventListener('change', handleProviderChange);
  applyOpenAiUrlBtn.addEventListener('click', handleApplyOpenAiBaseUrl);
  aiKeyForm.addEventListener('submit', handleSaveApiKey);
  toggleKeyVisBtn.addEventListener('click', () => {
    const nextType = aiApiKeyInput.type === 'password' ? 'text' : 'password';
    aiApiKeyInput.type = nextType;
    toggleKeyVisBtn.textContent = nextType === 'password' ? 'Show' : 'Hide';
  });
  clearKeyBtn.addEventListener('click', handleClearApiKey);
  testKeyBtn.addEventListener('click', handleTestConnection);

  loadModelsBtn.addEventListener('click', handleLoadLiveModels);
  aiModelSelect.addEventListener('change', handleModelChange);
  applyCustomModelBtn.addEventListener('click', handleApplyCustomModel);

  applyOpenAiModelBtn.addEventListener('click', handleApplyOpenAiModel);
  loadOpenAiModelsBtn.addEventListener('click', handleLoadLiveModels);
  aiOpenAiLiveSelect.addEventListener('change', handleOpenAiLiveModelPick);

  aiLanguageSelect.addEventListener('change', handleAnalysisSettingsChange);
  aiRequestTimeoutSelect.addEventListener('change', handleAnalysisSettingsChange);
  aiAutoAnalyzeCheckbox.addEventListener('change', handleAnalysisSettingsChange);
  aiUseVisionCheckbox.addEventListener('change', handleAnalysisSettingsChange);

  aiEnableWhisperCheckbox.addEventListener('change', handleWhisperSettingsChange);
  [aiWhisperVolumeRange, aiWhisperRateRange, aiWhisperPitchRange].forEach((rng) => {
    rng.addEventListener('input', syncRangeLabels);
    rng.addEventListener('change', handleWhisperSettingsChange);
  });
  aiWhisperVoiceSelect.addEventListener('change', handleWhisperSettingsChange);
  testWhisperBtn.addEventListener('click', handleTestWhisper);
  stopWhisperBtn.addEventListener('click', handleStopWhisper);

  aiWidgetOpacityRange.addEventListener('input', syncRangeLabels);
  aiWidgetOpacityRange.addEventListener('change', handleAppearanceSettingsChange);
  aiWidgetCompactCheckbox.addEventListener('change', handleAppearanceSettingsChange);
  aiAutoHideSelect.addEventListener('change', handleAppearanceSettingsChange);
  aiAutoHideOnAnswerClickCheckbox.addEventListener('change', handleAppearanceSettingsChange);

  aiEnableHighlightCheckbox.addEventListener('change', handleHighlightSettingsChange);
  aiHighlightStyleSelect.addEventListener('change', handleHighlightSettingsChange);
  aiHighlightColorSelect.addEventListener('change', handleHighlightSettingsChange);

  openShortcutsBtn.addEventListener('click', () => {
    chrome.tabs.create({ url: 'chrome://extensions/shortcuts' });
  });

  bulkForm.addEventListener('submit', handleBulkAdd);
  searchInput.addEventListener('input', renderWhitelistTable);
  clearAllBtn.addEventListener('click', handleClearAll);
  exportBtn.addEventListener('click', handleExportJson);
  importBtn.addEventListener('click', () => importFileInput.click());
  importFileInput.addEventListener('change', handleImportFile);

  chrome.storage.onChanged.addListener(async (changes, areaName) => {
    if (areaName !== 'local') {
      return;
    }
    if (
      Object.prototype.hasOwnProperty.call(changes, STORAGE_KEY) ||
      Object.prototype.hasOwnProperty.call(changes, AI_CREDENTIALS_STORAGE_KEY)
    ) {
      [currentSettings, currentCredentials] = await Promise.all([
        getSettings(),
        getAiCredentials(),
      ]);
      renderAll();
    }
  });

  renderAll();
}

init();
