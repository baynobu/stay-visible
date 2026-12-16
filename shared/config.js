import { DEFAULT_AI_SETTINGS, sanitizeAiSettings } from './ai-config.js';

export const STORAGE_KEY = 'stayvisible_settings';
export const SCRIPT_ID = 'stayvisible-blocker';
export const WIDGET_SCRIPT_ID = 'stayvisible-ai-widget';

export const DEFAULT_SETTINGS = Object.freeze({
  whitelist: [],
  features: Object.freeze({
    visibility: true,
    focus: true,
    mouseLeave: true,
    copyPaste: true,
    iframes: true,
    aiAssistant: true,
  }),
  ai: DEFAULT_AI_SETTINGS,
});

/**
 * Checks whether a hostname string is a valid IPv4 address.
 */
export function isIpv4(host) {
  if (typeof host !== 'string' || !/^\d{1,3}(\.\d{1,3}){3}$/.test(host)) {
    return false;
  }
  const octets = host.split('.');
  return octets.every((part) => {
    if (part.length > 1 && part.startsWith('0')) {
      return false;
    }
    const num = Number(part);
    return Number.isInteger(num) && num >= 0 && num <= 255;
  });
}

/**
 * Normalizes a user-provided domain, wildcard, or URL into a canonical hostname.
 * Returns null for empty, malformed, or non-HTTP(S) inputs.
 */
export function normalizeDomain(input) {
  if (typeof input !== 'string') {
    return null;
  }
  const trimmed = input.trim();
  if (!trimmed || /\s/.test(trimmed)) {
    return null;
  }

  let candidate = trimmed;
  const schemeMatch = /^([a-z][a-z0-9+.-]*):\/\//i.exec(candidate);
  if (schemeMatch) {
    const scheme = schemeMatch[1].toLowerCase();
    if (scheme !== 'http' && scheme !== 'https') {
      return null;
    }
    const rest = candidate.slice(schemeMatch[0].length);
    candidate = `${scheme}://${rest.replace(/^\*\./, '')}`;
  } else {
    // Reject non-HTTP(S) schemed URIs such as about:blank, javascript:..., data:...
    // while allowing host:port values such as localhost:3000 or 127.0.0.1:8080.
    if (/^[a-z][a-z0-9+.-]*:/i.test(candidate) && !/^[a-z0-9.-]+:\d{1,5}(\/|$|\?|#)/i.test(candidate)) {
      return null;
    }
    candidate = `https://${candidate.replace(/^\*\./, '')}`;
  }

  let parsed;
  try {
    parsed = new URL(candidate);
  } catch {
    return null;
  }

  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    return null;
  }

  let host = parsed.hostname.toLowerCase().replace(/\.+$/, '');
  if (!host || host.length > 253) {
    return null;
  }

  if (host.startsWith('www.') && host.slice(4).includes('.')) {
    host = host.slice(4);
  }

  // Reject malformed dotted-quad strings like 999.999.999.999
  if (/^\d+(\.\d+){3}$/.test(host) && !isIpv4(host)) {
    return null;
  }

  if (!/^[a-z0-9-]+(\.[a-z0-9-]+)*$/.test(host)) {
    return null;
  }

  const labels = host.split('.');
  for (const label of labels) {
    if (!label || label.length > 63 || label.startsWith('-') || label.endsWith('-')) {
      return null;
    }
  }

  return host;
}

/**
 * Extracts the raw lowercase hostname from an HTTP(S) URL without stripping subdomains.
 * Returns null for non-HTTP(S) or invalid URLs.
 */
export function extractRawHostname(urlString) {
  if (typeof urlString !== 'string' || !urlString) {
    return null;
  }
  try {
    const url = new URL(urlString);
    if (url.protocol !== 'http:' && url.protocol !== 'https:') {
      return null;
    }
    const host = url.hostname.toLowerCase().replace(/\.+$/, '');
    return host || null;
  } catch {
    return null;
  }
}

/**
 * Finds the most specific matching whitelist rule for a hostname (exact or subdomain).
 */
export function findMatchingRule(hostname, whitelist) {
  if (typeof hostname !== 'string' || !hostname || !Array.isArray(whitelist)) {
    return null;
  }
  const normalizedHost = hostname.toLowerCase().replace(/\.+$/, '');
  let bestMatch = null;

  for (const entry of whitelist) {
    if (typeof entry !== 'string' || !entry) {
      continue;
    }
    const rule = entry.toLowerCase().replace(/\.+$/, '');
    if (normalizedHost === rule || normalizedHost.endsWith(`.${rule}`)) {
      if (!bestMatch || rule.length > bestMatch.length) {
        bestMatch = entry;
      }
    }
  }

  return bestMatch;
}

/**
 * Converts a normalized hostname into valid Chrome Extension match patterns.
 * Avoids ports and invalid subdomain wildcards for localhost or IPv4 addresses.
 */
export function hostnameToMatchPatterns(host) {
  const normalized = normalizeDomain(host);
  if (!normalized) {
    return [];
  }
  if (normalized === 'localhost' || isIpv4(normalized)) {
    return [`*://${normalized}/*`];
  }
  return [`*://${normalized}/*`, `*://*.${normalized}/*`];
}

/**
 * Builds a deduplicated array of Chrome match patterns from a whitelist.
 */
export function buildMatchPatterns(whitelist) {
  if (!Array.isArray(whitelist)) {
    return [];
  }
  const patterns = new Set();
  for (const entry of whitelist) {
    for (const pattern of hostnameToMatchPatterns(entry)) {
      patterns.add(pattern);
    }
  }
  return Array.from(patterns);
}

/**
 * Returns the ordered list of MAIN-world script files for enabled shields.
 */
export function getEnabledScriptFiles(features) {
  const merged = { ...DEFAULT_SETTINGS.features, ...(features || {}) };
  const files = [];
  if (merged.visibility) {
    files.push('scripts/block-visibility.js');
  }
  if (merged.focus) {
    files.push('scripts/block-focus.js');
  }
  if (merged.mouseLeave) {
    files.push('scripts/block-mouseleave.js');
  }
  if (merged.copyPaste) {
    files.push('scripts/block-copypaste.js');
  }
  return files;
}

/**
 * Sanitizes and merges partial settings with defaults.
 */
export function sanitizeSettings(raw) {
  const input = raw && typeof raw === 'object' ? raw : {};
  const whitelistSet = new Set();
  if (Array.isArray(input.whitelist)) {
    for (const item of input.whitelist) {
      const normalized = normalizeDomain(item);
      if (normalized) {
        whitelistSet.add(normalized);
      }
    }
  }

  const rawFeatures = input.features && typeof input.features === 'object' ? input.features : {};
  return {
    whitelist: Array.from(whitelistSet),
    features: {
      visibility:
        typeof rawFeatures.visibility === 'boolean'
          ? rawFeatures.visibility
          : DEFAULT_SETTINGS.features.visibility,
      focus:
        typeof rawFeatures.focus === 'boolean'
          ? rawFeatures.focus
          : DEFAULT_SETTINGS.features.focus,
      mouseLeave:
        typeof rawFeatures.mouseLeave === 'boolean'
          ? rawFeatures.mouseLeave
          : DEFAULT_SETTINGS.features.mouseLeave,
      copyPaste:
        typeof rawFeatures.copyPaste === 'boolean'
          ? rawFeatures.copyPaste
          : DEFAULT_SETTINGS.features.copyPaste,
      iframes:
        typeof rawFeatures.iframes === 'boolean'
          ? rawFeatures.iframes
          : DEFAULT_SETTINGS.features.iframes,
      aiAssistant:
        typeof rawFeatures.aiAssistant === 'boolean'
          ? rawFeatures.aiAssistant
          : DEFAULT_SETTINGS.features.aiAssistant,
    },
    ai: sanitizeAiSettings(input.ai),
  };
}

/**
 * Reads extension settings from chrome.storage.local merged with defaults.
 */
export async function getSettings() {
  const stored = await chrome.storage.local.get(STORAGE_KEY);
  return sanitizeSettings(stored?.[STORAGE_KEY]);
}

/**
 * Merges and persists extension settings to chrome.storage.local.
 */
export async function saveSettings(partialOrFull) {
  const current = await getSettings();
  const input = partialOrFull && typeof partialOrFull === 'object' ? partialOrFull : {};
  const next = sanitizeSettings({
    whitelist: Object.prototype.hasOwnProperty.call(input, 'whitelist')
      ? input.whitelist
      : current.whitelist,
    features: input.features
      ? { ...current.features, ...input.features }
      : current.features,
    ai: input.ai
      ? { ...current.ai, ...input.ai }
      : current.ai,
  });
  await chrome.storage.local.set({ [STORAGE_KEY]: next });
  return next;
}
