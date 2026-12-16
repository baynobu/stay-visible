(() => {
  'use strict';

  const FLAG = 8;
  const STATE_SYM = Symbol.for('__ctx_state_v2');
  let ctxState = window[STATE_SYM];
  if (!ctxState || typeof ctxState !== 'object') {
    ctxState = { flags: 0, nativeStrings: new WeakMap(), toStringPatched: false };
    try {
      Object.defineProperty(window, STATE_SYM, {
        value: ctxState,
        configurable: false,
        enumerable: false,
        writable: false,
      });
    } catch {
      window[STATE_SYM] = ctxState;
    }
  }
  if (!ctxState.nativeStrings) {
    ctxState.nativeStrings = new WeakMap();
  }
  if (ctxState.flags & FLAG) {
    return;
  }
  ctxState.flags |= FLAG;

  const nativeStrings = ctxState.nativeStrings;
  if (!ctxState.toStringPatched) {
    ctxState.toStringPatched = true;
    try {
      const origToString = Function.prototype.toString;
      const wrappedToString = function toString() {
        if (typeof this === 'function' && nativeStrings.has(this)) {
          return nativeStrings.get(this);
        }
        return origToString.call(this);
      };
      nativeStrings.set(wrappedToString, 'function toString() { [native code] }');
      Object.defineProperty(Function.prototype, 'toString', {
        value: wrappedToString,
        configurable: true,
        enumerable: false,
        writable: true,
      });
    } catch {
      // Ignore if Function.prototype is frozen
    }
  }

  const markNative = (fn, signature, fnName) => {
    if (typeof fn === 'function') {
      if (fnName) {
        try {
          Object.defineProperty(fn, 'name', { value: fnName, configurable: true });
        } catch {
          // Ignore non-configurable name
        }
      }
      if (nativeStrings) {
        nativeStrings.set(fn, signature);
      }
    }
    return fn;
  };

  const origAddEventListener = EventTarget.prototype.addEventListener;
  const BLOCKED_EVENTS = new Set(['copy', 'cut', 'paste', 'contextmenu', 'selectstart']);
  const INLINE_ATTRS = ['oncopy', 'oncut', 'onpaste', 'oncontextmenu', 'onselectstart'];
  const CTRL_SHORTCUT_KEYS = new Set(['c', 'v', 'x', 'a']);

  const suppressClipboardTrap = (event) => {
    if (!event) {
      return;
    }
    if (typeof event.stopImmediatePropagation === 'function') {
      event.stopImmediatePropagation();
    }
  };

  const suppressShortcutTrap = (event) => {
    if (!event) {
      return;
    }
    if ((event.ctrlKey || event.metaKey) && !event.altKey && typeof event.key === 'string') {
      if (CTRL_SHORTCUT_KEYS.has(event.key.toLowerCase())) {
        if (typeof event.stopImmediatePropagation === 'function') {
          event.stopImmediatePropagation();
        }
      }
    }
  };

  for (const eventName of BLOCKED_EVENTS) {
    origAddEventListener.call(window, eventName, suppressClipboardTrap, { capture: true });
  }
  origAddEventListener.call(window, 'keydown', suppressShortcutTrap, { capture: true });

  const handlerStorage = new WeakMap();
  const defineNoopHandler = (target, prop) => {
    if (!target) {
      return;
    }
    const getter = markNative(
      function () {
        if (!this || (typeof this !== 'object' && typeof this !== 'function')) {
          return null;
        }
        const map = handlerStorage.get(this);
        return map && Object.prototype.hasOwnProperty.call(map, prop) ? map[prop] : null;
      },
      `function get ${prop}() { [native code] }`,
      `get ${prop}`
    );

    const setter = markNative(
      function (val) {
        if (!this || (typeof this !== 'object' && typeof this !== 'function')) {
          return;
        }
        let map = handlerStorage.get(this);
        if (!map) {
          map = Object.create(null);
          handlerStorage.set(this, map);
        }
        map[prop] = typeof val === 'function' ? val : null;
      },
      `function set ${prop}() { [native code] }`,
      `set ${prop}`
    );

    try {
      Object.defineProperty(target, prop, {
        get: getter,
        set: setter,
        enumerable: true,
        configurable: true,
      });
    } catch {
      // Ignore non-configurable properties
    }
  };

  for (const prop of INLINE_ATTRS) {
    defineNoopHandler(window, prop);
    if (typeof Document !== 'undefined') {
      defineNoopHandler(Document.prototype, prop);
    }
    if (typeof HTMLElement !== 'undefined') {
      defineNoopHandler(HTMLElement.prototype, prop);
    }
  }

  const wrappedAddEventListener = markNative(function addEventListener(type, listener, options) {
    if (typeof type === 'string' && BLOCKED_EVENTS.has(type.toLowerCase())) {
      return undefined;
    }
    return origAddEventListener.call(this, type, listener, options);
  }, 'function addEventListener() { [native code] }');

  try {
    Object.defineProperty(EventTarget.prototype, 'addEventListener', {
      value: wrappedAddEventListener,
      configurable: true,
      enumerable: true,
      writable: true,
    });
  } catch {
    EventTarget.prototype.addEventListener = wrappedAddEventListener;
  }

  const SELECTABLE_CSS = [
    '*, *::before, *::after {',
    '  -webkit-user-select: text !important;',
    '  -moz-user-select: text !important;',
    '  -ms-user-select: text !important;',
    '  user-select: text !important;',
    '  -webkit-touch-callout: default !important;',
    '}',
    'input, textarea {',
    '  -webkit-user-select: auto !important;',
    '  user-select: auto !important;',
    '}',
  ].join('\n');

  let adoptedApplied = false;
  let fallbackStyleEl = null;

  const ensureSelectableStyle = () => {
    try {
      if (typeof document === 'undefined') {
        return;
      }

      if (
        !adoptedApplied &&
        typeof CSSStyleSheet === 'function' &&
        document.adoptedStyleSheets != null &&
        typeof document.adoptedStyleSheets[Symbol.iterator] === 'function'
      ) {
        try {
          const sheet = new CSSStyleSheet();
          if (typeof sheet.replaceSync === 'function') {
            sheet.replaceSync(SELECTABLE_CSS);
            document.adoptedStyleSheets = [...document.adoptedStyleSheets, sheet];
            adoptedApplied = true;
            return;
          }
        } catch {
          // Fall back to style element if adoptedStyleSheets fails
        }
      }

      if (adoptedApplied) {
        return;
      }

      if (fallbackStyleEl && (fallbackStyleEl.isConnected || fallbackStyleEl.parentNode)) {
        return;
      }

      if (typeof document.createElement !== 'function') {
        return;
      }
      const root = document.head || document.documentElement;
      if (!root) {
        return;
      }
      const style = document.createElement('style');
      style.textContent = SELECTABLE_CSS;
      root.appendChild(style);
      fallbackStyleEl = style;
    } catch {
      // Ignore DOM restrictions on early/restricted documents
    }
  };

  const stripInlineAttrs = () => {
    try {
      if (typeof document === 'undefined') {
        return;
      }
      const targets = [];
      if (document.documentElement) {
        targets.push(document.documentElement);
      }
      if (document.body) {
        targets.push(document.body);
      }
      if (typeof document.querySelectorAll === 'function') {
        const selector = INLINE_ATTRS.map((attr) => `[${attr}]`).join(',');
        for (const el of document.querySelectorAll(selector)) {
          targets.push(el);
        }
      }
      for (const el of targets) {
        if (!el || typeof el.removeAttribute !== 'function') {
          continue;
        }
        for (const attr of INLINE_ATTRS) {
          el.removeAttribute(attr);
        }
      }
    } catch {
      // Ignore DOM traversal errors
    }
  };

  const applyDomBypasses = () => {
    ensureSelectableStyle();
    stripInlineAttrs();
  };

  applyDomBypasses();
  if (typeof document !== 'undefined' && document.readyState === 'loading') {
    origAddEventListener.call(document, 'DOMContentLoaded', applyDomBypasses, {
      once: true,
      capture: true,
    });
  }
})();
