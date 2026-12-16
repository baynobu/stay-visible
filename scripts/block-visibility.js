(() => {
  'use strict';

  const FLAG = 1;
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

  const defineSpoofedGetter = (proto, prop, value) => {
    if (!proto) {
      return;
    }
    const getter = markNative(
      function () {
        return value;
      },
      `function get ${prop}() { [native code] }`,
      `get ${prop}`
    );
    try {
      Object.defineProperty(proto, prop, {
        get: getter,
        enumerable: true,
        configurable: true,
      });
    } catch {
      // Ignore non-configurable properties
    }
  };

  const hiddenProps = ['hidden', 'webkitHidden', 'mozHidden', 'msHidden', 'prerendering'];
  for (const prop of hiddenProps) {
    defineSpoofedGetter(Document.prototype, prop, false);
  }

  const stateProps = [
    'visibilityState',
    'webkitVisibilityState',
    'mozVisibilityState',
    'msVisibilityState',
  ];
  for (const prop of stateProps) {
    defineSpoofedGetter(Document.prototype, prop, 'visible');
  }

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

  const inlineHandlers = [
    'onvisibilitychange',
    'onwebkitvisibilitychange',
    'onmozvisibilitychange',
    'onmsvisibilitychange',
    'onprerenderingchange',
    'onfreeze',
    'onresume',
  ];
  for (const prop of inlineHandlers) {
    defineNoopHandler(Document.prototype, prop);
  }

  const BLOCKED_EVENTS = new Set([
    'visibilitychange',
    'webkitvisibilitychange',
    'mozvisibilitychange',
    'msvisibilitychange',
    'prerenderingchange',
    'freeze',
    'resume',
  ]);

  const suppressVisibilityEvent = (event) => {
    if (!event) {
      return;
    }
    if (typeof event.stopImmediatePropagation === 'function') {
      event.stopImmediatePropagation();
    }
    if (typeof event.stopPropagation === 'function') {
      event.stopPropagation();
    }
  };

  for (const eventName of BLOCKED_EVENTS) {
    origAddEventListener.call(window, eventName, suppressVisibilityEvent, { capture: true });
    origAddEventListener.call(document, eventName, suppressVisibilityEvent, { capture: true });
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

  if (typeof Screen !== 'undefined' && Screen.prototype) {
    defineSpoofedGetter(Screen.prototype, 'isExtended', false);
  }

  if (typeof window.getScreenDetails === 'function') {
    const blockedGetScreenDetails = markNative(async function getScreenDetails() {
      if (typeof DOMException === 'function') {
        throw new DOMException('Screen details permission denied.', 'NotAllowedError');
      }
      throw new Error('Screen details permission denied.');
    }, 'function getScreenDetails() { [native code] }');
    try {
      Object.defineProperty(window, 'getScreenDetails', {
        value: blockedGetScreenDetails,
        configurable: true,
        enumerable: true,
        writable: true,
      });
    } catch {
      window.getScreenDetails = blockedGetScreenDetails;
    }
  }

  if (
    window.IdleDetector &&
    typeof window.IdleDetector.requestPermission === 'function'
  ) {
    const blockedIdleRequest = markNative(async function requestPermission() {
      return 'denied';
    }, 'function requestPermission() { [native code] }');
    try {
      Object.defineProperty(window.IdleDetector, 'requestPermission', {
        value: blockedIdleRequest,
        configurable: true,
        enumerable: true,
        writable: true,
      });
    } catch {
      window.IdleDetector.requestPermission = blockedIdleRequest;
    }
  }
})();
