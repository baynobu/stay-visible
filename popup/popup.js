import {
  extractRawHostname,
  findMatchingRule,
  getSettings,
  normalizeDomain,
  saveSettings,
} from '../shared/config.js';
import {
  clearAiApiKey,
  getProviderPreset,
  normalizeApiKey,
  normalizeProvider,
  saveAiApiKey,
} from '../shared/ai-config.js';

const siteHostEl = document.getElementById('site-host');
const siteRuleEl = document.getElementById('site-rule');
const siteToggleBtn = document.getElementById('site-toggle-btn');
const siteToggleLabel = document.getElementById('site-toggle-label');
const injectionAlert = document.getElementById('injection-alert');
const injectionAlertText = document.getElementById('injection-alert-text');
const grantAccessBtn = document.getElementById('grant-access-btn');
const reloadBanner = document.getElementById('reload-banner');
const reloadTabBtn = document.getElementById('reload-tab-btn');
const openOptionsBtn = document.getElementById('open-options-btn');
const addDomainForm = document.getElementById('add-domain-form');
const domainInput = document.getElementById('domain-input');
const formErrorEl = document.getElementById('form-error');
const whitelistCountEl = document.getElementById('whitelist-count');
const whitelistListEl = document.getElementById('whitelist-list');
const whitelistEmptyEl = document.getElementById('whitelist-empty');
const featureCheckboxes = Array.from(document.querySelectorAll('input[data-feature]'));

const aiKeyBadge = document.getElementById('ai-key-badge');
const aiShortcutBadge = document.getElementById('ai-shortcut-badge');
const aiShortcutHint = document.getElementById('ai-shortcut-hint');
const toggleKeyPanelBtn = document.getElementById('toggle-key-panel-btn');
const popupKeyForm = document.getElementById('popup-key-form');
const popupApiKeyInput = document.getElementById('popup-api-key-input');
const popupMaskedKey = document.getElementById('popup-masked-key');
const popupClearKeyBtn = document.getElementById('popup-clear-key-btn');
const popupMoreAiBtn = document.getElementById('popup-more-ai-btn');
const popupAiFeedback = document.getElementById('popup-ai-feedback');

let currentTabId = null;
let currentTabUrl = '';
let currentRawHost = null;
let currentNormalizedHost = null;
let currentSettings = null;
let currentAiStatus = null;
let currentDiagnostics = null;
let lastInjectError = null;
let hasPendingReload = false;

function showError(message) {
  if (!message) {
    formErrorEl.hidden = true;
    formErrorEl.textContent = '';
    return;
  }
  formErrorEl.textContent = message;
  formErrorEl.hidden = false;
}

function showAiFeedback(message, isError = false) {
  if (!message) {
    popupAiFeedback.hidden = true;
    popupAiFeedback.textContent = '';
    popupAiFeedback.classList.remove('is-error');
    return;
  }
  popupAiFeedback.textContent = message;
  popupAiFeedback.classList.toggle('is-error', isError);
  popupAiFeedback.hidden = false;
}

function showReloadNoticeIfSupported() {
  if (currentTabId !== null && currentRawHost) {
    hasPendingReload = true;
    reloadBanner.hidden = false;
  }
}

async function notifyBackground(message) {
  try {
    return await chrome.runtime.sendMessage(message);
  } catch {
    return null;
  }
}

async function refreshAiStatus() {
  const res = await notifyBackground({ type: 'AI_GET_STATUS' });
  if (res && res.ok) {
    currentAiStatus = res;
  }
}

async function refreshDiagnostics() {
  if (currentTabId === null || !currentRawHost) {
    currentDiagnostics = null;
    return;
  }
  const res = await notifyBackground({
    type: 'GET_TAB_DIAGNOSTICS',
    tabId: currentTabId,
  });
  currentDiagnostics = res && res.ok ? res : null;
}

function renderSiteCard() {
  if (!currentRawHost) {
    const isFileUrl = currentTabUrl.toLowerCase().startsWith('file://');
    siteHostEl.textContent = isFileUrl ? 'file:// (tidak didukung)' : 'Unsupported page';
    siteHostEl.classList.add('is-unsupported');
    if (isFileUrl) {
      siteRuleEl.textContent = 'Gunakan server lokal http://localhost atau http://127.0.0.1.';
      siteRuleEl.hidden = false;
    } else {
      siteRuleEl.hidden = true;
      siteRuleEl.textContent = '';
    }
    siteToggleBtn.disabled = true;
    siteToggleBtn.classList.remove('is-on');
    siteToggleBtn.setAttribute('aria-pressed', 'false');
    siteToggleLabel.textContent = 'Unavailable';
    injectionAlert.hidden = true;
    grantAccessBtn.hidden = true;
    reloadBanner.hidden = true;
    return;
  }

  siteHostEl.textContent = currentRawHost;
  siteHostEl.classList.remove('is-unsupported');
  siteToggleBtn.disabled = false;

  const matchedRule = findMatchingRule(currentRawHost, currentSettings.whitelist);
  const isProtected = Boolean(matchedRule);

  siteToggleBtn.classList.toggle('is-on', isProtected);
  siteToggleBtn.setAttribute('aria-pressed', String(isProtected));
  siteToggleLabel.textContent = isProtected ? 'Protected (ON)' : 'Not Protected';

  if (matchedRule && matchedRule !== currentRawHost) {
    siteRuleEl.textContent = `Matched by rule: ${matchedRule}`;
    siteRuleEl.hidden = false;
  } else if (
    !matchedRule &&
    (currentRawHost === 'localhost' || currentRawHost === '127.0.0.1')
  ) {
    const counterpart = currentRawHost === 'localhost' ? '127.0.0.1' : 'localhost';
    if (currentSettings.whitelist.includes(counterpart)) {
      siteRuleEl.textContent = `Catatan: ${counterpart} ada di whitelist, aktifkan ${currentRawHost} secara terpisah.`;
      siteRuleEl.hidden = false;
    } else {
      siteRuleEl.hidden = true;
      siteRuleEl.textContent = '';
    }
  } else {
    siteRuleEl.hidden = true;
    siteRuleEl.textContent = '';
  }

  const injectErr = lastInjectError || currentDiagnostics?.probeError || null;
  const enabledShieldKeys = ['visibility', 'focus', 'mouseLeave', 'copyPaste'].filter((key) =>
    Boolean(currentSettings.features[key])
  );
  const hasMissingShield = Boolean(
    isProtected &&
      currentDiagnostics?.ok &&
      !injectErr &&
      enabledShieldKeys.some((key) => !currentDiagnostics.activeShields?.[key])
  );

  injectionAlert.classList.remove('is-blocked', 'is-stale');
  if (isProtected && injectErr) {
    injectionAlert.classList.add('is-blocked');
    injectionAlertText.textContent = `Browser memblokir injeksi script (${injectErr}). Buka ekstensi → Site access → pilih "On all sites", lalu muat ulang tab.`;
    grantAccessBtn.hidden = !(
      currentDiagnostics?.hasOriginPermission === false && currentDiagnostics?.originPattern
    );
    injectionAlert.hidden = false;
  } else if (hasMissingShield) {
    injectionAlert.classList.add('is-stale');
    injectionAlertText.textContent =
      'Shield belum berjalan di tab ini (kemungkinan tab dibuka sebelum ekstensi dimuat). Klik Reload di bawah.';
    grantAccessBtn.hidden = true;
    injectionAlert.hidden = false;
  } else if (isProtected && currentDiagnostics?.lastSyncError) {
    injectionAlert.classList.add('is-stale');
    injectionAlertText.textContent = `Registrasi script gagal: ${currentDiagnostics.lastSyncError}`;
    grantAccessBtn.hidden = true;
    injectionAlert.hidden = false;
  } else {
    injectionAlert.hidden = true;
    grantAccessBtn.hidden = true;
  }

  reloadBanner.hidden = !(hasPendingReload || hasMissingShield);
}

function renderFeatures() {
  for (const checkbox of featureCheckboxes) {
    const key = checkbox.dataset.feature;
    checkbox.checked = Boolean(currentSettings.features[key]);
  }
}

function renderAiCard() {
  const provider = normalizeProvider(currentAiStatus?.provider);
  const preset = getProviderPreset(provider);
  const providerLabel = currentAiStatus?.providerLabel || preset.label;
  const providerShortLabel = currentAiStatus?.providerShortLabel || preset.shortLabel;
  const activeModel = currentAiStatus?.activeModel || currentAiStatus?.model || '';
  const isKeySet = currentAiStatus?.apiKeyStatus === 'set';

  aiKeyBadge.textContent = isKeySet ? 'API Ready' : 'Key Unset';
  aiKeyBadge.classList.toggle('is-ready', isKeySet);
  aiKeyBadge.classList.toggle('is-unset', !isKeySet);

  const shortcut = currentAiStatus?.shortcut;
  aiShortcutBadge.textContent = shortcut || 'No Shortcut';
  aiShortcutBadge.title = shortcut
    ? `Shortcut: ${shortcut}`
    : 'Atur shortcut di chrome://extensions/shortcuts';

  popupApiKeyInput.placeholder = preset.keyPlaceholder || `Paste ${providerLabel} API Key...`;
  popupApiKeyInput.setAttribute('aria-label', `${providerLabel} API Key`);

  popupMaskedKey.textContent = isKeySet
    ? `${providerShortLabel}: ${currentAiStatus.maskedApiKey} (${activeModel})`
    : `${providerLabel}: Belum ada API Key`;
  popupClearKeyBtn.hidden = !isKeySet;

  aiShortcutHint.textContent = shortcut
    ? `Panggil/tutup jendela AI lewat ${shortcut}`
    : 'Atur shortcut di chrome://extensions/shortcuts';
}

function renderWhitelist() {
  const list = currentSettings.whitelist;
  const count = list.length;
  whitelistCountEl.textContent = `${count} ${count === 1 ? 'site' : 'sites'}`;

  whitelistListEl.textContent = '';
  if (count === 0) {
    whitelistEmptyEl.hidden = false;
    return;
  }

  whitelistEmptyEl.hidden = true;
  const matchedRule = currentRawHost ? findMatchingRule(currentRawHost, list) : null;

  for (const domain of list) {
    const li = document.createElement('li');
    li.className = 'whitelist-item';
    if (matchedRule && matchedRule === domain) {
      li.classList.add('is-active-match');
    }

    const left = document.createElement('span');
    left.className = 'whitelist-domain';

    if (matchedRule && matchedRule === domain) {
      const dot = document.createElement('span');
      dot.className = 'active-dot';
      dot.title = 'Matches current tab';
      left.appendChild(dot);
    }

    const text = document.createElement('span');
    text.className = 'whitelist-domain-text';
    text.textContent = domain;
    text.title = domain;
    left.appendChild(text);

    const removeBtn = document.createElement('button');
    removeBtn.type = 'button';
    removeBtn.className = 'remove-btn';
    removeBtn.textContent = '×';
    removeBtn.title = `Remove ${domain}`;
    removeBtn.setAttribute('aria-label', `Remove ${domain}`);
    removeBtn.addEventListener('click', () => handleRemoveDomain(domain));

    li.appendChild(left);
    li.appendChild(removeBtn);
    whitelistListEl.appendChild(li);
  }
}

function renderAll() {
  renderSiteCard();
  renderFeatures();
  renderAiCard();
  renderWhitelist();
}

async function handleToggleCurrentSite() {
  if (!currentRawHost || !currentNormalizedHost) {
    return;
  }
  const matchedRule = findMatchingRule(currentRawHost, currentSettings.whitelist);
  let nextWhitelist;
  let turnedOn = false;

  if (matchedRule) {
    nextWhitelist = currentSettings.whitelist.filter((item) => item !== matchedRule);
  } else {
    nextWhitelist = [currentNormalizedHost, ...currentSettings.whitelist];
    turnedOn = true;
  }

  currentSettings = await saveSettings({ whitelist: nextWhitelist });
  await notifyBackground({ type: 'SYNC_NOW' });
  lastInjectError = null;
  if (turnedOn && currentTabId !== null) {
    const inj = await notifyBackground({ type: 'INJECT_TAB', tabId: currentTabId });
    if (inj && !inj.ok) {
      lastInjectError = inj.error || 'Blocked';
    }
  }
  await refreshDiagnostics();
  showReloadNoticeIfSupported();
  renderAll();
}

async function handleRemoveDomain(domain) {
  const nextWhitelist = currentSettings.whitelist.filter((item) => item !== domain);
  const removedActiveMatch =
    currentRawHost && findMatchingRule(currentRawHost, currentSettings.whitelist) === domain;

  currentSettings = await saveSettings({ whitelist: nextWhitelist });
  await notifyBackground({ type: 'SYNC_NOW' });
  if (removedActiveMatch) {
    lastInjectError = null;
    showReloadNoticeIfSupported();
  }
  await refreshDiagnostics();
  renderAll();
}

async function handleFeatureChange(event) {
  const checkbox = event.currentTarget;
  const key = checkbox.dataset.feature;
  currentSettings = await saveSettings({
    features: { [key]: checkbox.checked },
  });
  await notifyBackground({ type: 'SYNC_NOW' });

  const activeProtected =
    currentRawHost && Boolean(findMatchingRule(currentRawHost, currentSettings.whitelist));
  if (activeProtected && currentTabId !== null) {
    if (checkbox.checked) {
      const inj = await notifyBackground({ type: 'INJECT_TAB', tabId: currentTabId });
      lastInjectError = inj && !inj.ok ? inj.error || 'Blocked' : null;
    }
    if (key !== 'aiAssistant') {
      showReloadNoticeIfSupported();
    }
  }
  await refreshDiagnostics();
  renderAll();
}

async function handleAddDomain(event) {
  event.preventDefault();
  showError('');

  const normalized = normalizeDomain(domainInput.value);
  if (!normalized) {
    showError('Enter a valid HTTP/HTTPS domain or URL (e.g. example.com).');
    return;
  }

  if (currentSettings.whitelist.includes(normalized)) {
    showError(`${normalized} is already in your whitelist.`);
    return;
  }

  const nextWhitelist = [normalized, ...currentSettings.whitelist];
  currentSettings = await saveSettings({ whitelist: nextWhitelist });
  domainInput.value = '';
  await notifyBackground({ type: 'SYNC_NOW' });

  if (currentRawHost && findMatchingRule(currentRawHost, [normalized]) && currentTabId !== null) {
    const inj = await notifyBackground({ type: 'INJECT_TAB', tabId: currentTabId });
    lastInjectError = inj && !inj.ok ? inj.error || 'Blocked' : null;
    showReloadNoticeIfSupported();
  }
  await refreshDiagnostics();
  renderAll();
}

async function handleSavePopupKey(event) {
  event.preventDefault();
  showAiFeedback('');

  const provider = normalizeProvider(currentAiStatus?.provider);
  const preset = getProviderPreset(provider);
  const key = normalizeApiKey(popupApiKeyInput.value);
  if (!key) {
    showAiFeedback(`Masukkan API Key ${preset.label} yang valid.`, true);
    return;
  }

  await saveAiApiKey(key, provider);
  popupApiKeyInput.value = '';
  await refreshAiStatus();
  renderAiCard();
  showAiFeedback('API Key tersimpan.');
}

async function handleClearPopupKey() {
  const provider = normalizeProvider(currentAiStatus?.provider);
  await clearAiApiKey(provider);
  await refreshAiStatus();
  renderAiCard();
  showAiFeedback('API Key dihapus.');
}

async function init() {
  const [tabs, settings, aiStatus] = await Promise.all([
    chrome.tabs.query({ active: true, currentWindow: true }),
    getSettings(),
    notifyBackground({ type: 'AI_GET_STATUS' }),
  ]);

  const activeTab = tabs[0];
  currentTabId = typeof activeTab?.id === 'number' ? activeTab.id : null;
  currentTabUrl = typeof activeTab?.url === 'string' ? activeTab.url : '';
  currentRawHost = extractRawHostname(activeTab?.url);
  currentNormalizedHost = currentRawHost ? normalizeDomain(currentRawHost) : null;
  currentSettings = settings;
  currentAiStatus = aiStatus && aiStatus.ok ? aiStatus : null;

  await refreshDiagnostics();

  siteToggleBtn.addEventListener('click', handleToggleCurrentSite);
  grantAccessBtn.addEventListener('click', async () => {
    const origin = currentDiagnostics?.originPattern;
    if (!origin || !chrome.permissions?.request) {
      return;
    }
    try {
      const granted = await chrome.permissions.request({ origins: [origin] });
      if (granted && currentTabId !== null) {
        lastInjectError = null;
        await notifyBackground({ type: 'SYNC_NOW' });
        const inj = await notifyBackground({ type: 'INJECT_TAB', tabId: currentTabId });
        if (inj && !inj.ok) {
          lastInjectError = inj.error || 'Blocked';
        }
        await refreshDiagnostics();
        renderAll();
      }
    } catch (err) {
      lastInjectError = String(err);
      renderSiteCard();
    }
  });
  addDomainForm.addEventListener('submit', handleAddDomain);
  domainInput.addEventListener('input', () => showError(''));

  for (const checkbox of featureCheckboxes) {
    checkbox.addEventListener('change', handleFeatureChange);
  }

  toggleKeyPanelBtn.addEventListener('click', () => {
    popupKeyForm.hidden = !popupKeyForm.hidden;
    if (!popupKeyForm.hidden) {
      popupApiKeyInput.focus();
    }
  });
  popupKeyForm.addEventListener('submit', handleSavePopupKey);
  popupClearKeyBtn.addEventListener('click', handleClearPopupKey);
  popupMoreAiBtn.addEventListener('click', () => {
    chrome.runtime.openOptionsPage();
  });

  reloadTabBtn.addEventListener('click', async () => {
    if (currentTabId !== null) {
      await chrome.tabs.reload(currentTabId);
      hasPendingReload = false;
      reloadBanner.hidden = true;
      window.close();
    }
  });

  openOptionsBtn.addEventListener('click', () => {
    chrome.runtime.openOptionsPage();
  });

  renderAll();
}

init();
