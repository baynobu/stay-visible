(() => {
  'use strict';

  const FLAG = 2;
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

  const origHasFocus = Document.prototype.hasFocus;
  const origAddEventListener = EventTarget.prototype.addEventListener;
  const origRemoveEventListener = EventTarget.prototype.removeEventListener;

  const safeOrigHasFocus = () => {
    try {
      return typeof origHasFocus === 'function' ? Boolean(origHasFocus.call(document)) : true;
    } catch {
      return true;
    }
  };

  const spoofedHasFocus = markNative(function hasFocus() {
    return true;
  }, 'function hasFocus() { [native code] }');

  try {
    Object.defineProperty(Document.prototype, 'hasFocus', {
      value: spoofedHasFocus,
      configurable: true,
      enumerable: true,
      writable: true,
    });
  } catch {
    Document.prototype.hasFocus = spoofedHasFocus;
  }

  const suppressWindowBlurFocus = (event) => {
    if (!event) {
      return;
    }
    if (event.target === window || event.target === document || !safeOrigHasFocus()) {
      if (typeof event.stopImmediatePropagation === 'function') {
        event.stopImmediatePropagation();
      }
    }
  };

  const suppressFocusOutIn = (event) => {
    if (!event) {
      return;
    }
    if (
      event.target === window ||
      event.target === document ||
      (event.relatedTarget == null && !safeOrigHasFocus())
    ) {
      if (typeof event.stopImmediatePropagation === 'function') {
        event.stopImmediatePropagation();
      }
    }
  };

  const isDocOrExitFocusEvent = (event) =>
    !event ||
    event.target === window ||
    event.target === document ||
    event.relatedTarget == null ||
    !safeOrigHasFocus();

  const suppressDocFocusOutIn = (event) => {
    if (isDocOrExitFocusEvent(event)) {
      if (event && typeof event.stopImmediatePropagation === 'function') {
        event.stopImmediatePropagation();
      }
    }
  };

  origAddEventListener.call(window, 'blur', suppressWindowBlurFocus, { capture: true });
  origAddEventListener.call(window, 'focus', suppressWindowBlurFocus, { capture: true });
  origAddEventListener.call(window, 'focusout', suppressFocusOutIn, { capture: true });
  origAddEventListener.call(window, 'focusin', suppressFocusOutIn, { capture: true });

  // Bubble-phase guards block exit focusout/focusin (e.g. target=BUTTON, relatedTarget=null)
  // before document/window trackers see them, while letting in-page input blur run.
  origAddEventListener.call(document, 'focusout', suppressDocFocusOutIn, { capture: false });
  origAddEventListener.call(document, 'focusin', suppressDocFocusOutIn, { capture: false });
  origAddEventListener.call(window, 'focusout', suppressDocFocusOutIn, { capture: false });
  origAddEventListener.call(window, 'focusin', suppressDocFocusOutIn, { capture: false });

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

  for (const prop of ['onblur', 'onfocus', 'onfocusout', 'onfocusin']) {
    defineNoopHandler(window, prop);
    defineNoopHandler(Document.prototype, prop);
  }

  // Maps target -> WeakMap<originalListener, Map<listenerKey, wrappedListener>>
  const wrappedListenerRegistry = new WeakMap();

  const getListenerKey = (lowerType, options) => {
    const useCapture = typeof options === 'boolean' ? options : Boolean(options && options.capture);
    return `${lowerType}:${useCapture ? '1' : '0'}`;
  };

  const getOrCreateWrappedFocusListener = (target, lowerType, options, listener) => {
    let byListener = wrappedListenerRegistry.get(target);
    if (!byListener) {
      byListener = new WeakMap();
      wrappedListenerRegistry.set(target, byListener);
    }
    let byKey = byListener.get(listener);
    if (!byKey) {
      byKey = new Map();
      byListener.set(listener, byKey);
    }
    const key = getListenerKey(lowerType, options);
    if (byKey.has(key)) {
      return byKey.get(key);
    }
    const wrapped = function focusGuardWrapper(event) {
      if (isDocOrExitFocusEvent(event)) {
        return undefined;
      }
      if (typeof listener === 'function') {
        return listener.call(this, event);
      }
      if (listener && typeof listener.handleEvent === 'function') {
        return listener.handleEvent(event);
      }
      return undefined;
    };
    byKey.set(key, wrapped);
    return wrapped;
  };

  const takeWrappedFocusListener = (target, lowerType, options, listener) => {
    const byListener = wrappedListenerRegistry.get(target);
    if (!byListener) {
      return null;
    }
    const byKey = byListener.get(listener);
    if (!byKey) {
      return null;
    }
    const key = getListenerKey(lowerType, options);
    if (!byKey.has(key)) {
      return null;
    }
    const wrapped = byKey.get(key);
    byKey.delete(key);
    return wrapped;
  };

  const wrappedAddEventListener = markNative(function addEventListener(type, listener, options) {
    if ((this === window || this === document) && typeof type === 'string') {
      const lowerType = type.toLowerCase();
      if (lowerType === 'blur' || lowerType === 'focus') {
        const useCapture = typeof options === 'boolean' ? options : Boolean(options && options.capture);
        if (!useCapture) {
          return undefined;
        }
      } else if (
        (lowerType === 'focusout' || lowerType === 'focusin') &&
        (typeof listener === 'function' || (listener && typeof listener.handleEvent === 'function'))
      ) {
        const wrapped = getOrCreateWrappedFocusListener(this, lowerType, options, listener);
        return origAddEventListener.call(this, type, wrapped, options);
      }
    }
    return origAddEventListener.call(this, type, listener, options);
  }, 'function addEventListener() { [native code] }');

  const wrappedRemoveEventListener = markNative(function removeEventListener(type, listener, options) {
    if ((this === window || this === document) && typeof type === 'string') {
      const lowerType = type.toLowerCase();
      if (
        (lowerType === 'focusout' || lowerType === 'focusin') &&
        (typeof listener === 'function' || (listener && typeof listener.handleEvent === 'function'))
      ) {
        const wrapped = takeWrappedFocusListener(this, lowerType, options, listener);
        if (wrapped) {
          return origRemoveEventListener.call(this, type, wrapped, options);
        }
      }
    }
    return origRemoveEventListener.call(this, type, listener, options);
  }, 'function removeEventListener() { [native code] }');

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

  try {
    Object.defineProperty(EventTarget.prototype, 'removeEventListener', {
      value: wrappedRemoveEventListener,
      configurable: true,
      enumerable: true,
      writable: true,
    });
  } catch {
    EventTarget.prototype.removeEventListener = wrappedRemoveEventListener;
  }
})();
