import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import vm from 'node:vm';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { fileURLToPath } from 'node:url';

const execFileAsync = promisify(execFile);
const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');

async function readText(relPath) {
  return fs.readFile(path.join(ROOT, relPath), 'utf8');
}

function createMemoryStorage(initial = {}) {
  const store = { ...initial };
  return {
    async get(keys) {
      if (!keys) {
        return { ...store };
      }
      if (typeof keys === 'string') {
        return keys in store ? { [keys]: store[keys] } : {};
      }
      if (Array.isArray(keys)) {
        const out = {};
        for (const k of keys) {
          if (k in store) {
            out[k] = store[k];
          }
        }
        return out;
      }
      return { ...store };
    },
    async set(obj) {
      Object.assign(store, obj);
    },
    async remove(keys) {
      const list = Array.isArray(keys) ? keys : [keys];
      for (const k of list) {
        delete store[k];
      }
    },
    _dump() {
      return { ...store };
    },
  };
}

// ---------------------------------------------------------------------------
// 1. Manifest & file integrity
// ---------------------------------------------------------------------------
test('manifest.json is valid MV3 v1.3.0 with tts, contextMenus, 3 commands, and existing assets', async () => {
  const raw = await readText('manifest.json');
  const manifest = JSON.parse(raw);

  assert.equal(manifest.manifest_version, 3);
  assert.equal(manifest.version, '1.3.0');
  assert.ok(manifest.permissions.includes('activeTab'));
  assert.ok(manifest.permissions.includes('storage'));
  assert.ok(manifest.permissions.includes('scripting'));
  assert.ok(manifest.permissions.includes('tabs'));
  assert.ok(manifest.permissions.includes('webNavigation'));
  assert.ok(manifest.permissions.includes('tts'));
  assert.ok(manifest.permissions.includes('contextMenus'));

  assert.equal(manifest.commands['toggle-ai-widget']?.suggested_key?.default, 'Alt+Shift+S');
  assert.equal(manifest.commands['whisper-analyze']?.suggested_key?.default, 'Alt+Shift+W');
  assert.equal(manifest.commands['clear-highlights']?.suggested_key?.default, 'Alt+Shift+H');

  const pathsToCheck = [
    manifest.background?.service_worker,
    manifest.action?.default_popup,
    manifest.options_ui?.page,
    ...Object.values(manifest.icons || {}),
    ...Object.values(manifest.action?.default_icon || {}),
    'shared/config.js',
    'shared/ai-config.js',
    'scripts/block-visibility.js',
    'scripts/block-focus.js',
    'scripts/block-mouseleave.js',
    'scripts/block-copypaste.js',
    'scripts/ai-widget.js',
  ].filter(Boolean);

  for (const rel of pathsToCheck) {
    const stat = await fs.stat(path.join(ROOT, rel));
    assert.ok(stat.isFile(), `Expected file to exist: ${rel}`);
  }
});

// ---------------------------------------------------------------------------
// 2. Syntax check across all JS files
// ---------------------------------------------------------------------------
test('all JS files pass Node syntax checks', async () => {
  const classicScripts = [
    'scripts/block-visibility.js',
    'scripts/block-focus.js',
    'scripts/block-mouseleave.js',
    'scripts/block-copypaste.js',
    'scripts/ai-widget.js',
  ];
  const moduleScripts = [
    'shared/config.js',
    'shared/ai-config.js',
    'background.js',
    'popup/popup.js',
    'options/options.js',
  ];

  for (const file of classicScripts) {
    await execFileAsync(process.execPath, ['--check', path.join(ROOT, file)]);
  }
  for (const file of moduleScripts) {
    const code = await readText(file);
    const { spawn } = await import('node:child_process');
    await new Promise((resolve, reject) => {
      const child = spawn(process.execPath, ['--input-type=module', '--check'], {
        stdio: ['pipe', 'pipe', 'pipe'],
      });
      let stderr = '';
      child.stderr.on('data', (d) => {
        stderr += d;
      });
      child.on('exit', (exitCode) => {
        if (exitCode === 0) {
          resolve();
        } else {
          reject(new Error(`Syntax error in ${file}: ${stderr}`));
        }
      });
      child.stdin.end(code);
    });
  }
});

// ---------------------------------------------------------------------------
// 3. DOM ID bindings & zero stale UI symbols
// ---------------------------------------------------------------------------
test('popup and options HTML/JS ID bindings match and contain no stale symbols', async () => {
  const pairs = [
    ['popup/popup.html', 'popup/popup.js'],
    ['options/options.html', 'options/options.js'],
  ];

  for (const [htmlRel, jsRel] of pairs) {
    const [html, js] = await Promise.all([readText(htmlRel), readText(jsRel)]);
    const htmlIds = new Set([...html.matchAll(/\bid="([^"]+)"/g)].map((m) => m[1]));
    const dynamicIds = new Set([...js.matchAll(/\.id\s*=\s*['"]([^'"]+)['"]/g)].map((m) => m[1]));
    const jsIds = new Set([...js.matchAll(/getElementById\(\s*['"]([^'"]+)['"]\s*\)/g)].map((m) => m[1]));
    assert.ok(jsIds.size >= 15, `Expected at least 15 DOM IDs in ${jsRel}`);
    for (const id of jsIds) {
      assert.ok(
        htmlIds.has(id) || dynamicIds.has(id),
        `Missing id="${id}" in ${htmlRel} referenced by ${jsRel}`
      );
    }
  }

  const uiFiles = [
    'popup/popup.html',
    'popup/popup.js',
    'options/options.html',
    'options/options.js',
    'scripts/ai-widget.js',
  ];
  const staleRegex = /sv-standby|standbyBtn|toggle-widget-btn|ai-start-minimized/;
  for (const rel of uiFiles) {
    const content = await readText(rel);
    assert.equal(staleRegex.test(content), false, `Found stale symbol in ${rel}`);
  }
});

// ---------------------------------------------------------------------------
// 4. shared/config.js & shared/ai-config.js unit tests
// ---------------------------------------------------------------------------
test('shared/config.js normalizes domains, rules, match patterns, and sanitizes settings', async () => {
  const config = await import('../shared/config.js');

  assert.equal(config.normalizeDomain('https://www.Example.COM/quiz?id=1'), 'example.com');
  assert.equal(config.normalizeDomain('*.sub.domain.id'), 'sub.domain.id');
  assert.equal(config.normalizeDomain('localhost:8080/test'), 'localhost');
  assert.equal(config.normalizeDomain('file:///C:/test.html'), null);
  assert.equal(config.normalizeDomain('javascript:alert(1)'), null);

  assert.equal(
    config.findMatchingRule('app.spectra.polinema.ac.id', ['polinema.ac.id', 'spectra.polinema.ac.id']),
    'spectra.polinema.ac.id'
  );
  assert.deepEqual(config.hostnameToMatchPatterns('localhost'), ['*://localhost/*']);
  assert.deepEqual(config.hostnameToMatchPatterns('127.0.0.1'), ['*://127.0.0.1/*']);
  assert.deepEqual(config.hostnameToMatchPatterns('example.com'), [
    '*://example.com/*',
    '*://*.example.com/*',
  ]);

  const sanitized = config.sanitizeSettings({
    whitelist: ['HTTPS://TryOut.id/exam', 'bad:scheme'],
    features: { visibility: false, aiAssistant: true },
    ai: { provider: 'openai', whisperVolume: 99, autoHideSeconds: 10 },
  });
  assert.deepEqual(sanitized.whitelist, ['tryout.id']);
  assert.equal(sanitized.features.visibility, false);
  assert.equal(sanitized.features.focus, true);
  assert.equal(sanitized.ai.provider, 'openai');
  assert.equal(sanitized.ai.whisperVolume, 1);
  assert.equal(sanitized.ai.autoHideSeconds, 10);
});

test('shared/ai-config.js supports multi-provider payloads, parsing, highlights, whisper summary, and isolated credentials', async () => {
  const memStorage = createMemoryStorage();
  globalThis.chrome = {
    storage: { local: memStorage },
  };

  const ai = await import('../shared/ai-config.js');

  // Model migrations & OpenAI normalizers
  assert.equal(ai.normalizeModelId('models/gemini-2.5-flash'), 'gemini-3.5-flash-lite');
  assert.equal(ai.normalizeModelId('gemini-2.5-pro'), 'gemini-3.8-flash');
  assert.equal(ai.normalizeOpenAiBaseUrl('https://api.groq.com/openai/v1///'), 'https://api.groq.com/openai/v1');
  assert.equal(ai.normalizeOpenAiBaseUrl('ftp://invalid.example'), ai.DEFAULT_OPENAI_BASE_URL);
  assert.equal(ai.normalizeOpenAiModelId('  llama-3.3-70b-versatile  '), 'llama-3.3-70b-versatile');
  assert.equal(ai.normalizeOpenAiModelId('bad model name'), ai.DEFAULT_OPENAI_MODEL);

  // Credentials isolation for both providers
  const savedGemini = await ai.saveAiApiKey('AIzaSyTestGeminiKey12345', 'gemini');
  assert.equal(savedGemini.geminiKeyStatus, 'set');
  assert.equal(savedGemini.openaiKeyStatus, 'unset');

  const savedOpenAi = await ai.saveAiApiKey('sk-proj-TestOpenAiKey9999', 'openai');
  assert.equal(savedOpenAi.geminiKeyStatus, 'set');
  assert.equal(savedOpenAi.openaiKeyStatus, 'set');

  const creds = await ai.getAiCredentials();
  assert.equal(creds.apiKey, 'AIzaSyTestGeminiKey12345');
  assert.equal(creds.openaiApiKey, 'sk-proj-TestOpenAiKey9999');

  const resolvedOpenAi = ai.resolveAiConfig(
    { ai: { provider: 'openai', openaiModel: 'gpt-4o-mini', openaiBaseUrl: 'https://api.openai.com/v1/' } },
    creds
  );
  assert.equal(resolvedOpenAi.provider, 'openai');
  assert.equal(resolvedOpenAi.apiKey, 'sk-proj-TestOpenAiKey9999');
  assert.equal(resolvedOpenAi.activeModel, 'gpt-4o-mini');

  await ai.clearAiApiKey('gemini');
  const afterClearGemini = await ai.getAiCredentials();
  assert.equal(afterClearGemini.apiKey, null);
  assert.equal(afterClearGemini.openaiApiKey, 'sk-proj-TestOpenAiKey9999');

  await ai.clearAiApiKey('openai');
  assert.deepEqual(memStorage._dump(), {});

  // Gemini payload with Vision & Highlights
  const sampleImage = ai.parseDataUrlImage('data:image/jpeg;base64,AQIDBA==');
  assert.deepEqual(sampleImage, { mimeType: 'image/jpeg', data: 'AQIDBA==' });

  const gemPayload = ai.buildPageAnalysisPayload({
    title: 'Ujian Matematika',
    url: 'https://tryout.id/soal',
    text: 'Jika x + 2 = 5 maka x = ... A. 2 B. 3',
    mode: 'smart',
    image: sampleImage,
    includeHighlights: true,
  });
  assert.equal(gemPayload.ok, true);
  assert.equal(gemPayload.usedVision, true);
  assert.match(gemPayload.body.system_instruction.parts[0].text, /\[\[HL:/);
  assert.equal(gemPayload.body.contents[0].parts[1].inline_data.mime_type, 'image/jpeg');

  // OpenAI payload with Vision & Highlights
  const oaiPayload = ai.buildOpenAiAnalysisPayload({
    title: 'Ujian Web',
    url: 'https://example.com',
    text: 'Protokol full-duplex adalah WebSocket.',
    mode: 'smart',
    model: 'gpt-4o-mini',
    image: sampleImage,
    includeHighlights: true,
  });
  assert.equal(oaiPayload.ok, true);
  assert.equal(oaiPayload.usedVision, true);
  assert.equal(oaiPayload.body.model, 'gpt-4o-mini');
  assert.equal(oaiPayload.body.messages[1].content[1].type, 'image_url');
  assert.match(oaiPayload.body.messages[1].content[1].image_url.url, /^data:image\/jpeg;base64,/);

  // Parsers & model extractors
  const parsedGem = ai.parseGeminiResponse({
    candidates: [{ content: { parts: [{ text: '**Jawaban: B** — 3' }] }, finishReason: 'STOP' }],
  });
  assert.equal(parsedGem.ok, true);
  assert.equal(parsedGem.text, '**Jawaban: B** — 3');

  const parsedOai = ai.parseOpenAiResponse({
    choices: [{ message: { content: '**Jawaban: WebSocket**\n- Mendukung komunikasi dua arah' }, finish_reason: 'stop' }],
  });
  assert.equal(parsedOai.ok, true);

  const extractedModels = ai.extractAvailableOpenAiModels({
    data: [{ id: 'gpt-4o-mini' }, { id: 'gpt-4o-mini' }, { id: 'llama-3.3-70b-versatile' }],
  });
  assert.deepEqual(
    extractedModels.map((m) => m.id),
    ['gpt-4o-mini', 'llama-3.3-70b-versatile']
  );

  // Highlight marker & whisper summary extraction
  const rawAnswer =
    '**Jawaban: B** — `WebSocket` menyediakan komunikasi full-duplex.\n- Hemat overhead koneksi\n[[HL: komunikasi dua arah full-duplex || WebSocket ]]';
  const { cleanText, highlights } = ai.extractHighlightMarkers(rawAnswer);
  assert.equal(cleanText.includes('[[HL:'), false);
  assert.deepEqual(highlights, ['komunikasi dua arah full-duplex', 'WebSocket']);

  const whisper = ai.extractWhisperSummary(rawAnswer);
  assert.equal(whisper.includes('**'), false);
  assert.equal(whisper.includes('`'), false);
  assert.equal(whisper.includes('[[HL:'), false);
  assert.ok(whisper.startsWith('Jawaban: B — WebSocket menyediakan komunikasi full-duplex.'));
});

test('shared/ai-config.js handles Gemini 503 retry, fallback to gemini-3.5-flash-lite, and AbortSignal', async () => {
  const ai = await import('../shared/ai-config.js');

  assert.equal(ai.GEMINI_FALLBACK_MODEL, 'gemini-3.5-flash-lite');
  assert.equal(ai.isRetryableGeminiError({ ok: false, status: 503 }), true);
  assert.equal(ai.isRetryableGeminiError({ ok: false, status: 502 }), true);
  assert.equal(ai.isRetryableGeminiError({ ok: false, status: 504 }), true);
  assert.equal(ai.isRetryableGeminiError({ ok: false, status: 429 }), false);
  assert.equal(ai.isRetryableGeminiError({ ok: true, status: 200 }), false);

  // 1) Immediate success -> 1 call, no retry/fallback
  const calls1 = [];
  const res1 = await ai.executeGeminiWithFallback({
    model: 'gemini-3.8-flash',
    retryDelayMs: 0,
    requestFn: async (m) => {
      calls1.push(m);
      return { ok: true, text: 'OK' };
    },
  });
  assert.deepEqual(calls1, ['gemini-3.8-flash']);
  assert.equal(res1.ok, true);
  assert.equal(res1.usedModel, 'gemini-3.8-flash');
  assert.equal(res1.retried, false);
  assert.equal(res1.fallbackFrom, null);

  // 2) 503 -> retry succeeds on primary
  const calls2 = [];
  const res2 = await ai.executeGeminiWithFallback({
    model: 'gemini-3.8-flash',
    retryDelayMs: 0,
    requestFn: async (m) => {
      calls2.push(m);
      if (calls2.length === 1) return { ok: false, status: 503, error: 'overloaded' };
      return { ok: true, text: 'Recovered' };
    },
  });
  assert.deepEqual(calls2, ['gemini-3.8-flash', 'gemini-3.8-flash']);
  assert.equal(res2.ok, true);
  assert.equal(res2.usedModel, 'gemini-3.8-flash');
  assert.equal(res2.retried, true);
  assert.equal(res2.fallbackFrom, null);

  // 3) 503 x2 on gemini-3.8-flash -> fallback to gemini-3.5-flash-lite succeeds
  const calls3 = [];
  const res3 = await ai.executeGeminiWithFallback({
    model: 'gemini-3.8-flash',
    retryDelayMs: 0,
    requestFn: async (m) => {
      calls3.push(m);
      if (m === 'gemini-3.8-flash') return { ok: false, status: 503, error: 'overloaded' };
      return { ok: true, text: 'Fallback OK' };
    },
  });
  assert.deepEqual(calls3, ['gemini-3.8-flash', 'gemini-3.8-flash', 'gemini-3.5-flash-lite']);
  assert.equal(res3.ok, true);
  assert.equal(res3.usedModel, 'gemini-3.5-flash-lite');
  assert.equal(res3.fallbackFrom, 'gemini-3.8-flash');
  assert.equal(res3.retried, true);

  // 4) 503 x2 when primary is already gemini-3.5-flash-lite -> stops after 2 calls
  const calls4 = [];
  const res4 = await ai.executeGeminiWithFallback({
    model: 'gemini-3.5-flash-lite',
    retryDelayMs: 0,
    requestFn: async (m) => {
      calls4.push(m);
      return { ok: false, status: 503, error: 'still overloaded' };
    },
  });
  assert.deepEqual(calls4, ['gemini-3.5-flash-lite', 'gemini-3.5-flash-lite']);
  assert.equal(res4.ok, false);
  assert.equal(res4.usedModel, 'gemini-3.5-flash-lite');
  assert.equal(res4.fallbackFrom, null);
  assert.equal(res4.retried, true);

  // 5) Non-retryable 401 / 429 -> 1 call, no retry/fallback
  for (const status of [401, 429]) {
    const calls5 = [];
    const res5 = await ai.executeGeminiWithFallback({
      model: 'gemini-3.8-flash',
      retryDelayMs: 0,
      requestFn: async (m) => {
        calls5.push(m);
        return { ok: false, status, error: `HTTP ${status}` };
      },
    });
    assert.deepEqual(calls5, ['gemini-3.8-flash']);
    assert.equal(res5.ok, false);
    assert.equal(res5.retried, false);
    assert.equal(res5.fallbackFrom, null);
  }

  // 6) Aborted AbortSignal during backoff delay rejects with AbortError
  const abortCtrl = new AbortController();
  setTimeout(() => abortCtrl.abort(), 5);
  await assert.rejects(
    () =>
      ai.executeGeminiWithFallback({
        model: 'gemini-3.8-flash',
        retryDelayMs: 5000,
        signal: abortCtrl.signal,
        requestFn: async () => ({ ok: false, status: 503, error: 'overloaded' }),
      }),
    (err) => err && err.name === 'AbortError'
  );
});

// ---------------------------------------------------------------------------
// 5. MAIN-world shield scripts sandbox verification + zero stayvisible leaks
// ---------------------------------------------------------------------------
test('MAIN-world scripts block leaks, set __ctx_state_v2 bitmask, use adoptedStyleSheets, and leak zero stayvisible strings', async () => {
  const scriptFiles = [
    'scripts/block-visibility.js',
    'scripts/block-focus.js',
    'scripts/block-mouseleave.js',
    'scripts/block-copypaste.js',
  ];

  const sources = await Promise.all(scriptFiles.map((f) => readText(f)));
  for (let i = 0; i < scriptFiles.length; i += 1) {
    assert.equal(
      /stayvisible/i.test(sources[i]),
      false,
      `${scriptFiles[i]} must not contain any 'stayvisible' identifier or comment`
    );
  }

  class MockEventTarget {
    constructor() {
      this._listeners = new Map();
    }
    addEventListener(type, fn, opts) {
      const key = String(type).toLowerCase();
      if (!this._listeners.has(key)) {
        this._listeners.set(key, []);
      }
      this._listeners.get(key).push({ fn, capture: typeof opts === 'boolean' ? opts : Boolean(opts?.capture) });
    }
    removeEventListener(type, fn, opts) {
      const key = String(type).toLowerCase();
      const cap = typeof opts === 'boolean' ? opts : Boolean(opts?.capture);
      const list = this._listeners.get(key) || [];
      this._listeners.set(
        key,
        list.filter((item) => !(item.fn === fn && item.capture === cap))
      );
    }
    dispatchEvent(event) {
      const key = String(event.type).toLowerCase();
      event.target = event.target || this;
      let stoppedImmediate = false;
      event.stopImmediatePropagation = () => {
        stoppedImmediate = true;
      };
      event.stopPropagation = () => {};
      const list = [...(this._listeners.get(key) || [])];
      const ordered = [
        ...list.filter((l) => l.capture),
        ...list.filter((l) => !l.capture),
      ];
      for (const entry of ordered) {
        if (stoppedImmediate) {
          break;
        }
        if (typeof entry.fn === 'function') {
          entry.fn.call(this, event);
        } else if (entry.fn && typeof entry.fn.handleEvent === 'function') {
          entry.fn.handleEvent(event);
        }
      }
      return !event.defaultPrevented;
    }
  }

  class MockDocument extends MockEventTarget {}
  class MockWindow extends MockEventTarget {}
  class MockHTMLElement extends MockEventTarget {}
  class MockScreen {}
  class MockCSSStyleSheet {
    constructor() {
      this.cssText = '';
    }
    replaceSync(text) {
      this.cssText = String(text);
    }
  }

  let realHasFocus = true;
  MockDocument.prototype.hasFocus = () => realHasFocus;

  const doc = new MockDocument();
  doc.readyState = 'complete';
  doc.adoptedStyleSheets = [];
  const createdStyles = [];
  const strippedElements = [];
  const makeEl = (tagName) => {
    const el = new MockHTMLElement();
    el.tagName = tagName;
    el.attrs = { oncopy: 'return false', onpaste: 'return false' };
    el.removeAttribute = (name) => {
      delete el.attrs[name];
    };
    return el;
  };
  doc.documentElement = makeEl('HTML');
  doc.body = makeEl('BODY');
  const trapChild = makeEl('DIV');
  strippedElements.push(doc.documentElement, doc.body, trapChild);
  doc.querySelectorAll = () => [trapChild];
  doc.head = {
    appendChild(node) {
      createdStyles.push(node);
    },
  };
  doc.createElement = (tag) => ({ tagName: tag.toUpperCase(), textContent: '' });

  const win = new MockWindow();
  win.window = win;
  win.document = doc;
  win.Document = MockDocument;
  win.EventTarget = MockEventTarget;
  win.HTMLElement = MockHTMLElement;
  win.Screen = MockScreen;
  win.CSSStyleSheet = MockCSSStyleSheet;
  win.DOMException = class MockDOMException extends Error {
    constructor(msg, name) {
      super(msg);
      this.name = name;
    }
  };
  win.getScreenDetails = async () => ({ screens: [] });
  win.IdleDetector = { requestPermission: async () => 'granted' };
  win.Set = Set;
  win.Map = Map;
  win.WeakMap = WeakMap;
  win.Symbol = Symbol;
  win.Object = Object;
  win.Function = Function;
  win.Error = Error;

  const context = vm.createContext(win);
  for (let i = 0; i < scriptFiles.length; i += 1) {
    vm.runInContext(sources[i], context, { filename: scriptFiles[i] });
  }

  // Verify bitmask flags & zero stayvisible leakage
  const stateSym = Symbol.for('__ctx_state_v2');
  assert.equal(win[stateSym].flags, 15);
  assert.equal(
    Object.getOwnPropertyNames(win).some((k) => /stayvisible/i.test(k)),
    false
  );
  assert.equal(
    Object.getOwnPropertySymbols(win).some((s) => /stayvisible/i.test(String(s))),
    false
  );

  // Verify adoptedStyleSheets was used and zero <style> tags were added to DOM
  assert.equal(doc.adoptedStyleSheets.length, 1);
  assert.match(doc.adoptedStyleSheets[0].cssText, /user-select:\s*text\s*!important/);
  assert.equal(createdStyles.length, 0);
  assert.equal(trapChild.attrs.oncopy, undefined);

  // Verify visibility spoofing + getter .name + [native code]
  assert.equal(doc.hidden, false);
  assert.equal(doc.visibilityState, 'visible');
  assert.equal(new MockScreen().isExtended, false);
  const hiddenGetter = Object.getOwnPropertyDescriptor(MockDocument.prototype, 'hidden').get;
  assert.equal(hiddenGetter.name, 'get hidden');
  assert.equal(Function.prototype.toString.call(hiddenGetter), 'function get hidden() { [native code] }');

  await assert.rejects(() => win.getScreenDetails(), { name: 'NotAllowedError' });
  assert.equal(await win.IdleDetector.requestPermission(), 'denied');

  // Verify focus/focusout blocking while preserving in-page input blur and removeEventListener
  let docFocusoutLeaks = 0;
  let winBlurLeaks = 0;
  let inputBlurCount = 0;
  let removableCount = 0;

  const docFocusOutTracker = () => {
    docFocusoutLeaks += 1;
  };
  const removableTracker = () => {
    removableCount += 1;
  };
  doc.addEventListener('focusout', docFocusOutTracker);
  doc.addEventListener('focusout', removableTracker);
  doc.removeEventListener('focusout', removableTracker);
  win.addEventListener('blur', () => {
    winBlurLeaks += 1;
  });

  const inputEl = makeEl('INPUT');
  inputEl.addEventListener('blur', () => {
    inputBlurCount += 1;
  });

  // Simulate Alt+Tab / tab switch when focus leaves document (relatedTarget=null)
  realHasFocus = false;
  assert.equal(doc.hasFocus(), true);
  win.dispatchEvent({ type: 'blur', target: win });
  const exitBtn = makeEl('BUTTON');
  doc.dispatchEvent({ type: 'focusout', target: exitBtn, relatedTarget: null });
  assert.equal(winBlurLeaks, 0);
  assert.equal(docFocusoutLeaks, 0);

  // Simulate normal in-page focus move from input to another element
  realHasFocus = true;
  const otherInput = makeEl('INPUT');
  inputEl.dispatchEvent({ type: 'blur', target: inputEl, relatedTarget: otherInput });
  doc.dispatchEvent({ type: 'focusout', target: inputEl, relatedTarget: otherInput });
  assert.equal(inputBlurCount, 1);
  assert.equal(docFocusoutLeaks, 1);
  assert.equal(removableCount, 0);

  // Verify copy/paste & shortcut blocking
  let copyTrapFired = 0;
  let shortcutTrapFired = 0;
  win.addEventListener('copy', () => {
    copyTrapFired += 1;
  });
  win.addEventListener('keydown', () => {
    shortcutTrapFired += 1;
  });
  win.dispatchEvent({ type: 'copy', target: trapChild });
  win.dispatchEvent({ type: 'keydown', ctrlKey: true, key: 'c', target: trapChild });
  assert.equal(copyTrapFired, 0);
  assert.equal(shortcutTrapFired, 0);
});

// ---------------------------------------------------------------------------
// 6. scripts/ai-widget.js sandbox verification
// ---------------------------------------------------------------------------
test('scripts/ai-widget.js stays hidden on load, uses stealth DOM, viewport-first extractor, CSS Custom Highlights, and auto-hide', async () => {
  const widgetCode = await readText('scripts/ai-widget.js');

  function makeElement(tagName = 'DIV') {
    const el = {
      tagName: String(tagName).toUpperCase(),
      nodeType: 1,
      children: [],
      childNodes: [],
      attributes: new Map(),
      style: {
        _props: new Map(),
        setProperty(k, v) {
          this._props.set(k, v);
        },
        getPropertyValue(k) {
          return this._props.get(k) || '';
        },
      },
      _textContent: '',
      _className: '',
      _id: '',
      hidden: false,
      disabled: false,
      value: '',
      _listeners: new Map(),
      get id() {
        return this._id;
      },
      set id(v) {
        this._id = String(v);
      },
      get className() {
        return this._className;
      },
      set className(v) {
        this._className = String(v);
      },
      classList: {
        _set: new Set(),
        add(c) {
          this._set.add(c);
        },
        remove(c) {
          this._set.delete(c);
        },
        toggle(c, force) {
          if (force === undefined) {
            if (this._set.has(c)) this._set.delete(c);
            else this._set.add(c);
          } else if (force) {
            this._set.add(c);
          } else {
            this._set.delete(c);
          }
        },
        contains(c) {
          return this._set.has(c);
        },
      },
      setAttribute(k, v) {
        this.attributes.set(k, String(v));
      },
      getAttribute(k) {
        return this.attributes.get(k) ?? null;
      },
      appendChild(child) {
        child.parentNode = this;
        child.parentElement = this;
        this.children.push(child);
        this.childNodes.push(child);
        return child;
      },
      append(...items) {
        for (const it of items) {
          this.appendChild(typeof it === 'string' ? makeTextNode(it) : it);
        }
      },
      remove() {
        if (this.parentNode) {
          this.parentNode.children = this.parentNode.children.filter((c) => c !== this);
        }
      },
      contains(target) {
        if (target === this) return true;
        return this.children.some((c) => c === target || (c.contains && c.contains(target)));
      },
      closest() {
        return null;
      },
      addEventListener(type, fn) {
        if (!this._listeners.has(type)) this._listeners.set(type, []);
        this._listeners.get(type).push(fn);
      },
      removeEventListener(type, fn) {
        if (!this._listeners.has(type)) return;
        this._listeners.set(
          type,
          this._listeners.get(type).filter((f) => f !== fn)
        );
      },
      dispatchEvent(ev) {
        for (const fn of this._listeners.get(ev.type) || []) {
          fn.call(this, ev);
        }
      },
      attachShadow({ mode }) {
        const shadowRoot = makeElement('#shadow-root');
        shadowRoot.mode = mode;
        el._shadow = shadowRoot;
        return shadowRoot;
      },
      get textContent() {
        if (this.childNodes.length === 0) return this._textContent;
        return this.childNodes.map((c) => c.textContent || '').join('');
      },
      set textContent(v) {
        this._textContent = String(v);
        this.children = [];
        this.childNodes = [];
      },
    };
    return el;
  }

  function makeTextNode(text) {
    return {
      nodeType: 3,
      nodeValue: String(text),
      textContent: String(text),
      parentElement: null,
      parentNode: null,
    };
  }

  const rootEl = makeElement('HTML');
  const bodyEl = makeElement('BODY');
  const mainEl = makeElement('MAIN');
  mainEl.innerText = 'Pertanyaan ujian: Protokol mana yang mendukung full-duplex di atas satu koneksi TCP?';
  const mainTextNode = makeTextNode(mainEl.innerText);
  mainTextNode.parentElement = mainEl;
  mainEl.getBoundingClientRect = () => ({ top: 100, bottom: 220, height: 120 });
  mainEl.appendChild(mainTextNode);
  bodyEl.appendChild(mainEl);
  rootEl.appendChild(bodyEl);

  const texEl = makeElement('ANNOTATION');
  texEl.textContent = 'x^2 + y^2 = r^2';

  const highlightsMap = new Map();
  class MockHighlight {
    constructor(...ranges) {
      this.ranges = ranges;
      this.size = ranges.length;
    }
  }
  class MockCSSStyleSheet {
    constructor() {
      this.cssText = '';
    }
    replaceSync(text) {
      this.cssText = String(text);
    }
  }

  const scheduledTimers = [];
  const runtimeMessagesSent = [];
  let messageListener = null;

  const mockDoc = {
    documentElement: rootEl,
    body: bodyEl,
    head: makeElement('HEAD'),
    title: 'Ujian Contoh',
    adoptedStyleSheets: [],
    _listeners: new Map(),
    createElement: (tag) => makeElement(tag),
    createTextNode: (t) => makeTextNode(t),
    createRange: () => ({
      setStart(node, offset) {
        this.startContainer = node;
        this.startOffset = offset;
      },
      setEnd(node, offset) {
        this.endContainer = node;
        this.endOffset = offset;
      },
    }),
    createTreeWalker: (_root, _filter, filterObj) => {
      const nodes = [];
      const walk = (n) => {
        if (n.nodeType === 3) {
          if (!filterObj || filterObj.acceptNode(n) === 1) {
            nodes.push(n);
          }
          return;
        }
        for (const ch of n.childNodes || []) {
          walk(ch);
        }
      };
      walk(_root);
      let idx = 0;
      return {
        nextNode() {
          return idx < nodes.length ? nodes[idx++] : null;
        },
      };
    },
    querySelector: (sel) => (sel === 'main' ? mainEl : null),
    querySelectorAll: (sel) => {
      if (sel === 'annotation[encoding="application/x-tex"]') return [texEl];
      return [];
    },
    addEventListener(type, fn) {
      if (!this._listeners.has(type)) this._listeners.set(type, []);
      this._listeners.get(type).push(fn);
    },
    removeEventListener() {},
  };

  const sandbox = {
    window: null,
    document: mockDoc,
    location: { href: 'https://exam.example.com/q/1' },
    NodeFilter: { SHOW_TEXT: 4, FILTER_ACCEPT: 1, FILTER_REJECT: 2 },
    CSS: { highlights: highlightsMap },
    Highlight: MockHighlight,
    CSSStyleSheet: MockCSSStyleSheet,
    innerHeight: 800,
    getComputedStyle: () => ({ display: 'block', visibility: 'visible', opacity: '1' }),
    getSelection: () => ({ toString: () => '' }),
    requestAnimationFrame: (fn) => fn(),
    chrome: {
      runtime: {
        onMessage: {
          addListener(fn) {
            messageListener = fn;
          },
          removeListener() {},
        },
        async sendMessage(msg) {
          runtimeMessagesSent.push(msg);
          if (msg.type === 'AI_GET_STATUS') {
            return {
              ok: true,
              provider: 'gemini',
              apiKeyStatus: 'set',
              model: 'gemini-3.5-flash-lite',
              activeModel: 'gemini-3.5-flash-lite',
              autoAnalyze: true,
              useVision: true,
              enableWhisper: true,
              enableHighlight: true,
              highlightStyle: 'thin',
              highlightColor: 'violet',
              widgetOpacity: 0.8,
              widgetCompact: true,
              autoHideSeconds: 5,
              shortcut: 'Alt+Shift+S',
            };
          }
          if (msg.type === 'AI_CAPTURE_VISIBLE_TAB') {
            return { ok: true, captureId: 'cap-1' };
          }
          if (msg.type === 'AI_ANALYZE_PAGE') {
            return {
              ok: true,
              text: '**Jawaban: WebSocket**\n- Full-duplex TCP',
              whisperText: 'Jawaban: WebSocket',
              highlights: ['full-duplex'],
              model: 'gemini-3.5-flash-lite',
              fallbackFrom: 'gemini-3.8-flash',
              analyzedChars: 120,
              usedVision: true,
            };
          }
          return { ok: true };
        },
      },
    },
    setTimeout(fn, ms) {
      const id = scheduledTimers.length + 1;
      scheduledTimers.push({ id, fn, ms, cleared: false });
      return id;
    },
    clearTimeout(id) {
      const entry = scheduledTimers.find((t) => t.id === id);
      if (entry) entry.cleared = true;
    },
    setInterval() {
      return 1;
    },
    clearInterval() {},
    addEventListener() {},
    removeEventListener() {},
    Set,
    Map,
    RegExp,
    Error,
    Number,
    String,
    Boolean,
    Array,
    Object,
    Promise,
  };
  sandbox.window = sandbox;

  const ctx = vm.createContext(sandbox);
  vm.runInContext(widgetCode, ctx, { filename: 'scripts/ai-widget.js' });

  // Wait for init() promise chain
  await new Promise((r) => setTimeout(r, 25));

  // Host appended to documentElement must have no stayvisible ID/attribute and stay hidden
  const mountedHost = rootEl.children.find((c) => c._shadow);
  assert.ok(mountedHost, 'Widget host should be mounted');
  assert.equal(mountedHost.id, '');
  assert.equal(mountedHost.style.display, 'none');
  assert.equal(
    runtimeMessagesSent.some((m) => m.type === 'AI_ANALYZE_PAGE'),
    false,
    'Must NOT auto-analyze on page load'
  );

  // Silent context extraction should include viewport main text + KaTeX formula
  let extractResp = null;
  messageListener({ type: 'WIDGET_EXTRACT_CONTEXT' }, null, (r) => {
    extractResp = r;
  });
  assert.equal(extractResp.ok, true);
  assert.match(extractResp.text, /full-duplex/);
  assert.match(extractResp.text, /\[Formula TeX Terdeteksi\]\nx\^2 \+ y\^2 = r\^2/);

  // Toggle open via shortcut -> captures screenshot, analyzes, applies CSS Highlight, compact & opacity
  let toggleResp = null;
  messageListener({ type: 'WIDGET_TOGGLE' }, null, (r) => {
    toggleResp = r;
  });
  assert.equal(toggleResp.uiState, 'open');

  await new Promise((r) => setTimeout(r, 40));

  assert.equal(mountedHost.style.display, '');
  const panelEl = mountedHost._shadow.children[1].children[0];
  assert.equal(panelEl.classList.contains('is-compact'), true);
  assert.equal(panelEl.style.getPropertyValue('--sv-opacity'), '0.8');
  const metaBarEl = panelEl.children[4];
  assert.match(metaBarEl.children[0].textContent, /fallback dari gemini-3\.8-flash/);

  // CSS Custom Highlights applied via adoptedStyleSheets without mutating DOM
  assert.equal(highlightsMap.has('hl-m'), true);
  assert.equal(highlightsMap.get('hl-m').size, 1);
  assert.equal(mockDoc.adoptedStyleSheets.length, 1);
  assert.match(mockDoc.adoptedStyleSheets[0].cssText, /::highlight\(hl-m\)/);

  // Auto-hide timer should have been scheduled for 5000ms and hide the widget when fired
  const autoHideJob = scheduledTimers.find((t) => t.ms === 5000 && !t.cleared);
  assert.ok(autoHideJob, 'Auto-hide timer should be scheduled for 5000ms');
  autoHideJob.fn();
  assert.equal(mountedHost.style.display, 'none');

  // Clear highlights via runtime message
  let clearResp = null;
  messageListener({ type: 'WIDGET_CLEAR_HIGHLIGHTS' }, null, (r) => {
    clearResp = r;
  });
  assert.equal(clearResp.ok, true);
  assert.equal(highlightsMap.has('hl-m'), false);

  // Silent whisper flow: WIDGET_APPLY_HIGHLIGHTS works while widget remains hidden
  let silentHlResp = null;
  messageListener(
    { type: 'WIDGET_APPLY_HIGHLIGHTS', highlights: ['full-duplex'], style: 'soft', color: 'emerald' },
    null,
    (r) => {
      silentHlResp = r;
    }
  );
  assert.equal(silentHlResp.ok, true);
  assert.equal(silentHlResp.highlightCount, 1);
  assert.equal(mountedHost.style.display, 'none');
  assert.equal(highlightsMap.has('hl-m'), true);
});

// ---------------------------------------------------------------------------
// 9. Dedicated providers, auto Base URL, all-questions mode, timeout & widget features
// ---------------------------------------------------------------------------
test('dedicated AI providers auto-set base URLs, isolate keys, support all-questions mode and configurable timeout', async () => {
  const memStorage = createMemoryStorage();
  globalThis.chrome = {
    storage: { local: memStorage },
  };

  const ai = await import('../shared/ai-config.js');

  // Verify dedicated providers and auto base URLs
  for (const [id, expectedUrl] of [
    ['groq', 'https://api.groq.com/openai/v1'],
    ['openrouter', 'https://openrouter.ai/api/v1'],
    ['deepseek', 'https://api.deepseek.com/v1'],
    ['mistral', 'https://api.mistral.ai/v1'],
    ['cerebras', 'https://api.cerebras.ai/v1'],
  ]) {
    const preset = ai.getProviderPreset(id);
    assert.equal(preset.defaultBaseUrl, expectedUrl);
    assert.equal(preset.lockedBaseUrl, true);
    assert.equal(ai.isGeminiProvider(id), false);

    await ai.saveAiApiKey(`key-${id}-123456`, id);
    const creds = await ai.getAiCredentials();
    const resolved = ai.resolveAiConfig(
      { ai: { provider: id, requestTimeoutSeconds: 60, autoHideOnAnswerClick: true } },
      creds
    );
    assert.equal(resolved.endpointBase, expectedUrl);
    assert.equal(resolved.apiKey, `key-${id}-123456`);
    assert.equal(resolved.requestTimeoutSeconds, 60);
    assert.equal(resolved.requestTimeoutMs, 60000);
    assert.equal(resolved.autoHideOnAnswerClick, true);
  }

  // all-questions prompt mode
  const allQPayload = ai.buildOpenAiAnalysisPayload({
    title: 'Ujian Akhir',
    url: 'https://exam.example/quiz',
    text: '1. Ibu kota Indonesia? A. Jakarta B. Bandung\n2. 2+2=? A. 3 B. 4',
    mode: 'all-questions',
    model: 'llama-3.3-70b-versatile',
  });
  assert.equal(allQPayload.ok, true);
  assert.match(allQPayload.body.messages[0].content, /batch exam and quiz solver/i);
  assert.match(allQPayload.body.messages[1].content, /SELURUH soal/);
});
