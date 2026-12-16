(() => {
  'use strict';

  const FLAG = 4;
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

  const isViewportTarget = (target) =>
    Boolean(target) &&
    (target === window ||
      target === document ||
      (Boolean(document.documentElement) && target === document.documentElement) ||
      (Boolean(document.body) && target === document.body));

  const suppressViewportLeave = (event) => {
    if (event && isViewportTarget(event.target)) {
      if (typeof event.stopImmediatePropagation === 'function') {
        event.stopImmediatePropagation();
      }
    }
  };

  const suppressViewportOut = (event) => {
    if (event && event.relatedTarget === null && !event.toElement) {
      if (typeof event.stopImmediatePropagation === 'function') {
        event.stopImmediatePropagation();
      }
    }
  };

  origAddEventListener.call(window, 'mouseleave', suppressViewportLeave, { capture: true });
  origAddEventListener.call(window, 'pointerleave', suppressViewportLeave, { capture: true });
  origAddEventListener.call(window, 'mouseout', suppressViewportOut, { capture: true });
  origAddEventListener.call(window, 'pointerout', suppressViewportOut, { capture: true });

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

  for (const prop of ['onmouseleave', 'onpointerleave']) {
    defineNoopHandler(window, prop);
    defineNoopHandler(Document.prototype, prop);
  }

  const wrappedAddEventListener = markNative(function addEventListener(type, listener, options) {
    if ((type === 'mouseleave' || type === 'pointerleave') && isViewportTarget(this)) {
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
})();
