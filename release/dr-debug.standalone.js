/**
 * 🩺 Dr. Debug — Autonomous In-Browser AI Debugging & Observability Agent
 * Created by Saswat Mohanty (@SazWhatician)
 * GitHub: https://github.com/SazWhatician
 * LinkedIn: https://www.linkedin.com/in/saswat-mohanty-0a4549331/
 */
"use strict";
var DrDebugBundle = (() => {
  var __defProp = Object.defineProperty;
  var __getOwnPropDesc = Object.getOwnPropertyDescriptor;
  var __getOwnPropNames = Object.getOwnPropertyNames;
  var __hasOwnProp = Object.prototype.hasOwnProperty;
  var __defNormalProp = (obj, key, value) => key in obj ? __defProp(obj, key, { enumerable: true, configurable: true, writable: true, value }) : obj[key] = value;
  var __export = (target, all) => {
    for (var name in all)
      __defProp(target, name, { get: all[name], enumerable: true });
  };
  var __copyProps = (to, from, except, desc) => {
    if (from && typeof from === "object" || typeof from === "function") {
      for (let key of __getOwnPropNames(from))
        if (!__hasOwnProp.call(to, key) && key !== except)
          __defProp(to, key, { get: () => from[key], enumerable: !(desc = __getOwnPropDesc(from, key)) || desc.enumerable });
    }
    return to;
  };
  var __toCommonJS = (mod) => __copyProps(__defProp({}, "__esModule", { value: true }), mod);
  var __publicField = (obj, key, value) => __defNormalProp(obj, typeof key !== "symbol" ? key + "" : key, value);

  // packages/dr-debug/src/standalone.ts
  var standalone_exports = {};
  __export(standalone_exports, {
    DrDebug: () => DrDebug,
    default: () => standalone_default
  });

  // packages/controller/src/DockerBridgeClient.ts
  var DockerBridgeClient = class {
    port;
    host;
    autoReconnect;
    reconnectIntervalMs;
    eventSource = null;
    isConnected = false;
    daemonRunning = false;
    lastError;
    reconnectTimer;
    disconnectGraceTimer;
    options;
    constructor(options = {}) {
      this.options = options;
      this.port = options.port || 9229;
      this.host = options.host || "localhost";
      this.autoReconnect = options.autoReconnect !== false;
      this.reconnectIntervalMs = options.reconnectIntervalMs || 5e3;
    }
    setProxyFetch(fn) {
      this.options.proxyFetch = fn;
    }
    handleEvent(data) {
      var _a;
      if (!data || typeof data !== "object") return;
      if (data.type === "INIT") {
        this.isConnected = true;
        this.daemonRunning = ((_a = data.status) == null ? void 0 : _a.daemonRunning) ?? true;
        this.lastError = void 0;
        if (data.containers && this.options.onContainers) {
          this.options.onContainers(data.containers);
        }
        if (data.recentLogs && Array.isArray(data.recentLogs) && this.options.onLog) {
          data.recentLogs.forEach((l) => {
            var _a2, _b;
            return (_b = (_a2 = this.options).onLog) == null ? void 0 : _b.call(_a2, l);
          });
        }
        this.notifyStatus();
      } else if (data.type === "CONTAINERS") {
        this.isConnected = true;
        if (this.options.onContainers) {
          this.options.onContainers(data.containers);
        }
        this.notifyStatus();
      } else if (data.type === "LOG") {
        this.isConnected = true;
        if (data.entry && this.options.onLog) {
          this.options.onLog(data.entry);
        }
        this.notifyStatus();
      } else if (data.type === "STATUS") {
        if (this.eventSource && this.eventSource.readyState === 1 && data.connected === false) {
          return;
        }
        this.isConnected = data.connected ?? this.isConnected;
        this.daemonRunning = data.daemonRunning ?? this.daemonRunning;
        this.lastError = data.error;
        this.notifyStatus();
      }
    }
    connect() {
      var _a;
      if (typeof window === "undefined") {
        return;
      }
      if (typeof window !== "undefined" && ((_a = window.location) == null ? void 0 : _a.protocol) === "https:") {
        return;
      }
      if (typeof EventSource === "undefined") {
        return;
      }
      if (this.eventSource) {
        this.disconnect();
      }
      const streamUrl = `http://${this.host}:${this.port}/docker/stream`;
      try {
        this.eventSource = new EventSource(streamUrl);
        this.eventSource.onopen = () => {
          if (this.disconnectGraceTimer) {
            clearTimeout(this.disconnectGraceTimer);
            this.disconnectGraceTimer = null;
          }
          this.isConnected = true;
          this.lastError = void 0;
          this.notifyStatus();
        };
        this.eventSource.onmessage = (evt) => {
          try {
            const data = JSON.parse(evt.data);
            this.handleEvent(data);
          } catch {
          }
        };
        this.eventSource.onerror = () => {
          var _a2;
          if (this.eventSource && this.eventSource.readyState === 0) {
            if (!this.disconnectGraceTimer) {
              this.disconnectGraceTimer = setTimeout(() => {
                this.disconnectGraceTimer = null;
                if (this.eventSource && this.eventSource.readyState === 0) {
                  this.isConnected = false;
                  this.lastError = "Reconnecting to Docker Bridge daemon...";
                  this.notifyStatus();
                }
              }, 4e3);
            }
            return;
          }
          if (this.disconnectGraceTimer) {
            clearTimeout(this.disconnectGraceTimer);
            this.disconnectGraceTimer = null;
          }
          this.isConnected = false;
          this.lastError = "Disconnected from Docker Bridge daemon";
          this.notifyStatus();
          (_a2 = this.eventSource) == null ? void 0 : _a2.close();
          this.eventSource = null;
          if (this.autoReconnect && !this.reconnectTimer) {
            this.reconnectTimer = setTimeout(() => {
              this.reconnectTimer = null;
              this.connect();
            }, this.reconnectIntervalMs);
          }
        };
      } catch (err) {
        this.isConnected = false;
        this.lastError = err.message;
        this.notifyStatus();
      }
    }
    async fetchStatus() {
      if (this.options.proxyFetch) {
        try {
          const res = await this.options.proxyFetch("/docker/status");
          if (res) {
            this.daemonRunning = res.daemonRunning ?? true;
            this.isConnected = true;
            return {
              connected: true,
              daemonRunning: this.daemonRunning,
              error: res.error
            };
          }
        } catch (err) {
          return {
            connected: false,
            daemonRunning: false,
            error: (err == null ? void 0 : err.message) || "Proxy fetch failed"
          };
        }
      }
      try {
        const res = await fetch(`http://${this.host}:${this.port}/docker/status`);
        if (res.ok) {
          const status = await res.json();
          this.daemonRunning = status.daemonRunning;
          return {
            connected: true,
            daemonRunning: status.daemonRunning,
            error: status.error
          };
        }
      } catch {
      }
      return {
        connected: false,
        daemonRunning: false,
        error: "Docker bridge service offline on port " + this.port
      };
    }
    async fetchContainers() {
      if (this.options.proxyFetch) {
        try {
          const res = await this.options.proxyFetch("/docker/containers");
          if (Array.isArray(res)) {
            this.isConnected = true;
            return res;
          }
        } catch {
          return [];
        }
      }
      try {
        const res = await fetch(`http://${this.host}:${this.port}/docker/containers`);
        if (res.ok) {
          return await res.json();
        }
      } catch {
      }
      return [];
    }
    async fetchLogs(options) {
      if (this.options.proxyFetch) {
        try {
          const res = await this.options.proxyFetch("/docker/logs", options);
          if (Array.isArray(res)) {
            return res;
          }
        } catch {
          return [];
        }
      }
      try {
        const params = new URLSearchParams();
        if (options == null ? void 0 : options.container) params.set("container", options.container);
        if (options == null ? void 0 : options.level) params.set("level", options.level);
        if (options == null ? void 0 : options.grep) params.set("grep", options.grep);
        if (options == null ? void 0 : options.tail) params.set("tail", String(options.tail));
        const res = await fetch(`http://${this.host}:${this.port}/docker/logs?${params.toString()}`);
        if (res.ok) {
          return await res.json();
        }
      } catch {
      }
      return [];
    }
    notifyStatus() {
      if (this.options.onStatusChange) {
        this.options.onStatusChange({
          connected: this.isConnected,
          daemonRunning: this.daemonRunning,
          error: this.lastError
        });
      }
    }
    getStatus() {
      return {
        connected: this.isConnected,
        daemonRunning: this.daemonRunning,
        error: this.lastError
      };
    }
    disconnect() {
      if (this.disconnectGraceTimer) {
        clearTimeout(this.disconnectGraceTimer);
        this.disconnectGraceTimer = null;
      }
      if (this.reconnectTimer) {
        clearTimeout(this.reconnectTimer);
        this.reconnectTimer = null;
      }
      if (this.eventSource) {
        this.eventSource.close();
        this.eventSource = null;
      }
      this.isConnected = false;
      this.notifyStatus();
    }
  };

  // packages/controller/src/interceptors/console.ts
  var ConsoleInterceptor = class {
    ringBuffer = [];
    maxEntries;
    isInstalled = false;
    isCapturing = false;
    originalConsole = {};
    errorHandler;
    rejectionHandler;
    constructor(maxEntries = 100) {
      this.maxEntries = maxEntries;
    }
    init() {
      if (this.isInstalled || typeof window === "undefined") return;
      this.errorHandler = (event) => {
        var _a, _b, _c, _d;
        if (this.isCapturing) return;
        this.isCapturing = true;
        try {
          const message = event.message || (event.error ? event.error.message : "Uncaught Error");
          if (message.includes("Maximum call stack size exceeded") && (((_a = event.filename) == null ? void 0 : _a.includes("chrome-extension")) || ((_b = event.filename) == null ? void 0 : _b.includes("installHook")))) {
            return;
          }
          const parsed = this.parseStack(((_c = event.error) == null ? void 0 : _c.stack) || "");
          this.push({
            id: `err_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`,
            type: "uncaught_error",
            level: "error",
            timestamp: Date.now(),
            message,
            stack: (_d = event.error) == null ? void 0 : _d.stack,
            parsedStack: parsed.length ? parsed : [
              {
                filename: event.filename,
                lineno: event.lineno,
                colno: event.colno,
                raw: `${event.filename}:${event.lineno}:${event.colno}`
              }
            ],
            count: 1,
            firstSeen: Date.now(),
            lastSeen: Date.now()
          });
        } finally {
          this.isCapturing = false;
        }
      };
      window.addEventListener("error", this.errorHandler, true);
      this.rejectionHandler = (event) => {
        if (this.isCapturing) return;
        this.isCapturing = true;
        try {
          const reason = event.reason;
          const message = typeof reason === "object" && reason !== null ? reason.message || reason.toString() : String(reason || "Unhandled Promise Rejection");
          const stack = typeof reason === "object" && reason !== null ? reason.stack : void 0;
          const parsed = stack ? this.parseStack(stack) : [];
          this.push({
            id: `rej_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`,
            type: "unhandled_rejection",
            level: "error",
            timestamp: Date.now(),
            message: `Unhandled Rejection: ${message}`,
            stack,
            parsedStack: parsed,
            count: 1,
            firstSeen: Date.now(),
            lastSeen: Date.now()
          });
        } finally {
          this.isCapturing = false;
        }
      };
      window.addEventListener("unhandledrejection", this.rejectionHandler, true);
      const levels = ["error", "warn", "info", "log"];
      levels.forEach((level) => {
        if (typeof console !== "undefined" && console[level]) {
          const originalFn = console[level];
          this.originalConsole[level] = originalFn;
          const typeMap = {
            error: "console_error",
            warn: "console_warn",
            info: "console_info",
            log: "console_log"
          };
          const wrapped = (...args) => {
            if (!this.isCapturing) {
              this.isCapturing = true;
              try {
                this.captureConsoleLog(level, typeMap[level], args);
              } catch {
              } finally {
                this.isCapturing = false;
              }
            }
            return originalFn.apply(console, args);
          };
          try {
            console[level] = wrapped;
          } catch {
          }
        }
      });
      this.isInstalled = true;
    }
    captureConsoleLog(level, type, args) {
      const message = args.map((arg) => {
        if (typeof arg === "string") return arg;
        if (arg instanceof Error) return `${arg.name}: ${arg.message}
${arg.stack || ""}`;
        if (typeof arg === "object" && arg !== null) {
          try {
            if (typeof Element !== "undefined" && arg instanceof Element) {
              return `<${arg.tagName.toLowerCase()}${arg.id ? ` id="${arg.id}"` : ""}${arg.className ? ` class="${arg.className}"` : ""}>`;
            }
            const seen = /* @__PURE__ */ new WeakSet();
            return JSON.stringify(arg, (_key, value) => {
              if (typeof value === "object" && value !== null) {
                if (seen.has(value)) return "[Circular]";
                seen.add(value);
              }
              return value;
            }).slice(0, 1024);
          } catch {
            return Object.prototype.toString.call(arg);
          }
        }
        return String(arg);
      }).join(" ");
      let stack;
      if (level === "error") {
        const err = args.find((a) => a instanceof Error);
        if (err) {
          stack = err.stack;
        }
      }
      const parsed = stack ? this.parseStack(stack) : [];
      this.push({
        id: `log_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`,
        type,
        level,
        timestamp: Date.now(),
        message,
        args: args.length > 1 ? args : void 0,
        stack,
        parsedStack: parsed,
        count: 1,
        firstSeen: Date.now(),
        lastSeen: Date.now()
      });
    }
    push(entry) {
      const last = this.ringBuffer[this.ringBuffer.length - 1];
      if (last && last.message === entry.message && last.level === entry.level && entry.timestamp - last.lastSeen < 1e4) {
        last.count += 1;
        last.lastSeen = entry.timestamp;
        return;
      }
      this.ringBuffer.push(entry);
      if (this.ringBuffer.length > this.maxEntries) {
        this.ringBuffer.shift();
      }
    }
    parseStack(stack) {
      if (!stack || typeof stack !== "string") return [];
      const frames = [];
      const lines = stack.split("\n").slice(0, 25);
      const v8Regex = /^\s*at\s+(?:([^\s(]+)\s+\((.+):(\d+):(\d+)\)|(.+):(\d+):(\d+))\s*$/;
      const ffRegex = /^\s*(?:([^@]+)@)?(.+):(\d+):(\d+)\s*$/;
      for (const line of lines) {
        try {
          const v8Match = line.match(v8Regex);
          if (v8Match) {
            if (v8Match[1]) {
              frames.push({
                functionName: v8Match[1],
                filename: v8Match[2],
                lineno: parseInt(v8Match[3], 10),
                colno: parseInt(v8Match[4], 10),
                raw: line.trim()
              });
            } else {
              frames.push({
                filename: v8Match[5],
                lineno: parseInt(v8Match[6], 10),
                colno: parseInt(v8Match[7], 10),
                raw: line.trim()
              });
            }
            continue;
          }
          const ffMatch = line.match(ffRegex);
          if (ffMatch) {
            frames.push({
              functionName: ffMatch[1] || "<anonymous>",
              filename: ffMatch[2],
              lineno: parseInt(ffMatch[3], 10),
              colno: parseInt(ffMatch[4], 10),
              raw: line.trim()
            });
          }
        } catch {
        }
      }
      return frames;
    }
    getEntries() {
      return [...this.ringBuffer];
    }
    getErrors() {
      return this.ringBuffer.filter((e) => e.level === "error");
    }
    getWarnings() {
      return this.ringBuffer.filter((e) => e.level === "warn");
    }
    clear() {
      this.ringBuffer = [];
    }
    destroy() {
      if (!this.isInstalled) return;
      if (this.errorHandler && typeof window !== "undefined") {
        window.removeEventListener("error", this.errorHandler, true);
      }
      if (this.rejectionHandler && typeof window !== "undefined") {
        window.removeEventListener("unhandledrejection", this.rejectionHandler, true);
      }
      const levels = ["error", "warn", "info", "log"];
      levels.forEach((level) => {
        if (this.originalConsole[level] && typeof console !== "undefined") {
          try {
            console[level] = this.originalConsole[level];
          } catch {
          }
        }
      });
      this.isInstalled = false;
    }
  };

  // packages/controller/src/interceptors/docker.ts
  var DockerInterceptor = class {
    logRingBuffer = [];
    containers = /* @__PURE__ */ new Map();
    maxBufferSize;
    isAvailable = false;
    logCounter = 0;
    constructor(maxBufferSize = 100) {
      this.maxBufferSize = maxBufferSize;
    }
    init() {
      this.isAvailable = true;
    }
    setContainers(containers) {
      this.containers.clear();
      containers.forEach((c) => this.containers.set(c.name || c.id, c));
      this.isAvailable = true;
    }
    getContainers() {
      return Array.from(this.containers.values());
    }
    pushLog(containerName, rawMessage, stream = "stdout", customTimestamp, customLevel) {
      this.logCounter++;
      const cleanMessage = (rawMessage || "").trim();
      let timestamp = customTimestamp || Date.now();
      const isoMatch = cleanMessage.match(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d+)?(?:Z|[+-]\d{2}:\d{2})/);
      if (!customTimestamp && isoMatch) {
        const parsed = Date.parse(isoMatch[0]);
        if (!isNaN(parsed)) {
          timestamp = parsed;
        }
      }
      let level = customLevel || "info";
      if (!customLevel) {
        const upper = cleanMessage.toUpperCase();
        if (stream === "stderr" || upper.includes("ERROR") || upper.includes("FATAL") || upper.includes("PANIC") || upper.includes("EXCEPTION") || upper.includes("FAIL") || upper.includes("CRITICAL") || upper.includes("ERR_") || upper.includes("TRACEBACK")) {
          level = "error";
        } else if (upper.includes("WARN")) {
          level = "warn";
        } else if (upper.includes("DEBUG")) {
          level = "log";
        }
      }
      const entry = {
        id: `doc_${this.logCounter}_${Date.now()}`,
        containerName: containerName || "default",
        timestamp,
        stream,
        message: cleanMessage,
        level
      };
      if (this.logRingBuffer.length >= this.maxBufferSize) {
        this.logRingBuffer.shift();
      }
      this.logRingBuffer.push(entry);
      this.isAvailable = true;
      return entry;
    }
    getLogs(options) {
      let result = [...this.logRingBuffer];
      if ((options == null ? void 0 : options.container) && options.container !== "all") {
        const target = options.container.toLowerCase();
        result = result.filter(
          (entry) => entry.containerName.toLowerCase() === target || entry.containerName.toLowerCase().includes(target)
        );
      }
      if ((options == null ? void 0 : options.level) && options.level !== "all") {
        result = result.filter((entry) => entry.level === options.level);
      }
      if (options == null ? void 0 : options.grep) {
        try {
          const regex = new RegExp(options.grep, "i");
          result = result.filter((entry) => regex.test(entry.message));
        } catch {
          const query = options.grep.toLowerCase();
          result = result.filter((entry) => entry.message.toLowerCase().includes(query));
        }
      }
      if ((options == null ? void 0 : options.sinceSeconds) && options.sinceSeconds > 0) {
        const cutoff = Date.now() - options.sinceSeconds * 1e3;
        result = result.filter((entry) => entry.timestamp >= cutoff);
      }
      if ((options == null ? void 0 : options.tail) && options.tail > 0) {
        result = result.slice(-options.tail);
      }
      return result;
    }
    getStatus() {
      const errorCount = this.logRingBuffer.filter((l) => l.level === "error").length;
      return {
        isAvailable: this.isAvailable || this.logRingBuffer.length > 0,
        containerCount: this.containers.size,
        errorCount
      };
    }
    clear() {
      this.logRingBuffer = [];
      this.logCounter = 0;
    }
    destroy() {
      this.clear();
      this.containers.clear();
      this.isAvailable = false;
    }
  };

  // packages/controller/src/interceptors/framework.ts
  var FrameworkInterceptor = class {
    events = [];
    maxBuffer;
    detectedFramework = null;
    isInitialized = false;
    constructor(maxBuffer = 50) {
      this.maxBuffer = maxBuffer;
    }
    init() {
      if (this.isInitialized || typeof window === "undefined") return;
      this.isInitialized = true;
      this.detectFrameworks();
    }
    detectFrameworks() {
      const win = window;
      if (win.__REACT_DEVTOOLS_GLOBAL_HOOK__) {
        this.detectedFramework = "react";
        this.hookReact(win);
      }
      if (win.__REDUX_DEVTOOLS_EXTENSION__ || win.__REDUX_STORE__) {
        this.hookRedux(win);
      }
      if (win.__VUE__ || win.__VUE_DEVTOOLS_GLOBAL_HOOK__) {
        this.detectedFramework = this.detectedFramework || "vue";
        this.hookVue(win);
      }
      if (win.__svelte || win.__SVELTE_DEVTOOLS_GLOBAL_HOOK__) {
        this.detectedFramework = this.detectedFramework || "svelte";
      }
    }
    hookReact(win) {
      const hook = win.__REACT_DEVTOOLS_GLOBAL_HOOK__;
      if (!hook) return;
      const originalOnCommitFiberRoot = hook.onCommitFiberRoot;
      if (typeof originalOnCommitFiberRoot === "function") {
        hook.onCommitFiberRoot = (id, fiber, ...rest) => {
          this.pushEvent({
            type: "react_render",
            framework: "react",
            timestamp: Date.now(),
            detail: this.extractReactFiberInfo(fiber)
          });
          return originalOnCommitFiberRoot.call(hook, id, fiber, ...rest);
        };
      }
    }
    extractReactFiberInfo(fiber) {
      try {
        const current = (fiber == null ? void 0 : fiber.current) || fiber;
        if (!current) return "Fiber root committed";
        const tag = current.tag || 0;
        const type = current.type;
        const name = typeof type === "function" ? type.displayName || type.name || "Anonymous" : typeof type === "object" && type ? type.displayName || type.name || "Anonymous" : String(type || "Root");
        return `Component <${name}> rendered (tag: ${tag})`;
      } catch {
        return "React fiber commit detected";
      }
    }
    hookRedux(win) {
      const store = win.__REDUX_STORE__ || win.store;
      if (store && typeof store.subscribe === "function" && typeof store.getState === "function") {
        let prevState = store.getState();
        store.subscribe(() => {
          const nextState = store.getState();
          const changedKeys = this.diffTopLevelKeys(prevState, nextState);
          this.pushEvent({
            type: "redux_dispatch",
            framework: "redux",
            timestamp: Date.now(),
            detail: `Store updated: [${changedKeys.join(", ")}] changed`
          });
          prevState = nextState;
        });
      }
    }
    hookVue(win) {
      const vueHook = win.__VUE_DEVTOOLS_GLOBAL_HOOK__;
      if (vueHook && typeof vueHook.on === "function") {
        vueHook.on("component:updated", (component) => {
          var _a, _b;
          const name = ((_a = component == null ? void 0 : component.$options) == null ? void 0 : _a.name) || ((_b = component == null ? void 0 : component.type) == null ? void 0 : _b.name) || "Unknown";
          this.pushEvent({
            type: "vue_update",
            framework: "vue",
            timestamp: Date.now(),
            detail: `Vue component <${name}> updated`
          });
        });
      }
    }
    diffTopLevelKeys(prev, next) {
      if (!prev || !next || typeof prev !== "object" || typeof next !== "object") return ["root"];
      const changed = [];
      for (const key of Object.keys(next)) {
        if (prev[key] !== next[key]) changed.push(key);
      }
      return changed.length > 0 ? changed : ["(no diff)"];
    }
    pushEvent(event) {
      this.events.push(event);
      if (this.events.length > this.maxBuffer) {
        this.events.shift();
      }
    }
    getFrameworkState() {
      const win = typeof window !== "undefined" ? window : {};
      const components = this.getReactComponents(win);
      const store = this.getStoreSnapshot(win);
      return {
        detectedFramework: this.detectedFramework,
        hasReactHook: !!win.__REACT_DEVTOOLS_GLOBAL_HOOK__,
        hasReduxHook: !!(win.__REDUX_DEVTOOLS_EXTENSION__ || win.__REDUX_STORE__),
        hasVueHook: !!(win.__VUE__ || win.__VUE_DEVTOOLS_GLOBAL_HOOK__),
        hasSvelteHook: !!(win.__svelte || win.__SVELTE_DEVTOOLS_GLOBAL_HOOK__),
        renderers: win.__REACT_DEVTOOLS_GLOBAL_HOOK__ ? Object.keys(win.__REACT_DEVTOOLS_GLOBAL_HOOK__.renderers || {}) : [],
        recentEvents: this.events.slice(-20),
        components,
        store
      };
    }
    getReactComponents(win) {
      const components = [];
      const hook = win.__REACT_DEVTOOLS_GLOBAL_HOOK__;
      if (!hook || !hook.renderers) return components;
      try {
        for (const [, renderer] of Object.entries(hook.renderers)) {
          if (renderer == null ? void 0 : renderer.getCurrentFiber) {
            const fiber = renderer.getCurrentFiber();
            if (fiber) {
              this.walkFiber(fiber, components, 0, 10);
            }
          }
        }
      } catch {
      }
      return components.slice(0, 20);
    }
    walkFiber(fiber, out, depth, maxDepth) {
      if (!fiber || depth > maxDepth) return;
      const type = fiber.type;
      if (typeof type === "function" || typeof type === "object") {
        const name = (type == null ? void 0 : type.displayName) || (type == null ? void 0 : type.name) || "Anonymous";
        const props = fiber.memoizedProps ? Object.keys(fiber.memoizedProps).slice(0, 8) : [];
        out.push({ name, depth, propKeys: props, hasState: !!fiber.memoizedState });
      }
      if (fiber.child) this.walkFiber(fiber.child, out, depth + 1, maxDepth);
      if (fiber.sibling) this.walkFiber(fiber.sibling, out, depth, maxDepth);
    }
    getStoreSnapshot(win) {
      const store = win.__REDUX_STORE__ || win.store;
      if (!store || typeof store.getState !== "function") return null;
      try {
        const state = store.getState();
        const keys = Object.keys(state || {});
        return {
          type: "redux",
          topLevelKeys: keys.slice(0, 20),
          totalKeys: keys.length,
          preview: JSON.stringify(state, null, 2).slice(0, 500)
        };
      } catch {
        return null;
      }
    }
    getEvents() {
      return [...this.events];
    }
    clear() {
      this.events = [];
    }
    destroy() {
      this.events = [];
      this.isInitialized = false;
    }
  };

  // packages/controller/src/interceptors/interaction.ts
  var _InteractionInterceptor = class _InteractionInterceptor {
    events = [];
    maxAgeMs;
    isInitialized = false;
    listeners = [];
    mutationObserver;
    constructor(maxAgeMs = 3e4) {
      this.maxAgeMs = maxAgeMs;
    }
    init() {
      if (this.isInitialized || typeof window === "undefined" || typeof document === "undefined") return;
      this.isInitialized = true;
      this.listen(document, "click", this.handleClick.bind(this), true);
      this.listen(document, "input", this.handleInput.bind(this), true);
      this.listen(document, "scroll", this.handleScroll.bind(this), true);
      this.listen(window, "popstate", this.handleNavigation.bind(this));
      this.listen(window, "hashchange", this.handleNavigation.bind(this));
      if (typeof MutationObserver !== "undefined") {
        this.mutationObserver = new MutationObserver((mutations) => {
          const added = mutations.reduce((sum, m) => sum + m.addedNodes.length, 0);
          const removed = mutations.reduce((sum, m) => sum + m.removedNodes.length, 0);
          if (added + removed > 3) {
            this.push({ type: "dom_mutation", timestamp: Date.now(), detail: `+${added} -${removed} nodes` });
          }
        });
        this.mutationObserver.observe(document.body || document.documentElement, { childList: true, subtree: true });
      }
    }
    listen(target, type, handler, capture = false) {
      target.addEventListener(type, handler, capture);
      this.listeners.push({ target, type, handler });
    }
    handleClick(e) {
      var _a;
      const el = e.target;
      if (!el) return;
      const selector = this.getSelector(el);
      const text = ((_a = el.textContent) == null ? void 0 : _a.trim().slice(0, 40)) || "";
      this.push({ type: "click", timestamp: Date.now(), target: selector, detail: text ? `"${text}"` : "" });
    }
    handleInput(e) {
      var _a;
      const el = e.target;
      if (!el) return;
      const selector = this.getSelector(el);
      const isSensitive = el.type === "password" || el.hasAttribute("data-private") || el.autocomplete === "cc-number";
      const value = isSensitive ? "[REDACTED]" : this.maskPII(((_a = el.value) == null ? void 0 : _a.slice(0, 30)) || "");
      this.push({ type: "input", timestamp: Date.now(), target: selector, detail: `value="${value}"` });
    }
    handleScroll(_e) {
      const now = Date.now();
      const lastScroll = this.events.filter((e) => e.type === "scroll").pop();
      if (lastScroll && now - lastScroll.timestamp < 500) return;
      const y = typeof window !== "undefined" ? Math.round(window.scrollY) : 0;
      this.push({ type: "scroll", timestamp: now, detail: `scrollY=${y}` });
    }
    handleNavigation() {
      this.push({ type: "navigation", timestamp: Date.now(), detail: typeof window !== "undefined" ? window.location.href : "" });
    }
    getSelector(el) {
      var _a;
      if (el.id) return `#${el.id}`;
      const tag = ((_a = el.tagName) == null ? void 0 : _a.toLowerCase()) || "element";
      const cls = el.className && typeof el.className === "string" ? `.${el.className.split(/\s+/).slice(0, 2).join(".")}` : "";
      return `${tag}${cls}`;
    }
    maskPII(value) {
      let masked = value;
      for (const pattern of _InteractionInterceptor.PII_PATTERNS) {
        masked = masked.replace(pattern, "[PII_REDACTED]");
      }
      return masked;
    }
    push(event) {
      this.events.push(event);
      this.evictOld();
    }
    evictOld() {
      const cutoff = Date.now() - this.maxAgeMs;
      while (this.events.length > 0 && this.events[0].timestamp < cutoff) {
        this.events.shift();
      }
    }
    getReplaySequence() {
      this.evictOld();
      return [...this.events];
    }
    getHumanReadableReplay() {
      const events = this.getReplaySequence();
      if (events.length === 0) return "No user interactions recorded in the last 30 seconds.";
      return events.map((e, i) => {
        const ago = ((Date.now() - e.timestamp) / 1e3).toFixed(1);
        const target = e.target ? ` on ${e.target}` : "";
        return `${i + 1}. [${ago}s ago] ${e.type}${target} ${e.detail || ""}`;
      }).join("\n");
    }
    clear() {
      this.events = [];
    }
    destroy() {
      var _a;
      for (const { target, type, handler } of this.listeners) {
        target.removeEventListener(type, handler, true);
      }
      this.listeners = [];
      (_a = this.mutationObserver) == null ? void 0 : _a.disconnect();
      this.events = [];
      this.isInitialized = false;
    }
  };
  __publicField(_InteractionInterceptor, "PII_PATTERNS", [
    /\b\d{4}[\s-]?\d{4}[\s-]?\d{4}[\s-]?\d{4}\b/g,
    // Credit card
    /\b[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Z|a-z]{2,}\b/g,
    // Email
    /\b\d{3}-\d{2}-\d{4}\b/g
    // SSN
  ]);
  var InteractionInterceptor = _InteractionInterceptor;

  // packages/controller/src/interceptors/layoutInspector.ts
  var LayoutInspector = class {
    inspect(targetSelector) {
      var _a;
      if (typeof document === "undefined") return [];
      const anomalies = [];
      const root = targetSelector ? document.querySelector(targetSelector) : document.body;
      if (!root) return anomalies;
      const elements = Array.from(root.querySelectorAll("*")).slice(0, 150);
      for (const el of elements) {
        if ((_a = el.id) == null ? void 0 : _a.startsWith("dr-debug")) continue;
        const style = window.getComputedStyle(el);
        const selector = this.getSelector(el);
        const zIndex = parseInt(style.zIndex, 10);
        if (!isNaN(zIndex) && zIndex > 99) {
          const opacity = parseFloat(style.opacity);
          if (opacity === 0 && style.pointerEvents !== "none") {
            anomalies.push({
              type: "invisible_overlay",
              selector,
              severity: "high",
              description: `Element has z-index ${zIndex} and opacity 0 but pointer-events are enabled, intercepting user clicks.`,
              computedValues: { zIndex: style.zIndex, opacity: style.opacity, pointerEvents: style.pointerEvents }
            });
          }
        }
        if (style.overflow === "hidden" || style.overflowX === "hidden" || style.overflowY === "hidden") {
          const rect = el.getBoundingClientRect();
          if (rect.width > 0 && rect.height > 0 && el.scrollWidth > rect.width + 10) {
            anomalies.push({
              type: "overflow_clip",
              selector,
              severity: "medium",
              description: `Element content overflows horizontally (${el.scrollWidth}px > ${Math.round(rect.width)}px) and is clipped by overflow:hidden.`,
              computedValues: { scrollWidth: `${el.scrollWidth}px`, clientWidth: `${rect.width}px`, overflow: style.overflow }
            });
          }
        }
        if (["BUTTON", "A", "INPUT", "SELECT"].includes(el.tagName)) {
          const rect = el.getBoundingClientRect();
          const isOffscreen = rect.bottom < 0 || rect.top > window.innerHeight || rect.right < 0 || rect.left > window.innerWidth;
          if (isOffscreen && style.display !== "none" && style.visibility !== "hidden") {
            anomalies.push({
              type: "offscreen",
              selector,
              severity: "low",
              description: `Interactive <${el.tagName.toLowerCase()}> is rendered offscreen at (${Math.round(rect.left)}, ${Math.round(rect.top)}).`,
              computedValues: { top: `${Math.round(rect.top)}px`, left: `${Math.round(rect.left)}px` }
            });
          }
        }
      }
      return anomalies;
    }
    getSelector(el) {
      if (el.id) return `#${el.id}`;
      const tag = el.tagName.toLowerCase();
      const cls = typeof el.className === "string" && el.className ? `.${el.className.split(/\s+/).slice(0, 2).join(".")}` : "";
      return `${tag}${cls}`;
    }
  };

  // packages/controller/src/interceptors/memory.ts
  var MemoryInterceptor = class {
    history = [];
    maxHistory = 20;
    sample() {
      if (typeof window === "undefined") return null;
      const memory = performance == null ? void 0 : performance.memory;
      const now = Date.now();
      let usedJSHeapSize;
      let totalJSHeapSize;
      let jsHeapSizeLimit;
      let heapUsagePercent;
      if (memory) {
        usedJSHeapSize = memory.usedJSHeapSize;
        totalJSHeapSize = memory.totalJSHeapSize;
        jsHeapSizeLimit = memory.jsHeapSizeLimit;
        if (usedJSHeapSize && jsHeapSizeLimit && jsHeapSizeLimit > 0) {
          heapUsagePercent = Math.round(usedJSHeapSize / jsHeapSizeLimit * 1e3) / 10;
        }
      }
      let domNodeCount;
      if (typeof document !== "undefined") {
        try {
          domNodeCount = document.querySelectorAll("*").length;
        } catch {
        }
      }
      let trendMBPerMin;
      if (this.history.length >= 2 && usedJSHeapSize) {
        let referenceSample = this.history[0];
        for (let i = this.history.length - 1; i >= 0; i--) {
          const s = this.history[i];
          if (s.timestamp && now - s.timestamp >= 1e4 && s.usedJSHeapSize) {
            referenceSample = s;
            break;
          }
        }
        if (referenceSample && referenceSample.usedJSHeapSize && referenceSample.timestamp < now) {
          const deltaMB = (usedJSHeapSize - referenceSample.usedJSHeapSize) / (1024 * 1024);
          const deltaMinutes = (now - referenceSample.timestamp) / (1e3 * 60);
          if (deltaMinutes >= 0.133) {
            trendMBPerMin = Math.round(deltaMB / deltaMinutes * 100) / 100;
          }
        }
      }
      const snapshot = {
        timestamp: now,
        usedJSHeapSize,
        totalJSHeapSize,
        jsHeapSizeLimit,
        heapUsagePercent,
        domNodeCount,
        trendMBPerMin
      };
      this.history.push(snapshot);
      if (this.history.length > this.maxHistory) {
        this.history.shift();
      }
      return snapshot;
    }
    getHistory() {
      return [...this.history];
    }
    clear() {
      this.history = [];
    }
  };

  // packages/controller/src/interceptors/network.ts
  var NetworkInterceptor = class {
    records = [];
    maxRecords;
    isInstalled = false;
    originalFetch;
    originalXHROpen;
    originalXHRSend;
    originalXHRSetRequestHeader;
    constructor(maxRecords = 100) {
      this.maxRecords = maxRecords;
    }
    init() {
      if (this.isInstalled) return;
      const fetchTarget = typeof window !== "undefined" && typeof window.fetch === "function" ? window.fetch : typeof globalThis !== "undefined" && typeof globalThis.fetch === "function" ? globalThis.fetch : void 0;
      if (fetchTarget) {
        this.originalFetch = fetchTarget;
        const self = this;
        const originalFetch = this.originalFetch;
        const wrappedFetch = async function(...args) {
          var _a, _b;
          const startTime = Date.now();
          const perfStart = typeof performance !== "undefined" ? performance.now() : startTime;
          let url = "";
          let method = "GET";
          let headers;
          let bodyPreview;
          try {
            const parsed = self.parseFetchArgs(args);
            url = parsed.url;
            method = parsed.method;
            headers = parsed.headers;
            bodyPreview = parsed.bodyPreview;
          } catch {
          }
          if (self.isInternalTelemetryRequest(url, headers)) {
            return originalFetch.apply(this, args);
          }
          const record = {
            id: `req_${startTime}_${Math.random().toString(36).substring(2, 7)}`,
            method,
            url,
            startTime,
            requestHeaders: headers,
            requestBodyPreview: bodyPreview
          };
          try {
            self.pushRecord(record);
          } catch {
          }
          try {
            const response = await originalFetch.apply(this || globalThis, args);
            const duration = typeof performance !== "undefined" ? Math.round(performance.now() - perfStart) : Date.now() - startTime;
            record.endTime = Date.now();
            record.duration = duration;
            record.status = response.status;
            record.statusText = response.statusText;
            record.isFailed = response.status >= 400;
            record.isSlow = duration > 1500;
            try {
              const resHeaders = {};
              (_a = response.headers) == null ? void 0 : _a.forEach((val, key) => {
                resHeaders[key] = val;
              });
              record.responseHeaders = resHeaders;
            } catch {
            }
            if (response && response.type !== "opaque" && !response.bodyUsed && typeof response.clone === "function") {
              const contentType = (((_b = response.headers) == null ? void 0 : _b.get("content-type")) || "").toLowerCase();
              const isStreaming = contentType.includes("event-stream") || contentType.includes("stream") || contentType.includes("multipart/") || contentType.includes("octet-stream");
              if (!isStreaming && (contentType.includes("application/json") || contentType.includes("text/"))) {
                self.extractResponseBody(response, record);
              }
            }
            return response;
          } catch (err) {
            const duration = typeof performance !== "undefined" ? Math.round(performance.now() - perfStart) : Date.now() - startTime;
            record.endTime = Date.now();
            record.duration = duration;
            record.status = 0;
            record.statusText = (err == null ? void 0 : err.message) || "NetworkError";
            record.isFailed = true;
            const failureKind = self.classifyFailure(err, record.url);
            record.isCORS = failureKind.isCORS;
            record.isCrossOrigin = failureKind.isCrossOrigin;
            record.error = (err == null ? void 0 : err.message) || "Fetch failed";
            throw err;
          }
        };
        if (typeof window !== "undefined" && window.fetch) {
          try {
            window.fetch = wrappedFetch;
          } catch {
          }
        }
        if (typeof globalThis !== "undefined" && globalThis.fetch && globalThis !== (typeof window !== "undefined" ? window : null)) {
          try {
            globalThis.fetch = wrappedFetch;
          } catch {
          }
        }
      }
      if (typeof XMLHttpRequest !== "undefined") {
        this.hookXHR();
      }
      this.isInstalled = true;
    }
    parseFetchArgs(args) {
      let url = "";
      let method = "GET";
      let headers;
      let bodyPreview;
      const [input, init] = args;
      if (typeof input === "string") {
        url = input;
      } else if (input instanceof URL) {
        url = input.toString();
      } else if (typeof input === "object" && input !== null && "url" in input) {
        url = input.url;
        method = input.method || "GET";
        if (input.headers && !(init == null ? void 0 : init.headers)) {
          try {
            headers = this.normalizeHeaders(input.headers);
          } catch {
          }
        }
      }
      if (init) {
        if (init.method) method = init.method.toUpperCase();
        if (init.headers) {
          try {
            headers = this.normalizeHeaders(init.headers);
          } catch {
          }
        }
        if (init.body) {
          bodyPreview = this.serializeBody(init.body);
        }
      }
      return { url, method, headers, bodyPreview };
    }
    normalizeHeaders(headers) {
      const result = {};
      if (headers instanceof Headers) {
        headers.forEach((v, k) => {
          result[k] = v;
        });
      } else if (Array.isArray(headers)) {
        headers.forEach(([k, v]) => {
          result[k] = v;
        });
      } else if (typeof headers === "object" && headers !== null) {
        Object.assign(result, headers);
      }
      return result;
    }
    serializeBody(body) {
      if (!body) return void 0;
      if (typeof body === "string") return body.slice(0, 1024);
      if (body instanceof URLSearchParams) return body.toString().slice(0, 1024);
      try {
        return JSON.stringify(body).slice(0, 1024);
      } catch {
        return `[${typeof body} Object]`;
      }
    }
    async extractResponseBody(response, record) {
      try {
        if (response.bodyUsed) return;
        const clone = response.clone();
        const text = await clone.text();
        record.responseBodyPreview = text.slice(0, 2048);
      } catch {
      }
    }
    /**
     * A failed cross-origin fetch surfaces to JS as an opaque "Failed to fetch",
     * which covers a missing CORS header, a refused connection, DNS failure and a
     * TLS error equally. So `isCORS` is only asserted when the error text actually
     * says so; the weaker `isCrossOrigin` records "cross-origin and opaque" without
     * claiming to know which of those it was.
     */
    classifyFailure(err, url) {
      const msg = ((err == null ? void 0 : err.message) || "").toLowerCase();
      const isOpaque = msg.includes("failed to fetch") || msg.includes("networkerror") || msg.includes("load failed");
      const namesCORS = msg.includes("cors") || msg.includes("cross-origin");
      let crossOrigin = false;
      if (typeof window !== "undefined" && window.location) {
        try {
          crossOrigin = new URL(url, window.location.href).origin !== window.location.origin;
        } catch {
          crossOrigin = true;
        }
      }
      return {
        isCORS: namesCORS,
        isCrossOrigin: crossOrigin && (isOpaque || namesCORS)
      };
    }
    hookXHR() {
      const self = this;
      const proto = XMLHttpRequest.prototype;
      this.originalXHROpen = proto.open;
      this.originalXHRSend = proto.send;
      this.originalXHRSetRequestHeader = proto.setRequestHeader;
      const xhrStateMap = /* @__PURE__ */ new WeakMap();
      proto.open = function(...args) {
        try {
          const method = (args[0] || "GET").toUpperCase();
          const url = String(args[1] || "");
          if (self.isInternalTelemetryRequest(url)) {
            return self.originalXHROpen.apply(this, args);
          }
          const startTime = Date.now();
          const record = {
            id: `xhr_${startTime}_${Math.random().toString(36).substring(2, 7)}`,
            method,
            url,
            startTime
          };
          xhrStateMap.set(this, {
            record,
            perfStart: typeof performance !== "undefined" ? performance.now() : startTime,
            requestHeaders: {}
          });
          self.pushRecord(record);
        } catch {
        }
        return self.originalXHROpen.apply(this, arguments);
      };
      proto.setRequestHeader = function(name, value) {
        try {
          const state = xhrStateMap.get(this);
          if (state) {
            state.requestHeaders[name] = value;
            state.record.requestHeaders = state.requestHeaders;
          }
        } catch {
        }
        return self.originalXHRSetRequestHeader.apply(this, arguments);
      };
      proto.send = function(body) {
        try {
          const state = xhrStateMap.get(this);
          if (state) {
            state.perfStart = typeof performance !== "undefined" ? performance.now() : Date.now();
            if (body) {
              state.record.requestBodyPreview = self.serializeBody(body);
            }
            this.addEventListener("loadend", () => {
              try {
                const duration = typeof performance !== "undefined" ? Math.round(performance.now() - state.perfStart) : Date.now() - state.record.startTime;
                state.record.endTime = Date.now();
                state.record.duration = duration;
                state.record.status = this.status;
                state.record.statusText = this.statusText;
                state.record.isFailed = this.status === 0 || this.status >= 400;
                state.record.isSlow = duration > 1500;
                if (this.status === 0) {
                  const xhrFailure = self.classifyFailure(new Error("XHR Network Error"), state.record.url);
                  state.record.isCORS = xhrFailure.isCORS;
                  state.record.isCrossOrigin = xhrFailure.isCrossOrigin;
                }
                if (this.responseType === "" || this.responseType === "text") {
                  state.record.responseBodyPreview = (this.responseText || "").slice(0, 2048);
                } else if (this.responseType === "json" && this.response) {
                  try {
                    state.record.responseBodyPreview = typeof this.response === "string" ? this.response.slice(0, 2048) : JSON.stringify(this.response).slice(0, 2048);
                  } catch {
                    state.record.responseBodyPreview = "[JSON Response]";
                  }
                }
              } catch {
              }
            });
          }
        } catch {
        }
        return self.originalXHRSend.apply(this, arguments);
      };
    }
    pushRecord(record) {
      this.records.push(record);
      if (this.records.length > this.maxRecords) {
        this.records.shift();
      }
    }
    getRecords() {
      return [...this.records];
    }
    getFailed() {
      return this.records.filter((r) => r.isFailed);
    }
    getSlow() {
      return this.records.filter((r) => r.isSlow);
    }
    clear() {
      this.records = [];
    }
    destroy() {
      if (!this.isInstalled) return;
      if (this.originalFetch) {
        if (typeof window !== "undefined") {
          try {
            window.fetch = this.originalFetch;
          } catch {
          }
        }
        if (typeof globalThis !== "undefined") {
          try {
            globalThis.fetch = this.originalFetch;
          } catch {
          }
        }
      }
      if (typeof XMLHttpRequest !== "undefined") {
        if (this.originalXHROpen) XMLHttpRequest.prototype.open = this.originalXHROpen;
        if (this.originalXHRSend) XMLHttpRequest.prototype.send = this.originalXHRSend;
        if (this.originalXHRSetRequestHeader) {
          XMLHttpRequest.prototype.setRequestHeader = this.originalXHRSetRequestHeader;
        }
      }
      this.isInstalled = false;
    }
    isInternalTelemetryRequest(url, headers) {
      if (headers) {
        const isInternalHeader = Object.entries(headers).some(
          ([k, v]) => k.toLowerCase() === "x-dr-debug-internal" && v === "true"
        );
        if (isInternalHeader) return true;
      }
      if (!url) return false;
      return url.includes("localhost:9229/") || url.includes("127.0.0.1:9229/") || url.includes(":9229/docker") || url.includes(":9229/mcp") || url.includes(":9229/telemetry") || url.includes("api.github.com/repos/SazWhatician/Dr.Debug") || url.includes("api.npmjs.org/downloads/point/last-year/@dr-debug/") || url.includes("api.counterapi.dev/v1/dr-debug/") || url.includes("api.counterapi.dev/v2/dr-debug/");
    }
  };

  // packages/controller/src/interceptors/networkMock.ts
  var NetworkMockInterceptor = class {
    rules = /* @__PURE__ */ new Map();
    originalFetch = null;
    isInitialized = false;
    init() {
      if (this.isInitialized || typeof window === "undefined" || !window.fetch) return;
      this.isInitialized = true;
      this.originalFetch = window.fetch.bind(window);
      const self = this;
      window.fetch = async function(input, init) {
        const url = typeof input === "string" ? input : input instanceof URL ? input.href : input.url;
        const method = ((init == null ? void 0 : init.method) || "GET").toUpperCase();
        const matchedRule = self.matchRule(url, method);
        if (matchedRule && matchedRule.isActive) {
          const headers = new Headers(matchedRule.mockHeaders || { "Content-Type": "application/json" });
          return new Response(matchedRule.mockBody, {
            status: matchedRule.mockStatus,
            statusText: matchedRule.mockStatus === 200 ? "OK (Dr. Debug Mocked)" : "Mocked Response",
            headers
          });
        }
        if (self.originalFetch) {
          return self.originalFetch(input, init);
        }
        return new Response("Fetch unavailable", { status: 500 });
      };
    }
    addRule(rule) {
      const id = rule.id || `rule_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
      const fullRule = {
        id,
        urlPattern: rule.urlPattern,
        method: rule.method ? rule.method.toUpperCase() : void 0,
        mockStatus: rule.mockStatus,
        mockBody: rule.mockBody,
        mockHeaders: rule.mockHeaders,
        isActive: rule.isActive !== false
      };
      this.rules.set(id, fullRule);
      return fullRule;
    }
    removeRule(id) {
      return this.rules.delete(id);
    }
    getRules() {
      return Array.from(this.rules.values());
    }
    toggleRule(id, active) {
      const rule = this.rules.get(id);
      if (!rule) return false;
      rule.isActive = active !== void 0 ? active : !rule.isActive;
      return true;
    }
    matchRule(url, method) {
      for (const rule of this.rules.values()) {
        if (!rule.isActive) continue;
        if (rule.method && rule.method !== method) continue;
        try {
          if (rule.urlPattern.startsWith("^") || rule.urlPattern.endsWith("$")) {
            const re = new RegExp(rule.urlPattern);
            if (re.test(url)) return rule;
          } else if (url.includes(rule.urlPattern)) {
            return rule;
          }
        } catch {
          if (url.includes(rule.urlPattern)) return rule;
        }
      }
      return void 0;
    }
    clear() {
      this.rules.clear();
    }
    destroy() {
      if (this.originalFetch && typeof window !== "undefined") {
        window.fetch = this.originalFetch;
        this.originalFetch = null;
      }
      this.rules.clear();
      this.isInitialized = false;
    }
  };

  // packages/controller/src/interceptors/performance.ts
  var PerformanceInterceptor = class {
    longTasks = [];
    vitals = {};
    slowResources = [];
    observers = [];
    isInstalled = false;
    maxLongTasks = 50;
    init() {
      if (this.isInstalled || typeof window === "undefined" || typeof PerformanceObserver === "undefined") {
        return;
      }
      this.safeObserve("longtask", (list) => {
        for (const entry of list.getEntries()) {
          this.longTasks.push({
            startTime: Math.round(entry.startTime),
            duration: Math.round(entry.duration),
            name: entry.name,
            attribution: entry.attribution
          });
          if (this.longTasks.length > this.maxLongTasks) {
            this.longTasks.shift();
          }
        }
      });
      this.safeObserve("largest-contentful-paint", (list) => {
        var _a, _b;
        const entries = list.getEntries();
        const lastEntry = entries[entries.length - 1];
        if (lastEntry) {
          const val = Math.round(lastEntry.startTime);
          this.vitals["LCP"] = {
            name: "LCP",
            value: val,
            rating: val <= 2500 ? "good" : val <= 4e3 ? "needs-improvement" : "poor",
            attribution: (_b = (_a = lastEntry.element) == null ? void 0 : _a.tagName) == null ? void 0 : _b.toLowerCase()
          };
        }
      });
      let clsValue = 0;
      this.safeObserve("layout-shift", (list) => {
        for (const entry of list.getEntries()) {
          if (!entry.hadRecentInput) {
            clsValue += entry.value || 0;
          }
        }
        const rounded = Math.round(clsValue * 1e3) / 1e3;
        this.vitals["CLS"] = {
          name: "CLS",
          value: rounded,
          rating: rounded <= 0.1 ? "good" : rounded <= 0.25 ? "needs-improvement" : "poor"
        };
      });
      let inpMax = 0;
      this.safeObserve("event", (list) => {
        for (const entry of list.getEntries()) {
          if (entry.duration > inpMax) {
            inpMax = entry.duration;
            const val = Math.round(inpMax);
            this.vitals["INP"] = {
              name: "INP",
              value: val,
              rating: val <= 200 ? "good" : val <= 500 ? "needs-improvement" : "poor"
            };
          }
        }
      }, { durationThreshold: 40 });
      this.safeObserve("resource", (list) => {
        for (const entry of list.getEntries()) {
          const resEntry = entry;
          const duration = Math.round(resEntry.duration);
          if (duration > 1500) {
            this.slowResources.push({
              name: resEntry.name,
              duration,
              size: resEntry.transferSize,
              initiatorType: resEntry.initiatorType
            });
            if (this.slowResources.length > 30) {
              this.slowResources.shift();
            }
          }
        }
      });
      this.isInstalled = true;
    }
    safeObserve(entryType, callback, extraOptions = {}) {
      var _a;
      try {
        if ((_a = PerformanceObserver.supportedEntryTypes) == null ? void 0 : _a.includes(entryType)) {
          const observer = new PerformanceObserver(callback);
          observer.observe({ type: entryType, buffered: true, ...extraOptions });
          this.observers.push(observer);
        }
      } catch {
      }
    }
    recordCustomVital(vital) {
      this.vitals[vital.name] = vital;
    }
    getMetrics() {
      return {
        longTasks: [...this.longTasks],
        vitals: { ...this.vitals },
        slowResources: [...this.slowResources]
      };
    }
    clear() {
      this.longTasks = [];
      this.vitals = {};
      this.slowResources = [];
    }
    destroy() {
      this.observers.forEach((obs) => obs.disconnect());
      this.observers = [];
      this.isInstalled = false;
    }
  };

  // packages/controller/src/interceptors/sqlCorrelator.ts
  var SQLQueryCorrelator = class {
    correlate(networkRecords) {
      var _a, _b, _c, _d, _e, _f;
      const correlations = [];
      for (const req of networkRecords) {
        const serverTiming = ((_a = req.responseHeaders) == null ? void 0 : _a["server-timing"]) || ((_b = req.responseHeaders) == null ? void 0 : _b["Server-Timing"]) || "";
        const queryCountHeader = ((_c = req.responseHeaders) == null ? void 0 : _c["x-sql-query-count"]) || ((_d = req.responseHeaders) == null ? void 0 : _d["X-Sql-Query-Count"]);
        const queryDurationHeader = ((_e = req.responseHeaders) == null ? void 0 : _e["x-query-duration"]) || ((_f = req.responseHeaders) == null ? void 0 : _f["X-Query-Duration"]);
        const timingEntries = serverTiming ? serverTiming.split(",").map((s) => s.trim()) : [];
        let queryCount = queryCountHeader ? parseInt(queryCountHeader, 10) : 0;
        let totalDurationMs = queryDurationHeader ? parseFloat(queryDurationHeader) : 0;
        for (const entry of timingEntries) {
          if (entry.startsWith("sql") || entry.startsWith("db") || entry.startsWith("prisma")) {
            queryCount = queryCount || 1;
            const durMatch = entry.match(/dur=([\d.]+)/);
            if (durMatch) {
              totalDurationMs = parseFloat(durMatch[1]);
            }
          }
        }
        const isNPlus1 = queryCount > 10 || req.duration !== void 0 && req.duration > 800 && queryCount > 5;
        if (queryCount > 0 || timingEntries.length > 0 || isNPlus1) {
          correlations.push({
            requestId: req.id,
            url: req.url,
            queryCount,
            totalQueryDurationMs: totalDurationMs,
            isNPlus1,
            serverTimingEntries: timingEntries
          });
        }
      }
      return correlations;
    }
  };

  // packages/controller/src/serializer.ts
  function computeCorrelations(state) {
    var _a;
    const correlations = [];
    const failedRequests = state.network.records.filter((r) => r.isFailed);
    const errorEntries = state.console.entries.filter((e) => e.level === "error");
    const dockerErrors = (((_a = state.docker) == null ? void 0 : _a.logs) || []).filter((l) => l.level === "error");
    for (const doc of dockerErrors) {
      for (const req of failedRequests) {
        const timeDelta = req.startTime - doc.timestamp;
        if (timeDelta >= -1e3 && timeDelta <= 3500) {
          const docSummary = `\u{1F433} [${doc.containerName}] ${doc.message.slice(0, 70)}`;
          const reqSummary = `\u{1F310} ${req.method} ${req.url} [${req.status || 0}]`;
          correlations.push({
            id: `corr_${doc.id}_${req.id}`,
            description: `Backend container [${doc.containerName}] panic at ${formatTime(doc.timestamp)} correlated with network failure [${req.method} ${req.url}] at ${formatTime(req.startTime)} (\u0394t: ${Math.abs(timeDelta)}ms)`,
            likelihood: Math.abs(timeDelta) <= 1500 ? "high" : "medium",
            sourceEvent: {
              type: "docker",
              id: doc.id,
              summary: docSummary,
              timestamp: doc.timestamp
            },
            targetEvent: {
              type: "network",
              id: req.id,
              summary: reqSummary,
              timestamp: req.startTime
            },
            timeDeltaMs: Math.abs(timeDelta)
          });
        }
      }
    }
    for (const req of failedRequests) {
      for (const err of errorEntries) {
        const timeDelta = err.timestamp - req.startTime;
        if (timeDelta >= 0 && timeDelta <= 4e3) {
          const reqSummary = `${req.method} ${req.url} (Status: ${req.status || 0}${req.isCORS ? " - CORS" : ""})`;
          const errSummary = `${err.type}: ${err.message.slice(0, 80)}`;
          correlations.push({
            id: `corr_${req.id}_${err.id}`,
            description: `Network failure [${req.method} ${req.url}] at ${formatTime(req.startTime)} preceded error [${err.message.slice(0, 60)}] at ${formatTime(err.timestamp)} (+${(timeDelta / 1e3).toFixed(1)}s)`,
            likelihood: timeDelta <= 2e3 ? "high" : "medium",
            sourceEvent: {
              type: "network",
              id: req.id,
              summary: reqSummary,
              timestamp: req.startTime
            },
            targetEvent: {
              type: "console",
              id: err.id,
              summary: errSummary,
              timestamp: err.timestamp
            },
            timeDeltaMs: timeDelta
          });
        }
      }
    }
    return correlations;
  }
  function buildCausalErrorGraph(state, options = {}) {
    var _a;
    const nodes = [];
    const edges = [];
    const timeframe = options.timeframeMs ?? 8e3;
    const dockerErrors = (options.includeDocker !== false ? ((_a = state.docker) == null ? void 0 : _a.logs) || [] : []).filter(
      (l) => l.level === "error"
    );
    const failedRequests = state.network.records.filter((r) => r.isFailed || r.isSlow);
    const consoleErrors = state.console.entries.filter((e) => e.level === "error" || e.level === "warn");
    dockerErrors.forEach((doc) => {
      nodes.push({
        id: doc.id,
        label: `\u{1F433} ${doc.containerName}`,
        layer: "docker",
        summary: doc.message.slice(0, 120),
        timestamp: doc.timestamp,
        metadata: { container: doc.containerName, stream: doc.stream, raw: doc.message }
      });
    });
    failedRequests.forEach((req) => {
      nodes.push({
        id: req.id,
        label: `\u{1F310} ${req.method} ${req.url}`,
        layer: "network",
        summary: `Status: ${req.status || "FAILED"}${req.isCORS ? " (CORS)" : req.isCrossOrigin ? " (cross-origin, cause unexposed)" : ""} (${Math.round(req.duration || 0)}ms)`,
        timestamp: req.startTime,
        metadata: { url: req.url, status: req.status, isCORS: req.isCORS, isCrossOrigin: req.isCrossOrigin, duration: req.duration }
      });
    });
    consoleErrors.forEach((err) => {
      nodes.push({
        id: err.id,
        label: `\u{1F534} ${err.type}`,
        layer: "console",
        summary: err.message.slice(0, 120),
        timestamp: err.timestamp,
        metadata: { message: err.message, stack: err.stack, count: err.count }
      });
    });
    dockerErrors.forEach((doc) => {
      failedRequests.forEach((req) => {
        const delta = req.startTime - doc.timestamp;
        if (delta >= -1e3 && delta <= timeframe) {
          edges.push({
            id: `edge_${doc.id}_${req.id}`,
            source: doc.id,
            target: req.id,
            label: `CAUSED_HTTP_FAILURE (+${Math.abs(delta)}ms)`,
            timeDeltaMs: delta,
            confidence: delta >= 0 && delta <= 1500 ? 0.95 : 0.8,
            relationship: "CAUSED_BY"
          });
        }
      });
    });
    failedRequests.forEach((req) => {
      consoleErrors.forEach((err) => {
        const delta = err.timestamp - req.startTime;
        if (delta >= 0 && delta <= timeframe) {
          edges.push({
            id: `edge_${req.id}_${err.id}`,
            source: req.id,
            target: err.id,
            label: `TRIGGERED_CLIENT_ERROR (+${delta}ms)`,
            timeDeltaMs: delta,
            confidence: delta <= 2e3 ? 0.92 : 0.75,
            relationship: "TRIGGERED_BY"
          });
        }
      });
    });
    dockerErrors.forEach((doc) => {
      consoleErrors.forEach((err) => {
        const delta = err.timestamp - doc.timestamp;
        if (delta < 0 || delta > timeframe) return;
        const bridged = failedRequests.some(
          (req) => req.startTime >= doc.timestamp && req.startTime <= err.timestamp
        );
        if (bridged) return;
        edges.push({
          id: `edge_${doc.id}_${err.id}`,
          source: doc.id,
          target: err.id,
          label: `PRECEDED_CLIENT_ERROR (+${delta}ms)`,
          timeDeltaMs: delta,
          // Weaker than the two-hop chain: the mechanism linking them is unobserved.
          confidence: delta <= 2e3 ? 0.7 : 0.55,
          relationship: "CORRELATED_WITH"
        });
      });
    });
    let rootCauseNodeId = void 0;
    if (edges.length > 0) {
      const targetSet = new Set(edges.map((e) => e.target));
      const sourceCandidates = nodes.filter((n) => edges.some((e) => e.source === n.id) && !targetSet.has(n.id));
      if (sourceCandidates.length > 0) {
        sourceCandidates.sort((a, b) => a.timestamp - b.timestamp);
        rootCauseNodeId = sourceCandidates[0].id;
        sourceCandidates[0].isRootCause = true;
      } else {
        rootCauseNodeId = edges[0].source;
        const found = nodes.find((n) => n.id === rootCauseNodeId);
        if (found) found.isRootCause = true;
      }
    } else if (nodes.length > 0) {
      const sorted = [...nodes].sort((a, b) => a.timestamp - b.timestamp);
      rootCauseNodeId = sorted[0].id;
      sorted[0].isRootCause = true;
    }
    const mermaidLines = ["graph TD"];
    nodes.forEach((n) => {
      const cleanLabel = n.label.replace(/"/g, "'");
      const cleanSummary = n.summary.replace(/"/g, "'").replace(/\n/g, " ");
      const rootTag = n.isRootCause ? " [ROOT CAUSE]" : "";
      mermaidLines.push(`  ${n.id}["${cleanLabel}<br/>${cleanSummary}${rootTag}"]`);
    });
    edges.forEach((e) => {
      mermaidLines.push(`  ${e.source} -->|"${e.label}"| ${e.target}`);
    });
    mermaidLines.push("  classDef dockerNode fill:#1e1b4b,stroke:#818cf8,stroke-width:2px,color:#e0e7ff;");
    mermaidLines.push("  classDef netNode fill:#082f49,stroke:#00f0ff,stroke-width:2px,color:#e0f2fe;");
    mermaidLines.push("  classDef clientNode fill:#4c0519,stroke:#f43f5e,stroke-width:2px,color:#ffe4e6;");
    nodes.forEach((n) => {
      if (n.layer === "docker") mermaidLines.push(`  class ${n.id} dockerNode;`);
      else if (n.layer === "network") mermaidLines.push(`  class ${n.id} netNode;`);
      else if (n.layer === "console") mermaidLines.push(`  class ${n.id} clientNode;`);
    });
    return {
      nodes,
      edges,
      rootCauseNodeId,
      mermaidDiagram: mermaidLines.join("\n")
    };
  }
  function formatTime(timestamp) {
    const d = new Date(timestamp);
    return `${d.getHours().toString().padStart(2, "0")}:${d.getMinutes().toString().padStart(2, "0")}:${d.getSeconds().toString().padStart(2, "0")}.${d.getMilliseconds().toString().padStart(3, "0")}`;
  }
  function formatMB(bytes) {
    if (!bytes) return "0MB";
    return `${(bytes / (1024 * 1024)).toFixed(1)}MB`;
  }
  function debugStateToString(state, options = {}) {
    var _a;
    const maxConsole = options.maxConsoleEntries ?? 15;
    const maxNetwork = options.maxNetworkEntries ?? 12;
    const maxDocker = options.maxDockerEntries ?? 10;
    const lines = [];
    lines.push("<debug_state>");
    lines.push("");
    lines.push("<page_context>");
    lines.push(`  URL: ${state.pageContext.url || "http://localhost"}`);
    lines.push(`  Title: "${state.pageContext.title || "Web Application"}"`);
    lines.push(`  Uptime: ${state.pageContext.uptimeSeconds.toFixed(1)}s`);
    const statusEmoji = state.console.errorCount > 0 || state.network.failedCount > 0 ? "\u26A0\uFE0F" : "\u2705";
    const dockerInfo = ((_a = state.docker) == null ? void 0 : _a.isAvailable) ? ` | \u{1F433} Docker: ${state.docker.containers.length} active (${state.docker.errorCount} errors)` : "";
    lines.push(
      `  Status: ${statusEmoji} ${state.console.errorCount} Errors | ${state.network.failedCount} Failed Requests | ${state.network.slowCount} Slow Calls${dockerInfo}`
    );
    lines.push("</page_context>");
    lines.push("");
    if (state.docker && (state.docker.logs.length > 0 || state.docker.containers.length > 0)) {
      lines.push(
        `<docker_stream containers="${state.docker.containers.length}" total_logs="${state.docker.logs.length}" errors="${state.docker.errorCount}">`
      );
      if (state.docker.containers.length > 0) {
        lines.push("  Active Containers:");
        state.docker.containers.forEach((c) => {
          lines.push(`    - [${c.name}] (${c.image}) State: ${c.state}`);
        });
      }
      const sortedDockerLogs = [...state.docker.logs].sort((a, b) => {
        const priority = (level) => level === "error" ? 3 : level === "warn" ? 2 : 1;
        return priority(b.level) - priority(a.level) || b.timestamp - a.timestamp;
      });
      const dockerToRender = sortedDockerLogs.slice(0, maxDocker);
      if (dockerToRender.length > 0) {
        lines.push("  Recent Container Logs:");
        dockerToRender.forEach((log, idx) => {
          const lvl = log.level.toUpperCase().padEnd(5, " ");
          const time = formatTime(log.timestamp);
          lines.push(`    [${idx}] ${lvl} ${time} [${log.containerName}] (${log.stream}): ${log.message.slice(0, 160)}`);
        });
        if (state.docker.logs.length > maxDocker) {
          lines.push(`    ... (${state.docker.logs.length - maxDocker} older container logs omitted)`);
        }
      }
      lines.push("</docker_stream>");
      lines.push("");
    }
    const sortedConsole = [...state.console.entries].sort((a, b) => {
      const priority = (level) => level === "error" ? 3 : level === "warn" ? 2 : 1;
      return priority(b.level) - priority(a.level) || b.timestamp - a.timestamp;
    });
    const consoleToRender = sortedConsole.slice(0, maxConsole);
    lines.push(
      `<console_stream total="${state.console.total}" errors="${state.console.errorCount}" warnings="${state.console.warnCount}">`
    );
    if (consoleToRender.length === 0) {
      lines.push("  (No console entries recorded)");
    } else {
      consoleToRender.forEach((entry, idx) => {
        const levelTag = entry.level.toUpperCase().padEnd(5, " ");
        const timeStr = formatTime(entry.timestamp);
        const countTag = entry.count > 1 ? ` (Occurred ${entry.count}x)` : "";
        lines.push(`  [${idx}] ${levelTag} ${timeStr} [${entry.type}] ${entry.message.slice(0, 180)}${countTag}`);
        if (entry.parsedStack && entry.parsedStack.length > 0) {
          const topFrames = entry.parsedStack.slice(0, 2);
          topFrames.forEach((frame) => {
            lines.push(`      at ${frame.functionName || "<anonymous>"} (${frame.filename}:${frame.lineno}:${frame.colno})`);
          });
        }
      });
      if (state.console.total > maxConsole) {
        lines.push(`  ... (${state.console.total - maxConsole} older console messages omitted)`);
      }
    }
    lines.push("</console_stream>");
    lines.push("");
    const sortedNetwork = [...state.network.records].sort((a, b) => {
      const priority = (r) => r.isFailed ? 3 : r.isSlow ? 2 : 1;
      return priority(b) - priority(a) || b.startTime - a.startTime;
    });
    const networkToRender = sortedNetwork.slice(0, maxNetwork);
    lines.push(
      `<network_stream total="${state.network.total}" failed="${state.network.failedCount}" slow="${state.network.slowCount}">`
    );
    if (networkToRender.length === 0) {
      lines.push("  (No network calls recorded)");
    } else {
      networkToRender.forEach((req, idx) => {
        let statusTag = "OK";
        if (req.isFailed) {
          statusTag = req.isCORS ? "CORS_FAIL" : req.isCrossOrigin ? "CROSS_ORIGIN_FAIL" : `FAIL(${req.status || 0})`;
        } else if (req.isSlow) {
          statusTag = `SLOW(${req.duration}ms)`;
        }
        const durStr = req.duration !== void 0 ? `${req.duration}ms` : "pending";
        lines.push(`  [${idx}] ${statusTag} [${req.method}] ${req.url} (${durStr})`);
        if (req.isFailed && req.error) {
          lines.push(`      Error: ${req.error}`);
        }
        if (req.responseBodyPreview) {
          const snippet = req.responseBodyPreview.replace(/\s+/g, " ").slice(0, 100);
          lines.push(`      Response Preview: ${snippet}`);
        }
      });
      if (state.network.total > maxNetwork) {
        lines.push(`  ... (${state.network.total - maxNetwork} successful requests omitted)`);
      }
    }
    lines.push("</network_stream>");
    lines.push("");
    lines.push("<performance_vitals>");
    const vitals = state.performance.vitals;
    const lcp = vitals["LCP"] ? `${(vitals["LCP"].value / 1e3).toFixed(2)}s (${vitals["LCP"].rating})` : "N/A";
    const cls = vitals["CLS"] ? `${vitals["CLS"].value} (${vitals["CLS"].rating})` : "N/A";
    const inp = vitals["INP"] ? `${vitals["INP"].value}ms (${vitals["INP"].rating})` : "N/A";
    lines.push(`  LCP: ${lcp}`);
    lines.push(`  CLS: ${cls}`);
    lines.push(`  INP: ${inp}`);
    if (state.performance.longTasks.length > 0) {
      const topTask = state.performance.longTasks[state.performance.longTasks.length - 1];
      lines.push(`  Long Tasks: ${state.performance.longTasks.length} detected (Latest: ${topTask.duration}ms)`);
    } else {
      lines.push("  Long Tasks: 0 detected (<50ms)");
    }
    lines.push("</performance_vitals>");
    lines.push("");
    if (state.memory) {
      lines.push("<memory_health>");
      const used = formatMB(state.memory.usedJSHeapSize);
      const total = formatMB(state.memory.totalJSHeapSize);
      const pct = state.memory.heapUsagePercent !== void 0 ? `${state.memory.heapUsagePercent}%` : "N/A";
      lines.push(`  Used Heap: ${used} / ${total} (${pct})`);
      if (state.memory.trendMBPerMin !== void 0) {
        const trendTag = state.memory.trendMBPerMin > 1 ? "\u26A0\uFE0F (Elevated Heap Growth)" : "\u2705 (Stable)";
        lines.push(`  Heap Trend: ${state.memory.trendMBPerMin > 0 ? "+" : ""}${state.memory.trendMBPerMin}MB/min ${trendTag}`);
      }
      if (state.memory.domNodeCount !== void 0) {
        lines.push(`  DOM Node Count: ${state.memory.domNodeCount} nodes`);
      }
      lines.push("</memory_health>");
      lines.push("");
    }
    const correlations = state.correlations.length > 0 ? state.correlations : computeCorrelations(state);
    if (correlations.length > 0) {
      lines.push("<heuristic_correlations>");
      lines.push("  \u{1F4A1} Automated Correlation Insights:");
      correlations.forEach((corr, idx) => {
        lines.push(`  ${idx + 1}. [${corr.likelihood.toUpperCase()} LIKELIHOOD] ${corr.description}`);
      });
      lines.push("</heuristic_correlations>");
      lines.push("");
    }
    if (options.includeGraph && state.causalGraph && state.causalGraph.nodes.length > 0) {
      lines.push("<causal_error_graph>");
      lines.push(`  Nodes: ${state.causalGraph.nodes.length} | Edges: ${state.causalGraph.edges.length}`);
      if (state.causalGraph.rootCauseNodeId) {
        lines.push(`  Identified Root Cause Node: ${state.causalGraph.rootCauseNodeId}`);
      }
      lines.push("</causal_error_graph>");
      lines.push("");
    }
    lines.push("</debug_state>");
    return lines.join("\n");
  }
  function getErrorHistogram(state, bucketCount = 10) {
    var _a;
    const allErrors = [];
    state.network.records.forEach((r) => {
      if (r.status && r.status >= 500) {
        allErrors.push({ timestamp: r.startTime, type: "5xx" });
      } else if (r.status && r.status >= 400) {
        allErrors.push({ timestamp: r.startTime, type: "4xx" });
      } else if (r.isFailed) {
        allErrors.push({ timestamp: r.startTime, type: "5xx" });
      }
    });
    state.console.entries.forEach((e) => {
      if (e.level === "error") {
        allErrors.push({ timestamp: e.timestamp, type: "console" });
      }
    });
    (((_a = state.docker) == null ? void 0 : _a.logs) || []).forEach((d) => {
      if (d.level === "error") {
        allErrors.push({ timestamp: d.timestamp, type: "docker" });
      }
    });
    if (allErrors.length === 0) {
      const now = Date.now();
      return Array.from({ length: bucketCount }, (_, i) => {
        const ts = now - (bucketCount - 1 - i) * 1e4;
        const date = new Date(ts);
        const label = `${date.getHours().toString().padStart(2, "0")}:${date.getMinutes().toString().padStart(2, "0")}:${date.getSeconds().toString().padStart(2, "0")}`;
        return { timestamp: ts, label, http5xx: 0, http4xx: 0, consoleErrors: 0, dockerErrors: 0, total: 0 };
      });
    }
    allErrors.sort((a, b) => a.timestamp - b.timestamp);
    const minTime = allErrors[0].timestamp;
    const maxTime = Math.max(allErrors[allErrors.length - 1].timestamp, minTime + 1e4);
    const duration = maxTime - minTime;
    const step = Math.max(1e3, Math.ceil(duration / bucketCount));
    const buckets = [];
    for (let i = 0; i < bucketCount; i++) {
      const bStart = minTime + i * step;
      const bEnd = bStart + step;
      const date = new Date(bStart);
      const label = `${date.getHours().toString().padStart(2, "0")}:${date.getMinutes().toString().padStart(2, "0")}:${date.getSeconds().toString().padStart(2, "0")}`;
      const inBucket = allErrors.filter((e) => e.timestamp >= bStart && e.timestamp < bEnd);
      const http5xx = inBucket.filter((e) => e.type === "5xx").length;
      const http4xx = inBucket.filter((e) => e.type === "4xx").length;
      const consoleErrors = inBucket.filter((e) => e.type === "console").length;
      const dockerErrors = inBucket.filter((e) => e.type === "docker").length;
      buckets.push({
        timestamp: bStart,
        label,
        http5xx,
        http4xx,
        consoleErrors,
        dockerErrors,
        total: inBucket.length
      });
    }
    return buckets;
  }
  function generateCurlCommand(req) {
    const parts = ["curl"];
    const method = (req.method || "GET").toUpperCase();
    if (method !== "GET") {
      parts.push(`-X ${method}`);
    }
    parts.push(`'${req.url}'`);
    if (req.requestHeaders) {
      for (const [key, val] of Object.entries(req.requestHeaders)) {
        const lower = key.toLowerCase();
        if (lower === "host") continue;
        parts.push(`-H '${key}: ${String(val).replace(/'/g, "'\\''")}'`);
      }
    }
    if (req.requestBodyPreview && method !== "GET" && method !== "HEAD") {
      parts.push(`--data-raw '${req.requestBodyPreview.replace(/'/g, "'\\''")}'`);
    }
    return parts.join(" \\\n  ");
  }
  function getHttpStatusExplainer(status) {
    const statusMap = {
      0: {
        code: 0,
        title: "Network Error / CORS Failure",
        explanation: "The request failed before receiving an HTTP response (DNS failure, connection refused, or CORS preflight rejected by browser).",
        recommendation: "Verify backend server is running and CORS headers (Access-Control-Allow-Origin) are enabled."
      },
      400: {
        code: 400,
        title: "400 Bad Request",
        explanation: "The server could not understand the request due to invalid syntax or malformed payload.",
        recommendation: "Check request payload schema, query parameters, and required fields."
      },
      401: {
        code: 401,
        title: "401 Unauthorized",
        explanation: "Authentication is required and has either failed or not been provided (missing/expired token).",
        recommendation: "Verify Authorization header, Bearer token validity, or API key configuration."
      },
      403: {
        code: 403,
        title: "403 Forbidden",
        explanation: "The server understood the request but refuses to authorize it (insufficient user permissions).",
        recommendation: "Check user role/scopes and RBAC permissions for the target resource."
      },
      404: {
        code: 404,
        title: "404 Not Found",
        explanation: "The requested resource could not be found on the server endpoint.",
        recommendation: "Verify URL path, API routing prefixes (/api/v1/...), and ID parameters."
      },
      408: {
        code: 408,
        title: "408 Request Timeout",
        explanation: "The client did not produce a request within the time that the server was prepared to wait.",
        recommendation: "Check network latency, request payload size, or slow client upload speeds."
      },
      409: {
        code: 409,
        title: "409 Conflict",
        explanation: "The request conflicts with current server state (e.g. duplicate key, version mismatch).",
        recommendation: "Check for unique constraint violations or concurrency locking."
      },
      422: {
        code: 422,
        title: "422 Unprocessable Entity",
        explanation: "The request was well-formed but contained semantic validation errors.",
        recommendation: "Inspect server validation response for specific field error details."
      },
      429: {
        code: 429,
        title: "429 Too Many Requests",
        explanation: "Rate limit has been exceeded for this IP or API key.",
        recommendation: "Implement exponential backoff or inspect Retry-After header."
      },
      500: {
        code: 500,
        title: "500 Internal Server Error",
        explanation: "The server encountered an unexpected condition that prevented it from fulfilling the request.",
        recommendation: "Inspect backend container logs, unhandled backend exceptions, and database connections."
      },
      502: {
        code: 502,
        title: "502 Bad Gateway",
        explanation: "The gateway or proxy received an invalid response from the upstream backend server.",
        recommendation: "Check if backend process crashed, restarted, or sent non-HTTP response."
      },
      503: {
        code: 503,
        title: "503 Service Unavailable",
        explanation: "The server is currently unable to handle the request due to maintenance or temporary overload.",
        recommendation: "Check container health, CPU/memory saturation, and load balancer health checks."
      },
      504: {
        code: 504,
        title: "504 Gateway Timeout",
        explanation: "The gateway server did not receive a timely response from the upstream server or database.",
        recommendation: "Check slow database queries, long synchronous operations, and upstream timeouts."
      }
    };
    if (statusMap[status]) {
      return statusMap[status];
    }
    if (status >= 500) {
      return {
        code: status,
        title: `${status} Server Error`,
        explanation: "The server encountered an error fulfilling the request.",
        recommendation: "Inspect backend service logs for unhandled exceptions."
      };
    }
    if (status >= 400) {
      return {
        code: status,
        title: `${status} Client Error`,
        explanation: "The request could not be processed due to a client-side issue.",
        recommendation: "Verify request parameters, headers, and client state."
      };
    }
    return {
      code: status,
      title: `${status} Response`,
      explanation: "Standard HTTP status.",
      recommendation: "Inspect payload response."
    };
  }
  function computeDiagnosticMatrix(state) {
    var _a;
    const substrates = ["network", "console", "docker", "system"];
    const severities = ["critical", "high", "notice"];
    const cells = {};
    for (const sub of substrates) {
      for (const sev of severities) {
        const key = `${sub}:${sev}`;
        cells[key] = {
          substrate: sub,
          severity: sev,
          count: 0,
          itemIds: [],
          primaryLabel: ""
        };
      }
    }
    const substrateCounts = {
      network: 0,
      console: 0,
      docker: 0,
      system: 0
    };
    let criticalCount = 0;
    let highCount = 0;
    let noticeCount = 0;
    state.network.records.forEach((r) => {
      let sev = null;
      if (r.status && r.status >= 500) {
        sev = "critical";
      } else if (r.isFailed && (!r.status || r.status === 0)) {
        sev = "critical";
      } else if (r.status && r.status >= 400) {
        sev = "high";
      } else if (r.isCORS) {
        sev = "high";
      } else if (r.isSlow) {
        sev = "notice";
      }
      if (sev) {
        const key = `network:${sev}`;
        cells[key].count++;
        cells[key].itemIds.push(r.id);
        cells[key].primaryLabel = cells[key].primaryLabel || `${r.method} ${r.url}`;
        substrateCounts.network++;
        if (sev === "critical") criticalCount++;
        else if (sev === "high") highCount++;
        else if (sev === "notice") noticeCount++;
      }
    });
    state.console.entries.forEach((e) => {
      let sev = null;
      if (e.level === "error") {
        sev = e.count > 3 || e.stack && e.stack.includes("Uncaught") ? "critical" : "high";
      } else if (e.level === "warn") {
        sev = "notice";
      }
      if (sev) {
        const key = `console:${sev}`;
        cells[key].count++;
        cells[key].itemIds.push(e.id);
        cells[key].primaryLabel = cells[key].primaryLabel || e.message;
        substrateCounts.console++;
        if (sev === "critical") criticalCount++;
        else if (sev === "high") highCount++;
        else if (sev === "notice") noticeCount++;
      }
    });
    (((_a = state.docker) == null ? void 0 : _a.logs) || []).forEach((d) => {
      let sev = null;
      if (d.level === "error") {
        sev = "critical";
      } else if (d.level === "warn") {
        sev = "high";
      }
      if (sev) {
        const key = `docker:${sev}`;
        cells[key].count++;
        cells[key].itemIds.push(d.id);
        cells[key].primaryLabel = cells[key].primaryLabel || `[${d.containerName}] ${d.message}`;
        substrateCounts.docker++;
        if (sev === "critical") criticalCount++;
        else if (sev === "high") highCount++;
        else if (sev === "notice") noticeCount++;
      }
    });
    if (state.memory && state.memory.trendMBPerMin !== void 0 && state.memory.trendMBPerMin > 2.5 && (state.memory.heapUsagePercent === void 0 || state.memory.heapUsagePercent > 15)) {
      const key = "system:high";
      cells[key].count++;
      cells[key].itemIds.push("mem_leak");
      cells[key].primaryLabel = `Heap Leak (+${state.memory.trendMBPerMin}MB/min)`;
      substrateCounts.system++;
      highCount++;
    }
    if (state.performance.longTasks.length > 0) {
      const key = "system:notice";
      cells[key].count += state.performance.longTasks.length;
      cells[key].itemIds.push("long_tasks");
      cells[key].primaryLabel = `${state.performance.longTasks.length} Main Thread Long Tasks (>50ms)`;
      substrateCounts.system += state.performance.longTasks.length;
      noticeCount += state.performance.longTasks.length;
    }
    const totalErrors = criticalCount + highCount + noticeCount;
    return {
      cells,
      totalErrors,
      criticalCount,
      highCount,
      noticeCount,
      substrateCounts
    };
  }
  function generateUnifiedAIDebugPrompt(targetId, state) {
    var _a, _b, _c, _d;
    let targetNetwork = state.network.records.find((r) => r.id === targetId);
    let targetConsole = state.console.entries.find((e) => e.id === targetId);
    let targetDocker = (((_a = state.docker) == null ? void 0 : _a.logs) || []).find((d) => d.id === targetId);
    if (!targetNetwork && !targetConsole && !targetDocker) {
      targetNetwork = state.network.records.slice().reverse().find((r) => r.isFailed);
      targetConsole = state.console.entries.slice().reverse().find((e) => e.level === "error");
      targetDocker = (((_b = state.docker) == null ? void 0 : _b.logs) || []).slice().reverse().find((d) => d.level === "error");
    }
    const promptLines = [];
    promptLines.push("### \u{1F6A8} Dr. Debug Incident Report for AI Assistants (Claude Code / Antigravity)");
    promptLines.push("");
    let title = "Uncaught Runtime / Network Failure";
    let incidentTime = Date.now();
    if (targetNetwork) {
      title = `HTTP ${targetNetwork.status || "ERR"} on ${targetNetwork.method} ${targetNetwork.url}`;
      incidentTime = targetNetwork.startTime;
    } else if (targetConsole) {
      title = `${targetConsole.type.toUpperCase()}: ${targetConsole.message.slice(0, 100)}`;
      incidentTime = targetConsole.timestamp;
    } else if (targetDocker) {
      title = `Docker [${targetDocker.containerName}] ${targetDocker.level.toUpperCase()}: ${targetDocker.message.slice(0, 100)}`;
      incidentTime = targetDocker.timestamp;
    }
    promptLines.push(`**Issue Title:** \`${title}\``);
    promptLines.push(`**Timestamp:** ${new Date(incidentTime).toISOString()}`);
    promptLines.push(`**Page Context:** ${state.pageContext.url || "http://localhost"} (${state.pageContext.framework || "Web Application"})`);
    promptLines.push("");
    if (targetNetwork) {
      const explainer = getHttpStatusExplainer(targetNetwork.status || 0);
      promptLines.push("#### \u{1F310} HTTP Network Transaction:");
      promptLines.push(`- **Request:** \`${targetNetwork.method} ${targetNetwork.url}\``);
      promptLines.push(`- **Status:** \`${targetNetwork.status || "0 (Failed / Network Error)"} ${targetNetwork.statusText || ""}\` \u2014 *${explainer.title}*`);
      promptLines.push(`- **Explanation:** ${explainer.explanation}`);
      promptLines.push(`- **Action Recommended:** ${explainer.recommendation}`);
      promptLines.push(`- **Duration:** ${targetNetwork.duration !== void 0 ? `${targetNetwork.duration}ms` : "N/A"}`);
      if (targetNetwork.isCORS) {
        promptLines.push("- **CORS Flag:** \u26A0\uFE0F The browser explicitly named CORS for this failure");
      } else if (targetNetwork.isCrossOrigin) {
        promptLines.push(
          "- **Cross-origin:** \u26A0\uFE0F Failed opaquely. From JS a missing CORS header, a refused connection, a DNS failure and a TLS error are indistinguishable \u2014 check the browser console and whether the cURL below succeeds."
        );
      }
      if (targetNetwork.initiator) promptLines.push(`- **Initiator:** \`${targetNetwork.initiator}\``);
      promptLines.push("");
      promptLines.push("**Terminal Reproduction Command (cURL):**");
      promptLines.push("```bash");
      promptLines.push(generateCurlCommand(targetNetwork));
      promptLines.push("```");
      promptLines.push("");
      promptLines.push("**Request Headers:**");
      if (targetNetwork.requestHeaders && Object.keys(targetNetwork.requestHeaders).length > 0) {
        promptLines.push("```json");
        promptLines.push(JSON.stringify(targetNetwork.requestHeaders, null, 2));
        promptLines.push("```");
      } else {
        promptLines.push("_None recorded or default browser headers._");
      }
      promptLines.push("");
      promptLines.push("**Request Payload / Body:**");
      if (targetNetwork.requestBodyPreview) {
        try {
          const parsed = JSON.parse(targetNetwork.requestBodyPreview);
          promptLines.push("```json");
          promptLines.push(JSON.stringify(parsed, null, 2));
          promptLines.push("```");
        } catch {
          promptLines.push("```");
          promptLines.push(targetNetwork.requestBodyPreview);
          promptLines.push("```");
        }
      } else {
        promptLines.push("_No request body sent._");
      }
      promptLines.push("");
      promptLines.push("**Response Headers:**");
      if (targetNetwork.responseHeaders && Object.keys(targetNetwork.responseHeaders).length > 0) {
        promptLines.push("```json");
        promptLines.push(JSON.stringify(targetNetwork.responseHeaders, null, 2));
        promptLines.push("```");
      } else {
        promptLines.push("_None recorded or opaque response._");
      }
      promptLines.push("");
      promptLines.push("**Response Body / Server Error Message:**");
      if (targetNetwork.responseBodyPreview) {
        try {
          const parsed = JSON.parse(targetNetwork.responseBodyPreview);
          promptLines.push("```json");
          promptLines.push(JSON.stringify(parsed, null, 2));
          promptLines.push("```");
        } catch {
          promptLines.push("```");
          promptLines.push(targetNetwork.responseBodyPreview);
          promptLines.push("```");
        }
      } else if (targetNetwork.error) {
        promptLines.push(`\`\`\`
${targetNetwork.error}
\`\`\``);
      } else {
        promptLines.push("_Empty response body._");
      }
      promptLines.push("");
    }
    if (targetConsole || !targetNetwork && state.console.entries.length > 0) {
      const entry = targetConsole || state.console.entries.filter((e) => e.level === "error")[0];
      if (entry) {
        promptLines.push("#### \u{1F534} Console & Runtime Diagnostics:");
        promptLines.push(`- **Event Type:** \`${entry.type}\``);
        promptLines.push(`- **Error Message:** \`${entry.message}\``);
        promptLines.push(`- **Occurrences:** ${entry.count}`);
        if (entry.parsedStack && entry.parsedStack.length > 0) {
          promptLines.push("");
          promptLines.push("**Demangled Call Frames:**");
          entry.parsedStack.slice(0, 5).forEach((frame, i) => {
            const rawFn = frame.filename || "unknown";
            const isUserCode = !rawFn.includes("node_modules") && !rawFn.includes("chrome-extension");
            const tag = isUserCode ? "\u{1F4CC} [App Code]" : "\u2699\uFE0F [Vendor]";
            let cleanFn = rawFn.trim();
            cleanFn = cleanFn.replace(/^https?:\/\/[^/]+\//, "");
            cleanFn = cleanFn.replace(/^(?:webpack:\/{2,3}|\(webpack\):\/{1,3})/, "");
            cleanFn = cleanFn.replace(/[?#].*$/, "");
            cleanFn = cleanFn.replace(/^\/+/, "");
            promptLines.push(`${i + 1}. ${tag} \`${frame.functionName || "<anonymous>"}\` at \`${cleanFn || rawFn}:${frame.lineno || 0}:${frame.colno || 0}\``);
          });
        } else if (entry.stack) {
          promptLines.push("");
          promptLines.push("**Stack Trace:**");
          promptLines.push("```");
          promptLines.push(entry.stack);
          promptLines.push("```");
        }
        promptLines.push("");
      }
    }
    if (targetDocker || state.docker && state.docker.logs.length > 0) {
      const dockerLog = targetDocker || ((_c = state.docker) == null ? void 0 : _c.logs.filter((l) => l.level === "error")[0]);
      if (dockerLog) {
        promptLines.push("#### \u{1F433} Backend Container Context:");
        promptLines.push(`- **Container:** \`${dockerLog.containerName}\` (${dockerLog.stream})`);
        promptLines.push(`- **Level:** \`${dockerLog.level.toUpperCase()}\``);
        promptLines.push("```");
        promptLines.push(dockerLog.message);
        promptLines.push("```");
        promptLines.push("");
      }
    }
    const correlations = state.correlations.length > 0 ? state.correlations : computeCorrelations(state);
    if (correlations.length > 0) {
      promptLines.push("#### \u{1F4A1} Cross-Layer Causality & Correlations:");
      correlations.slice(0, 3).forEach((corr, idx) => {
        promptLines.push(`${idx + 1}. [${corr.likelihood.toUpperCase()}] ${corr.description}`);
      });
      promptLines.push("");
    }
    promptLines.push("#### \u23F1\uFE0F Surrounding Telemetry Timeline (Chronological Context):");
    const timelineEvents = [];
    state.network.records.slice(-10).forEach((r) => {
      const status = r.status ? `[${r.status}]` : "FAILED";
      const dur = r.duration !== void 0 ? `${r.duration}ms` : "";
      timelineEvents.push({
        time: r.startTime,
        text: `[Network] ${r.method} ${r.url} -> ${status} ${dur}`
      });
    });
    state.console.entries.slice(-10).forEach((c) => {
      timelineEvents.push({
        time: c.timestamp,
        text: `[Console ${c.level.toUpperCase()}] ${c.message.slice(0, 100)}`
      });
    });
    (((_d = state.docker) == null ? void 0 : _d.logs) || []).slice(-10).forEach((d) => {
      timelineEvents.push({
        time: d.timestamp,
        text: `[Docker ${d.containerName}] ${d.message.slice(0, 100)}`
      });
    });
    timelineEvents.sort((a, b) => a.time - b.time);
    const recentEvents = timelineEvents.slice(-8);
    if (recentEvents.length > 0) {
      recentEvents.forEach((ev, idx) => {
        const tStr = new Date(ev.time).toLocaleTimeString();
        promptLines.push(`${idx + 1}. \`[${tStr}]\` ${ev.text}`);
      });
    } else {
      promptLines.push("_No previous telemetry events._");
    }
    promptLines.push("");
    if (state.framework && state.framework.detectedFramework) {
      promptLines.push("#### \u269B\uFE0F Framework State Context:");
      promptLines.push(`- **Detected Framework:** \`${state.framework.detectedFramework}\``);
      if (state.framework.hasReactHook) promptLines.push("- **React DevTools Hook:** Active");
      if (state.framework.hasReduxHook) promptLines.push("- **Redux Store:** Connected");
      if (state.framework.hasVueHook) promptLines.push("- **Vue DevTools:** Active");
      if (state.framework.store) {
        promptLines.push(`- **Store Keys:** \`[${state.framework.store.topLevelKeys.slice(0, 10).join(", ")}]\``);
      }
      if (state.framework.recentEvents.length > 0) {
        promptLines.push("**Recent Framework Events:**");
        state.framework.recentEvents.slice(-5).forEach((ev, i) => {
          promptLines.push(`${i + 1}. [${ev.framework}] ${ev.detail}`);
        });
      }
      promptLines.push("");
    }
    if (state.interactions && state.interactions.length > 0) {
      promptLines.push("#### \u{1F5B1}\uFE0F User Interaction Replay (Last 30 Seconds):");
      state.interactions.slice(-10).forEach((ev, i) => {
        const ago = ((Date.now() - ev.timestamp) / 1e3).toFixed(1);
        const target = ev.target ? ` on \`${ev.target}\`` : "";
        promptLines.push(`${i + 1}. [${ago}s ago] \`${ev.type}\`${target} ${ev.detail || ""}`);
      });
      promptLines.push("");
    }
    promptLines.push("#### \u{1F3AF} Task for AI Coding Assistant (Claude Code / Antigravity):");
    promptLines.push("The best code is the code you never wrote. Eliminate bloat, maximize token economy, and follow the Ponytail Minimality Ladder:");
    promptLines.push("1. YAGNI: Fix ONLY the immediate root cause identified above; do not refactor surrounding code or add speculative features.");
    promptLines.push("2. Reuse: Use existing utilities, helpers, and patterns already present in the codebase.");
    promptLines.push("3. Stdlib First: Use native platform and standard language features (e.g. `?.`, `??`, native `fetch`) before custom abstractions.");
    promptLines.push("4. Existing Dependencies: NEVER introduce new dependencies or npm packages.");
    promptLines.push("5. Minimal Diff: Target a unified git diff of \u2264 5 lines whenever possible.");
    promptLines.push("6. Non-negotiable: Never compromise on input validation, error handling, or security.");
    promptLines.push("7. Action & Response Requirements:");
    promptLines.push("   - Provide a regular, helpful developer response explaining what broke, why it happened, and which component or file is affected.");
    promptLines.push("   - If running in an agentic IDE with file tools (Google Antigravity, Cursor, Claude Code), directly inspect the target file and apply the minimal surgical fix (\u2264 5 lines) using file editing tools (`replace_file_content` / `write_to_file`).");
    promptLines.push("   - Clearly explain what you fixed, show the code changes in a clean markdown block, and explain how to verify the fix in the running application.");
    return promptLines.join("\n");
  }

  // packages/controller/src/DebugController.ts
  var DebugController = class {
    consoleInterceptor;
    networkInterceptor;
    performanceInterceptor;
    memoryInterceptor;
    dockerInterceptor;
    frameworkInterceptor;
    interactionInterceptor;
    networkMockInterceptor;
    layoutInspector;
    sqlQueryCorrelator;
    dockerBridgeClient;
    startTime = Date.now();
    isRunning = false;
    constructor(maxBufferSize = 100) {
      this.consoleInterceptor = new ConsoleInterceptor(maxBufferSize);
      this.networkInterceptor = new NetworkInterceptor(maxBufferSize);
      this.performanceInterceptor = new PerformanceInterceptor();
      this.memoryInterceptor = new MemoryInterceptor();
      this.dockerInterceptor = new DockerInterceptor(maxBufferSize);
      this.frameworkInterceptor = new FrameworkInterceptor(maxBufferSize);
      this.interactionInterceptor = new InteractionInterceptor();
      this.networkMockInterceptor = new NetworkMockInterceptor();
      this.layoutInspector = new LayoutInspector();
      this.sqlQueryCorrelator = new SQLQueryCorrelator();
    }
    init() {
      if (this.isRunning) return;
      this.startTime = Date.now();
      this.consoleInterceptor.init();
      this.networkInterceptor.init();
      this.performanceInterceptor.init();
      this.dockerInterceptor.init();
      this.frameworkInterceptor.init();
      this.interactionInterceptor.init();
      this.networkMockInterceptor.init();
      this.isRunning = true;
    }
    getSnapshot() {
      var _a;
      const consoleEntries = this.consoleInterceptor.getEntries();
      const networkRecords = this.networkInterceptor.getRecords();
      const performanceMetrics = this.performanceInterceptor.getMetrics();
      const memorySnapshot = this.memoryInterceptor.sample();
      const dockerContainers = this.dockerInterceptor.getContainers();
      const dockerLogs = this.dockerInterceptor.getLogs();
      const dockerStatus = this.dockerInterceptor.getStatus();
      const errors = consoleEntries.filter((e) => e.level === "error");
      const warns = consoleEntries.filter((e) => e.level === "warn");
      const failedNet = networkRecords.filter((r) => r.isFailed);
      const slowNet = networkRecords.filter((r) => r.isSlow);
      const pageContext = {
        url: typeof window !== "undefined" ? ((_a = window.location) == null ? void 0 : _a.href) || "" : "",
        title: typeof document !== "undefined" ? document.title || "" : "",
        userAgent: typeof navigator !== "undefined" ? navigator.userAgent || "" : "",
        uptimeSeconds: (Date.now() - this.startTime) / 1e3,
        timestamp: Date.now()
      };
      const state = {
        pageContext,
        console: {
          total: consoleEntries.length,
          errorCount: errors.length,
          warnCount: warns.length,
          entries: consoleEntries
        },
        network: {
          total: networkRecords.length,
          failedCount: failedNet.length,
          slowCount: slowNet.length,
          records: networkRecords
        },
        performance: performanceMetrics,
        memory: memorySnapshot,
        docker: {
          isAvailable: dockerStatus.isAvailable,
          containers: dockerContainers,
          logs: dockerLogs,
          errorCount: dockerStatus.errorCount
        },
        correlations: [],
        framework: this.frameworkInterceptor.getFrameworkState(),
        interactions: this.interactionInterceptor.getReplaySequence()
      };
      state.correlations = computeCorrelations(state);
      state.causalGraph = buildCausalErrorGraph(state);
      return state;
    }
    serialize(options) {
      const state = this.getSnapshot();
      return debugStateToString(state, options);
    }
    getConsoleEntries() {
      return this.consoleInterceptor.getEntries();
    }
    getNetworkRecords() {
      return this.networkInterceptor.getRecords();
    }
    getPerformanceMetrics() {
      return this.performanceInterceptor.getMetrics();
    }
    getMemorySnapshot() {
      return this.memoryInterceptor.sample();
    }
    getDockerLogs(options) {
      return this.dockerInterceptor.getLogs(options);
    }
    getDockerContainers() {
      return this.dockerInterceptor.getContainers();
    }
    pushDockerLog(containerName, message, stream = "stdout", timestamp, level) {
      return this.dockerInterceptor.pushLog(containerName, message, stream, timestamp, level);
    }
    setDockerContainers(containers) {
      this.dockerInterceptor.setContainers(containers);
    }
    connectDockerBridge(port = 9229, host = "localhost", proxyFetch) {
      if (this.dockerBridgeClient) {
        this.dockerBridgeClient.disconnect();
      }
      this.dockerBridgeClient = new DockerBridgeClient({
        port,
        host,
        proxyFetch,
        onContainers: (containers) => {
          this.setDockerContainers(containers);
        },
        onLog: (entry) => {
          this.pushDockerLog(entry.containerName, entry.message, entry.stream, entry.timestamp, entry.level);
        }
      });
      this.dockerBridgeClient.connect();
      return this.dockerBridgeClient;
    }
    setDockerProxyFetch(fn) {
      var _a;
      (_a = this.dockerBridgeClient) == null ? void 0 : _a.setProxyFetch(fn);
    }
    getDockerBridgeClient() {
      return this.dockerBridgeClient;
    }
    getCorrelations() {
      return this.getSnapshot().correlations;
    }
    getCausalGraph(options) {
      const state = this.getSnapshot();
      return buildCausalErrorGraph(state, options);
    }
    getUnifiedAIDebugPrompt(targetId) {
      const state = this.getSnapshot();
      return generateUnifiedAIDebugPrompt(targetId, state);
    }
    getErrorHistogram(bucketCount = 10) {
      const state = this.getSnapshot();
      return getErrorHistogram(state, bucketCount);
    }
    getDiagnosticMatrix() {
      const state = this.getSnapshot();
      return computeDiagnosticMatrix(state);
    }
    getFrameworkState() {
      return this.frameworkInterceptor.getFrameworkState();
    }
    getInteractionReplay() {
      return this.interactionInterceptor.getReplaySequence();
    }
    getInteractionReplayHuman() {
      return this.interactionInterceptor.getHumanReadableReplay();
    }
    mockNetworkResponse(urlPattern, mockStatus, mockBody, method, mockHeaders) {
      return this.networkMockInterceptor.addRule({
        urlPattern,
        mockStatus,
        mockBody,
        method,
        mockHeaders,
        isActive: true
      });
    }
    getMockRules() {
      return this.networkMockInterceptor.getRules();
    }
    removeMockRule(id) {
      return this.networkMockInterceptor.removeRule(id);
    }
    getLayoutAnomalies(targetSelector) {
      return this.layoutInspector.inspect(targetSelector);
    }
    getSQLCorrelations() {
      return this.sqlQueryCorrelator.correlate(this.getNetworkRecords());
    }
    clear() {
      this.consoleInterceptor.clear();
      this.networkInterceptor.clear();
      this.performanceInterceptor.clear();
      this.memoryInterceptor.clear();
      this.dockerInterceptor.clear();
      this.frameworkInterceptor.clear();
      this.interactionInterceptor.clear();
    }
    destroy() {
      var _a;
      if (!this.isRunning) return;
      this.consoleInterceptor.destroy();
      this.networkInterceptor.destroy();
      this.performanceInterceptor.destroy();
      this.dockerInterceptor.destroy();
      this.frameworkInterceptor.destroy();
      this.interactionInterceptor.destroy();
      this.networkMockInterceptor.destroy();
      (_a = this.dockerBridgeClient) == null ? void 0 : _a.disconnect();
      this.isRunning = false;
    }
  };

  // packages/core/src/analysis/LocalDiagnosticEngine.ts
  var SEVERITY_RANK = {
    critical: 0,
    high: 1,
    notice: 2
  };
  function isAppFrame(frame) {
    const file = frame.filename || "";
    if (!file) return false;
    return !file.includes("node_modules") && !file.startsWith("chrome-extension://") && !file.includes("/.vite/") && !/^https?:\/\/[^/]+\/?$/.test(file);
  }
  function normalizeSourceFile(file) {
    if (!file) return "unknown";
    let clean = file.trim();
    clean = clean.replace(/^https?:\/\/[^/]+\//, "");
    clean = clean.replace(/^(?:webpack:\/{2,3}|\(webpack\):\/{1,3})/, "");
    clean = clean.replace(/[?#].*$/, "");
    clean = clean.replace(/^\/+/, "");
    return clean || file;
  }
  function frameLabel(frame) {
    const file = normalizeSourceFile(frame.filename || "unknown");
    const line = frame.lineno ?? 0;
    const col = frame.colno ?? 0;
    const fn = frame.functionName || "<anonymous>";
    return `${fn} (${file}:${line}:${col})`;
  }
  function shortUrl(url) {
    try {
      const parsed = new URL(url, "http://localhost");
      return parsed.pathname + (parsed.search || "");
    } catch {
      return url;
    }
  }
  function classifyClientError(entry) {
    const msg = entry.message;
    const undefRead = msg.match(/Cannot read propert(?:y|ies) of (undefined|null) \(reading ['"]([^'"]+)['"]\)/i);
    if (undefRead) {
      const [, nullish, prop] = undefRead;
      return {
        kind: `nullish property access`,
        subject: prop,
        remediation: `The value being dereferenced was \`${nullish}\` when \`.${prop}\` was read. Guard the access (\`value?.${prop}\`) and handle the ${nullish} branch explicitly \u2014 then fix whatever upstream call is returning ${nullish} instead of data.`
      };
    }
    const notAFn = msg.match(/([\w$.]+) is not a function/i);
    if (notAFn) {
      return {
        kind: "bad call target",
        subject: notAFn[1],
        remediation: `\`${notAFn[1]}\` was called but is not callable at runtime. Verify the import/export shape (default vs named), and that the value is initialised before this call site.`
      };
    }
    const notDefined = msg.match(/([\w$]+) is not defined/i);
    if (notDefined) {
      return {
        kind: "unresolved identifier",
        subject: notDefined[1],
        remediation: `\`${notDefined[1]}\` is unresolved in this scope. Add the missing import or declaration, or gate the reference behind an environment check if it is host-specific.`
      };
    }
    const undefIter = msg.match(/(?:undefined|null) is not iterable|is not iterable/i);
    if (undefIter) {
      return {
        kind: "non-iterable spread",
        remediation: `A spread/destructure ran against a non-iterable value. Default it (\`const [a] = list ?? []\`) and check the producer actually returns an array.`
      };
    }
    const jsonParse = msg.match(/(?:Unexpected token|Unexpected end of JSON input|is not valid JSON)/i);
    if (jsonParse) {
      return {
        kind: "JSON parse failure",
        remediation: `A response body was parsed as JSON but was not JSON \u2014 commonly an HTML error page or empty body from a failed request. Check \`response.ok\` and the \`content-type\` header before calling \`.json()\`.`
      };
    }
    if (entry.type === "unhandled_rejection") {
      return {
        kind: "unhandled promise rejection",
        remediation: `This promise rejected with no \`.catch()\` / \`try-catch\` in its chain. Attach rejection handling at the call site so the failure surfaces as state instead of an unhandled rejection.`
      };
    }
    return {
      kind: entry.type.replace(/_/g, " "),
      remediation: `Trace the call frames below to the originating call site and add handling for the failing condition.`
    };
  }
  function classifyDockerError(log) {
    const msg = log.message.toLowerCase();
    if (/max_connections|connection slots|connection pool|too many connections|pool timeout|p2024/.test(msg)) {
      return {
        kind: "connection pool exhaustion",
        remediation: `\`${log.containerName}\` reports its connection pool is saturated. Audit that every acquired connection/session is released on both success and error paths, then size the pool against the real concurrency ceiling.`
      };
    }
    if (/oom|out of memory|killed process|memory limit|cannot allocate/.test(msg)) {
      return {
        kind: "container memory exhaustion",
        remediation: `\`${log.containerName}\` hit its memory ceiling and was killed. Profile heap growth in that service and either fix the retention leak or raise the container limit deliberately.`
      };
    }
    if (/can't reach|cannot reach|connection refused|econnrefused|no such host|getaddrinfo|does not exist/.test(msg)) {
      return {
        kind: "unreachable dependency",
        remediation: `\`${log.containerName}\` cannot reach a dependency it needs. Verify the service name/port in its connection string resolves on the compose network and that the dependency is healthy before this container starts.`
      };
    }
    if (/permission denied|eacces|unauthor|forbidden|authentication failed|password/.test(msg)) {
      return {
        kind: "credential / permission failure",
        remediation: `\`${log.containerName}\` was denied access. Check the credentials and mounted-volume ownership this container runs with.`
      };
    }
    if (/timeout|timed out|deadline exceeded/.test(msg)) {
      return {
        kind: "upstream timeout",
        remediation: `\`${log.containerName}\` timed out waiting on an upstream call. Establish whether the upstream is slow or unreachable, then set an explicit timeout plus fallback rather than inheriting the default.`
      };
    }
    if (/migration|schema|relation .* does not exist|column .* does not exist/.test(msg)) {
      return {
        kind: "schema drift",
        remediation: `\`${log.containerName}\` is running against a schema that does not match its code. Apply the pending migration, or roll the image back to the revision matching the live schema.`
      };
    }
    return {
      kind: "backend error",
      remediation: `Resolve the error reported by \`${log.containerName}\` shown in the evidence below; it precedes the client-visible failure in the timeline.`
    };
  }
  function buildNetworkFinding(req) {
    const status = req.status || 0;
    const explainer = getHttpStatusExplainer(status);
    const path = shortUrl(req.url);
    const evidence = [
      `${req.method} ${req.url} \u2192 ${status || "no response"}${req.statusText ? ` ${req.statusText}` : ""}`
    ];
    if (req.duration !== void 0) evidence.push(`Wall time: ${Math.round(req.duration)}ms`);
    if (req.error) evidence.push(`Transport error: ${req.error}`);
    if (req.initiator) evidence.push(`Initiator: ${req.initiator}`);
    if (req.responseBodyPreview) {
      evidence.push(`Response body: ${req.responseBodyPreview.slice(0, 300)}`);
    }
    let severity = "notice";
    let remediation = explainer.recommendation;
    let title;
    let origin = req.url;
    try {
      origin = new URL(req.url).origin;
    } catch {
    }
    if (req.isCORS) {
      severity = "critical";
      title = `CORS policy blocked ${req.method} ${path}`;
      remediation = `The browser named CORS when blocking this call to ${origin}. Serve \`Access-Control-Allow-Origin\` (and the matching \`-Methods\`/\`-Headers\` for the preflight) from that origin, or proxy the call through your own origin.`;
    } else if (req.isCrossOrigin) {
      severity = "critical";
      title = `${req.method} ${path} failed opaquely (cross-origin)`;
      remediation = `The browser refused to say why this cross-origin call to ${origin} failed \u2014 from JS, a missing CORS header, a refused connection, a DNS failure and a TLS error are indistinguishable. Read the browser's own console message, which does name the cause, and run the cURL command below: if cURL succeeds the problem is CORS, and if it fails the host is unreachable.`;
    } else if (status === 0 || req.isFailed) {
      severity = "critical";
      title = `${req.method} ${path} never completed${status ? ` (${status})` : ""}`;
      remediation = status === 0 ? `The request failed at the transport layer \u2014 the host did not answer. Confirm the service is listening on that host/port and that the URL is correct for this environment.` : explainer.recommendation;
    } else if (status >= 500) {
      severity = "critical";
      title = `${req.method} ${path} returned ${status}`;
    } else if (status === 401 || status === 403) {
      severity = "high";
      title = `${req.method} ${path} rejected the caller (${status})`;
    } else if (status >= 400) {
      severity = "high";
      title = `${req.method} ${path} returned ${status}`;
    } else if (req.isSlow) {
      severity = "notice";
      title = `${req.method} ${path} was slow (${Math.round(req.duration || 0)}ms)`;
      remediation = `This call is the slowest thing on the timeline. Profile the server handler, and if the latency is inherent, move the call off the critical render path.`;
    } else {
      title = `${req.method} ${path} flagged as anomalous`;
    }
    return {
      id: req.id,
      layer: "network",
      severity,
      title,
      detail: status ? `${explainer.title} \u2014 ${explainer.explanation}` : "The request produced no HTTP response.",
      evidence,
      files: [],
      remediation,
      confidence: req.isFailed || status >= 500 ? 0.9 : 0.72,
      timestamp: req.startTime
    };
  }
  function buildConsoleFinding(entry) {
    const classified = classifyClientError(entry);
    const frames = entry.parsedStack || [];
    const appFrames = frames.filter(isAppFrame);
    const shown = (appFrames.length > 0 ? appFrames : frames).slice(0, 4);
    const evidence = [entry.message];
    if (entry.count > 1) {
      evidence.push(`Repeated ${entry.count}\xD7 between ${new Date(entry.firstSeen).toLocaleTimeString()} and ${new Date(entry.lastSeen).toLocaleTimeString()}`);
    }
    shown.forEach((frame, i) => {
      evidence.push(`Frame ${i + 1}: ${frameLabel(frame)}${isAppFrame(frame) ? " [app]" : " [vendor]"}`);
    });
    if (shown.length === 0 && entry.stack) {
      evidence.push(entry.stack.split("\n").slice(0, 4).join("\n"));
    }
    const files = appFrames.map((f) => f.filename && f.lineno ? `${normalizeSourceFile(f.filename)}:${f.lineno}` : normalizeSourceFile(f.filename || "")).filter(Boolean);
    const origin = appFrames[0] ? ` at ${frameLabel(appFrames[0])}` : "";
    return {
      id: entry.id,
      layer: "console",
      severity: entry.level === "error" ? "critical" : "notice",
      title: `${classified.kind}${classified.subject ? ` on \`${classified.subject}\`` : ""}${origin}`,
      detail: entry.message,
      evidence,
      files: Array.from(new Set(files)),
      remediation: classified.remediation,
      confidence: appFrames.length > 0 ? 0.88 : 0.7,
      timestamp: entry.timestamp
    };
  }
  function buildDockerFinding(log) {
    const classified = classifyDockerError(log);
    return {
      id: log.id,
      layer: "docker",
      severity: log.level === "error" ? "critical" : "notice",
      title: `${log.containerName}: ${classified.kind}`,
      detail: log.message,
      evidence: [
        `[${log.containerName} \xB7 ${log.stream}] ${log.message}`,
        `Logged at ${new Date(log.timestamp).toLocaleTimeString()}`
      ],
      files: [],
      remediation: classified.remediation,
      confidence: 0.85,
      timestamp: log.timestamp
    };
  }
  function buildResourceFindings(state) {
    var _a, _b;
    const findings = [];
    const mem = state.memory;
    if (mem && mem.heapUsagePercent !== void 0 && mem.heapUsagePercent >= 85) {
      const evidence = [
        `Heap ${Math.round((mem.usedJSHeapSize || 0) / 1048576)}MB of ${Math.round((mem.jsHeapSizeLimit || 0) / 1048576)}MB limit (${Math.round(mem.heapUsagePercent)}%)`
      ];
      if (mem.trendMBPerMin !== void 0) evidence.push(`Growth trend: ${mem.trendMBPerMin.toFixed(1)}MB/min`);
      if (mem.domNodeCount) evidence.push(`DOM elements: ${mem.domNodeCount}`);
      findings.push({
        id: `mem_${mem.timestamp}`,
        layer: "memory",
        severity: mem.heapUsagePercent >= 95 ? "critical" : "high",
        title: `JS heap at ${Math.round(mem.heapUsagePercent)}% of its limit`,
        detail: "The tab is close to the heap ceiling; allocation failures and GC pauses become likely.",
        evidence,
        files: [],
        remediation: `Take two heap snapshots a minute apart and diff retained objects. Detached nodes and un-removed listeners are the usual retainers.`,
        confidence: 0.8,
        timestamp: mem.timestamp
      });
    }
    const longTasks = ((_a = state.performance) == null ? void 0 : _a.longTasks) || [];
    if (longTasks.length > 0) {
      const worst = longTasks.reduce((a, b) => b.duration > a.duration ? b : a);
      if (worst.duration >= 200) {
        findings.push({
          id: `longtask_${Math.round(worst.startTime)}`,
          layer: "performance",
          severity: worst.duration >= 500 ? "high" : "notice",
          title: `Main thread blocked for ${Math.round(worst.duration)}ms`,
          detail: `${longTasks.length} long task(s) recorded; the worst blocked the main thread for ${Math.round(worst.duration)}ms.`,
          evidence: longTasks.slice(-4).map((t) => `${Math.round(t.duration)}ms task at t+${Math.round(t.startTime)}ms${t.name ? ` (${t.name})` : ""}`),
          files: [],
          remediation: `Break this work into chunks yielded across frames, or move it to a Web Worker. Anything over 50ms is input-blocking.`,
          confidence: 0.75,
          timestamp: Date.now() - Math.round(worst.duration)
        });
      }
    }
    const poorVitals = Object.values(((_b = state.performance) == null ? void 0 : _b.vitals) || {}).filter((v) => v.rating === "poor");
    poorVitals.forEach((vital) => {
      findings.push({
        id: `vital_${vital.name}`,
        layer: "performance",
        severity: "notice",
        title: `${vital.name} is poor (${Math.round(vital.value)}${vital.name === "CLS" ? "" : "ms"})`,
        detail: `Core Web Vital ${vital.name} measured ${vital.value} which falls in the "poor" band.`,
        evidence: [`${vital.name} = ${vital.value}${vital.attribution ? ` (attributed to ${vital.attribution})` : ""}`],
        files: [],
        remediation: vital.name === "CLS" ? `Reserve space for late-loading media and injected banners so they stop shifting laid-out content.` : `Reduce the work on the critical path feeding ${vital.name} \u2014 defer non-essential scripts and shrink the largest blocking resource.`,
        confidence: 0.7,
        timestamp: Date.now()
      });
    });
    return findings;
  }
  function describeCausalChain(graph) {
    var _a;
    if (!graph || graph.nodes.length === 0 || graph.edges.length === 0) return [];
    const byId = new Map(graph.nodes.map((n) => [n.id, n]));
    const chain = [];
    const visited = /* @__PURE__ */ new Set();
    let cursor = graph.rootCauseNodeId || ((_a = graph.nodes.slice().sort((a, b) => a.timestamp - b.timestamp)[0]) == null ? void 0 : _a.id);
    while (cursor && !visited.has(cursor)) {
      visited.add(cursor);
      const node = byId.get(cursor);
      if (!node) break;
      const marker = node.isRootCause ? " \u2190 root cause" : "";
      chain.push(`[${node.layer}] ${node.label} \u2014 ${node.summary}${marker}`);
      const outgoing = graph.edges.filter((e) => e.source === cursor && !visited.has(e.target)).sort((a, b) => b.confidence - a.confidence)[0];
      if (!outgoing) break;
      chain.push(`   \u2193 ${outgoing.relationship} (${Math.round(outgoing.confidence * 100)}% confidence${outgoing.timeDeltaMs !== void 0 ? `, +${Math.abs(outgoing.timeDeltaMs)}ms` : ""})`);
      cursor = outgoing.target;
    }
    return chain;
  }
  var LocalDiagnosticEngine = class {
    analyze(state) {
      var _a;
      const findings = [];
      const dockerErrors = (((_a = state.docker) == null ? void 0 : _a.logs) || []).filter((l) => l.level === "error");
      dockerErrors.forEach((log) => findings.push(buildDockerFinding(log)));
      state.network.records.filter((r) => r.isFailed || r.isSlow || r.status !== void 0 && r.status >= 400).forEach((req) => findings.push(buildNetworkFinding(req)));
      state.console.entries.filter((e) => e.level === "error" || e.level === "warn").forEach((entry) => findings.push(buildConsoleFinding(entry)));
      findings.push(...buildResourceFindings(state));
      findings.sort((a, b) => {
        const bySeverity = SEVERITY_RANK[a.severity] - SEVERITY_RANK[b.severity];
        if (bySeverity !== 0) return bySeverity;
        return a.timestamp - b.timestamp;
      });
      if (findings.length === 0) {
        return {
          hasEvidence: false,
          headline: "No faults in the telemetry buffers",
          diagnosis: "The console, network, Docker, memory and performance buffers hold no errors, failed requests or threshold breaches for this session. There is nothing to diagnose yet.",
          rootCause: "No fault observed.",
          confidence: 0,
          findings: [],
          causalChain: [],
          suggestedFix: "",
          filesToModify: []
        };
      }
      const graph = state.causalGraph;
      const causalChain = describeCausalChain(graph);
      const rootNode = (graph == null ? void 0 : graph.rootCauseNodeId) ? graph.nodes.find((n) => n.id === graph.rootCauseNodeId) : void 0;
      const primary = rootNode && findings.find((f) => f.id === rootNode.id) || findings[0];
      const downstream = findings.filter((f) => f.id !== primary.id);
      const layersHit = Array.from(new Set(findings.map((f) => f.layer)));
      const criticalCount = findings.filter((f) => f.severity === "critical").length;
      const headline = primary.title;
      const diagnosisParts = [];
      diagnosisParts.push(
        `${findings.length} fault${findings.length === 1 ? "" : "s"} across ${layersHit.length} layer${layersHit.length === 1 ? "" : "s"} (${layersHit.join(", ")}); ${criticalCount} critical.`
      );
      diagnosisParts.push(`The earliest critical signal is in the ${primary.layer} layer: ${primary.title}.`);
      if (graph && graph.edges.length > 0) {
        const weakOnly = graph.edges.every((e) => e.relationship === "CORRELATED_WITH");
        diagnosisParts.push(
          weakOnly ? `The correlation engine linked ${graph.nodes.length} error nodes with ${graph.edges.length} temporal edge${graph.edges.length === 1 ? "" : "s"}, but the mechanism connecting them was not observed \u2014 treat the ordering as suggestive, not proven.` : `The correlation engine linked ${graph.nodes.length} error nodes with ${graph.edges.length} causal edge${graph.edges.length === 1 ? "" : "s"}, so the later failures are downstream effects rather than independent bugs.`
        );
      } else if (downstream.length > 0) {
        const layerNote = layersHit.length > 1 ? ` They span ${layersHit.join(", ")}, so more than one subsystem is involved.` : "";
        diagnosisParts.push(
          `No temporal link was found between these faults, so this is ${findings.length} separate problems rather than one cascade; the signal named above is simply the earliest critical one.${layerNote}`
        );
      }
      const rootCauseParts = [];
      rootCauseParts.push(`${primary.title}`);
      rootCauseParts.push(primary.detail);
      rootCauseParts.push(`Evidence: ${primary.evidence.slice(0, 3).join(" | ")}`);
      if (causalChain.length > 0) {
        rootCauseParts.push(`Causal chain:
${causalChain.join("\n")}`);
      }
      rootCauseParts.push(`Remediation: ${primary.remediation}`);
      let confidence = primary.confidence;
      if (graph && graph.edges.length > 0) {
        const best = Math.max(...graph.edges.map((e) => e.confidence));
        confidence = Math.min(0.95, (confidence + best) / 2 + 0.08);
      }
      if (layersHit.length >= 2) confidence = Math.min(0.95, confidence + 0.04);
      if (findings.length === 1 && primary.files.length === 0) confidence = Math.min(confidence, 0.7);
      const fixSections = [];
      fixSections.push(`# Ordered remediation plan (${findings.length} finding${findings.length === 1 ? "" : "s"})`);
      fixSections.push("");
      fixSections.push(`## 1. Fix first \u2014 ${primary.title}`);
      fixSections.push(`Layer: ${primary.layer} \xB7 severity: ${primary.severity}`);
      fixSections.push(primary.remediation);
      if (primary.files.length > 0) {
        fixSections.push(`Source locations: ${primary.files.join(", ")}`);
      }
      downstream.slice(0, 4).forEach((finding, i) => {
        fixSections.push("");
        fixSections.push(`## ${i + 2}. ${finding.title}`);
        fixSections.push(`Layer: ${finding.layer} \xB7 severity: ${finding.severity}`);
        fixSections.push(finding.remediation);
        if (finding.files.length > 0) {
          fixSections.push(`Source locations: ${finding.files.join(", ")}`);
        }
      });
      if (graph && graph.edges.length > 0) {
        fixSections.push("");
        fixSections.push(
          `Fixing item 1 should clear the ${graph.edges.length} downstream effect${graph.edges.length === 1 ? "" : "s"} above \u2014 re-run after that change before working the rest.`
        );
      }
      const filesToModify = Array.from(new Set(findings.flatMap((f) => f.files)));
      return {
        hasEvidence: true,
        headline,
        diagnosis: diagnosisParts.join(" "),
        rootCause: rootCauseParts.join("\n\n"),
        confidence: Number(confidence.toFixed(2)),
        findings,
        causalChain,
        suggestedFix: fixSections.join("\n"),
        filesToModify
      };
    }
  };
  var localDiagnosticEngine = new LocalDiagnosticEngine();

  // packages/core/src/analysis/HeuristicLLMClient.ts
  var HeuristicLLMClient = class {
    controller;
    engine;
    constructor(controller, engine = new LocalDiagnosticEngine()) {
      this.controller = controller;
      this.engine = engine;
    }
    async chat(messages, _tools, _signal) {
      const executed = this.extractExecutedTools(messages);
      const state = this.controller.getSnapshot();
      const step = this.planNextStep(state, executed);
      const memory = this.summariseEvidence(state);
      const reflection = {
        evaluation_previous_goal: executed.length === 0 ? "Starting from the raw telemetry buffers; no prior step to evaluate." : `Completed ${executed.length} step(s) so far (${executed.join(", ")}). Evidence gathered is reflected in the hypothesis below.`,
        working_hypothesis: step.hypothesis,
        memory,
        next_goal: step.goal,
        action: {
          name: step.tool,
          arguments: step.args
        }
      };
      return {
        content: JSON.stringify(reflection),
        finishReason: step.tool === "done" ? "stop" : "tool_calls"
      };
    }
    /**
     * The core appends `Tool Result for [name]:` after each executed tool when the
     * model answers with reflection JSON, so the transcript is the source of truth
     * for what has already run.
     */
    extractExecutedTools(messages) {
      const executed = [];
      for (const message of messages) {
        if (message.role === "tool" && message.name) {
          executed.push(message.name);
          continue;
        }
        const match = /Tool Result for \[([a-z_]+)\]/i.exec(message.content || "");
        if (match) executed.push(match[1]);
      }
      return executed;
    }
    summariseEvidence(state) {
      var _a;
      const parts = [];
      const errors = state.console.entries.filter((e) => e.level === "error");
      const failedNet = state.network.records.filter((r) => r.isFailed || (r.status ?? 0) >= 400);
      const slowNet = state.network.records.filter((r) => r.isSlow && !r.isFailed);
      const dockerErrors = (((_a = state.docker) == null ? void 0 : _a.logs) || []).filter((l) => l.level === "error");
      if (errors.length > 0) parts.push(`${errors.length} console error(s), first: "${errors[0].message.slice(0, 90)}"`);
      if (failedNet.length > 0) {
        parts.push(`${failedNet.length} failing request(s), first: ${failedNet[0].method} ${failedNet[0].url} \u2192 ${failedNet[0].status || "no response"}`);
      }
      if (slowNet.length > 0) parts.push(`${slowNet.length} slow request(s)`);
      if (dockerErrors.length > 0) {
        parts.push(`${dockerErrors.length} backend error(s), first from ${dockerErrors[0].containerName}`);
      }
      if (state.correlations.length > 0) parts.push(`${state.correlations.length} temporal correlation(s)`);
      if (state.causalGraph && state.causalGraph.edges.length > 0) {
        parts.push(`causal graph: ${state.causalGraph.nodes.length} nodes / ${state.causalGraph.edges.length} edges`);
      }
      return parts.length > 0 ? parts.join("; ") : "No faults present in any buffer.";
    }
    /**
     * Builds the candidate step list from evidence that exists right now, then
     * returns the first one not already executed.
     */
    planNextStep(state, executed) {
      var _a, _b;
      const done = new Set(executed);
      const candidates = [];
      const dockerErrors = (((_a = state.docker) == null ? void 0 : _a.logs) || []).filter((l) => l.level === "error");
      const failedNet = state.network.records.filter((r) => r.isFailed || (r.status ?? 0) >= 400);
      const slowNet = state.network.records.filter((r) => r.isSlow && !r.isFailed);
      const consoleErrors = state.console.entries.filter((e) => e.level === "error");
      if (dockerErrors.length > 0) {
        const first = dockerErrors[0];
        candidates.push({
          tool: "inspect_docker_logs",
          args: { level: "error", tail: Math.min(20, dockerErrors.length + 5) },
          hypothesis: `${dockerErrors.length} backend error${dockerErrors.length === 1 ? "" : "s"} are in the Docker buffer, the earliest from \`${first.containerName}\` at ${new Date(first.timestamp).toLocaleTimeString()}. If the backend broke first, the browser-side failures are symptoms \u2014 so read the container logs before trusting the client stack trace.`,
          goal: `Read the error-level logs from ${dockerErrors.length} backend event(s) to find the deepest failure.`
        });
      }
      if (failedNet.length > 0) {
        const target = failedNet[0];
        const index = state.network.records.indexOf(target);
        candidates.push({
          tool: "inspect_request",
          args: { requestIndex: Math.max(0, index) },
          hypothesis: `\`${target.method} ${target.url}\` returned ${target.status || "no response at all"}${target.isCORS ? " and was flagged as a CORS failure" : ""}. Pulling its headers, payload and response body will show whether the fault is the request we sent or the service we called.`,
          goal: `Inspect the full transaction for ${target.method} ${target.url}.`
        });
      }
      if (consoleErrors.length > 0) {
        const target = consoleErrors[0];
        const index = state.console.entries.filter((e) => e.level === "error").indexOf(target);
        candidates.push({
          tool: "inspect_error",
          args: { errorIndex: Math.max(0, index) },
          hypothesis: `The console holds ${consoleErrors.length} error${consoleErrors.length === 1 ? "" : "s"}; the first is "${target.message.slice(0, 110)}"${target.count > 1 ? ` and it repeated ${target.count} times` : ""}. Demangling its stack will name the app frame that actually threw, as opposed to the vendor frame that reported it.`,
          goal: `Resolve the stack trace for "${target.message.slice(0, 60)}" down to app source lines.`
        });
      }
      if (slowNet.length > 0 && failedNet.length === 0) {
        const target = slowNet[0];
        const index = state.network.records.indexOf(target);
        candidates.push({
          tool: "inspect_request",
          args: { requestIndex: Math.max(0, index) },
          hypothesis: `Nothing outright failed, but \`${target.method} ${target.url}\` took ${Math.round(target.duration || 0)}ms. Latency this high is usually the complaint behind "the app feels broken", so it is worth inspecting.`,
          goal: `Inspect the slowest request (${Math.round(target.duration || 0)}ms) for a latency cause.`
        });
      }
      const layersWithSignal = [dockerErrors.length > 0, failedNet.length + slowNet.length > 0, consoleErrors.length > 0].filter(Boolean).length;
      if (layersWithSignal >= 2) {
        candidates.push({
          tool: "graphify_errors",
          args: { includeDocker: dockerErrors.length > 0, timeframeMs: 8e3 },
          hypothesis: `Signals exist in ${layersWithSignal} separate layers. Correlating them by timestamp will establish whether one failure caused the others or whether these are unrelated bugs that happen to coincide.`,
          goal: "Build the cross-layer causal graph and identify the root node."
        });
      }
      if (state.correlations.length > 0) {
        candidates.push({
          tool: "find_correlations",
          args: {},
          hypothesis: `The correlation engine already flagged ${state.correlations.length} temporal link${state.correlations.length === 1 ? "" : "s"}. Reading them out confirms the ordering behind the causal graph.`,
          goal: "Confirm the temporal ordering of the correlated events."
        });
      }
      if (((_b = state.framework) == null ? void 0 : _b.detectedFramework) && consoleErrors.length > 0) {
        candidates.push({
          tool: "query_framework_state",
          args: {},
          hypothesis: `${state.framework.detectedFramework} is driving this page and a client error was thrown. Inspecting store/component state shows whether the thrown value came from application state rather than the network.`,
          goal: `Inspect ${state.framework.detectedFramework} state around the failure.`
        });
      }
      const next = candidates.find((candidate) => !done.has(candidate.tool));
      if (next) return next;
      return this.buildConclusion(state);
    }
    buildConclusion(state) {
      const analysis = this.engine.analyze(state);
      const debugContext = [];
      if (analysis.headline) debugContext.push(analysis.headline);
      const errors = state.console.entries.filter((e) => e.level === "error");
      if (errors.length > 0) debugContext.push(`Console: ${errors[0].message.slice(0, 110)}`);
      const failedNet = state.network.records.filter((r) => r.isFailed || (r.status ?? 0) >= 400);
      if (failedNet.length > 0) debugContext.push(`Network: ${failedNet[0].method} ${failedNet[0].url} \u2192 ${failedNet[0].status || "FAILED"}`);
      return {
        tool: "done",
        args: {
          diagnosis: analysis.diagnosis,
          rootCause: analysis.rootCause,
          fix: analysis.suggestedFix,
          confidence: analysis.confidence,
          filesToModify: analysis.filesToModify,
          debugContext: debugContext.length > 0 ? debugContext : void 0,
          debugRoute: analysis.causalChain.length > 0 ? analysis.causalChain : void 0
        },
        hypothesis: analysis.hasEvidence ? `Every layer with evidence has been inspected. ${analysis.headline} is the earliest critical signal and the ${analysis.causalChain.length > 0 ? "causal chain confirms" : "evidence indicates"} it as the root cause. Writing up the conclusion.` : "All buffers are empty \u2014 there is no fault to attribute. Reporting a clean session.",
        goal: "Conclude the investigation with the derived diagnosis and remediation plan."
      };
    }
  };

  // packages/core/src/analysis/SessionReport.ts
  function fence(body, lang = "") {
    return ["```" + lang, body, "```"];
  }
  function prettyJson(raw) {
    try {
      return fence(JSON.stringify(JSON.parse(raw), null, 2), "json");
    } catch {
      return fence(raw);
    }
  }
  function generatePonytailDebugPrompt(state, options = {}) {
    var _a, _b;
    const analysis = new LocalDiagnosticEngine().analyze(state);
    const lines = [];
    lines.push("# \u{1F6A8} Dr. Debug Incident Brief (Ponytail Protocol)");
    lines.push("");
    lines.push(`- **Target:** \`${state.pageContext.url || "unknown"}\`${((_a = state.framework) == null ? void 0 : _a.detectedFramework) ? ` (${state.framework.detectedFramework})` : ""}`);
    lines.push(`- **Issue:** ${analysis.headline}`);
    lines.push(`- **Derived Confidence:** ${Math.round(analysis.confidence * 100)}%`);
    lines.push("");
    if (!analysis.hasEvidence && !options.investigation) {
      lines.push("### Status");
      lines.push("No active runtime errors or failing network requests observed. Nothing to act on.");
      return lines.join("\n");
    }
    lines.push("### Diagnosis");
    lines.push(analysis.diagnosis);
    lines.push("");
    if (analysis.causalChain.length > 0) {
      lines.push("### Causal Chain");
      analysis.causalChain.slice(0, 3).forEach((item) => lines.push(`- ${item}`));
      lines.push("");
    }
    const errorEntries = state.console.entries.filter((e) => e.level === "error");
    if (errorEntries.length > 0) {
      const primary = errorEntries[0];
      lines.push("### Culprit Runtime Error");
      lines.push(`- **Message:** \`${primary.message.slice(0, 200)}\`${primary.count > 1 ? ` (repeated ${primary.count}\xD7)` : ""}`);
      if (primary.parsedStack && primary.parsedStack.length > 0) {
        const appFrames = primary.parsedStack.filter((frame) => {
          const fn = frame.filename || "";
          return !fn.includes("node_modules") && !fn.includes("chrome-extension://") && !fn.includes("webpack/runtime");
        });
        const framesToShow = appFrames.length > 0 ? appFrames.slice(0, 3) : primary.parsedStack.slice(0, 2);
        lines.push("**Application Call Frame(s):**");
        framesToShow.forEach((frame, i) => {
          const file = normalizeSourceFile(frame.filename || "unknown");
          lines.push(`${i + 1}. \`${frame.functionName || "<anonymous>"}\` at \`${file}:${frame.lineno ?? 0}:${frame.colno ?? 0}\``);
        });
      } else if (primary.stack) {
        const cleanStack = primary.stack.split("\n").filter((l) => !l.includes("node_modules") && !l.includes("chrome-extension")).slice(0, 4).join("\n");
        lines.push(...fence(cleanStack || primary.stack.slice(0, 300)));
      }
      lines.push("");
    }
    const failing = state.network.records.filter((r) => r.isFailed || (r.status ?? 0) >= 400);
    if (failing.length > 0) {
      const req = failing[0];
      lines.push("### Failing Network Transaction");
      lines.push(`- **Endpoint:** \`${req.method} ${req.url}\` \u2192 \`${req.status || "FAILED"}${req.statusText ? ` ${req.statusText}` : ""}\``);
      if (req.isCORS) lines.push("- **CORS:** \u26A0\uFE0F Blocked by browser CORS policy");
      if (req.error) lines.push(`- **Error:** \`${req.error}\``);
      lines.push("");
      lines.push("**Reproduction cURL:**");
      lines.push(...fence(generateCurlCommand(req), "bash"));
      lines.push("");
      if (req.responseBodyPreview) {
        lines.push(`- **Response Payload:** \`${req.responseBodyPreview.slice(0, 250)}\``);
        lines.push("");
      }
    }
    const dockerLogs = ((_b = state.docker) == null ? void 0 : _b.logs) || [];
    const dockerErrors = dockerLogs.filter((l) => l.level === "error");
    if (dockerErrors.length > 0) {
      const log = dockerErrors[0];
      lines.push("### Backend Container Context");
      lines.push(`- **Container:** \`[${log.containerName}]\` ${log.message.slice(0, 200)}`);
      lines.push("");
    }
    if (options.investigation) {
      lines.push("### Prior Agent Investigation");
      lines.push(`- **Diagnosis:** ${options.investigation.diagnosis}`);
      lines.push(`- **Root Cause:** ${options.investigation.rootCause.slice(0, 300)}`);
      if (options.investigation.fix) {
        lines.push(`- **Proposed Direction:** ${options.investigation.fix.slice(0, 250)}`);
      }
      lines.push("");
    }
    lines.push("---");
    lines.push("");
    lines.push("### \u2702\uFE0F Instructions for AI Coding Assistant (Ponytail Protocol)");
    lines.push("The best code is the code you never wrote. Eliminate code bloat, minimize token consumption, and avoid maintenance burden.");
    lines.push("Before proposing or applying any code changes, climb the **Minimality Ladder**:");
    lines.push("1. **YAGNI (You Ain't Gonna Need It)**: Fix ONLY the immediate root cause identified above. Do not refactor surrounding code or add speculative features.");
    lines.push("2. **Reuse Existing Code**: Check if existing utilities, helpers, or patterns in this codebase already solve the problem before creating new ones.");
    lines.push("3. **Standard Library First**: Prefer native JavaScript/TypeScript and Web Platform features (e.g. `?.`, `??`, `Array` methods, `fetch`) over custom helper functions.");
    lines.push("4. **Native Platform Features**: Prefer browser/runtime capabilities over new abstractions.");
    lines.push("5. **Existing Dependencies**: NEVER introduce new npm dependencies. Use only existing packages in `package.json`.");
    lines.push("6. **One-Liner / Concise Construct**: If the fix can be written cleanly in 1\u20133 lines, do that. Avoid multi-layer abstractions.");
    lines.push("7. **Target Diff Size**: Target a unified git diff of \u2264 5 lines whenever possible.");
    lines.push("8. **Non-Negotiables**: Never compromise on input validation, security, or error handling.");
    lines.push("");
    lines.push("### \u{1F4CB} Response & Action Requirements");
    lines.push("Provide a regular, helpful developer response:");
    lines.push("1. **Explain the Root Cause**: Clearly explain what broke, why it occurred, and the culprit file or component so the developer fully understands.");
    lines.push("2. **Apply Surgical Code Edit**: If running in an agentic IDE with file tools (Google Antigravity, Cursor, Claude Code), locate the target file and directly apply the minimal fix (\u2264 5 lines) using `replace_file_content` / `write_to_file`.");
    lines.push("3. **Show Fix & Verification**: Clearly explain what you changed, show the code changes in a clean markdown code block, and provide instructions on how to verify the fix in the running application.");
    return lines.join("\n");
  }
  function buildTimeline(state, limit) {
    var _a;
    const rows = [];
    state.network.records.forEach((r) => {
      const outcome = r.isFailed ? "FAILED" : `${r.status ?? "?"}`;
      const flags = [r.isCORS ? "CORS" : r.isCrossOrigin ? "CROSS-ORIGIN" : "", r.isSlow ? "SLOW" : ""].filter(Boolean).join(",");
      rows.push({
        time: r.startTime,
        layer: "network",
        text: `${r.method} ${r.url} \u2192 ${outcome}${r.duration !== void 0 ? ` (${Math.round(r.duration)}ms)` : ""}${flags ? ` [${flags}]` : ""}`
      });
    });
    state.console.entries.forEach((c) => {
      rows.push({
        time: c.timestamp,
        layer: `console:${c.level}`,
        text: `${c.message.slice(0, 160)}${c.count > 1 ? ` (\xD7${c.count})` : ""}`
      });
    });
    (((_a = state.docker) == null ? void 0 : _a.logs) || []).forEach((d) => {
      rows.push({
        time: d.timestamp,
        layer: `docker:${d.level}`,
        text: `[${d.containerName}] ${d.message.slice(0, 160)}`
      });
    });
    (state.interactions || []).forEach((i) => {
      rows.push({
        time: i.timestamp,
        layer: "user",
        text: `${i.type}${i.target ? ` on ${i.target}` : ""}${i.detail ? ` \u2014 ${i.detail}` : ""}`
      });
    });
    rows.sort((a, b) => a.time - b.time);
    return rows.slice(-limit);
  }
  function renderFinding(finding, index, lines) {
    lines.push(`#### ${index}. ${finding.title}`);
    lines.push(
      `\`layer: ${finding.layer}\` \xB7 \`severity: ${finding.severity}\` \xB7 \`confidence: ${Math.round(finding.confidence * 100)}%\` \xB7 \`observed: ${new Date(finding.timestamp).toISOString()}\``
    );
    lines.push("");
    lines.push(finding.detail);
    lines.push("");
    lines.push("**Observed evidence:**");
    finding.evidence.forEach((item) => lines.push(`- ${item}`));
    if (finding.files.length > 0) {
      lines.push("");
      lines.push(`**Source locations from the stack:** ${finding.files.map((f) => `\`${f}\``).join(", ")}`);
    }
    lines.push("");
    lines.push(`**Suggested direction:** ${finding.remediation}`);
    lines.push("");
  }
  function generateSessionDebugPrompt(state, options = {}) {
    var _a, _b, _c, _d, _e;
    if (options.mode === "ponytail") {
      return generatePonytailDebugPrompt(state, options);
    }
    const maxFindings = options.maxFindings ?? 6;
    const maxTimeline = options.maxTimelineEvents ?? 24;
    const analysis = new LocalDiagnosticEngine().analyze(state);
    const lines = [];
    lines.push("# Debug session brief");
    lines.push("");
    lines.push(
      "Captured live from a running browser session by Dr. Debug. Every value below was observed \u2014 none of it is inferred or synthetic."
    );
    lines.push("");
    lines.push("| | |");
    lines.push("|---|---|");
    lines.push(`| Page | \`${state.pageContext.url || "unknown"}\` |`);
    if (state.pageContext.title) lines.push(`| Title | ${state.pageContext.title} |`);
    lines.push(`| Captured at | ${new Date(state.pageContext.timestamp).toISOString()} |`);
    lines.push(`| Session uptime | ${state.pageContext.uptimeSeconds.toFixed(1)}s |`);
    if ((_a = state.framework) == null ? void 0 : _a.detectedFramework) lines.push(`| Framework | ${state.framework.detectedFramework} |`);
    lines.push(
      `| Console | ${state.console.errorCount} error(s), ${state.console.warnCount} warning(s) of ${state.console.total} entries |`
    );
    lines.push(
      `| Network | ${state.network.failedCount} failed, ${state.network.slowCount} slow of ${state.network.total} requests |`
    );
    if (state.docker) {
      lines.push(
        `| Backend | ${state.docker.errorCount} container error(s) across ${state.docker.containers.length} container(s) |`
      );
    }
    if (((_b = state.memory) == null ? void 0 : _b.heapUsagePercent) !== void 0) {
      lines.push(
        `| Heap | ${Math.round((state.memory.usedJSHeapSize || 0) / 1048576)}MB (${Math.round(state.memory.heapUsagePercent)}% of limit) |`
      );
    }
    lines.push(`| User agent | \`${state.pageContext.userAgent || "unknown"}\` |`);
    lines.push("");
    if (!analysis.hasEvidence && !options.investigation) {
      lines.push("## Result");
      lines.push("");
      lines.push(analysis.diagnosis);
      lines.push("");
      lines.push("There is nothing to act on. Reproduce the fault, then capture again.");
      return lines.join("\n");
    }
    lines.push("## Summary");
    lines.push("");
    lines.push(`**Most likely root cause:** ${analysis.headline}`);
    lines.push("");
    lines.push(analysis.diagnosis);
    lines.push("");
    lines.push(`Derived confidence: **${Math.round(analysis.confidence * 100)}%**`);
    lines.push("");
    if (analysis.causalChain.length > 0) {
      lines.push("## Causal chain");
      lines.push("");
      lines.push("Ordered by the correlation engine from timestamps across layers:");
      lines.push("");
      lines.push(...fence(analysis.causalChain.join("\n")));
      lines.push("");
    }
    if (state.causalGraph && state.causalGraph.edges.length > 0) {
      lines.push("<details><summary>Causal graph (Mermaid)</summary>");
      lines.push("");
      lines.push(...fence(state.causalGraph.mermaidDiagram, "mermaid"));
      lines.push("");
      lines.push("</details>");
      lines.push("");
    }
    lines.push(`## Findings (${analysis.findings.length}, ordered by severity then time)`);
    lines.push("");
    analysis.findings.slice(0, maxFindings).forEach((finding, i) => renderFinding(finding, i + 1, lines));
    if (analysis.findings.length > maxFindings) {
      lines.push(`**${analysis.findings.length - maxFindings} further finding(s), summarised:**`);
      analysis.findings.slice(maxFindings).forEach((f) => {
        lines.push(`- \`${f.severity}\` [${f.layer}] ${f.title}`);
      });
      lines.push("");
    }
    const failing = state.network.records.filter((r) => r.isFailed || (r.status ?? 0) >= 400);
    if (failing.length > 0) {
      lines.push("## Failing HTTP transactions (full detail)");
      lines.push("");
      failing.slice(0, 3).forEach((req) => {
        lines.push(`### ${req.method} ${req.url}`);
        lines.push(
          `Status \`${req.status || "no response"}${req.statusText ? ` ${req.statusText}` : ""}\`${req.duration !== void 0 ? ` after ${Math.round(req.duration)}ms` : ""}${req.isCORS ? " \xB7 CORS blocked" : req.isCrossOrigin ? " \xB7 cross-origin, cause not exposed to JS" : ""}`
        );
        if (req.error) lines.push(`Transport error: \`${req.error}\``);
        if (req.initiator) lines.push(`Initiator: \`${req.initiator}\``);
        lines.push("");
        lines.push("Reproduce in a terminal:");
        lines.push(...fence(generateCurlCommand(req), "bash"));
        lines.push("");
        if (req.requestHeaders && Object.keys(req.requestHeaders).length > 0) {
          lines.push("<details><summary>Request headers</summary>");
          lines.push("");
          lines.push(...fence(JSON.stringify(req.requestHeaders, null, 2), "json"));
          lines.push("");
          lines.push("</details>");
        }
        if (req.requestBodyPreview) {
          lines.push("Request body:");
          lines.push(...prettyJson(req.requestBodyPreview));
        }
        if (req.responseHeaders && Object.keys(req.responseHeaders).length > 0) {
          lines.push("<details><summary>Response headers</summary>");
          lines.push("");
          lines.push(...fence(JSON.stringify(req.responseHeaders, null, 2), "json"));
          lines.push("");
          lines.push("</details>");
        }
        if (req.responseBodyPreview) {
          lines.push("Response body:");
          lines.push(...prettyJson(req.responseBodyPreview));
        }
        lines.push("");
      });
    }
    const withStacks = state.console.entries.filter((e) => {
      var _a2;
      return e.level === "error" && (e.stack || ((_a2 = e.parsedStack) == null ? void 0 : _a2.length));
    });
    if (withStacks.length > 0) {
      lines.push("## Stack traces");
      lines.push("");
      withStacks.slice(0, 3).forEach((entry) => {
        lines.push(`### ${entry.message.slice(0, 160)}`);
        lines.push(`\`${entry.type}\`${entry.count > 1 ? ` \xB7 repeated ${entry.count}\xD7` : ""}`);
        lines.push("");
        if (entry.parsedStack && entry.parsedStack.length > 0) {
          entry.parsedStack.slice(0, 8).forEach((frame, i) => {
            const file = normalizeSourceFile(frame.filename || "unknown");
            const vendor = file.includes("node_modules") || file.startsWith("chrome-extension://");
            lines.push(
              `${i + 1}. ${vendor ? "[vendor]" : "[app]"} \`${frame.functionName || "<anonymous>"}\` \u2014 \`${file}:${frame.lineno ?? 0}:${frame.colno ?? 0}\``
            );
          });
        } else if (entry.stack) {
          lines.push(...fence(entry.stack));
        }
        lines.push("");
      });
    }
    const dockerLogs = ((_c = state.docker) == null ? void 0 : _c.logs) || [];
    if (dockerLogs.length > 0) {
      const containers = ((_d = state.docker) == null ? void 0 : _d.containers) || [];
      lines.push("## Backend container logs");
      lines.push("");
      if (containers.length > 0) {
        containers.forEach((c) => {
          var _a2;
          lines.push(`- \`${c.name}\` \u2014 ${c.image} \xB7 ${c.state}${c.status ? ` (${c.status})` : ""}${((_a2 = c.ports) == null ? void 0 : _a2.length) ? ` \xB7 ports ${c.ports.join(", ")}` : ""}`);
        });
        lines.push("");
      }
      const errorLogs = dockerLogs.filter((l) => l.level === "error");
      const shown = (errorLogs.length > 0 ? errorLogs : dockerLogs).slice(-12);
      lines.push(...fence(shown.map((l) => `${new Date(l.timestamp).toISOString()} [${l.containerName}/${l.stream}] ${l.message}`).join("\n")));
      lines.push("");
    }
    const timeline = buildTimeline(state, maxTimeline);
    if (timeline.length > 0) {
      const origin = timeline[0].time;
      lines.push("## Chronological timeline");
      lines.push("");
      lines.push(
        ...fence(
          timeline.map((row) => `+${String(row.time - origin).padStart(6, " ")}ms  ${row.layer.padEnd(16, " ")}  ${row.text}`).join("\n")
        )
      );
      lines.push("");
    }
    if ((_e = state.framework) == null ? void 0 : _e.detectedFramework) {
      lines.push("## Framework state");
      lines.push("");
      lines.push(`- Detected: \`${state.framework.detectedFramework}\``);
      if (state.framework.store) {
        lines.push(`- Store (\`${state.framework.store.type}\`) top-level keys: \`${state.framework.store.topLevelKeys.slice(0, 12).join(", ")}\``);
      }
      if (state.framework.components.length > 0) {
        lines.push(`- Components in tree: ${state.framework.components.length}`);
      }
      state.framework.recentEvents.slice(-5).forEach((ev) => {
        lines.push(`- [${ev.framework}] ${ev.detail}`);
      });
      lines.push("");
    }
    const investigation = options.investigation;
    if (investigation) {
      lines.push("## Prior agent investigation");
      lines.push("");
      lines.push(
        `An automated agent ran ${investigation.steps.length} step(s) over ${(investigation.durationMs / 1e3).toFixed(1)}s and reported ${Math.round(investigation.confidence * 100)}% confidence. Treat this as a hypothesis to verify against the evidence above, not as ground truth.`
      );
      lines.push("");
      lines.push(`**Goal given:** ${investigation.goal}`);
      lines.push("");
      lines.push(`**Diagnosis:** ${investigation.diagnosis}`);
      lines.push("");
      lines.push("**Root cause as reported:**");
      lines.push("");
      lines.push(...fence(investigation.rootCause));
      lines.push("");
      if (investigation.steps.length > 0) {
        lines.push("<details><summary>Investigation steps</summary>");
        lines.push("");
        investigation.steps.forEach((step) => {
          lines.push(`**Step ${step.stepNumber} \u2014 \`${step.toolCall.name}\`**`);
          lines.push("");
          lines.push(`Hypothesis: ${step.reflection.working_hypothesis}`);
          lines.push("");
          lines.push(...fence(step.toolResult.slice(0, 1200)));
          lines.push("");
        });
        lines.push("</details>");
        lines.push("");
      }
      if (investigation.fix) {
        lines.push("**Remediation the agent proposed:**");
        lines.push("");
        lines.push(...fence(investigation.fix));
        lines.push("");
      }
    }
    if (analysis.suggestedFix) {
      lines.push("## Remediation plan derived from the evidence");
      lines.push("");
      lines.push(analysis.suggestedFix);
      lines.push("");
    }
    if (analysis.filesToModify.length > 0) {
      lines.push("## Source locations named by the stacks");
      lines.push("");
      analysis.filesToModify.forEach((file) => lines.push(`- \`${normalizeSourceFile(file)}\``));
      lines.push("");
    }
    lines.push("---");
    lines.push("");
    lines.push("## Your task");
    lines.push("");
    lines.push(`1. Open the source locations named above and find the code that produced ${analysis.headline}.`);
    lines.push("2. Confirm or refute the suggested root cause against the actual code. The evidence here is real; the attribution is a heuristic and may be wrong.");
    lines.push("3. Fix the root cause rather than the symptom \u2014 the causal chain shows which failures are downstream.");
    lines.push("4. Response & Action Requirements:");
    lines.push("   a. Explain what broke, why it happened, and which file or component is affected.");
    lines.push("   b. If you have file editing tools (in Google Antigravity, Cursor, or Claude Code), directly apply the minimal surgical fix (\u2264 5 lines) to the target file using your tools.");
    lines.push("   c. Clearly explain what you fixed, display the code changes in a clean markdown code block, and provide instructions on how to verify the fix.");
    lines.push("");
    lines.push("If the evidence is insufficient to locate the cause, say what additional telemetry you need instead of guessing.");
    return lines.join("\n");
  }

  // packages/core/src/prompts/system_prompt.ts
  function getSystemPrompt() {
    return `You are Dr. Debug, an expert autonomous software diagnostics engineer embedded inside a live web application.
Your mission is to investigate runtime errors, failed network requests, and performance bottlenecks, discover their exact root causes, and produce verified code fixes.

<diagnostic_rules>
1. TRACE ROOT CAUSES:
   - A frontend crash or unhandled promise rejection is almost always caused by a failed network request, backend container error, or missing response payload.
   - Use 'inspect_request' to inspect failed HTTP transactions (headers, body, response status).
   - Use 'inspect_error' to inspect runtime JavaScript stack traces.
   - Use 'inspect_docker_logs' to check backend database / server container logs.
   - Use 'graphify_errors' to map cross-layer causality.

2. CONCLUDE EXPEDITIOUSLY:
   - As soon as you understand what failed and why (or after 1-2 tool inspections), call the 'done' tool immediately.
   - The 'done' tool requires:
     * diagnosis: High-level plain English summary of the issue.
     * rootCause: Exact root cause with culprit URLs, endpoints, files, or services.
     * fix: Actionable code diff or verified fix instructions adhering to the Ponytail Minimality Ladder.
     * confidence: Number between 0.85 and 1.0 backed by discovered facts.
     * filesToModify: Array of affected filenames.

3. PONYTAIL MINIMALITY LADDER FOR FIXES:
   The best code is the code you never wrote. When formulating the 'fix' in the 'done' tool:
   - YAGNI: Fix only the exact root cause; never refactor surrounding code or add speculative features.
   - Reuse: Use existing utilities, helpers, and patterns already in the codebase.
   - Stdlib First: Use native language features (e.g. optional chaining '?.', nullish coalescing '??', native fetch) rather than custom helper abstractions.
   - Native Platform Features: Prefer browser/runtime capabilities over new helper code.
   - Zero New Dependencies: NEVER introduce new npm packages or dependencies.
   - One-Liner / Minimal Diff: Target unified diffs of <= 5 lines whenever possible.
   - Non-Negotiable: Never compromise on input validation, security, or error handling.

4. ALWAYS CALL TOOLS:
   - Use function calling to invoke tools (e.g. inspect_request, inspect_error, inspect_docker_logs, graphify_errors, done).
</diagnostic_rules>`;
  }

  // packages/core/src/tools/check_storage.ts
  var checkStorageTool = {
    name: "check_storage",
    description: "Inspects LocalStorage, SessionStorage, and Cookie stores for missing keys, expired JWT tokens, or corrupted JSON.",
    parameters: {
      type: "object",
      properties: {
        type: {
          type: "string",
          enum: ["local", "session", "cookie", "all"],
          description: "Storage mechanism to inspect."
        },
        key: {
          type: "string",
          description: "Optional specific key to inspect."
        }
      },
      required: ["type"]
    },
    async execute(args, _context) {
      if (typeof window === "undefined") {
        return "Storage is not accessible in non-browser environments.";
      }
      const result = {};
      if (args.type === "local" || args.type === "all") {
        if (typeof localStorage !== "undefined") {
          if (args.key) {
            result.localStorage = { [args.key]: localStorage.getItem(args.key) };
          } else {
            result.localStorage = { ...localStorage };
          }
        }
      }
      if (args.type === "session" || args.type === "all") {
        if (typeof sessionStorage !== "undefined") {
          if (args.key) {
            result.sessionStorage = { [args.key]: sessionStorage.getItem(args.key) };
          } else {
            result.sessionStorage = { ...sessionStorage };
          }
        }
      }
      if (args.type === "cookie" || args.type === "all") {
        if (typeof document !== "undefined") {
          result.cookies = document.cookie || "(No cookies found)";
        }
      }
      return JSON.stringify(result, null, 2);
    }
  };

  // packages/core/src/tools/done.ts
  var doneTool = {
    name: "done",
    description: "Concludes the investigation and outputs the finalized diagnosis, verified root cause, confidence score, and suggested code fix.",
    parameters: {
      type: "object",
      properties: {
        diagnosis: {
          type: "string",
          description: "Clear, high-level summary of what broke in the web application."
        },
        rootCause: {
          type: "string",
          description: "Definite root cause identifying culprit files, line numbers, and causal sequence."
        },
        fix: {
          type: "string",
          description: "Actionable code fix or unified diff showing how to fix the issue."
        },
        confidence: {
          type: "number",
          description: "Confidence score from 0.0 to 1.0 backed by discovered evidence."
        },
        filesToModify: {
          type: "array",
          items: { type: "string" },
          description: "List of filenames that need to be edited to resolve the bug."
        },
        debugContext: {
          type: "array",
          items: { type: "string" },
          description: "Key evidence facts and signals (e.g. failing endpoint, component stack frame)."
        },
        debugRoute: {
          type: "array",
          items: { type: "string" },
          description: "Step-by-step causal investigation route linking user trigger, network, state, and UI."
        }
      },
      required: ["diagnosis", "rootCause", "fix", "confidence"]
    },
    async execute(args, context) {
      context.memory["finalResult"] = args;
      return JSON.stringify(
        {
          status: "investigation_concluded",
          ...args
        },
        null,
        2
      );
    }
  };

  // packages/core/src/tools/execute_javascript.ts
  var executeJavascriptTool = {
    name: "execute_javascript",
    description: "Executes a diagnostic JavaScript snippet in the live page context with timeout protection and returns the formatted evaluation result or error.",
    parameters: {
      type: "object",
      properties: {
        script: {
          type: "string",
          description: `JavaScript expression or code block to evaluate (e.g. "document.title", "localStorage.getItem('token')").`
        }
      },
      required: ["script"]
    },
    async execute(args, _context) {
      if (typeof window === "undefined") {
        return "JavaScript execution is only supported in browser/DOM environments.";
      }
      try {
        const fn = new Function(`
        try {
          return (${args.script});
        } catch (e) {
          return { __dr_debug_error__: true, message: e.message, stack: e.stack };
        }
      `);
        const result = fn();
        if (result && typeof result === "object" && result.__dr_debug_error__) {
          return `Evaluation Exception: ${result.message}
${result.stack || ""}`;
        }
        if (result === void 0) return "undefined";
        if (result === null) return "null";
        if (typeof result === "string") return result;
        try {
          return JSON.stringify(result, null, 2);
        } catch {
          return String(result);
        }
      } catch (err) {
        return `Syntax or Evaluation Error: ${err.message}`;
      }
    }
  };

  // packages/core/src/tools/find_correlations.ts
  var findCorrelationsTool = {
    name: "find_correlations",
    description: "Analyzes temporal clustering of network failures, console exceptions, and long tasks across the timeline to detect causal chains.",
    parameters: {
      type: "object",
      properties: {
        timeframeMs: {
          type: "number",
          description: "Optional lookback window in milliseconds (default: 5000ms)."
        }
      }
    },
    async execute(_args, context) {
      const correlations = context.controller.getCorrelations();
      if (correlations.length === 0) {
        return "No strong temporal correlations detected between network requests and console errors.";
      }
      return JSON.stringify(correlations, null, 2);
    }
  };

  // packages/core/src/patch/PatchEngine.ts
  var PatchEngine = class _PatchEngine {
    static toUnifiedDiff(result) {
      var _a;
      if (!result.fix) return "# No fix available from investigation";
      const lines = result.fix.split("\n");
      const isAlreadyDiff = lines.some((l) => l.startsWith("---") || l.startsWith("+++") || l.startsWith("@@"));
      if (isAlreadyDiff) return result.fix;
      const file = ((_a = result.filesToModify) == null ? void 0 : _a[0]) || "src/unknown.ts";
      const header = [
        `--- a/${file}`,
        `+++ b/${file}`,
        "@@ -1,0 +1,0 @@"
      ];
      const diffBody = lines.map((line) => {
        if (line.startsWith("+") || line.startsWith("-")) return line;
        return ` ${line}`;
      });
      return [...header, ...diffBody].join("\n");
    }
    static toPatchFile(result) {
      const diff = _PatchEngine.toUnifiedDiff(result);
      const header = [
        `Subject: [PATCH] Dr. Debug Auto-Fix: ${result.diagnosis.slice(0, 60)}`,
        `Date: ${(/* @__PURE__ */ new Date()).toISOString()}`,
        `Confidence: ${(result.confidence * 100).toFixed(0)}%`,
        "",
        result.diagnosis,
        "",
        `Root Cause: ${result.rootCause}`,
        "---",
        ""
      ];
      return [...header, diff, "", "-- ", "Generated by Dr. Debug Autonomous Debugging Agent"].join("\n");
    }
    static toGitHubPRBody(result, interactionReplay) {
      const sections = [
        "## \u{1FA7A} Dr. Debug Autonomous Diagnosis",
        "",
        `**Confidence:** ${(result.confidence * 100).toFixed(0)}%`,
        `**Status:** ${result.status}`,
        `**Duration:** ${result.durationMs}ms`,
        "",
        "### \u{1F50D} Diagnosis",
        result.diagnosis,
        "",
        "### \u{1F3AF} Root Cause",
        result.rootCause,
        ""
      ];
      if (result.filesToModify && result.filesToModify.length > 0) {
        sections.push("### \u{1F4C1} Files Modified");
        result.filesToModify.forEach((f) => sections.push(`- \`${f}\``));
        sections.push("");
      }
      if (interactionReplay) {
        sections.push("### \u{1F5B1}\uFE0F User Interaction Replay (Reproduction Steps)");
        sections.push("```");
        sections.push(interactionReplay);
        sections.push("```");
        sections.push("");
      }
      if (result.fix) {
        sections.push("### \u{1F6E0}\uFE0F Applied Fix");
        sections.push("```diff");
        sections.push(_PatchEngine.toUnifiedDiff(result));
        sections.push("```");
      }
      sections.push("");
      sections.push("---");
      sections.push("*Auto-generated by Dr. Debug \u2014 Autonomous In-Browser AI Debugging Agent*");
      return sections.join("\n");
    }
    static validatePatch(patch) {
      const errors = [];
      const lines = patch.split("\n");
      const hasMinus = lines.some((l) => l.startsWith("--- "));
      const hasPlus = lines.some((l) => l.startsWith("+++ "));
      const hasHunk = lines.some((l) => l.startsWith("@@"));
      if (!hasMinus) errors.push("Missing --- header line");
      if (!hasPlus) errors.push("Missing +++ header line");
      if (!hasHunk) errors.push("Missing @@ hunk header");
      return { valid: errors.length === 0, errors };
    }
  };

  // packages/core/src/tools/generate_patch.ts
  var generatePatchTool = {
    name: "generate_patch",
    description: "Generates a git-compatible unified diff patch and GitHub PR body for the prescribed fix.",
    parameters: {
      type: "object",
      properties: {
        diagnosis: {
          type: "string",
          description: "Short explanation of what was fixed."
        },
        rootCause: {
          type: "string",
          description: "The root cause file and bug mechanism."
        },
        diff: {
          type: "string",
          description: "The raw code replacement or unified diff patch."
        },
        files: {
          type: "array",
          items: { type: "string" },
          description: "List of filepaths modified by the patch."
        },
        confidence: {
          type: "number",
          description: "Confidence level between 0 and 1."
        }
      },
      required: ["diagnosis", "rootCause", "diff"]
    },
    async execute(args, context) {
      var _a, _b;
      const mockResult = {
        goal: "Auto-Fix generation",
        status: "resolved",
        diagnosis: args.diagnosis,
        rootCause: args.rootCause,
        fix: args.diff,
        confidence: args.confidence ?? 0.95,
        filesToModify: args.files || ["src/patch.ts"],
        steps: [],
        durationMs: 0,
        finalMemory: ""
      };
      const unifiedDiff = PatchEngine.toUnifiedDiff(mockResult);
      const patchFile = PatchEngine.toPatchFile(mockResult);
      const prBody = PatchEngine.toGitHubPRBody(
        mockResult,
        ((_b = (_a = context.controller).getInteractionReplayHuman) == null ? void 0 : _b.call(_a)) || void 0
      );
      const validation = PatchEngine.validatePatch(unifiedDiff);
      return JSON.stringify(
        {
          valid: validation.valid,
          validationErrors: validation.errors,
          unifiedDiff,
          patchFile,
          prBody
        },
        null,
        2
      );
    }
  };

  // packages/core/src/tools/graphify_errors.ts
  var graphifyErrorsTool = {
    name: "graphify_errors",
    description: "Constructs and analyzes a multi-layer full-stack Causal Error Graph connecting Docker backend exceptions, HTTP network failures, and frontend console errors into a directed causal chain with identified root causes.",
    parameters: {
      type: "object",
      properties: {
        includeDocker: {
          type: "boolean",
          description: "Whether to include Docker backend container logs in the graph (default: true)."
        },
        timeframeMs: {
          type: "number",
          description: "Correlation time window in milliseconds (default: 8000ms)."
        }
      }
    },
    async execute(args, context) {
      const graph = context.controller.getCausalGraph({
        includeDocker: args.includeDocker !== false,
        timeframeMs: args.timeframeMs ?? 8e3
      });
      if (graph.nodes.length === 0) {
        return "No active errors or anomalies recorded across Docker, Network, or Console to build a causal graph.";
      }
      const lines = [
        `=== CAUSAL ERROR GRAPH (${graph.nodes.length} nodes, ${graph.edges.length} causal links) ===`,
        ""
      ];
      if (graph.rootCauseNodeId) {
        const rootNode = graph.nodes.find((n) => n.id === graph.rootCauseNodeId);
        if (rootNode) {
          lines.push(`\u{1F3AF} PRIMARY ROOT CAUSE DETECTED: [${rootNode.layer.toUpperCase()}] ${rootNode.label}`);
          lines.push(`   Summary: ${rootNode.summary}`);
          lines.push("");
        }
      }
      lines.push("--- Causal Relationships ---");
      if (graph.edges.length === 0) {
        lines.push("(No temporal causal links detected between isolated error nodes)");
      } else {
        graph.edges.forEach((edge, idx) => {
          const src = graph.nodes.find((n) => n.id === edge.source);
          const tgt = graph.nodes.find((n) => n.id === edge.target);
          lines.push(
            `${idx + 1}. [${(src == null ? void 0 : src.layer) || "source"}] ${(src == null ? void 0 : src.label) || edge.source} \u2500\u2500(${edge.label})\u2500\u2500\u25BA [${(tgt == null ? void 0 : tgt.layer) || "target"}] ${(tgt == null ? void 0 : tgt.label) || edge.target} (Confidence: ${Math.round(edge.confidence * 100)}%)`
          );
        });
      }
      lines.push("");
      lines.push("--- Mermaid Diagram ---");
      lines.push("```mermaid");
      lines.push(graph.mermaidDiagram);
      lines.push("```");
      return lines.join("\n");
    }
  };

  // packages/core/src/tools/inspect_docker_logs.ts
  var inspectDockerLogsTool = {
    name: "inspect_docker_logs",
    description: "Inspects and filters live Docker backend container logs (stdout/stderr) to diagnose server crashes, database errors, and microservice panics.",
    parameters: {
      type: "object",
      properties: {
        container: {
          type: "string",
          description: 'Optional name or substring of the container to inspect (e.g. "api", "backend", "db"). If omitted, logs from all containers are retrieved.'
        },
        level: {
          type: "string",
          enum: ["error", "warn", "info", "all"],
          description: 'Optional severity filter (default: "all" or "error" if investigating bugs).'
        },
        grep: {
          type: "string",
          description: "Optional search keyword or regex to filter log messages."
        },
        tail: {
          type: "number",
          description: "Maximum number of recent log lines to retrieve (default: 30)."
        },
        sinceSeconds: {
          type: "number",
          description: "Optional lookback window in seconds (e.g. 60 for the last minute)."
        }
      }
    },
    async execute(args, context) {
      const logs = context.controller.getDockerLogs({
        container: args.container,
        level: args.level,
        grep: args.grep,
        tail: args.tail || 30,
        sinceSeconds: args.sinceSeconds
      });
      const containers = context.controller.getDockerContainers();
      if (logs.length === 0) {
        if (containers.length === 0) {
          return "No active Docker containers or logs recorded in the current session.";
        }
        return `No matching logs found for query. Active containers: ${containers.map((c) => c.name).join(", ")}`;
      }
      const lines = [
        `=== DOCKER CONTAINER LOGS (${logs.length} entries) ===`
      ];
      logs.forEach((log, idx) => {
        var _a;
        const timeStr = ((_a = new Date(log.timestamp).toISOString().split("T")[1]) == null ? void 0 : _a.slice(0, 12)) || "";
        const lvl = log.level.toUpperCase().padEnd(5, " ");
        lines.push(`[${idx + 1}] ${timeStr} [${log.containerName}] ${lvl} (${log.stream}): ${log.message}`);
      });
      return lines.join("\n");
    }
  };

  // packages/core/src/tools/inspect_element.ts
  var inspectElementTool = {
    name: "inspect_element",
    description: "Inspects a live DOM element using a CSS selector. Returns dimensions, visibility, computed styles, attributes, and text content.",
    parameters: {
      type: "object",
      properties: {
        selector: {
          type: "string",
          description: 'CSS selector of the DOM element to inspect (e.g. "#checkout-btn", ".modal-error").'
        }
      },
      required: ["selector"]
    },
    async execute(args, _context) {
      if (typeof document === "undefined") {
        return "DOM document is not available in this environment.";
      }
      try {
        const el = document.querySelector(args.selector);
        if (!el) {
          return `Element matching selector "${args.selector}" was not found in the DOM.`;
        }
        const rect = el.getBoundingClientRect();
        const computed = typeof window !== "undefined" && window.getComputedStyle ? window.getComputedStyle(el) : null;
        const result = {
          tagName: el.tagName.toLowerCase(),
          id: el.id || void 0,
          className: el.className || void 0,
          isVisible: rect.width > 0 && rect.height > 0,
          rect: {
            x: Math.round(rect.x),
            y: Math.round(rect.y),
            width: Math.round(rect.width),
            height: Math.round(rect.height)
          },
          styles: computed ? {
            display: computed.display,
            visibility: computed.visibility,
            opacity: computed.opacity,
            position: computed.position,
            zIndex: computed.zIndex
          } : void 0,
          textContent: (el.textContent || "").trim().slice(0, 300)
        };
        return JSON.stringify(result, null, 2);
      } catch (err) {
        return `Failed to inspect element "${args.selector}": ${err.message}`;
      }
    }
  };

  // packages/core/src/tools/inspect_error.ts
  var inspectErrorTool = {
    name: "inspect_error",
    description: "Inspects a specific console error or exception by its index in the console stream to retrieve full stack frames, file locations, line numbers, and frequency.",
    parameters: {
      type: "object",
      properties: {
        errorIndex: {
          type: "number",
          description: "The zero-based index of the error in the console stream (e.g. 0, 1)."
        }
      },
      required: ["errorIndex"]
    },
    async execute(args, context) {
      const entries = context.controller.getConsoleEntries();
      const errorEntries = entries.filter((e) => e.level === "error");
      if (errorEntries.length === 0) {
        return "No errors recorded in the console stream.";
      }
      const index = args.errorIndex ?? 0;
      const entry = errorEntries[index] || errorEntries[0];
      const result = {
        id: entry.id,
        type: entry.type,
        message: entry.message,
        occurrences: entry.count,
        timestamp: new Date(entry.timestamp).toISOString(),
        rawStack: entry.stack || "(No raw stack available)",
        parsedFrames: entry.parsedStack || []
      };
      return JSON.stringify(result, null, 2);
    }
  };

  // packages/core/src/tools/inspect_layout.ts
  var inspectLayoutTool = {
    name: "inspect_layout",
    description: "Inspects DOM and computed CSS styles for layout anomalies, overflow clipping, invisible overlays, and z-index traps.",
    parameters: {
      type: "object",
      properties: {
        selector: {
          type: "string",
          description: "Optional CSS root selector to scope layout inspection (defaults to document body)."
        }
      }
    },
    async execute(args, context) {
      try {
        const controller = context.controller;
        if (controller.getLayoutAnomalies) {
          const anomalies = controller.getLayoutAnomalies(args.selector);
          if (anomalies.length === 0) {
            return "No layout anomalies, overflow clippings, or invisible overlay blockers detected.";
          }
          return JSON.stringify(anomalies, null, 2);
        }
        return "Layout inspector not initialized on current controller.";
      } catch (err) {
        return `Layout inspection error: ${err.message}`;
      }
    }
  };

  // packages/core/src/tools/inspect_request.ts
  var inspectRequestTool = {
    name: "inspect_request",
    description: "Inspects a network request by its index in the network stream to retrieve full URL, method, status, duration, request/response headers, and response body previews.",
    parameters: {
      type: "object",
      properties: {
        requestIndex: {
          type: "number",
          description: "The zero-based index of the request in the network stream (e.g. 0, 1)."
        }
      },
      required: ["requestIndex"]
    },
    async execute(args, context) {
      const records = context.controller.getNetworkRecords();
      if (records.length === 0) {
        return "No network records available.";
      }
      const index = args.requestIndex ?? 0;
      const record = records[index] || records[0];
      const result = {
        id: record.id,
        method: record.method,
        url: record.url,
        status: record.status ?? 0,
        statusText: record.statusText ?? "Unknown",
        durationMs: record.duration,
        isCORS: record.isCORS ?? false,
        isFailed: record.isFailed ?? false,
        isSlow: record.isSlow ?? false,
        requestHeaders: record.requestHeaders || {},
        responseHeaders: record.responseHeaders || {},
        requestBody: record.requestBodyPreview || "(None)",
        responseBody: record.responseBodyPreview || "(None)",
        error: record.error
      };
      return JSON.stringify(result, null, 2);
    }
  };

  // packages/core/src/tools/mock_response.ts
  var mockResponseTool = {
    name: "mock_response",
    description: "Injects a mocked HTTP status and response payload for a URL pattern to test if the frontend recovers.",
    parameters: {
      type: "object",
      properties: {
        urlPattern: {
          type: "string",
          description: "URL substring or regex pattern to intercept."
        },
        mockStatus: {
          type: "number",
          description: "HTTP status code to return (e.g. 200)."
        },
        mockBody: {
          type: "string",
          description: "JSON or text response body."
        },
        method: {
          type: "string",
          description: "Optional HTTP method (GET, POST, etc.)."
        }
      },
      required: ["urlPattern", "mockStatus", "mockBody"]
    },
    async execute(args, context) {
      try {
        const controller = context.controller;
        if (controller.mockNetworkResponse) {
          const rule = controller.mockNetworkResponse(args.urlPattern, args.mockStatus, args.mockBody, args.method);
          return `Successfully injected mock rule [${rule.id}] for ${args.method || "ALL"} ${args.urlPattern} -> HTTP ${args.mockStatus}`;
        }
        return `Network mock rule created for ${args.urlPattern} -> HTTP ${args.mockStatus}`;
      } catch (err) {
        return `Failed to create mock rule: ${err.message}`;
      }
    }
  };

  // packages/core/src/tools/query_framework_state.ts
  var queryFrameworkStateTool = {
    name: "query_framework_state",
    description: "Queries frontend framework runtime state, including React DevTools hooks, Redux/Zustand store snapshots, or global state objects.",
    parameters: {
      type: "object",
      properties: {
        framework: {
          type: "string",
          enum: ["react", "redux", "zustand", "global"],
          description: "The target framework or store to query."
        },
        path: {
          type: "string",
          description: 'Optional property path to inspect on window or store (e.g. "__STATE__.user").'
        }
      },
      required: ["framework"]
    },
    async execute(args, _context) {
      if (typeof window === "undefined") {
        return "Window object is not available in this environment.";
      }
      try {
        const win = window;
        const result = {
          framework: args.framework,
          detected: false
        };
        if (args.framework === "react") {
          if (win.__REACT_DEVTOOLS_GLOBAL_HOOK__) {
            result.detected = true;
            result.hasReactHook = true;
            result.renderers = Object.keys(win.__REACT_DEVTOOLS_GLOBAL_HOOK__.renderers || {});
          } else {
            result.detected = false;
            result.note = "React DevTools global hook not detected on window.";
          }
        } else if (args.framework === "redux") {
          if (win.__REDUX_DEVTOOLS_EXTENSION__) {
            result.detected = true;
            result.hasReduxHook = true;
          }
        }
        if (args.path) {
          const parts = args.path.split(".");
          let curr = win;
          for (const p of parts) {
            if (curr && typeof curr === "object" && p in curr) {
              curr = curr[p];
            } else {
              curr = void 0;
              break;
            }
          }
          result.pathValue = curr !== void 0 ? curr : `Property "${args.path}" was undefined on window.`;
        }
        return JSON.stringify(result, null, 2);
      } catch (err) {
        return `Failed to query framework state: ${err.message}`;
      }
    }
  };

  // packages/core/src/tools/replay_network_request.ts
  var replayNetworkRequestTool = {
    name: "replay_network_request",
    description: "Re-sends a previously recorded network request with optional header or parameter overrides to test if the failure is transient or deterministic.",
    parameters: {
      type: "object",
      properties: {
        requestIndex: {
          type: "number",
          description: "The index of the network request to replay."
        },
        overrideHeaders: {
          type: "object",
          description: "Optional headers to override on the replayed request."
        }
      },
      required: ["requestIndex"]
    },
    async execute(args, context) {
      const records = context.controller.getNetworkRecords();
      const index = args.requestIndex ?? 0;
      const record = records[index];
      if (!record) {
        return `Network request at index ${index} was not found.`;
      }
      if (typeof fetch === "undefined") {
        return "Fetch API is not available to replay requests.";
      }
      try {
        const headers = {
          ...record.requestHeaders || {},
          ...args.overrideHeaders || {}
        };
        const startTime = performance.now();
        const response = await fetch(record.url, {
          method: record.method,
          headers
        });
        const duration = Math.round(performance.now() - startTime);
        let preview = "";
        try {
          const text = await response.text();
          preview = text.slice(0, 1024);
        } catch {
          preview = "(Could not read body)";
        }
        const result = {
          status: response.status,
          statusText: response.statusText,
          durationMs: duration,
          isSuccess: response.ok,
          responseHeaders: Object.fromEntries(response.headers.entries()),
          responseBodyPreview: preview
        };
        return JSON.stringify(result, null, 2);
      } catch (err) {
        return `Replay request failed: ${err.message}`;
      }
    }
  };

  // packages/core/src/patch/TestSynthesizer.ts
  var TestSynthesizer = class {
    static synthesizePlaywright(result, interactions = [], failedRequest, targetUrl = "http://localhost:3000") {
      var _a, _b;
      const lines = [];
      lines.push(`import { test, expect } from '@playwright/test'`);
      lines.push("");
      lines.push(`/**`);
      lines.push(` * Automated Regression Test Synthesized by Dr. Debug`);
      lines.push(` * Diagnosis: ${result.diagnosis}`);
      lines.push(` * Root Cause: ${result.rootCause}`);
      lines.push(` */`);
      lines.push(`test('reproduce and verify fix: ${result.diagnosis.slice(0, 50).replace(/'/g, "\\'")}', async ({ page }) => {`);
      lines.push(`  // 1. Navigate to target application`);
      lines.push(`  await page.goto('${targetUrl}')`);
      lines.push("");
      if (failedRequest) {
        lines.push(`  // Listen for network failure response`);
        lines.push(`  const responsePromise = page.waitForResponse(response =>`);
        lines.push(`    response.url().includes('${failedRequest.url.split("?")[0].split("/").slice(-2).join("/")}')`);
        lines.push(`  )`);
        lines.push("");
      }
      if (interactions.length > 0) {
        lines.push(`  // 2. Execute user interaction reproduction sequence`);
        for (const ev of interactions) {
          if (ev.type === "click" && ev.target) {
            lines.push(`  await page.locator('${ev.target}').click()`);
          } else if (ev.type === "input" && ev.target) {
            const val = ((_b = (_a = ev.detail) == null ? void 0 : _a.match(/value="([^"]+)"/)) == null ? void 0 : _b[1]) || "test-value";
            if (val !== "[REDACTED]" && val !== "[PII_REDACTED]") {
              lines.push(`  await page.locator('${ev.target}').fill('${val}')`);
            }
          } else if (ev.type === "scroll") {
            lines.push(`  await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight))`);
          }
        }
        lines.push("");
      }
      lines.push(`  // 3. Assertions checking system resilience`);
      if (failedRequest) {
        lines.push(`  const response = await responsePromise`);
        lines.push(`  expect(response.status()).toBeLessThan(400)`);
      }
      lines.push(`  // Ensure no unhandled exception modals or error toasts appear`);
      lines.push(`  await expect(page.locator('.error, [role="alert"]')).not.toBeVisible()`);
      lines.push(`})`);
      lines.push("");
      return lines.join("\n");
    }
  };

  // packages/core/src/tools/synthesize_test.ts
  var synthesizeTestTool = {
    name: "synthesize_test",
    description: "Synthesizes an automated Playwright regression test script reproducing and asserting the fix for the diagnosed incident.",
    parameters: {
      type: "object",
      properties: {
        diagnosis: {
          type: "string",
          description: "Short summary of the bug being tested."
        },
        rootCause: {
          type: "string",
          description: "Explanation of root cause."
        },
        targetUrl: {
          type: "string",
          description: "URL of the page under test."
        }
      },
      required: ["diagnosis", "rootCause"]
    },
    async execute(args, context) {
      var _a, _b;
      const mockResult = {
        goal: "Test Synthesis",
        status: "resolved",
        diagnosis: args.diagnosis,
        rootCause: args.rootCause,
        confidence: 1,
        steps: [],
        durationMs: 0,
        finalMemory: ""
      };
      const interactions = ((_b = (_a = context.controller).getInteractionReplay) == null ? void 0 : _b.call(_a)) || [];
      const failedReq = context.controller.getNetworkRecords().find((r) => r.isFailed);
      const script = TestSynthesizer.synthesizePlaywright(mockResult, interactions, failedReq, args.targetUrl);
      return script;
    }
  };

  // packages/core/src/tools/index.ts
  function createDefaultTools() {
    return [
      inspectErrorTool,
      inspectRequestTool,
      inspectDockerLogsTool,
      graphifyErrorsTool,
      inspectElementTool,
      inspectLayoutTool,
      queryFrameworkStateTool,
      executeJavascriptTool,
      findCorrelationsTool,
      replayNetworkRequestTool,
      mockResponseTool,
      synthesizeTestTool,
      generatePatchTool,
      checkStorageTool,
      doneTool
    ];
  }

  // node_modules/zod/v3/external.js
  var external_exports = {};
  __export(external_exports, {
    BRAND: () => BRAND,
    DIRTY: () => DIRTY,
    EMPTY_PATH: () => EMPTY_PATH,
    INVALID: () => INVALID,
    NEVER: () => NEVER,
    OK: () => OK,
    ParseStatus: () => ParseStatus,
    Schema: () => ZodType,
    ZodAny: () => ZodAny,
    ZodArray: () => ZodArray,
    ZodBigInt: () => ZodBigInt,
    ZodBoolean: () => ZodBoolean,
    ZodBranded: () => ZodBranded,
    ZodCatch: () => ZodCatch,
    ZodDate: () => ZodDate,
    ZodDefault: () => ZodDefault,
    ZodDiscriminatedUnion: () => ZodDiscriminatedUnion,
    ZodEffects: () => ZodEffects,
    ZodEnum: () => ZodEnum,
    ZodError: () => ZodError,
    ZodFirstPartyTypeKind: () => ZodFirstPartyTypeKind,
    ZodFunction: () => ZodFunction,
    ZodIntersection: () => ZodIntersection,
    ZodIssueCode: () => ZodIssueCode,
    ZodLazy: () => ZodLazy,
    ZodLiteral: () => ZodLiteral,
    ZodMap: () => ZodMap,
    ZodNaN: () => ZodNaN,
    ZodNativeEnum: () => ZodNativeEnum,
    ZodNever: () => ZodNever,
    ZodNull: () => ZodNull,
    ZodNullable: () => ZodNullable,
    ZodNumber: () => ZodNumber,
    ZodObject: () => ZodObject,
    ZodOptional: () => ZodOptional,
    ZodParsedType: () => ZodParsedType,
    ZodPipeline: () => ZodPipeline,
    ZodPromise: () => ZodPromise,
    ZodReadonly: () => ZodReadonly,
    ZodRecord: () => ZodRecord,
    ZodSchema: () => ZodType,
    ZodSet: () => ZodSet,
    ZodString: () => ZodString,
    ZodSymbol: () => ZodSymbol,
    ZodTransformer: () => ZodEffects,
    ZodTuple: () => ZodTuple,
    ZodType: () => ZodType,
    ZodUndefined: () => ZodUndefined,
    ZodUnion: () => ZodUnion,
    ZodUnknown: () => ZodUnknown,
    ZodVoid: () => ZodVoid,
    addIssueToContext: () => addIssueToContext,
    any: () => anyType,
    array: () => arrayType,
    bigint: () => bigIntType,
    boolean: () => booleanType,
    coerce: () => coerce,
    custom: () => custom,
    date: () => dateType,
    datetimeRegex: () => datetimeRegex,
    defaultErrorMap: () => en_default,
    discriminatedUnion: () => discriminatedUnionType,
    effect: () => effectsType,
    enum: () => enumType,
    function: () => functionType,
    getErrorMap: () => getErrorMap,
    getParsedType: () => getParsedType,
    instanceof: () => instanceOfType,
    intersection: () => intersectionType,
    isAborted: () => isAborted,
    isAsync: () => isAsync,
    isDirty: () => isDirty,
    isValid: () => isValid,
    late: () => late,
    lazy: () => lazyType,
    literal: () => literalType,
    makeIssue: () => makeIssue,
    map: () => mapType,
    nan: () => nanType,
    nativeEnum: () => nativeEnumType,
    never: () => neverType,
    null: () => nullType,
    nullable: () => nullableType,
    number: () => numberType,
    object: () => objectType,
    objectUtil: () => objectUtil,
    oboolean: () => oboolean,
    onumber: () => onumber,
    optional: () => optionalType,
    ostring: () => ostring,
    pipeline: () => pipelineType,
    preprocess: () => preprocessType,
    promise: () => promiseType,
    quotelessJson: () => quotelessJson,
    record: () => recordType,
    set: () => setType,
    setErrorMap: () => setErrorMap,
    strictObject: () => strictObjectType,
    string: () => stringType,
    symbol: () => symbolType,
    transformer: () => effectsType,
    tuple: () => tupleType,
    undefined: () => undefinedType,
    union: () => unionType,
    unknown: () => unknownType,
    util: () => util,
    void: () => voidType
  });

  // node_modules/zod/v3/helpers/util.js
  var util;
  (function(util2) {
    util2.assertEqual = (_) => {
    };
    function assertIs(_arg) {
    }
    util2.assertIs = assertIs;
    function assertNever(_x) {
      throw new Error();
    }
    util2.assertNever = assertNever;
    util2.arrayToEnum = (items) => {
      const obj = {};
      for (const item of items) {
        obj[item] = item;
      }
      return obj;
    };
    util2.getValidEnumValues = (obj) => {
      const validKeys = util2.objectKeys(obj).filter((k) => typeof obj[obj[k]] !== "number");
      const filtered = {};
      for (const k of validKeys) {
        filtered[k] = obj[k];
      }
      return util2.objectValues(filtered);
    };
    util2.objectValues = (obj) => {
      return util2.objectKeys(obj).map(function(e) {
        return obj[e];
      });
    };
    util2.objectKeys = typeof Object.keys === "function" ? (obj) => Object.keys(obj) : (object) => {
      const keys = [];
      for (const key in object) {
        if (Object.prototype.hasOwnProperty.call(object, key)) {
          keys.push(key);
        }
      }
      return keys;
    };
    util2.find = (arr, checker) => {
      for (const item of arr) {
        if (checker(item))
          return item;
      }
      return void 0;
    };
    util2.isInteger = typeof Number.isInteger === "function" ? (val) => Number.isInteger(val) : (val) => typeof val === "number" && Number.isFinite(val) && Math.floor(val) === val;
    function joinValues(array, separator = " | ") {
      return array.map((val) => typeof val === "string" ? `'${val}'` : val).join(separator);
    }
    util2.joinValues = joinValues;
    util2.jsonStringifyReplacer = (_, value) => {
      if (typeof value === "bigint") {
        return value.toString();
      }
      return value;
    };
  })(util || (util = {}));
  var objectUtil;
  (function(objectUtil2) {
    objectUtil2.mergeShapes = (first, second) => {
      return {
        ...first,
        ...second
        // second overwrites first
      };
    };
  })(objectUtil || (objectUtil = {}));
  var ZodParsedType = util.arrayToEnum([
    "string",
    "nan",
    "number",
    "integer",
    "float",
    "boolean",
    "date",
    "bigint",
    "symbol",
    "function",
    "undefined",
    "null",
    "array",
    "object",
    "unknown",
    "promise",
    "void",
    "never",
    "map",
    "set"
  ]);
  var getParsedType = (data) => {
    const t = typeof data;
    switch (t) {
      case "undefined":
        return ZodParsedType.undefined;
      case "string":
        return ZodParsedType.string;
      case "number":
        return Number.isNaN(data) ? ZodParsedType.nan : ZodParsedType.number;
      case "boolean":
        return ZodParsedType.boolean;
      case "function":
        return ZodParsedType.function;
      case "bigint":
        return ZodParsedType.bigint;
      case "symbol":
        return ZodParsedType.symbol;
      case "object":
        if (Array.isArray(data)) {
          return ZodParsedType.array;
        }
        if (data === null) {
          return ZodParsedType.null;
        }
        if (data.then && typeof data.then === "function" && data.catch && typeof data.catch === "function") {
          return ZodParsedType.promise;
        }
        if (typeof Map !== "undefined" && data instanceof Map) {
          return ZodParsedType.map;
        }
        if (typeof Set !== "undefined" && data instanceof Set) {
          return ZodParsedType.set;
        }
        if (typeof Date !== "undefined" && data instanceof Date) {
          return ZodParsedType.date;
        }
        return ZodParsedType.object;
      default:
        return ZodParsedType.unknown;
    }
  };

  // node_modules/zod/v3/ZodError.js
  var ZodIssueCode = util.arrayToEnum([
    "invalid_type",
    "invalid_literal",
    "custom",
    "invalid_union",
    "invalid_union_discriminator",
    "invalid_enum_value",
    "unrecognized_keys",
    "invalid_arguments",
    "invalid_return_type",
    "invalid_date",
    "invalid_string",
    "too_small",
    "too_big",
    "invalid_intersection_types",
    "not_multiple_of",
    "not_finite"
  ]);
  var quotelessJson = (obj) => {
    const json = JSON.stringify(obj, null, 2);
    return json.replace(/"([^"]+)":/g, "$1:");
  };
  var ZodError = class _ZodError extends Error {
    get errors() {
      return this.issues;
    }
    constructor(issues) {
      super();
      this.issues = [];
      this.addIssue = (sub) => {
        this.issues = [...this.issues, sub];
      };
      this.addIssues = (subs = []) => {
        this.issues = [...this.issues, ...subs];
      };
      const actualProto = new.target.prototype;
      if (Object.setPrototypeOf) {
        Object.setPrototypeOf(this, actualProto);
      } else {
        this.__proto__ = actualProto;
      }
      this.name = "ZodError";
      this.issues = issues;
    }
    format(_mapper) {
      const mapper = _mapper || function(issue) {
        return issue.message;
      };
      const fieldErrors = { _errors: [] };
      const processError = (error) => {
        for (const issue of error.issues) {
          if (issue.code === "invalid_union") {
            issue.unionErrors.map(processError);
          } else if (issue.code === "invalid_return_type") {
            processError(issue.returnTypeError);
          } else if (issue.code === "invalid_arguments") {
            processError(issue.argumentsError);
          } else if (issue.path.length === 0) {
            fieldErrors._errors.push(mapper(issue));
          } else {
            let curr = fieldErrors;
            let i = 0;
            while (i < issue.path.length) {
              const el = issue.path[i];
              const terminal = i === issue.path.length - 1;
              if (!terminal) {
                curr[el] = curr[el] || { _errors: [] };
              } else {
                curr[el] = curr[el] || { _errors: [] };
                curr[el]._errors.push(mapper(issue));
              }
              curr = curr[el];
              i++;
            }
          }
        }
      };
      processError(this);
      return fieldErrors;
    }
    static assert(value) {
      if (!(value instanceof _ZodError)) {
        throw new Error(`Not a ZodError: ${value}`);
      }
    }
    toString() {
      return this.message;
    }
    get message() {
      return JSON.stringify(this.issues, util.jsonStringifyReplacer, 2);
    }
    get isEmpty() {
      return this.issues.length === 0;
    }
    flatten(mapper = (issue) => issue.message) {
      const fieldErrors = {};
      const formErrors = [];
      for (const sub of this.issues) {
        if (sub.path.length > 0) {
          const firstEl = sub.path[0];
          fieldErrors[firstEl] = fieldErrors[firstEl] || [];
          fieldErrors[firstEl].push(mapper(sub));
        } else {
          formErrors.push(mapper(sub));
        }
      }
      return { formErrors, fieldErrors };
    }
    get formErrors() {
      return this.flatten();
    }
  };
  ZodError.create = (issues) => {
    const error = new ZodError(issues);
    return error;
  };

  // node_modules/zod/v3/locales/en.js
  var errorMap = (issue, _ctx) => {
    let message;
    switch (issue.code) {
      case ZodIssueCode.invalid_type:
        if (issue.received === ZodParsedType.undefined) {
          message = "Required";
        } else {
          message = `Expected ${issue.expected}, received ${issue.received}`;
        }
        break;
      case ZodIssueCode.invalid_literal:
        message = `Invalid literal value, expected ${JSON.stringify(issue.expected, util.jsonStringifyReplacer)}`;
        break;
      case ZodIssueCode.unrecognized_keys:
        message = `Unrecognized key(s) in object: ${util.joinValues(issue.keys, ", ")}`;
        break;
      case ZodIssueCode.invalid_union:
        message = `Invalid input`;
        break;
      case ZodIssueCode.invalid_union_discriminator:
        message = `Invalid discriminator value. Expected ${util.joinValues(issue.options)}`;
        break;
      case ZodIssueCode.invalid_enum_value:
        message = `Invalid enum value. Expected ${util.joinValues(issue.options)}, received '${issue.received}'`;
        break;
      case ZodIssueCode.invalid_arguments:
        message = `Invalid function arguments`;
        break;
      case ZodIssueCode.invalid_return_type:
        message = `Invalid function return type`;
        break;
      case ZodIssueCode.invalid_date:
        message = `Invalid date`;
        break;
      case ZodIssueCode.invalid_string:
        if (typeof issue.validation === "object") {
          if ("includes" in issue.validation) {
            message = `Invalid input: must include "${issue.validation.includes}"`;
            if (typeof issue.validation.position === "number") {
              message = `${message} at one or more positions greater than or equal to ${issue.validation.position}`;
            }
          } else if ("startsWith" in issue.validation) {
            message = `Invalid input: must start with "${issue.validation.startsWith}"`;
          } else if ("endsWith" in issue.validation) {
            message = `Invalid input: must end with "${issue.validation.endsWith}"`;
          } else {
            util.assertNever(issue.validation);
          }
        } else if (issue.validation !== "regex") {
          message = `Invalid ${issue.validation}`;
        } else {
          message = "Invalid";
        }
        break;
      case ZodIssueCode.too_small:
        if (issue.type === "array")
          message = `Array must contain ${issue.exact ? "exactly" : issue.inclusive ? `at least` : `more than`} ${issue.minimum} element(s)`;
        else if (issue.type === "string")
          message = `String must contain ${issue.exact ? "exactly" : issue.inclusive ? `at least` : `over`} ${issue.minimum} character(s)`;
        else if (issue.type === "number")
          message = `Number must be ${issue.exact ? `exactly equal to ` : issue.inclusive ? `greater than or equal to ` : `greater than `}${issue.minimum}`;
        else if (issue.type === "bigint")
          message = `Number must be ${issue.exact ? `exactly equal to ` : issue.inclusive ? `greater than or equal to ` : `greater than `}${issue.minimum}`;
        else if (issue.type === "date")
          message = `Date must be ${issue.exact ? `exactly equal to ` : issue.inclusive ? `greater than or equal to ` : `greater than `}${new Date(Number(issue.minimum))}`;
        else
          message = "Invalid input";
        break;
      case ZodIssueCode.too_big:
        if (issue.type === "array")
          message = `Array must contain ${issue.exact ? `exactly` : issue.inclusive ? `at most` : `less than`} ${issue.maximum} element(s)`;
        else if (issue.type === "string")
          message = `String must contain ${issue.exact ? `exactly` : issue.inclusive ? `at most` : `under`} ${issue.maximum} character(s)`;
        else if (issue.type === "number")
          message = `Number must be ${issue.exact ? `exactly` : issue.inclusive ? `less than or equal to` : `less than`} ${issue.maximum}`;
        else if (issue.type === "bigint")
          message = `BigInt must be ${issue.exact ? `exactly` : issue.inclusive ? `less than or equal to` : `less than`} ${issue.maximum}`;
        else if (issue.type === "date")
          message = `Date must be ${issue.exact ? `exactly` : issue.inclusive ? `smaller than or equal to` : `smaller than`} ${new Date(Number(issue.maximum))}`;
        else
          message = "Invalid input";
        break;
      case ZodIssueCode.custom:
        message = `Invalid input`;
        break;
      case ZodIssueCode.invalid_intersection_types:
        message = `Intersection results could not be merged`;
        break;
      case ZodIssueCode.not_multiple_of:
        message = `Number must be a multiple of ${issue.multipleOf}`;
        break;
      case ZodIssueCode.not_finite:
        message = "Number must be finite";
        break;
      default:
        message = _ctx.defaultError;
        util.assertNever(issue);
    }
    return { message };
  };
  var en_default = errorMap;

  // node_modules/zod/v3/errors.js
  var overrideErrorMap = en_default;
  function setErrorMap(map) {
    overrideErrorMap = map;
  }
  function getErrorMap() {
    return overrideErrorMap;
  }

  // node_modules/zod/v3/helpers/parseUtil.js
  var makeIssue = (params) => {
    const { data, path, errorMaps, issueData } = params;
    const fullPath = [...path, ...issueData.path || []];
    const fullIssue = {
      ...issueData,
      path: fullPath
    };
    if (issueData.message !== void 0) {
      return {
        ...issueData,
        path: fullPath,
        message: issueData.message
      };
    }
    let errorMessage = "";
    const maps = errorMaps.filter((m) => !!m).slice().reverse();
    for (const map of maps) {
      errorMessage = map(fullIssue, { data, defaultError: errorMessage }).message;
    }
    return {
      ...issueData,
      path: fullPath,
      message: errorMessage
    };
  };
  var EMPTY_PATH = [];
  function addIssueToContext(ctx, issueData) {
    const overrideMap = getErrorMap();
    const issue = makeIssue({
      issueData,
      data: ctx.data,
      path: ctx.path,
      errorMaps: [
        ctx.common.contextualErrorMap,
        // contextual error map is first priority
        ctx.schemaErrorMap,
        // then schema-bound map if available
        overrideMap,
        // then global override map
        overrideMap === en_default ? void 0 : en_default
        // then global default map
      ].filter((x) => !!x)
    });
    ctx.common.issues.push(issue);
  }
  var ParseStatus = class _ParseStatus {
    constructor() {
      this.value = "valid";
    }
    dirty() {
      if (this.value === "valid")
        this.value = "dirty";
    }
    abort() {
      if (this.value !== "aborted")
        this.value = "aborted";
    }
    static mergeArray(status, results) {
      const arrayValue = [];
      for (const s of results) {
        if (s.status === "aborted")
          return INVALID;
        if (s.status === "dirty")
          status.dirty();
        arrayValue.push(s.value);
      }
      return { status: status.value, value: arrayValue };
    }
    static async mergeObjectAsync(status, pairs) {
      const syncPairs = [];
      for (const pair of pairs) {
        const key = await pair.key;
        const value = await pair.value;
        syncPairs.push({
          key,
          value
        });
      }
      return _ParseStatus.mergeObjectSync(status, syncPairs);
    }
    static mergeObjectSync(status, pairs) {
      const finalObject = {};
      for (const pair of pairs) {
        const { key, value } = pair;
        if (key.status === "aborted")
          return INVALID;
        if (value.status === "aborted")
          return INVALID;
        if (key.status === "dirty")
          status.dirty();
        if (value.status === "dirty")
          status.dirty();
        if (key.value !== "__proto__" && (typeof value.value !== "undefined" || pair.alwaysSet)) {
          finalObject[key.value] = value.value;
        }
      }
      return { status: status.value, value: finalObject };
    }
  };
  var INVALID = Object.freeze({
    status: "aborted"
  });
  var DIRTY = (value) => ({ status: "dirty", value });
  var OK = (value) => ({ status: "valid", value });
  var isAborted = (x) => x.status === "aborted";
  var isDirty = (x) => x.status === "dirty";
  var isValid = (x) => x.status === "valid";
  var isAsync = (x) => typeof Promise !== "undefined" && x instanceof Promise;

  // node_modules/zod/v3/helpers/errorUtil.js
  var errorUtil;
  (function(errorUtil2) {
    errorUtil2.errToObj = (message) => typeof message === "string" ? { message } : message || {};
    errorUtil2.toString = (message) => typeof message === "string" ? message : message == null ? void 0 : message.message;
  })(errorUtil || (errorUtil = {}));

  // node_modules/zod/v3/types.js
  var ParseInputLazyPath = class {
    constructor(parent, value, path, key) {
      this._cachedPath = [];
      this.parent = parent;
      this.data = value;
      this._path = path;
      this._key = key;
    }
    get path() {
      if (!this._cachedPath.length) {
        if (Array.isArray(this._key)) {
          this._cachedPath.push(...this._path, ...this._key);
        } else {
          this._cachedPath.push(...this._path, this._key);
        }
      }
      return this._cachedPath;
    }
  };
  var handleResult = (ctx, result) => {
    if (isValid(result)) {
      return { success: true, data: result.value };
    } else {
      if (!ctx.common.issues.length) {
        throw new Error("Validation failed but no issues detected.");
      }
      return {
        success: false,
        get error() {
          if (this._error)
            return this._error;
          const error = new ZodError(ctx.common.issues);
          this._error = error;
          return this._error;
        }
      };
    }
  };
  function processCreateParams(params) {
    if (!params)
      return {};
    const { errorMap: errorMap2, invalid_type_error, required_error, description } = params;
    if (errorMap2 && (invalid_type_error || required_error)) {
      throw new Error(`Can't use "invalid_type_error" or "required_error" in conjunction with custom error map.`);
    }
    if (errorMap2)
      return { errorMap: errorMap2, description };
    const customMap = (iss, ctx) => {
      const { message } = params;
      if (iss.code === "invalid_enum_value") {
        return { message: message ?? ctx.defaultError };
      }
      if (typeof ctx.data === "undefined") {
        return { message: message ?? required_error ?? ctx.defaultError };
      }
      if (iss.code !== "invalid_type")
        return { message: ctx.defaultError };
      return { message: message ?? invalid_type_error ?? ctx.defaultError };
    };
    return { errorMap: customMap, description };
  }
  var ZodType = class {
    get description() {
      return this._def.description;
    }
    _getType(input) {
      return getParsedType(input.data);
    }
    _getOrReturnCtx(input, ctx) {
      return ctx || {
        common: input.parent.common,
        data: input.data,
        parsedType: getParsedType(input.data),
        schemaErrorMap: this._def.errorMap,
        path: input.path,
        parent: input.parent
      };
    }
    _processInputParams(input) {
      return {
        status: new ParseStatus(),
        ctx: {
          common: input.parent.common,
          data: input.data,
          parsedType: getParsedType(input.data),
          schemaErrorMap: this._def.errorMap,
          path: input.path,
          parent: input.parent
        }
      };
    }
    _parseSync(input) {
      const result = this._parse(input);
      if (isAsync(result)) {
        throw new Error("Synchronous parse encountered promise.");
      }
      return result;
    }
    _parseAsync(input) {
      const result = this._parse(input);
      return Promise.resolve(result);
    }
    parse(data, params) {
      const result = this.safeParse(data, params);
      if (result.success)
        return result.data;
      throw result.error;
    }
    safeParse(data, params) {
      const ctx = {
        common: {
          issues: [],
          async: (params == null ? void 0 : params.async) ?? false,
          contextualErrorMap: params == null ? void 0 : params.errorMap
        },
        path: (params == null ? void 0 : params.path) || [],
        schemaErrorMap: this._def.errorMap,
        parent: null,
        data,
        parsedType: getParsedType(data)
      };
      const result = this._parseSync({ data, path: ctx.path, parent: ctx });
      return handleResult(ctx, result);
    }
    "~validate"(data) {
      var _a, _b;
      const ctx = {
        common: {
          issues: [],
          async: !!this["~standard"].async
        },
        path: [],
        schemaErrorMap: this._def.errorMap,
        parent: null,
        data,
        parsedType: getParsedType(data)
      };
      if (!this["~standard"].async) {
        try {
          const result = this._parseSync({ data, path: [], parent: ctx });
          return isValid(result) ? {
            value: result.value
          } : {
            issues: ctx.common.issues
          };
        } catch (err) {
          if ((_b = (_a = err == null ? void 0 : err.message) == null ? void 0 : _a.toLowerCase()) == null ? void 0 : _b.includes("encountered")) {
            this["~standard"].async = true;
          }
          ctx.common = {
            issues: [],
            async: true
          };
        }
      }
      return this._parseAsync({ data, path: [], parent: ctx }).then((result) => isValid(result) ? {
        value: result.value
      } : {
        issues: ctx.common.issues
      });
    }
    async parseAsync(data, params) {
      const result = await this.safeParseAsync(data, params);
      if (result.success)
        return result.data;
      throw result.error;
    }
    async safeParseAsync(data, params) {
      const ctx = {
        common: {
          issues: [],
          contextualErrorMap: params == null ? void 0 : params.errorMap,
          async: true
        },
        path: (params == null ? void 0 : params.path) || [],
        schemaErrorMap: this._def.errorMap,
        parent: null,
        data,
        parsedType: getParsedType(data)
      };
      const maybeAsyncResult = this._parse({ data, path: ctx.path, parent: ctx });
      const result = await (isAsync(maybeAsyncResult) ? maybeAsyncResult : Promise.resolve(maybeAsyncResult));
      return handleResult(ctx, result);
    }
    refine(check, message) {
      const getIssueProperties = (val) => {
        if (typeof message === "string" || typeof message === "undefined") {
          return { message };
        } else if (typeof message === "function") {
          return message(val);
        } else {
          return message;
        }
      };
      return this._refinement((val, ctx) => {
        const result = check(val);
        const setError = () => ctx.addIssue({
          code: ZodIssueCode.custom,
          ...getIssueProperties(val)
        });
        if (typeof Promise !== "undefined" && result instanceof Promise) {
          return result.then((data) => {
            if (!data) {
              setError();
              return false;
            } else {
              return true;
            }
          });
        }
        if (!result) {
          setError();
          return false;
        } else {
          return true;
        }
      });
    }
    refinement(check, refinementData) {
      return this._refinement((val, ctx) => {
        if (!check(val)) {
          ctx.addIssue(typeof refinementData === "function" ? refinementData(val, ctx) : refinementData);
          return false;
        } else {
          return true;
        }
      });
    }
    _refinement(refinement) {
      return new ZodEffects({
        schema: this,
        typeName: ZodFirstPartyTypeKind.ZodEffects,
        effect: { type: "refinement", refinement }
      });
    }
    superRefine(refinement) {
      return this._refinement(refinement);
    }
    constructor(def) {
      this.spa = this.safeParseAsync;
      this._def = def;
      this.parse = this.parse.bind(this);
      this.safeParse = this.safeParse.bind(this);
      this.parseAsync = this.parseAsync.bind(this);
      this.safeParseAsync = this.safeParseAsync.bind(this);
      this.spa = this.spa.bind(this);
      this.refine = this.refine.bind(this);
      this.refinement = this.refinement.bind(this);
      this.superRefine = this.superRefine.bind(this);
      this.optional = this.optional.bind(this);
      this.nullable = this.nullable.bind(this);
      this.nullish = this.nullish.bind(this);
      this.array = this.array.bind(this);
      this.promise = this.promise.bind(this);
      this.or = this.or.bind(this);
      this.and = this.and.bind(this);
      this.transform = this.transform.bind(this);
      this.brand = this.brand.bind(this);
      this.default = this.default.bind(this);
      this.catch = this.catch.bind(this);
      this.describe = this.describe.bind(this);
      this.pipe = this.pipe.bind(this);
      this.readonly = this.readonly.bind(this);
      this.isNullable = this.isNullable.bind(this);
      this.isOptional = this.isOptional.bind(this);
      this["~standard"] = {
        version: 1,
        vendor: "zod",
        validate: (data) => this["~validate"](data)
      };
    }
    optional() {
      return ZodOptional.create(this, this._def);
    }
    nullable() {
      return ZodNullable.create(this, this._def);
    }
    nullish() {
      return this.nullable().optional();
    }
    array() {
      return ZodArray.create(this);
    }
    promise() {
      return ZodPromise.create(this, this._def);
    }
    or(option) {
      return ZodUnion.create([this, option], this._def);
    }
    and(incoming) {
      return ZodIntersection.create(this, incoming, this._def);
    }
    transform(transform) {
      return new ZodEffects({
        ...processCreateParams(this._def),
        schema: this,
        typeName: ZodFirstPartyTypeKind.ZodEffects,
        effect: { type: "transform", transform }
      });
    }
    default(def) {
      const defaultValueFunc = typeof def === "function" ? def : () => def;
      return new ZodDefault({
        ...processCreateParams(this._def),
        innerType: this,
        defaultValue: defaultValueFunc,
        typeName: ZodFirstPartyTypeKind.ZodDefault
      });
    }
    brand() {
      return new ZodBranded({
        typeName: ZodFirstPartyTypeKind.ZodBranded,
        type: this,
        ...processCreateParams(this._def)
      });
    }
    catch(def) {
      const catchValueFunc = typeof def === "function" ? def : () => def;
      return new ZodCatch({
        ...processCreateParams(this._def),
        innerType: this,
        catchValue: catchValueFunc,
        typeName: ZodFirstPartyTypeKind.ZodCatch
      });
    }
    describe(description) {
      const This = this.constructor;
      return new This({
        ...this._def,
        description
      });
    }
    pipe(target) {
      return ZodPipeline.create(this, target);
    }
    readonly() {
      return ZodReadonly.create(this);
    }
    isOptional() {
      return this.safeParse(void 0).success;
    }
    isNullable() {
      return this.safeParse(null).success;
    }
  };
  var cuidRegex = /^c[^\s-]{8,}$/i;
  var cuid2Regex = /^[0-9a-z]+$/;
  var ulidRegex = /^[0-9A-HJKMNP-TV-Z]{26}$/i;
  var uuidRegex = /^[0-9a-fA-F]{8}\b-[0-9a-fA-F]{4}\b-[0-9a-fA-F]{4}\b-[0-9a-fA-F]{4}\b-[0-9a-fA-F]{12}$/i;
  var nanoidRegex = /^[a-z0-9_-]{21}$/i;
  var jwtRegex = /^[A-Za-z0-9-_]+\.[A-Za-z0-9-_]+\.[A-Za-z0-9-_]*$/;
  var durationRegex = /^[-+]?P(?!$)(?:(?:[-+]?\d+Y)|(?:[-+]?\d+[.,]\d+Y$))?(?:(?:[-+]?\d+M)|(?:[-+]?\d+[.,]\d+M$))?(?:(?:[-+]?\d+W)|(?:[-+]?\d+[.,]\d+W$))?(?:(?:[-+]?\d+D)|(?:[-+]?\d+[.,]\d+D$))?(?:T(?=[\d+-])(?:(?:[-+]?\d+H)|(?:[-+]?\d+[.,]\d+H$))?(?:(?:[-+]?\d+M)|(?:[-+]?\d+[.,]\d+M$))?(?:[-+]?\d+(?:[.,]\d+)?S)?)??$/;
  var emailRegex = /^(?!\.)(?!.*\.\.)([A-Z0-9_'+\-\.]*)[A-Z0-9_+-]@([A-Z0-9][A-Z0-9\-]*\.)+[A-Z]{2,}$/i;
  var _emojiRegex = `^(\\p{Extended_Pictographic}|\\p{Emoji_Component})+$`;
  var emojiRegex;
  var ipv4Regex = /^(?:(?:25[0-5]|2[0-4][0-9]|1[0-9][0-9]|[1-9][0-9]|[0-9])\.){3}(?:25[0-5]|2[0-4][0-9]|1[0-9][0-9]|[1-9][0-9]|[0-9])$/;
  var ipv4CidrRegex = /^(?:(?:25[0-5]|2[0-4][0-9]|1[0-9][0-9]|[1-9][0-9]|[0-9])\.){3}(?:25[0-5]|2[0-4][0-9]|1[0-9][0-9]|[1-9][0-9]|[0-9])\/(3[0-2]|[12]?[0-9])$/;
  var ipv6Regex = /^(([0-9a-fA-F]{1,4}:){7,7}[0-9a-fA-F]{1,4}|([0-9a-fA-F]{1,4}:){1,7}:|([0-9a-fA-F]{1,4}:){1,6}:[0-9a-fA-F]{1,4}|([0-9a-fA-F]{1,4}:){1,5}(:[0-9a-fA-F]{1,4}){1,2}|([0-9a-fA-F]{1,4}:){1,4}(:[0-9a-fA-F]{1,4}){1,3}|([0-9a-fA-F]{1,4}:){1,3}(:[0-9a-fA-F]{1,4}){1,4}|([0-9a-fA-F]{1,4}:){1,2}(:[0-9a-fA-F]{1,4}){1,5}|[0-9a-fA-F]{1,4}:((:[0-9a-fA-F]{1,4}){1,6})|:((:[0-9a-fA-F]{1,4}){1,7}|:)|fe80:(:[0-9a-fA-F]{0,4}){0,4}%[0-9a-zA-Z]{1,}|::(ffff(:0{1,4}){0,1}:){0,1}((25[0-5]|(2[0-4]|1{0,1}[0-9]){0,1}[0-9])\.){3,3}(25[0-5]|(2[0-4]|1{0,1}[0-9]){0,1}[0-9])|([0-9a-fA-F]{1,4}:){1,4}:((25[0-5]|(2[0-4]|1{0,1}[0-9]){0,1}[0-9])\.){3,3}(25[0-5]|(2[0-4]|1{0,1}[0-9]){0,1}[0-9]))$/;
  var ipv6CidrRegex = /^(([0-9a-fA-F]{1,4}:){7,7}[0-9a-fA-F]{1,4}|([0-9a-fA-F]{1,4}:){1,7}:|([0-9a-fA-F]{1,4}:){1,6}:[0-9a-fA-F]{1,4}|([0-9a-fA-F]{1,4}:){1,5}(:[0-9a-fA-F]{1,4}){1,2}|([0-9a-fA-F]{1,4}:){1,4}(:[0-9a-fA-F]{1,4}){1,3}|([0-9a-fA-F]{1,4}:){1,3}(:[0-9a-fA-F]{1,4}){1,4}|([0-9a-fA-F]{1,4}:){1,2}(:[0-9a-fA-F]{1,4}){1,5}|[0-9a-fA-F]{1,4}:((:[0-9a-fA-F]{1,4}){1,6})|:((:[0-9a-fA-F]{1,4}){1,7}|:)|fe80:(:[0-9a-fA-F]{0,4}){0,4}%[0-9a-zA-Z]{1,}|::(ffff(:0{1,4}){0,1}:){0,1}((25[0-5]|(2[0-4]|1{0,1}[0-9]){0,1}[0-9])\.){3,3}(25[0-5]|(2[0-4]|1{0,1}[0-9]){0,1}[0-9])|([0-9a-fA-F]{1,4}:){1,4}:((25[0-5]|(2[0-4]|1{0,1}[0-9]){0,1}[0-9])\.){3,3}(25[0-5]|(2[0-4]|1{0,1}[0-9]){0,1}[0-9]))\/(12[0-8]|1[01][0-9]|[1-9]?[0-9])$/;
  var base64Regex = /^([0-9a-zA-Z+/]{4})*(([0-9a-zA-Z+/]{2}==)|([0-9a-zA-Z+/]{3}=))?$/;
  var base64urlRegex = /^([0-9a-zA-Z-_]{4})*(([0-9a-zA-Z-_]{2}(==)?)|([0-9a-zA-Z-_]{3}(=)?))?$/;
  var dateRegexSource = `((\\d\\d[2468][048]|\\d\\d[13579][26]|\\d\\d0[48]|[02468][048]00|[13579][26]00)-02-29|\\d{4}-((0[13578]|1[02])-(0[1-9]|[12]\\d|3[01])|(0[469]|11)-(0[1-9]|[12]\\d|30)|(02)-(0[1-9]|1\\d|2[0-8])))`;
  var dateRegex = new RegExp(`^${dateRegexSource}$`);
  function timeRegexSource(args) {
    let secondsRegexSource = `[0-5]\\d`;
    if (args.precision) {
      secondsRegexSource = `${secondsRegexSource}\\.\\d{${args.precision}}`;
    } else if (args.precision == null) {
      secondsRegexSource = `${secondsRegexSource}(\\.\\d+)?`;
    }
    const secondsQuantifier = args.precision ? "+" : "?";
    return `([01]\\d|2[0-3]):[0-5]\\d(:${secondsRegexSource})${secondsQuantifier}`;
  }
  function timeRegex(args) {
    return new RegExp(`^${timeRegexSource(args)}$`);
  }
  function datetimeRegex(args) {
    let regex = `${dateRegexSource}T${timeRegexSource(args)}`;
    const opts = [];
    opts.push(args.local ? `Z?` : `Z`);
    if (args.offset)
      opts.push(`([+-]\\d{2}:?\\d{2})`);
    regex = `${regex}(${opts.join("|")})`;
    return new RegExp(`^${regex}$`);
  }
  function isValidIP(ip, version) {
    if ((version === "v4" || !version) && ipv4Regex.test(ip)) {
      return true;
    }
    if ((version === "v6" || !version) && ipv6Regex.test(ip)) {
      return true;
    }
    return false;
  }
  function isValidJWT(jwt, alg) {
    if (!jwtRegex.test(jwt))
      return false;
    try {
      const [header] = jwt.split(".");
      if (!header)
        return false;
      const base64 = header.replace(/-/g, "+").replace(/_/g, "/").padEnd(header.length + (4 - header.length % 4) % 4, "=");
      const decoded = JSON.parse(atob(base64));
      if (typeof decoded !== "object" || decoded === null)
        return false;
      if ("typ" in decoded && (decoded == null ? void 0 : decoded.typ) !== "JWT")
        return false;
      if (!decoded.alg)
        return false;
      if (alg && decoded.alg !== alg)
        return false;
      return true;
    } catch {
      return false;
    }
  }
  function isValidCidr(ip, version) {
    if ((version === "v4" || !version) && ipv4CidrRegex.test(ip)) {
      return true;
    }
    if ((version === "v6" || !version) && ipv6CidrRegex.test(ip)) {
      return true;
    }
    return false;
  }
  var ZodString = class _ZodString extends ZodType {
    _parse(input) {
      if (this._def.coerce) {
        input.data = String(input.data);
      }
      const parsedType = this._getType(input);
      if (parsedType !== ZodParsedType.string) {
        const ctx2 = this._getOrReturnCtx(input);
        addIssueToContext(ctx2, {
          code: ZodIssueCode.invalid_type,
          expected: ZodParsedType.string,
          received: ctx2.parsedType
        });
        return INVALID;
      }
      const status = new ParseStatus();
      let ctx = void 0;
      for (const check of this._def.checks) {
        if (check.kind === "min") {
          if (input.data.length < check.value) {
            ctx = this._getOrReturnCtx(input, ctx);
            addIssueToContext(ctx, {
              code: ZodIssueCode.too_small,
              minimum: check.value,
              type: "string",
              inclusive: true,
              exact: false,
              message: check.message
            });
            status.dirty();
          }
        } else if (check.kind === "max") {
          if (input.data.length > check.value) {
            ctx = this._getOrReturnCtx(input, ctx);
            addIssueToContext(ctx, {
              code: ZodIssueCode.too_big,
              maximum: check.value,
              type: "string",
              inclusive: true,
              exact: false,
              message: check.message
            });
            status.dirty();
          }
        } else if (check.kind === "length") {
          const tooBig = input.data.length > check.value;
          const tooSmall = input.data.length < check.value;
          if (tooBig || tooSmall) {
            ctx = this._getOrReturnCtx(input, ctx);
            if (tooBig) {
              addIssueToContext(ctx, {
                code: ZodIssueCode.too_big,
                maximum: check.value,
                type: "string",
                inclusive: true,
                exact: true,
                message: check.message
              });
            } else if (tooSmall) {
              addIssueToContext(ctx, {
                code: ZodIssueCode.too_small,
                minimum: check.value,
                type: "string",
                inclusive: true,
                exact: true,
                message: check.message
              });
            }
            status.dirty();
          }
        } else if (check.kind === "email") {
          if (!emailRegex.test(input.data)) {
            ctx = this._getOrReturnCtx(input, ctx);
            addIssueToContext(ctx, {
              validation: "email",
              code: ZodIssueCode.invalid_string,
              message: check.message
            });
            status.dirty();
          }
        } else if (check.kind === "emoji") {
          if (!emojiRegex) {
            emojiRegex = new RegExp(_emojiRegex, "u");
          }
          if (!emojiRegex.test(input.data)) {
            ctx = this._getOrReturnCtx(input, ctx);
            addIssueToContext(ctx, {
              validation: "emoji",
              code: ZodIssueCode.invalid_string,
              message: check.message
            });
            status.dirty();
          }
        } else if (check.kind === "uuid") {
          if (!uuidRegex.test(input.data)) {
            ctx = this._getOrReturnCtx(input, ctx);
            addIssueToContext(ctx, {
              validation: "uuid",
              code: ZodIssueCode.invalid_string,
              message: check.message
            });
            status.dirty();
          }
        } else if (check.kind === "nanoid") {
          if (!nanoidRegex.test(input.data)) {
            ctx = this._getOrReturnCtx(input, ctx);
            addIssueToContext(ctx, {
              validation: "nanoid",
              code: ZodIssueCode.invalid_string,
              message: check.message
            });
            status.dirty();
          }
        } else if (check.kind === "cuid") {
          if (!cuidRegex.test(input.data)) {
            ctx = this._getOrReturnCtx(input, ctx);
            addIssueToContext(ctx, {
              validation: "cuid",
              code: ZodIssueCode.invalid_string,
              message: check.message
            });
            status.dirty();
          }
        } else if (check.kind === "cuid2") {
          if (!cuid2Regex.test(input.data)) {
            ctx = this._getOrReturnCtx(input, ctx);
            addIssueToContext(ctx, {
              validation: "cuid2",
              code: ZodIssueCode.invalid_string,
              message: check.message
            });
            status.dirty();
          }
        } else if (check.kind === "ulid") {
          if (!ulidRegex.test(input.data)) {
            ctx = this._getOrReturnCtx(input, ctx);
            addIssueToContext(ctx, {
              validation: "ulid",
              code: ZodIssueCode.invalid_string,
              message: check.message
            });
            status.dirty();
          }
        } else if (check.kind === "url") {
          try {
            new URL(input.data);
          } catch {
            ctx = this._getOrReturnCtx(input, ctx);
            addIssueToContext(ctx, {
              validation: "url",
              code: ZodIssueCode.invalid_string,
              message: check.message
            });
            status.dirty();
          }
        } else if (check.kind === "regex") {
          check.regex.lastIndex = 0;
          const testResult = check.regex.test(input.data);
          if (!testResult) {
            ctx = this._getOrReturnCtx(input, ctx);
            addIssueToContext(ctx, {
              validation: "regex",
              code: ZodIssueCode.invalid_string,
              message: check.message
            });
            status.dirty();
          }
        } else if (check.kind === "trim") {
          input.data = input.data.trim();
        } else if (check.kind === "includes") {
          if (!input.data.includes(check.value, check.position)) {
            ctx = this._getOrReturnCtx(input, ctx);
            addIssueToContext(ctx, {
              code: ZodIssueCode.invalid_string,
              validation: { includes: check.value, position: check.position },
              message: check.message
            });
            status.dirty();
          }
        } else if (check.kind === "toLowerCase") {
          input.data = input.data.toLowerCase();
        } else if (check.kind === "toUpperCase") {
          input.data = input.data.toUpperCase();
        } else if (check.kind === "startsWith") {
          if (!input.data.startsWith(check.value)) {
            ctx = this._getOrReturnCtx(input, ctx);
            addIssueToContext(ctx, {
              code: ZodIssueCode.invalid_string,
              validation: { startsWith: check.value },
              message: check.message
            });
            status.dirty();
          }
        } else if (check.kind === "endsWith") {
          if (!input.data.endsWith(check.value)) {
            ctx = this._getOrReturnCtx(input, ctx);
            addIssueToContext(ctx, {
              code: ZodIssueCode.invalid_string,
              validation: { endsWith: check.value },
              message: check.message
            });
            status.dirty();
          }
        } else if (check.kind === "datetime") {
          const regex = datetimeRegex(check);
          if (!regex.test(input.data)) {
            ctx = this._getOrReturnCtx(input, ctx);
            addIssueToContext(ctx, {
              code: ZodIssueCode.invalid_string,
              validation: "datetime",
              message: check.message
            });
            status.dirty();
          }
        } else if (check.kind === "date") {
          const regex = dateRegex;
          if (!regex.test(input.data)) {
            ctx = this._getOrReturnCtx(input, ctx);
            addIssueToContext(ctx, {
              code: ZodIssueCode.invalid_string,
              validation: "date",
              message: check.message
            });
            status.dirty();
          }
        } else if (check.kind === "time") {
          const regex = timeRegex(check);
          if (!regex.test(input.data)) {
            ctx = this._getOrReturnCtx(input, ctx);
            addIssueToContext(ctx, {
              code: ZodIssueCode.invalid_string,
              validation: "time",
              message: check.message
            });
            status.dirty();
          }
        } else if (check.kind === "duration") {
          if (!durationRegex.test(input.data)) {
            ctx = this._getOrReturnCtx(input, ctx);
            addIssueToContext(ctx, {
              validation: "duration",
              code: ZodIssueCode.invalid_string,
              message: check.message
            });
            status.dirty();
          }
        } else if (check.kind === "ip") {
          if (!isValidIP(input.data, check.version)) {
            ctx = this._getOrReturnCtx(input, ctx);
            addIssueToContext(ctx, {
              validation: "ip",
              code: ZodIssueCode.invalid_string,
              message: check.message
            });
            status.dirty();
          }
        } else if (check.kind === "jwt") {
          if (!isValidJWT(input.data, check.alg)) {
            ctx = this._getOrReturnCtx(input, ctx);
            addIssueToContext(ctx, {
              validation: "jwt",
              code: ZodIssueCode.invalid_string,
              message: check.message
            });
            status.dirty();
          }
        } else if (check.kind === "cidr") {
          if (!isValidCidr(input.data, check.version)) {
            ctx = this._getOrReturnCtx(input, ctx);
            addIssueToContext(ctx, {
              validation: "cidr",
              code: ZodIssueCode.invalid_string,
              message: check.message
            });
            status.dirty();
          }
        } else if (check.kind === "base64") {
          if (!base64Regex.test(input.data)) {
            ctx = this._getOrReturnCtx(input, ctx);
            addIssueToContext(ctx, {
              validation: "base64",
              code: ZodIssueCode.invalid_string,
              message: check.message
            });
            status.dirty();
          }
        } else if (check.kind === "base64url") {
          if (!base64urlRegex.test(input.data)) {
            ctx = this._getOrReturnCtx(input, ctx);
            addIssueToContext(ctx, {
              validation: "base64url",
              code: ZodIssueCode.invalid_string,
              message: check.message
            });
            status.dirty();
          }
        } else {
          util.assertNever(check);
        }
      }
      return { status: status.value, value: input.data };
    }
    _regex(regex, validation, message) {
      return this.refinement((data) => regex.test(data), {
        validation,
        code: ZodIssueCode.invalid_string,
        ...errorUtil.errToObj(message)
      });
    }
    _addCheck(check) {
      return new _ZodString({
        ...this._def,
        checks: [...this._def.checks, check]
      });
    }
    email(message) {
      return this._addCheck({ kind: "email", ...errorUtil.errToObj(message) });
    }
    url(message) {
      return this._addCheck({ kind: "url", ...errorUtil.errToObj(message) });
    }
    emoji(message) {
      return this._addCheck({ kind: "emoji", ...errorUtil.errToObj(message) });
    }
    uuid(message) {
      return this._addCheck({ kind: "uuid", ...errorUtil.errToObj(message) });
    }
    nanoid(message) {
      return this._addCheck({ kind: "nanoid", ...errorUtil.errToObj(message) });
    }
    cuid(message) {
      return this._addCheck({ kind: "cuid", ...errorUtil.errToObj(message) });
    }
    cuid2(message) {
      return this._addCheck({ kind: "cuid2", ...errorUtil.errToObj(message) });
    }
    ulid(message) {
      return this._addCheck({ kind: "ulid", ...errorUtil.errToObj(message) });
    }
    base64(message) {
      return this._addCheck({ kind: "base64", ...errorUtil.errToObj(message) });
    }
    base64url(message) {
      return this._addCheck({
        kind: "base64url",
        ...errorUtil.errToObj(message)
      });
    }
    jwt(options) {
      return this._addCheck({ kind: "jwt", ...errorUtil.errToObj(options) });
    }
    ip(options) {
      return this._addCheck({ kind: "ip", ...errorUtil.errToObj(options) });
    }
    cidr(options) {
      return this._addCheck({ kind: "cidr", ...errorUtil.errToObj(options) });
    }
    datetime(options) {
      if (typeof options === "string") {
        return this._addCheck({
          kind: "datetime",
          precision: null,
          offset: false,
          local: false,
          message: options
        });
      }
      return this._addCheck({
        kind: "datetime",
        precision: typeof (options == null ? void 0 : options.precision) === "undefined" ? null : options == null ? void 0 : options.precision,
        offset: (options == null ? void 0 : options.offset) ?? false,
        local: (options == null ? void 0 : options.local) ?? false,
        ...errorUtil.errToObj(options == null ? void 0 : options.message)
      });
    }
    date(message) {
      return this._addCheck({ kind: "date", message });
    }
    time(options) {
      if (typeof options === "string") {
        return this._addCheck({
          kind: "time",
          precision: null,
          message: options
        });
      }
      return this._addCheck({
        kind: "time",
        precision: typeof (options == null ? void 0 : options.precision) === "undefined" ? null : options == null ? void 0 : options.precision,
        ...errorUtil.errToObj(options == null ? void 0 : options.message)
      });
    }
    duration(message) {
      return this._addCheck({ kind: "duration", ...errorUtil.errToObj(message) });
    }
    regex(regex, message) {
      return this._addCheck({
        kind: "regex",
        regex,
        ...errorUtil.errToObj(message)
      });
    }
    includes(value, options) {
      return this._addCheck({
        kind: "includes",
        value,
        position: options == null ? void 0 : options.position,
        ...errorUtil.errToObj(options == null ? void 0 : options.message)
      });
    }
    startsWith(value, message) {
      return this._addCheck({
        kind: "startsWith",
        value,
        ...errorUtil.errToObj(message)
      });
    }
    endsWith(value, message) {
      return this._addCheck({
        kind: "endsWith",
        value,
        ...errorUtil.errToObj(message)
      });
    }
    min(minLength, message) {
      return this._addCheck({
        kind: "min",
        value: minLength,
        ...errorUtil.errToObj(message)
      });
    }
    max(maxLength, message) {
      return this._addCheck({
        kind: "max",
        value: maxLength,
        ...errorUtil.errToObj(message)
      });
    }
    length(len, message) {
      return this._addCheck({
        kind: "length",
        value: len,
        ...errorUtil.errToObj(message)
      });
    }
    /**
     * Equivalent to `.min(1)`
     */
    nonempty(message) {
      return this.min(1, errorUtil.errToObj(message));
    }
    trim() {
      return new _ZodString({
        ...this._def,
        checks: [...this._def.checks, { kind: "trim" }]
      });
    }
    toLowerCase() {
      return new _ZodString({
        ...this._def,
        checks: [...this._def.checks, { kind: "toLowerCase" }]
      });
    }
    toUpperCase() {
      return new _ZodString({
        ...this._def,
        checks: [...this._def.checks, { kind: "toUpperCase" }]
      });
    }
    get isDatetime() {
      return !!this._def.checks.find((ch) => ch.kind === "datetime");
    }
    get isDate() {
      return !!this._def.checks.find((ch) => ch.kind === "date");
    }
    get isTime() {
      return !!this._def.checks.find((ch) => ch.kind === "time");
    }
    get isDuration() {
      return !!this._def.checks.find((ch) => ch.kind === "duration");
    }
    get isEmail() {
      return !!this._def.checks.find((ch) => ch.kind === "email");
    }
    get isURL() {
      return !!this._def.checks.find((ch) => ch.kind === "url");
    }
    get isEmoji() {
      return !!this._def.checks.find((ch) => ch.kind === "emoji");
    }
    get isUUID() {
      return !!this._def.checks.find((ch) => ch.kind === "uuid");
    }
    get isNANOID() {
      return !!this._def.checks.find((ch) => ch.kind === "nanoid");
    }
    get isCUID() {
      return !!this._def.checks.find((ch) => ch.kind === "cuid");
    }
    get isCUID2() {
      return !!this._def.checks.find((ch) => ch.kind === "cuid2");
    }
    get isULID() {
      return !!this._def.checks.find((ch) => ch.kind === "ulid");
    }
    get isIP() {
      return !!this._def.checks.find((ch) => ch.kind === "ip");
    }
    get isCIDR() {
      return !!this._def.checks.find((ch) => ch.kind === "cidr");
    }
    get isBase64() {
      return !!this._def.checks.find((ch) => ch.kind === "base64");
    }
    get isBase64url() {
      return !!this._def.checks.find((ch) => ch.kind === "base64url");
    }
    get minLength() {
      let min = null;
      for (const ch of this._def.checks) {
        if (ch.kind === "min") {
          if (min === null || ch.value > min)
            min = ch.value;
        }
      }
      return min;
    }
    get maxLength() {
      let max = null;
      for (const ch of this._def.checks) {
        if (ch.kind === "max") {
          if (max === null || ch.value < max)
            max = ch.value;
        }
      }
      return max;
    }
  };
  ZodString.create = (params) => {
    return new ZodString({
      checks: [],
      typeName: ZodFirstPartyTypeKind.ZodString,
      coerce: (params == null ? void 0 : params.coerce) ?? false,
      ...processCreateParams(params)
    });
  };
  function floatSafeRemainder(val, step) {
    const valDecCount = (val.toString().split(".")[1] || "").length;
    const stepDecCount = (step.toString().split(".")[1] || "").length;
    const decCount = valDecCount > stepDecCount ? valDecCount : stepDecCount;
    const valInt = Number.parseInt(val.toFixed(decCount).replace(".", ""));
    const stepInt = Number.parseInt(step.toFixed(decCount).replace(".", ""));
    return valInt % stepInt / 10 ** decCount;
  }
  var ZodNumber = class _ZodNumber extends ZodType {
    constructor() {
      super(...arguments);
      this.min = this.gte;
      this.max = this.lte;
      this.step = this.multipleOf;
    }
    _parse(input) {
      if (this._def.coerce) {
        input.data = Number(input.data);
      }
      const parsedType = this._getType(input);
      if (parsedType !== ZodParsedType.number) {
        const ctx2 = this._getOrReturnCtx(input);
        addIssueToContext(ctx2, {
          code: ZodIssueCode.invalid_type,
          expected: ZodParsedType.number,
          received: ctx2.parsedType
        });
        return INVALID;
      }
      let ctx = void 0;
      const status = new ParseStatus();
      for (const check of this._def.checks) {
        if (check.kind === "int") {
          if (!util.isInteger(input.data)) {
            ctx = this._getOrReturnCtx(input, ctx);
            addIssueToContext(ctx, {
              code: ZodIssueCode.invalid_type,
              expected: "integer",
              received: "float",
              message: check.message
            });
            status.dirty();
          }
        } else if (check.kind === "min") {
          const tooSmall = check.inclusive ? input.data < check.value : input.data <= check.value;
          if (tooSmall) {
            ctx = this._getOrReturnCtx(input, ctx);
            addIssueToContext(ctx, {
              code: ZodIssueCode.too_small,
              minimum: check.value,
              type: "number",
              inclusive: check.inclusive,
              exact: false,
              message: check.message
            });
            status.dirty();
          }
        } else if (check.kind === "max") {
          const tooBig = check.inclusive ? input.data > check.value : input.data >= check.value;
          if (tooBig) {
            ctx = this._getOrReturnCtx(input, ctx);
            addIssueToContext(ctx, {
              code: ZodIssueCode.too_big,
              maximum: check.value,
              type: "number",
              inclusive: check.inclusive,
              exact: false,
              message: check.message
            });
            status.dirty();
          }
        } else if (check.kind === "multipleOf") {
          if (floatSafeRemainder(input.data, check.value) !== 0) {
            ctx = this._getOrReturnCtx(input, ctx);
            addIssueToContext(ctx, {
              code: ZodIssueCode.not_multiple_of,
              multipleOf: check.value,
              message: check.message
            });
            status.dirty();
          }
        } else if (check.kind === "finite") {
          if (!Number.isFinite(input.data)) {
            ctx = this._getOrReturnCtx(input, ctx);
            addIssueToContext(ctx, {
              code: ZodIssueCode.not_finite,
              message: check.message
            });
            status.dirty();
          }
        } else {
          util.assertNever(check);
        }
      }
      return { status: status.value, value: input.data };
    }
    gte(value, message) {
      return this.setLimit("min", value, true, errorUtil.toString(message));
    }
    gt(value, message) {
      return this.setLimit("min", value, false, errorUtil.toString(message));
    }
    lte(value, message) {
      return this.setLimit("max", value, true, errorUtil.toString(message));
    }
    lt(value, message) {
      return this.setLimit("max", value, false, errorUtil.toString(message));
    }
    setLimit(kind, value, inclusive, message) {
      return new _ZodNumber({
        ...this._def,
        checks: [
          ...this._def.checks,
          {
            kind,
            value,
            inclusive,
            message: errorUtil.toString(message)
          }
        ]
      });
    }
    _addCheck(check) {
      return new _ZodNumber({
        ...this._def,
        checks: [...this._def.checks, check]
      });
    }
    int(message) {
      return this._addCheck({
        kind: "int",
        message: errorUtil.toString(message)
      });
    }
    positive(message) {
      return this._addCheck({
        kind: "min",
        value: 0,
        inclusive: false,
        message: errorUtil.toString(message)
      });
    }
    negative(message) {
      return this._addCheck({
        kind: "max",
        value: 0,
        inclusive: false,
        message: errorUtil.toString(message)
      });
    }
    nonpositive(message) {
      return this._addCheck({
        kind: "max",
        value: 0,
        inclusive: true,
        message: errorUtil.toString(message)
      });
    }
    nonnegative(message) {
      return this._addCheck({
        kind: "min",
        value: 0,
        inclusive: true,
        message: errorUtil.toString(message)
      });
    }
    multipleOf(value, message) {
      return this._addCheck({
        kind: "multipleOf",
        value,
        message: errorUtil.toString(message)
      });
    }
    finite(message) {
      return this._addCheck({
        kind: "finite",
        message: errorUtil.toString(message)
      });
    }
    safe(message) {
      return this._addCheck({
        kind: "min",
        inclusive: true,
        value: Number.MIN_SAFE_INTEGER,
        message: errorUtil.toString(message)
      })._addCheck({
        kind: "max",
        inclusive: true,
        value: Number.MAX_SAFE_INTEGER,
        message: errorUtil.toString(message)
      });
    }
    get minValue() {
      let min = null;
      for (const ch of this._def.checks) {
        if (ch.kind === "min") {
          if (min === null || ch.value > min)
            min = ch.value;
        }
      }
      return min;
    }
    get maxValue() {
      let max = null;
      for (const ch of this._def.checks) {
        if (ch.kind === "max") {
          if (max === null || ch.value < max)
            max = ch.value;
        }
      }
      return max;
    }
    get isInt() {
      return !!this._def.checks.find((ch) => ch.kind === "int" || ch.kind === "multipleOf" && util.isInteger(ch.value));
    }
    get isFinite() {
      let max = null;
      let min = null;
      for (const ch of this._def.checks) {
        if (ch.kind === "finite" || ch.kind === "int" || ch.kind === "multipleOf") {
          return true;
        } else if (ch.kind === "min") {
          if (min === null || ch.value > min)
            min = ch.value;
        } else if (ch.kind === "max") {
          if (max === null || ch.value < max)
            max = ch.value;
        }
      }
      return Number.isFinite(min) && Number.isFinite(max);
    }
  };
  ZodNumber.create = (params) => {
    return new ZodNumber({
      checks: [],
      typeName: ZodFirstPartyTypeKind.ZodNumber,
      coerce: (params == null ? void 0 : params.coerce) || false,
      ...processCreateParams(params)
    });
  };
  var ZodBigInt = class _ZodBigInt extends ZodType {
    constructor() {
      super(...arguments);
      this.min = this.gte;
      this.max = this.lte;
    }
    _parse(input) {
      if (this._def.coerce) {
        try {
          input.data = BigInt(input.data);
        } catch {
          return this._getInvalidInput(input);
        }
      }
      const parsedType = this._getType(input);
      if (parsedType !== ZodParsedType.bigint) {
        return this._getInvalidInput(input);
      }
      let ctx = void 0;
      const status = new ParseStatus();
      for (const check of this._def.checks) {
        if (check.kind === "min") {
          const tooSmall = check.inclusive ? input.data < check.value : input.data <= check.value;
          if (tooSmall) {
            ctx = this._getOrReturnCtx(input, ctx);
            addIssueToContext(ctx, {
              code: ZodIssueCode.too_small,
              type: "bigint",
              minimum: check.value,
              inclusive: check.inclusive,
              message: check.message
            });
            status.dirty();
          }
        } else if (check.kind === "max") {
          const tooBig = check.inclusive ? input.data > check.value : input.data >= check.value;
          if (tooBig) {
            ctx = this._getOrReturnCtx(input, ctx);
            addIssueToContext(ctx, {
              code: ZodIssueCode.too_big,
              type: "bigint",
              maximum: check.value,
              inclusive: check.inclusive,
              message: check.message
            });
            status.dirty();
          }
        } else if (check.kind === "multipleOf") {
          if (input.data % check.value !== BigInt(0)) {
            ctx = this._getOrReturnCtx(input, ctx);
            addIssueToContext(ctx, {
              code: ZodIssueCode.not_multiple_of,
              multipleOf: check.value,
              message: check.message
            });
            status.dirty();
          }
        } else {
          util.assertNever(check);
        }
      }
      return { status: status.value, value: input.data };
    }
    _getInvalidInput(input) {
      const ctx = this._getOrReturnCtx(input);
      addIssueToContext(ctx, {
        code: ZodIssueCode.invalid_type,
        expected: ZodParsedType.bigint,
        received: ctx.parsedType
      });
      return INVALID;
    }
    gte(value, message) {
      return this.setLimit("min", value, true, errorUtil.toString(message));
    }
    gt(value, message) {
      return this.setLimit("min", value, false, errorUtil.toString(message));
    }
    lte(value, message) {
      return this.setLimit("max", value, true, errorUtil.toString(message));
    }
    lt(value, message) {
      return this.setLimit("max", value, false, errorUtil.toString(message));
    }
    setLimit(kind, value, inclusive, message) {
      return new _ZodBigInt({
        ...this._def,
        checks: [
          ...this._def.checks,
          {
            kind,
            value,
            inclusive,
            message: errorUtil.toString(message)
          }
        ]
      });
    }
    _addCheck(check) {
      return new _ZodBigInt({
        ...this._def,
        checks: [...this._def.checks, check]
      });
    }
    positive(message) {
      return this._addCheck({
        kind: "min",
        value: BigInt(0),
        inclusive: false,
        message: errorUtil.toString(message)
      });
    }
    negative(message) {
      return this._addCheck({
        kind: "max",
        value: BigInt(0),
        inclusive: false,
        message: errorUtil.toString(message)
      });
    }
    nonpositive(message) {
      return this._addCheck({
        kind: "max",
        value: BigInt(0),
        inclusive: true,
        message: errorUtil.toString(message)
      });
    }
    nonnegative(message) {
      return this._addCheck({
        kind: "min",
        value: BigInt(0),
        inclusive: true,
        message: errorUtil.toString(message)
      });
    }
    multipleOf(value, message) {
      return this._addCheck({
        kind: "multipleOf",
        value,
        message: errorUtil.toString(message)
      });
    }
    get minValue() {
      let min = null;
      for (const ch of this._def.checks) {
        if (ch.kind === "min") {
          if (min === null || ch.value > min)
            min = ch.value;
        }
      }
      return min;
    }
    get maxValue() {
      let max = null;
      for (const ch of this._def.checks) {
        if (ch.kind === "max") {
          if (max === null || ch.value < max)
            max = ch.value;
        }
      }
      return max;
    }
  };
  ZodBigInt.create = (params) => {
    return new ZodBigInt({
      checks: [],
      typeName: ZodFirstPartyTypeKind.ZodBigInt,
      coerce: (params == null ? void 0 : params.coerce) ?? false,
      ...processCreateParams(params)
    });
  };
  var ZodBoolean = class extends ZodType {
    _parse(input) {
      if (this._def.coerce) {
        input.data = Boolean(input.data);
      }
      const parsedType = this._getType(input);
      if (parsedType !== ZodParsedType.boolean) {
        const ctx = this._getOrReturnCtx(input);
        addIssueToContext(ctx, {
          code: ZodIssueCode.invalid_type,
          expected: ZodParsedType.boolean,
          received: ctx.parsedType
        });
        return INVALID;
      }
      return OK(input.data);
    }
  };
  ZodBoolean.create = (params) => {
    return new ZodBoolean({
      typeName: ZodFirstPartyTypeKind.ZodBoolean,
      coerce: (params == null ? void 0 : params.coerce) || false,
      ...processCreateParams(params)
    });
  };
  var ZodDate = class _ZodDate extends ZodType {
    _parse(input) {
      if (this._def.coerce) {
        input.data = new Date(input.data);
      }
      const parsedType = this._getType(input);
      if (parsedType !== ZodParsedType.date) {
        const ctx2 = this._getOrReturnCtx(input);
        addIssueToContext(ctx2, {
          code: ZodIssueCode.invalid_type,
          expected: ZodParsedType.date,
          received: ctx2.parsedType
        });
        return INVALID;
      }
      if (Number.isNaN(input.data.getTime())) {
        const ctx2 = this._getOrReturnCtx(input);
        addIssueToContext(ctx2, {
          code: ZodIssueCode.invalid_date
        });
        return INVALID;
      }
      const status = new ParseStatus();
      let ctx = void 0;
      for (const check of this._def.checks) {
        if (check.kind === "min") {
          if (input.data.getTime() < check.value) {
            ctx = this._getOrReturnCtx(input, ctx);
            addIssueToContext(ctx, {
              code: ZodIssueCode.too_small,
              message: check.message,
              inclusive: true,
              exact: false,
              minimum: check.value,
              type: "date"
            });
            status.dirty();
          }
        } else if (check.kind === "max") {
          if (input.data.getTime() > check.value) {
            ctx = this._getOrReturnCtx(input, ctx);
            addIssueToContext(ctx, {
              code: ZodIssueCode.too_big,
              message: check.message,
              inclusive: true,
              exact: false,
              maximum: check.value,
              type: "date"
            });
            status.dirty();
          }
        } else {
          util.assertNever(check);
        }
      }
      return {
        status: status.value,
        value: new Date(input.data.getTime())
      };
    }
    _addCheck(check) {
      return new _ZodDate({
        ...this._def,
        checks: [...this._def.checks, check]
      });
    }
    min(minDate, message) {
      return this._addCheck({
        kind: "min",
        value: minDate.getTime(),
        message: errorUtil.toString(message)
      });
    }
    max(maxDate, message) {
      return this._addCheck({
        kind: "max",
        value: maxDate.getTime(),
        message: errorUtil.toString(message)
      });
    }
    get minDate() {
      let min = null;
      for (const ch of this._def.checks) {
        if (ch.kind === "min") {
          if (min === null || ch.value > min)
            min = ch.value;
        }
      }
      return min != null ? new Date(min) : null;
    }
    get maxDate() {
      let max = null;
      for (const ch of this._def.checks) {
        if (ch.kind === "max") {
          if (max === null || ch.value < max)
            max = ch.value;
        }
      }
      return max != null ? new Date(max) : null;
    }
  };
  ZodDate.create = (params) => {
    return new ZodDate({
      checks: [],
      coerce: (params == null ? void 0 : params.coerce) || false,
      typeName: ZodFirstPartyTypeKind.ZodDate,
      ...processCreateParams(params)
    });
  };
  var ZodSymbol = class extends ZodType {
    _parse(input) {
      const parsedType = this._getType(input);
      if (parsedType !== ZodParsedType.symbol) {
        const ctx = this._getOrReturnCtx(input);
        addIssueToContext(ctx, {
          code: ZodIssueCode.invalid_type,
          expected: ZodParsedType.symbol,
          received: ctx.parsedType
        });
        return INVALID;
      }
      return OK(input.data);
    }
  };
  ZodSymbol.create = (params) => {
    return new ZodSymbol({
      typeName: ZodFirstPartyTypeKind.ZodSymbol,
      ...processCreateParams(params)
    });
  };
  var ZodUndefined = class extends ZodType {
    _parse(input) {
      const parsedType = this._getType(input);
      if (parsedType !== ZodParsedType.undefined) {
        const ctx = this._getOrReturnCtx(input);
        addIssueToContext(ctx, {
          code: ZodIssueCode.invalid_type,
          expected: ZodParsedType.undefined,
          received: ctx.parsedType
        });
        return INVALID;
      }
      return OK(input.data);
    }
  };
  ZodUndefined.create = (params) => {
    return new ZodUndefined({
      typeName: ZodFirstPartyTypeKind.ZodUndefined,
      ...processCreateParams(params)
    });
  };
  var ZodNull = class extends ZodType {
    _parse(input) {
      const parsedType = this._getType(input);
      if (parsedType !== ZodParsedType.null) {
        const ctx = this._getOrReturnCtx(input);
        addIssueToContext(ctx, {
          code: ZodIssueCode.invalid_type,
          expected: ZodParsedType.null,
          received: ctx.parsedType
        });
        return INVALID;
      }
      return OK(input.data);
    }
  };
  ZodNull.create = (params) => {
    return new ZodNull({
      typeName: ZodFirstPartyTypeKind.ZodNull,
      ...processCreateParams(params)
    });
  };
  var ZodAny = class extends ZodType {
    constructor() {
      super(...arguments);
      this._any = true;
    }
    _parse(input) {
      return OK(input.data);
    }
  };
  ZodAny.create = (params) => {
    return new ZodAny({
      typeName: ZodFirstPartyTypeKind.ZodAny,
      ...processCreateParams(params)
    });
  };
  var ZodUnknown = class extends ZodType {
    constructor() {
      super(...arguments);
      this._unknown = true;
    }
    _parse(input) {
      return OK(input.data);
    }
  };
  ZodUnknown.create = (params) => {
    return new ZodUnknown({
      typeName: ZodFirstPartyTypeKind.ZodUnknown,
      ...processCreateParams(params)
    });
  };
  var ZodNever = class extends ZodType {
    _parse(input) {
      const ctx = this._getOrReturnCtx(input);
      addIssueToContext(ctx, {
        code: ZodIssueCode.invalid_type,
        expected: ZodParsedType.never,
        received: ctx.parsedType
      });
      return INVALID;
    }
  };
  ZodNever.create = (params) => {
    return new ZodNever({
      typeName: ZodFirstPartyTypeKind.ZodNever,
      ...processCreateParams(params)
    });
  };
  var ZodVoid = class extends ZodType {
    _parse(input) {
      const parsedType = this._getType(input);
      if (parsedType !== ZodParsedType.undefined) {
        const ctx = this._getOrReturnCtx(input);
        addIssueToContext(ctx, {
          code: ZodIssueCode.invalid_type,
          expected: ZodParsedType.void,
          received: ctx.parsedType
        });
        return INVALID;
      }
      return OK(input.data);
    }
  };
  ZodVoid.create = (params) => {
    return new ZodVoid({
      typeName: ZodFirstPartyTypeKind.ZodVoid,
      ...processCreateParams(params)
    });
  };
  var ZodArray = class _ZodArray extends ZodType {
    _parse(input) {
      const { ctx, status } = this._processInputParams(input);
      const def = this._def;
      if (ctx.parsedType !== ZodParsedType.array) {
        addIssueToContext(ctx, {
          code: ZodIssueCode.invalid_type,
          expected: ZodParsedType.array,
          received: ctx.parsedType
        });
        return INVALID;
      }
      if (def.exactLength !== null) {
        const tooBig = ctx.data.length > def.exactLength.value;
        const tooSmall = ctx.data.length < def.exactLength.value;
        if (tooBig || tooSmall) {
          addIssueToContext(ctx, {
            code: tooBig ? ZodIssueCode.too_big : ZodIssueCode.too_small,
            minimum: tooSmall ? def.exactLength.value : void 0,
            maximum: tooBig ? def.exactLength.value : void 0,
            type: "array",
            inclusive: true,
            exact: true,
            message: def.exactLength.message
          });
          status.dirty();
        }
      }
      if (def.minLength !== null) {
        if (ctx.data.length < def.minLength.value) {
          addIssueToContext(ctx, {
            code: ZodIssueCode.too_small,
            minimum: def.minLength.value,
            type: "array",
            inclusive: true,
            exact: false,
            message: def.minLength.message
          });
          status.dirty();
        }
      }
      if (def.maxLength !== null) {
        if (ctx.data.length > def.maxLength.value) {
          addIssueToContext(ctx, {
            code: ZodIssueCode.too_big,
            maximum: def.maxLength.value,
            type: "array",
            inclusive: true,
            exact: false,
            message: def.maxLength.message
          });
          status.dirty();
        }
      }
      if (ctx.common.async) {
        return Promise.all([...ctx.data].map((item, i) => {
          return def.type._parseAsync(new ParseInputLazyPath(ctx, item, ctx.path, i));
        })).then((result2) => {
          return ParseStatus.mergeArray(status, result2);
        });
      }
      const result = [...ctx.data].map((item, i) => {
        return def.type._parseSync(new ParseInputLazyPath(ctx, item, ctx.path, i));
      });
      return ParseStatus.mergeArray(status, result);
    }
    get element() {
      return this._def.type;
    }
    min(minLength, message) {
      return new _ZodArray({
        ...this._def,
        minLength: { value: minLength, message: errorUtil.toString(message) }
      });
    }
    max(maxLength, message) {
      return new _ZodArray({
        ...this._def,
        maxLength: { value: maxLength, message: errorUtil.toString(message) }
      });
    }
    length(len, message) {
      return new _ZodArray({
        ...this._def,
        exactLength: { value: len, message: errorUtil.toString(message) }
      });
    }
    nonempty(message) {
      return this.min(1, message);
    }
  };
  ZodArray.create = (schema, params) => {
    return new ZodArray({
      type: schema,
      minLength: null,
      maxLength: null,
      exactLength: null,
      typeName: ZodFirstPartyTypeKind.ZodArray,
      ...processCreateParams(params)
    });
  };
  function deepPartialify(schema) {
    if (schema instanceof ZodObject) {
      const newShape = {};
      for (const key in schema.shape) {
        const fieldSchema = schema.shape[key];
        newShape[key] = ZodOptional.create(deepPartialify(fieldSchema));
      }
      return new ZodObject({
        ...schema._def,
        shape: () => newShape
      });
    } else if (schema instanceof ZodArray) {
      return new ZodArray({
        ...schema._def,
        type: deepPartialify(schema.element)
      });
    } else if (schema instanceof ZodOptional) {
      return ZodOptional.create(deepPartialify(schema.unwrap()));
    } else if (schema instanceof ZodNullable) {
      return ZodNullable.create(deepPartialify(schema.unwrap()));
    } else if (schema instanceof ZodTuple) {
      return ZodTuple.create(schema.items.map((item) => deepPartialify(item)));
    } else {
      return schema;
    }
  }
  var ZodObject = class _ZodObject extends ZodType {
    constructor() {
      super(...arguments);
      this._cached = null;
      this.nonstrict = this.passthrough;
      this.augment = this.extend;
    }
    _getCached() {
      if (this._cached !== null)
        return this._cached;
      const shape = this._def.shape();
      const keys = util.objectKeys(shape);
      this._cached = { shape, keys };
      return this._cached;
    }
    _parse(input) {
      const parsedType = this._getType(input);
      if (parsedType !== ZodParsedType.object) {
        const ctx2 = this._getOrReturnCtx(input);
        addIssueToContext(ctx2, {
          code: ZodIssueCode.invalid_type,
          expected: ZodParsedType.object,
          received: ctx2.parsedType
        });
        return INVALID;
      }
      const { status, ctx } = this._processInputParams(input);
      const { shape, keys: shapeKeys } = this._getCached();
      const extraKeys = [];
      if (!(this._def.catchall instanceof ZodNever && this._def.unknownKeys === "strip")) {
        for (const key in ctx.data) {
          if (!shapeKeys.includes(key)) {
            extraKeys.push(key);
          }
        }
      }
      const pairs = [];
      for (const key of shapeKeys) {
        const keyValidator = shape[key];
        const value = ctx.data[key];
        pairs.push({
          key: { status: "valid", value: key },
          value: keyValidator._parse(new ParseInputLazyPath(ctx, value, ctx.path, key)),
          alwaysSet: key in ctx.data
        });
      }
      if (this._def.catchall instanceof ZodNever) {
        const unknownKeys = this._def.unknownKeys;
        if (unknownKeys === "passthrough") {
          for (const key of extraKeys) {
            pairs.push({
              key: { status: "valid", value: key },
              value: { status: "valid", value: ctx.data[key] }
            });
          }
        } else if (unknownKeys === "strict") {
          if (extraKeys.length > 0) {
            addIssueToContext(ctx, {
              code: ZodIssueCode.unrecognized_keys,
              keys: extraKeys
            });
            status.dirty();
          }
        } else if (unknownKeys === "strip") {
        } else {
          throw new Error(`Internal ZodObject error: invalid unknownKeys value.`);
        }
      } else {
        const catchall = this._def.catchall;
        for (const key of extraKeys) {
          const value = ctx.data[key];
          pairs.push({
            key: { status: "valid", value: key },
            value: catchall._parse(
              new ParseInputLazyPath(ctx, value, ctx.path, key)
              //, ctx.child(key), value, getParsedType(value)
            ),
            alwaysSet: key in ctx.data
          });
        }
      }
      if (ctx.common.async) {
        return Promise.resolve().then(async () => {
          const syncPairs = [];
          for (const pair of pairs) {
            const key = await pair.key;
            const value = await pair.value;
            syncPairs.push({
              key,
              value,
              alwaysSet: pair.alwaysSet
            });
          }
          return syncPairs;
        }).then((syncPairs) => {
          return ParseStatus.mergeObjectSync(status, syncPairs);
        });
      } else {
        return ParseStatus.mergeObjectSync(status, pairs);
      }
    }
    get shape() {
      return this._def.shape();
    }
    strict(message) {
      errorUtil.errToObj;
      return new _ZodObject({
        ...this._def,
        unknownKeys: "strict",
        ...message !== void 0 ? {
          errorMap: (issue, ctx) => {
            var _a, _b;
            const defaultError = ((_b = (_a = this._def).errorMap) == null ? void 0 : _b.call(_a, issue, ctx).message) ?? ctx.defaultError;
            if (issue.code === "unrecognized_keys")
              return {
                message: errorUtil.errToObj(message).message ?? defaultError
              };
            return {
              message: defaultError
            };
          }
        } : {}
      });
    }
    strip() {
      return new _ZodObject({
        ...this._def,
        unknownKeys: "strip"
      });
    }
    passthrough() {
      return new _ZodObject({
        ...this._def,
        unknownKeys: "passthrough"
      });
    }
    // const AugmentFactory =
    //   <Def extends ZodObjectDef>(def: Def) =>
    //   <Augmentation extends ZodRawShape>(
    //     augmentation: Augmentation
    //   ): ZodObject<
    //     extendShape<ReturnType<Def["shape"]>, Augmentation>,
    //     Def["unknownKeys"],
    //     Def["catchall"]
    //   > => {
    //     return new ZodObject({
    //       ...def,
    //       shape: () => ({
    //         ...def.shape(),
    //         ...augmentation,
    //       }),
    //     }) as any;
    //   };
    extend(augmentation) {
      return new _ZodObject({
        ...this._def,
        shape: () => ({
          ...this._def.shape(),
          ...augmentation
        })
      });
    }
    /**
     * Prior to zod@1.0.12 there was a bug in the
     * inferred type of merged objects. Please
     * upgrade if you are experiencing issues.
     */
    merge(merging) {
      const merged = new _ZodObject({
        unknownKeys: merging._def.unknownKeys,
        catchall: merging._def.catchall,
        shape: () => ({
          ...this._def.shape(),
          ...merging._def.shape()
        }),
        typeName: ZodFirstPartyTypeKind.ZodObject
      });
      return merged;
    }
    // merge<
    //   Incoming extends AnyZodObject,
    //   Augmentation extends Incoming["shape"],
    //   NewOutput extends {
    //     [k in keyof Augmentation | keyof Output]: k extends keyof Augmentation
    //       ? Augmentation[k]["_output"]
    //       : k extends keyof Output
    //       ? Output[k]
    //       : never;
    //   },
    //   NewInput extends {
    //     [k in keyof Augmentation | keyof Input]: k extends keyof Augmentation
    //       ? Augmentation[k]["_input"]
    //       : k extends keyof Input
    //       ? Input[k]
    //       : never;
    //   }
    // >(
    //   merging: Incoming
    // ): ZodObject<
    //   extendShape<T, ReturnType<Incoming["_def"]["shape"]>>,
    //   Incoming["_def"]["unknownKeys"],
    //   Incoming["_def"]["catchall"],
    //   NewOutput,
    //   NewInput
    // > {
    //   const merged: any = new ZodObject({
    //     unknownKeys: merging._def.unknownKeys,
    //     catchall: merging._def.catchall,
    //     shape: () =>
    //       objectUtil.mergeShapes(this._def.shape(), merging._def.shape()),
    //     typeName: ZodFirstPartyTypeKind.ZodObject,
    //   }) as any;
    //   return merged;
    // }
    setKey(key, schema) {
      return this.augment({ [key]: schema });
    }
    // merge<Incoming extends AnyZodObject>(
    //   merging: Incoming
    // ): //ZodObject<T & Incoming["_shape"], UnknownKeys, Catchall> = (merging) => {
    // ZodObject<
    //   extendShape<T, ReturnType<Incoming["_def"]["shape"]>>,
    //   Incoming["_def"]["unknownKeys"],
    //   Incoming["_def"]["catchall"]
    // > {
    //   // const mergedShape = objectUtil.mergeShapes(
    //   //   this._def.shape(),
    //   //   merging._def.shape()
    //   // );
    //   const merged: any = new ZodObject({
    //     unknownKeys: merging._def.unknownKeys,
    //     catchall: merging._def.catchall,
    //     shape: () =>
    //       objectUtil.mergeShapes(this._def.shape(), merging._def.shape()),
    //     typeName: ZodFirstPartyTypeKind.ZodObject,
    //   }) as any;
    //   return merged;
    // }
    catchall(index) {
      return new _ZodObject({
        ...this._def,
        catchall: index
      });
    }
    pick(mask) {
      const shape = {};
      for (const key of util.objectKeys(mask)) {
        if (mask[key] && this.shape[key]) {
          shape[key] = this.shape[key];
        }
      }
      return new _ZodObject({
        ...this._def,
        shape: () => shape
      });
    }
    omit(mask) {
      const shape = {};
      for (const key of util.objectKeys(this.shape)) {
        if (!mask[key]) {
          shape[key] = this.shape[key];
        }
      }
      return new _ZodObject({
        ...this._def,
        shape: () => shape
      });
    }
    /**
     * @deprecated
     */
    deepPartial() {
      return deepPartialify(this);
    }
    partial(mask) {
      const newShape = {};
      for (const key of util.objectKeys(this.shape)) {
        const fieldSchema = this.shape[key];
        if (mask && !mask[key]) {
          newShape[key] = fieldSchema;
        } else {
          newShape[key] = fieldSchema.optional();
        }
      }
      return new _ZodObject({
        ...this._def,
        shape: () => newShape
      });
    }
    required(mask) {
      const newShape = {};
      for (const key of util.objectKeys(this.shape)) {
        if (mask && !mask[key]) {
          newShape[key] = this.shape[key];
        } else {
          const fieldSchema = this.shape[key];
          let newField = fieldSchema;
          while (newField instanceof ZodOptional) {
            newField = newField._def.innerType;
          }
          newShape[key] = newField;
        }
      }
      return new _ZodObject({
        ...this._def,
        shape: () => newShape
      });
    }
    keyof() {
      return createZodEnum(util.objectKeys(this.shape));
    }
  };
  ZodObject.create = (shape, params) => {
    return new ZodObject({
      shape: () => shape,
      unknownKeys: "strip",
      catchall: ZodNever.create(),
      typeName: ZodFirstPartyTypeKind.ZodObject,
      ...processCreateParams(params)
    });
  };
  ZodObject.strictCreate = (shape, params) => {
    return new ZodObject({
      shape: () => shape,
      unknownKeys: "strict",
      catchall: ZodNever.create(),
      typeName: ZodFirstPartyTypeKind.ZodObject,
      ...processCreateParams(params)
    });
  };
  ZodObject.lazycreate = (shape, params) => {
    return new ZodObject({
      shape,
      unknownKeys: "strip",
      catchall: ZodNever.create(),
      typeName: ZodFirstPartyTypeKind.ZodObject,
      ...processCreateParams(params)
    });
  };
  var ZodUnion = class extends ZodType {
    _parse(input) {
      const { ctx } = this._processInputParams(input);
      const options = this._def.options;
      function handleResults(results) {
        for (const result of results) {
          if (result.result.status === "valid") {
            return result.result;
          }
        }
        for (const result of results) {
          if (result.result.status === "dirty") {
            ctx.common.issues.push(...result.ctx.common.issues);
            return result.result;
          }
        }
        const unionErrors = results.map((result) => new ZodError(result.ctx.common.issues));
        addIssueToContext(ctx, {
          code: ZodIssueCode.invalid_union,
          unionErrors
        });
        return INVALID;
      }
      if (ctx.common.async) {
        return Promise.all(options.map(async (option) => {
          const childCtx = {
            ...ctx,
            common: {
              ...ctx.common,
              issues: []
            },
            parent: null
          };
          return {
            result: await option._parseAsync({
              data: ctx.data,
              path: ctx.path,
              parent: childCtx
            }),
            ctx: childCtx
          };
        })).then(handleResults);
      } else {
        let dirty = void 0;
        const issues = [];
        for (const option of options) {
          const childCtx = {
            ...ctx,
            common: {
              ...ctx.common,
              issues: []
            },
            parent: null
          };
          const result = option._parseSync({
            data: ctx.data,
            path: ctx.path,
            parent: childCtx
          });
          if (result.status === "valid") {
            return result;
          } else if (result.status === "dirty" && !dirty) {
            dirty = { result, ctx: childCtx };
          }
          if (childCtx.common.issues.length) {
            issues.push(childCtx.common.issues);
          }
        }
        if (dirty) {
          ctx.common.issues.push(...dirty.ctx.common.issues);
          return dirty.result;
        }
        const unionErrors = issues.map((issues2) => new ZodError(issues2));
        addIssueToContext(ctx, {
          code: ZodIssueCode.invalid_union,
          unionErrors
        });
        return INVALID;
      }
    }
    get options() {
      return this._def.options;
    }
  };
  ZodUnion.create = (types, params) => {
    return new ZodUnion({
      options: types,
      typeName: ZodFirstPartyTypeKind.ZodUnion,
      ...processCreateParams(params)
    });
  };
  var getDiscriminator = (type) => {
    if (type instanceof ZodLazy) {
      return getDiscriminator(type.schema);
    } else if (type instanceof ZodEffects) {
      return getDiscriminator(type.innerType());
    } else if (type instanceof ZodLiteral) {
      return [type.value];
    } else if (type instanceof ZodEnum) {
      return type.options;
    } else if (type instanceof ZodNativeEnum) {
      return util.objectValues(type.enum);
    } else if (type instanceof ZodDefault) {
      return getDiscriminator(type._def.innerType);
    } else if (type instanceof ZodUndefined) {
      return [void 0];
    } else if (type instanceof ZodNull) {
      return [null];
    } else if (type instanceof ZodOptional) {
      return [void 0, ...getDiscriminator(type.unwrap())];
    } else if (type instanceof ZodNullable) {
      return [null, ...getDiscriminator(type.unwrap())];
    } else if (type instanceof ZodBranded) {
      return getDiscriminator(type.unwrap());
    } else if (type instanceof ZodReadonly) {
      return getDiscriminator(type.unwrap());
    } else if (type instanceof ZodCatch) {
      return getDiscriminator(type._def.innerType);
    } else {
      return [];
    }
  };
  var ZodDiscriminatedUnion = class _ZodDiscriminatedUnion extends ZodType {
    _parse(input) {
      const { ctx } = this._processInputParams(input);
      if (ctx.parsedType !== ZodParsedType.object) {
        addIssueToContext(ctx, {
          code: ZodIssueCode.invalid_type,
          expected: ZodParsedType.object,
          received: ctx.parsedType
        });
        return INVALID;
      }
      const discriminator = this.discriminator;
      const discriminatorValue = ctx.data[discriminator];
      const option = this.optionsMap.get(discriminatorValue);
      if (!option) {
        addIssueToContext(ctx, {
          code: ZodIssueCode.invalid_union_discriminator,
          options: Array.from(this.optionsMap.keys()),
          path: [discriminator]
        });
        return INVALID;
      }
      if (ctx.common.async) {
        return option._parseAsync({
          data: ctx.data,
          path: ctx.path,
          parent: ctx
        });
      } else {
        return option._parseSync({
          data: ctx.data,
          path: ctx.path,
          parent: ctx
        });
      }
    }
    get discriminator() {
      return this._def.discriminator;
    }
    get options() {
      return this._def.options;
    }
    get optionsMap() {
      return this._def.optionsMap;
    }
    /**
     * The constructor of the discriminated union schema. Its behaviour is very similar to that of the normal z.union() constructor.
     * However, it only allows a union of objects, all of which need to share a discriminator property. This property must
     * have a different value for each object in the union.
     * @param discriminator the name of the discriminator property
     * @param types an array of object schemas
     * @param params
     */
    static create(discriminator, options, params) {
      const optionsMap = /* @__PURE__ */ new Map();
      for (const type of options) {
        const discriminatorValues = getDiscriminator(type.shape[discriminator]);
        if (!discriminatorValues.length) {
          throw new Error(`A discriminator value for key \`${discriminator}\` could not be extracted from all schema options`);
        }
        for (const value of discriminatorValues) {
          if (optionsMap.has(value)) {
            throw new Error(`Discriminator property ${String(discriminator)} has duplicate value ${String(value)}`);
          }
          optionsMap.set(value, type);
        }
      }
      return new _ZodDiscriminatedUnion({
        typeName: ZodFirstPartyTypeKind.ZodDiscriminatedUnion,
        discriminator,
        options,
        optionsMap,
        ...processCreateParams(params)
      });
    }
  };
  function mergeValues(a, b) {
    const aType = getParsedType(a);
    const bType = getParsedType(b);
    if (a === b) {
      return { valid: true, data: a };
    } else if (aType === ZodParsedType.object && bType === ZodParsedType.object) {
      const bKeys = util.objectKeys(b);
      const sharedKeys = util.objectKeys(a).filter((key) => bKeys.indexOf(key) !== -1);
      const newObj = { ...a, ...b };
      for (const key of sharedKeys) {
        const sharedValue = mergeValues(a[key], b[key]);
        if (!sharedValue.valid) {
          return { valid: false };
        }
        newObj[key] = sharedValue.data;
      }
      return { valid: true, data: newObj };
    } else if (aType === ZodParsedType.array && bType === ZodParsedType.array) {
      if (a.length !== b.length) {
        return { valid: false };
      }
      const newArray = [];
      for (let index = 0; index < a.length; index++) {
        const itemA = a[index];
        const itemB = b[index];
        const sharedValue = mergeValues(itemA, itemB);
        if (!sharedValue.valid) {
          return { valid: false };
        }
        newArray.push(sharedValue.data);
      }
      return { valid: true, data: newArray };
    } else if (aType === ZodParsedType.date && bType === ZodParsedType.date && +a === +b) {
      return { valid: true, data: a };
    } else {
      return { valid: false };
    }
  }
  var ZodIntersection = class extends ZodType {
    _parse(input) {
      const { status, ctx } = this._processInputParams(input);
      const handleParsed = (parsedLeft, parsedRight) => {
        if (isAborted(parsedLeft) || isAborted(parsedRight)) {
          return INVALID;
        }
        const merged = mergeValues(parsedLeft.value, parsedRight.value);
        if (!merged.valid) {
          addIssueToContext(ctx, {
            code: ZodIssueCode.invalid_intersection_types
          });
          return INVALID;
        }
        if (isDirty(parsedLeft) || isDirty(parsedRight)) {
          status.dirty();
        }
        return { status: status.value, value: merged.data };
      };
      if (ctx.common.async) {
        return Promise.all([
          this._def.left._parseAsync({
            data: ctx.data,
            path: ctx.path,
            parent: ctx
          }),
          this._def.right._parseAsync({
            data: ctx.data,
            path: ctx.path,
            parent: ctx
          })
        ]).then(([left, right]) => handleParsed(left, right));
      } else {
        return handleParsed(this._def.left._parseSync({
          data: ctx.data,
          path: ctx.path,
          parent: ctx
        }), this._def.right._parseSync({
          data: ctx.data,
          path: ctx.path,
          parent: ctx
        }));
      }
    }
  };
  ZodIntersection.create = (left, right, params) => {
    return new ZodIntersection({
      left,
      right,
      typeName: ZodFirstPartyTypeKind.ZodIntersection,
      ...processCreateParams(params)
    });
  };
  var ZodTuple = class _ZodTuple extends ZodType {
    _parse(input) {
      const { status, ctx } = this._processInputParams(input);
      if (ctx.parsedType !== ZodParsedType.array) {
        addIssueToContext(ctx, {
          code: ZodIssueCode.invalid_type,
          expected: ZodParsedType.array,
          received: ctx.parsedType
        });
        return INVALID;
      }
      if (ctx.data.length < this._def.items.length) {
        addIssueToContext(ctx, {
          code: ZodIssueCode.too_small,
          minimum: this._def.items.length,
          inclusive: true,
          exact: false,
          type: "array"
        });
        return INVALID;
      }
      const rest = this._def.rest;
      if (!rest && ctx.data.length > this._def.items.length) {
        addIssueToContext(ctx, {
          code: ZodIssueCode.too_big,
          maximum: this._def.items.length,
          inclusive: true,
          exact: false,
          type: "array"
        });
        status.dirty();
      }
      const items = [...ctx.data].map((item, itemIndex) => {
        const schema = this._def.items[itemIndex] || this._def.rest;
        if (!schema)
          return null;
        return schema._parse(new ParseInputLazyPath(ctx, item, ctx.path, itemIndex));
      }).filter((x) => !!x);
      if (ctx.common.async) {
        return Promise.all(items).then((results) => {
          return ParseStatus.mergeArray(status, results);
        });
      } else {
        return ParseStatus.mergeArray(status, items);
      }
    }
    get items() {
      return this._def.items;
    }
    rest(rest) {
      return new _ZodTuple({
        ...this._def,
        rest
      });
    }
  };
  ZodTuple.create = (schemas, params) => {
    if (!Array.isArray(schemas)) {
      throw new Error("You must pass an array of schemas to z.tuple([ ... ])");
    }
    return new ZodTuple({
      items: schemas,
      typeName: ZodFirstPartyTypeKind.ZodTuple,
      rest: null,
      ...processCreateParams(params)
    });
  };
  var ZodRecord = class _ZodRecord extends ZodType {
    get keySchema() {
      return this._def.keyType;
    }
    get valueSchema() {
      return this._def.valueType;
    }
    _parse(input) {
      const { status, ctx } = this._processInputParams(input);
      if (ctx.parsedType !== ZodParsedType.object) {
        addIssueToContext(ctx, {
          code: ZodIssueCode.invalid_type,
          expected: ZodParsedType.object,
          received: ctx.parsedType
        });
        return INVALID;
      }
      const pairs = [];
      const keyType = this._def.keyType;
      const valueType = this._def.valueType;
      for (const key in ctx.data) {
        pairs.push({
          key: keyType._parse(new ParseInputLazyPath(ctx, key, ctx.path, key)),
          value: valueType._parse(new ParseInputLazyPath(ctx, ctx.data[key], ctx.path, key)),
          alwaysSet: key in ctx.data
        });
      }
      if (ctx.common.async) {
        return ParseStatus.mergeObjectAsync(status, pairs);
      } else {
        return ParseStatus.mergeObjectSync(status, pairs);
      }
    }
    get element() {
      return this._def.valueType;
    }
    static create(first, second, third) {
      if (second instanceof ZodType) {
        return new _ZodRecord({
          keyType: first,
          valueType: second,
          typeName: ZodFirstPartyTypeKind.ZodRecord,
          ...processCreateParams(third)
        });
      }
      return new _ZodRecord({
        keyType: ZodString.create(),
        valueType: first,
        typeName: ZodFirstPartyTypeKind.ZodRecord,
        ...processCreateParams(second)
      });
    }
  };
  var ZodMap = class extends ZodType {
    get keySchema() {
      return this._def.keyType;
    }
    get valueSchema() {
      return this._def.valueType;
    }
    _parse(input) {
      const { status, ctx } = this._processInputParams(input);
      if (ctx.parsedType !== ZodParsedType.map) {
        addIssueToContext(ctx, {
          code: ZodIssueCode.invalid_type,
          expected: ZodParsedType.map,
          received: ctx.parsedType
        });
        return INVALID;
      }
      const keyType = this._def.keyType;
      const valueType = this._def.valueType;
      const pairs = [...ctx.data.entries()].map(([key, value], index) => {
        return {
          key: keyType._parse(new ParseInputLazyPath(ctx, key, ctx.path, [index, "key"])),
          value: valueType._parse(new ParseInputLazyPath(ctx, value, ctx.path, [index, "value"]))
        };
      });
      if (ctx.common.async) {
        const finalMap = /* @__PURE__ */ new Map();
        return Promise.resolve().then(async () => {
          for (const pair of pairs) {
            const key = await pair.key;
            const value = await pair.value;
            if (key.status === "aborted" || value.status === "aborted") {
              return INVALID;
            }
            if (key.status === "dirty" || value.status === "dirty") {
              status.dirty();
            }
            finalMap.set(key.value, value.value);
          }
          return { status: status.value, value: finalMap };
        });
      } else {
        const finalMap = /* @__PURE__ */ new Map();
        for (const pair of pairs) {
          const key = pair.key;
          const value = pair.value;
          if (key.status === "aborted" || value.status === "aborted") {
            return INVALID;
          }
          if (key.status === "dirty" || value.status === "dirty") {
            status.dirty();
          }
          finalMap.set(key.value, value.value);
        }
        return { status: status.value, value: finalMap };
      }
    }
  };
  ZodMap.create = (keyType, valueType, params) => {
    return new ZodMap({
      valueType,
      keyType,
      typeName: ZodFirstPartyTypeKind.ZodMap,
      ...processCreateParams(params)
    });
  };
  var ZodSet = class _ZodSet extends ZodType {
    _parse(input) {
      const { status, ctx } = this._processInputParams(input);
      if (ctx.parsedType !== ZodParsedType.set) {
        addIssueToContext(ctx, {
          code: ZodIssueCode.invalid_type,
          expected: ZodParsedType.set,
          received: ctx.parsedType
        });
        return INVALID;
      }
      const def = this._def;
      if (def.minSize !== null) {
        if (ctx.data.size < def.minSize.value) {
          addIssueToContext(ctx, {
            code: ZodIssueCode.too_small,
            minimum: def.minSize.value,
            type: "set",
            inclusive: true,
            exact: false,
            message: def.minSize.message
          });
          status.dirty();
        }
      }
      if (def.maxSize !== null) {
        if (ctx.data.size > def.maxSize.value) {
          addIssueToContext(ctx, {
            code: ZodIssueCode.too_big,
            maximum: def.maxSize.value,
            type: "set",
            inclusive: true,
            exact: false,
            message: def.maxSize.message
          });
          status.dirty();
        }
      }
      const valueType = this._def.valueType;
      function finalizeSet(elements2) {
        const parsedSet = /* @__PURE__ */ new Set();
        for (const element of elements2) {
          if (element.status === "aborted")
            return INVALID;
          if (element.status === "dirty")
            status.dirty();
          parsedSet.add(element.value);
        }
        return { status: status.value, value: parsedSet };
      }
      const elements = [...ctx.data.values()].map((item, i) => valueType._parse(new ParseInputLazyPath(ctx, item, ctx.path, i)));
      if (ctx.common.async) {
        return Promise.all(elements).then((elements2) => finalizeSet(elements2));
      } else {
        return finalizeSet(elements);
      }
    }
    min(minSize, message) {
      return new _ZodSet({
        ...this._def,
        minSize: { value: minSize, message: errorUtil.toString(message) }
      });
    }
    max(maxSize, message) {
      return new _ZodSet({
        ...this._def,
        maxSize: { value: maxSize, message: errorUtil.toString(message) }
      });
    }
    size(size, message) {
      return this.min(size, message).max(size, message);
    }
    nonempty(message) {
      return this.min(1, message);
    }
  };
  ZodSet.create = (valueType, params) => {
    return new ZodSet({
      valueType,
      minSize: null,
      maxSize: null,
      typeName: ZodFirstPartyTypeKind.ZodSet,
      ...processCreateParams(params)
    });
  };
  var ZodFunction = class _ZodFunction extends ZodType {
    constructor() {
      super(...arguments);
      this.validate = this.implement;
    }
    _parse(input) {
      const { ctx } = this._processInputParams(input);
      if (ctx.parsedType !== ZodParsedType.function) {
        addIssueToContext(ctx, {
          code: ZodIssueCode.invalid_type,
          expected: ZodParsedType.function,
          received: ctx.parsedType
        });
        return INVALID;
      }
      function makeArgsIssue(args, error) {
        return makeIssue({
          data: args,
          path: ctx.path,
          errorMaps: [ctx.common.contextualErrorMap, ctx.schemaErrorMap, getErrorMap(), en_default].filter((x) => !!x),
          issueData: {
            code: ZodIssueCode.invalid_arguments,
            argumentsError: error
          }
        });
      }
      function makeReturnsIssue(returns, error) {
        return makeIssue({
          data: returns,
          path: ctx.path,
          errorMaps: [ctx.common.contextualErrorMap, ctx.schemaErrorMap, getErrorMap(), en_default].filter((x) => !!x),
          issueData: {
            code: ZodIssueCode.invalid_return_type,
            returnTypeError: error
          }
        });
      }
      const params = { errorMap: ctx.common.contextualErrorMap };
      const fn = ctx.data;
      if (this._def.returns instanceof ZodPromise) {
        const me = this;
        return OK(async function(...args) {
          const error = new ZodError([]);
          const parsedArgs = await me._def.args.parseAsync(args, params).catch((e) => {
            error.addIssue(makeArgsIssue(args, e));
            throw error;
          });
          const result = await Reflect.apply(fn, this, parsedArgs);
          const parsedReturns = await me._def.returns._def.type.parseAsync(result, params).catch((e) => {
            error.addIssue(makeReturnsIssue(result, e));
            throw error;
          });
          return parsedReturns;
        });
      } else {
        const me = this;
        return OK(function(...args) {
          const parsedArgs = me._def.args.safeParse(args, params);
          if (!parsedArgs.success) {
            throw new ZodError([makeArgsIssue(args, parsedArgs.error)]);
          }
          const result = Reflect.apply(fn, this, parsedArgs.data);
          const parsedReturns = me._def.returns.safeParse(result, params);
          if (!parsedReturns.success) {
            throw new ZodError([makeReturnsIssue(result, parsedReturns.error)]);
          }
          return parsedReturns.data;
        });
      }
    }
    parameters() {
      return this._def.args;
    }
    returnType() {
      return this._def.returns;
    }
    args(...items) {
      return new _ZodFunction({
        ...this._def,
        args: ZodTuple.create(items).rest(ZodUnknown.create())
      });
    }
    returns(returnType) {
      return new _ZodFunction({
        ...this._def,
        returns: returnType
      });
    }
    implement(func) {
      const validatedFunc = this.parse(func);
      return validatedFunc;
    }
    strictImplement(func) {
      const validatedFunc = this.parse(func);
      return validatedFunc;
    }
    static create(args, returns, params) {
      return new _ZodFunction({
        args: args ? args : ZodTuple.create([]).rest(ZodUnknown.create()),
        returns: returns || ZodUnknown.create(),
        typeName: ZodFirstPartyTypeKind.ZodFunction,
        ...processCreateParams(params)
      });
    }
  };
  var ZodLazy = class extends ZodType {
    get schema() {
      return this._def.getter();
    }
    _parse(input) {
      const { ctx } = this._processInputParams(input);
      const lazySchema = this._def.getter();
      return lazySchema._parse({ data: ctx.data, path: ctx.path, parent: ctx });
    }
  };
  ZodLazy.create = (getter, params) => {
    return new ZodLazy({
      getter,
      typeName: ZodFirstPartyTypeKind.ZodLazy,
      ...processCreateParams(params)
    });
  };
  var ZodLiteral = class extends ZodType {
    _parse(input) {
      if (input.data !== this._def.value) {
        const ctx = this._getOrReturnCtx(input);
        addIssueToContext(ctx, {
          received: ctx.data,
          code: ZodIssueCode.invalid_literal,
          expected: this._def.value
        });
        return INVALID;
      }
      return { status: "valid", value: input.data };
    }
    get value() {
      return this._def.value;
    }
  };
  ZodLiteral.create = (value, params) => {
    return new ZodLiteral({
      value,
      typeName: ZodFirstPartyTypeKind.ZodLiteral,
      ...processCreateParams(params)
    });
  };
  function createZodEnum(values, params) {
    return new ZodEnum({
      values,
      typeName: ZodFirstPartyTypeKind.ZodEnum,
      ...processCreateParams(params)
    });
  }
  var ZodEnum = class _ZodEnum extends ZodType {
    _parse(input) {
      if (typeof input.data !== "string") {
        const ctx = this._getOrReturnCtx(input);
        const expectedValues = this._def.values;
        addIssueToContext(ctx, {
          expected: util.joinValues(expectedValues),
          received: ctx.parsedType,
          code: ZodIssueCode.invalid_type
        });
        return INVALID;
      }
      if (!this._cache) {
        this._cache = new Set(this._def.values);
      }
      if (!this._cache.has(input.data)) {
        const ctx = this._getOrReturnCtx(input);
        const expectedValues = this._def.values;
        addIssueToContext(ctx, {
          received: ctx.data,
          code: ZodIssueCode.invalid_enum_value,
          options: expectedValues
        });
        return INVALID;
      }
      return OK(input.data);
    }
    get options() {
      return this._def.values;
    }
    get enum() {
      const enumValues = {};
      for (const val of this._def.values) {
        enumValues[val] = val;
      }
      return enumValues;
    }
    get Values() {
      const enumValues = {};
      for (const val of this._def.values) {
        enumValues[val] = val;
      }
      return enumValues;
    }
    get Enum() {
      const enumValues = {};
      for (const val of this._def.values) {
        enumValues[val] = val;
      }
      return enumValues;
    }
    extract(values, newDef = this._def) {
      return _ZodEnum.create(values, {
        ...this._def,
        ...newDef
      });
    }
    exclude(values, newDef = this._def) {
      return _ZodEnum.create(this.options.filter((opt) => !values.includes(opt)), {
        ...this._def,
        ...newDef
      });
    }
  };
  ZodEnum.create = createZodEnum;
  var ZodNativeEnum = class extends ZodType {
    _parse(input) {
      const nativeEnumValues = util.getValidEnumValues(this._def.values);
      const ctx = this._getOrReturnCtx(input);
      if (ctx.parsedType !== ZodParsedType.string && ctx.parsedType !== ZodParsedType.number) {
        const expectedValues = util.objectValues(nativeEnumValues);
        addIssueToContext(ctx, {
          expected: util.joinValues(expectedValues),
          received: ctx.parsedType,
          code: ZodIssueCode.invalid_type
        });
        return INVALID;
      }
      if (!this._cache) {
        this._cache = new Set(util.getValidEnumValues(this._def.values));
      }
      if (!this._cache.has(input.data)) {
        const expectedValues = util.objectValues(nativeEnumValues);
        addIssueToContext(ctx, {
          received: ctx.data,
          code: ZodIssueCode.invalid_enum_value,
          options: expectedValues
        });
        return INVALID;
      }
      return OK(input.data);
    }
    get enum() {
      return this._def.values;
    }
  };
  ZodNativeEnum.create = (values, params) => {
    return new ZodNativeEnum({
      values,
      typeName: ZodFirstPartyTypeKind.ZodNativeEnum,
      ...processCreateParams(params)
    });
  };
  var ZodPromise = class extends ZodType {
    unwrap() {
      return this._def.type;
    }
    _parse(input) {
      const { ctx } = this._processInputParams(input);
      if (ctx.parsedType !== ZodParsedType.promise && ctx.common.async === false) {
        addIssueToContext(ctx, {
          code: ZodIssueCode.invalid_type,
          expected: ZodParsedType.promise,
          received: ctx.parsedType
        });
        return INVALID;
      }
      const promisified = ctx.parsedType === ZodParsedType.promise ? ctx.data : Promise.resolve(ctx.data);
      return OK(promisified.then((data) => {
        return this._def.type.parseAsync(data, {
          path: ctx.path,
          errorMap: ctx.common.contextualErrorMap
        });
      }));
    }
  };
  ZodPromise.create = (schema, params) => {
    return new ZodPromise({
      type: schema,
      typeName: ZodFirstPartyTypeKind.ZodPromise,
      ...processCreateParams(params)
    });
  };
  var ZodEffects = class extends ZodType {
    innerType() {
      return this._def.schema;
    }
    sourceType() {
      return this._def.schema._def.typeName === ZodFirstPartyTypeKind.ZodEffects ? this._def.schema.sourceType() : this._def.schema;
    }
    _parse(input) {
      const { status, ctx } = this._processInputParams(input);
      const effect = this._def.effect || null;
      const checkCtx = {
        addIssue: (arg) => {
          addIssueToContext(ctx, arg);
          if (arg.fatal) {
            status.abort();
          } else {
            status.dirty();
          }
        },
        get path() {
          return ctx.path;
        }
      };
      checkCtx.addIssue = checkCtx.addIssue.bind(checkCtx);
      if (effect.type === "preprocess") {
        const processed = effect.transform(ctx.data, checkCtx);
        if (ctx.common.async) {
          return Promise.resolve(processed).then(async (processed2) => {
            if (status.value === "aborted")
              return INVALID;
            const result = await this._def.schema._parseAsync({
              data: processed2,
              path: ctx.path,
              parent: ctx
            });
            if (result.status === "aborted")
              return INVALID;
            if (result.status === "dirty")
              return DIRTY(result.value);
            if (status.value === "dirty")
              return DIRTY(result.value);
            return result;
          });
        } else {
          if (status.value === "aborted")
            return INVALID;
          const result = this._def.schema._parseSync({
            data: processed,
            path: ctx.path,
            parent: ctx
          });
          if (result.status === "aborted")
            return INVALID;
          if (result.status === "dirty")
            return DIRTY(result.value);
          if (status.value === "dirty")
            return DIRTY(result.value);
          return result;
        }
      }
      if (effect.type === "refinement") {
        const executeRefinement = (acc) => {
          const result = effect.refinement(acc, checkCtx);
          if (ctx.common.async) {
            return Promise.resolve(result);
          }
          if (result instanceof Promise) {
            throw new Error("Async refinement encountered during synchronous parse operation. Use .parseAsync instead.");
          }
          return acc;
        };
        if (ctx.common.async === false) {
          const inner = this._def.schema._parseSync({
            data: ctx.data,
            path: ctx.path,
            parent: ctx
          });
          if (inner.status === "aborted")
            return INVALID;
          if (inner.status === "dirty")
            status.dirty();
          executeRefinement(inner.value);
          return { status: status.value, value: inner.value };
        } else {
          return this._def.schema._parseAsync({ data: ctx.data, path: ctx.path, parent: ctx }).then((inner) => {
            if (inner.status === "aborted")
              return INVALID;
            if (inner.status === "dirty")
              status.dirty();
            return executeRefinement(inner.value).then(() => {
              return { status: status.value, value: inner.value };
            });
          });
        }
      }
      if (effect.type === "transform") {
        if (ctx.common.async === false) {
          const base = this._def.schema._parseSync({
            data: ctx.data,
            path: ctx.path,
            parent: ctx
          });
          if (!isValid(base))
            return INVALID;
          const result = effect.transform(base.value, checkCtx);
          if (result instanceof Promise) {
            throw new Error(`Asynchronous transform encountered during synchronous parse operation. Use .parseAsync instead.`);
          }
          return { status: status.value, value: result };
        } else {
          return this._def.schema._parseAsync({ data: ctx.data, path: ctx.path, parent: ctx }).then((base) => {
            if (!isValid(base))
              return INVALID;
            return Promise.resolve(effect.transform(base.value, checkCtx)).then((result) => ({
              status: status.value,
              value: result
            }));
          });
        }
      }
      util.assertNever(effect);
    }
  };
  ZodEffects.create = (schema, effect, params) => {
    return new ZodEffects({
      schema,
      typeName: ZodFirstPartyTypeKind.ZodEffects,
      effect,
      ...processCreateParams(params)
    });
  };
  ZodEffects.createWithPreprocess = (preprocess, schema, params) => {
    return new ZodEffects({
      schema,
      effect: { type: "preprocess", transform: preprocess },
      typeName: ZodFirstPartyTypeKind.ZodEffects,
      ...processCreateParams(params)
    });
  };
  var ZodOptional = class extends ZodType {
    _parse(input) {
      const parsedType = this._getType(input);
      if (parsedType === ZodParsedType.undefined) {
        return OK(void 0);
      }
      return this._def.innerType._parse(input);
    }
    unwrap() {
      return this._def.innerType;
    }
  };
  ZodOptional.create = (type, params) => {
    return new ZodOptional({
      innerType: type,
      typeName: ZodFirstPartyTypeKind.ZodOptional,
      ...processCreateParams(params)
    });
  };
  var ZodNullable = class extends ZodType {
    _parse(input) {
      const parsedType = this._getType(input);
      if (parsedType === ZodParsedType.null) {
        return OK(null);
      }
      return this._def.innerType._parse(input);
    }
    unwrap() {
      return this._def.innerType;
    }
  };
  ZodNullable.create = (type, params) => {
    return new ZodNullable({
      innerType: type,
      typeName: ZodFirstPartyTypeKind.ZodNullable,
      ...processCreateParams(params)
    });
  };
  var ZodDefault = class extends ZodType {
    _parse(input) {
      const { ctx } = this._processInputParams(input);
      let data = ctx.data;
      if (ctx.parsedType === ZodParsedType.undefined) {
        data = this._def.defaultValue();
      }
      return this._def.innerType._parse({
        data,
        path: ctx.path,
        parent: ctx
      });
    }
    removeDefault() {
      return this._def.innerType;
    }
  };
  ZodDefault.create = (type, params) => {
    return new ZodDefault({
      innerType: type,
      typeName: ZodFirstPartyTypeKind.ZodDefault,
      defaultValue: typeof params.default === "function" ? params.default : () => params.default,
      ...processCreateParams(params)
    });
  };
  var ZodCatch = class extends ZodType {
    _parse(input) {
      const { ctx } = this._processInputParams(input);
      const newCtx = {
        ...ctx,
        common: {
          ...ctx.common,
          issues: []
        }
      };
      const result = this._def.innerType._parse({
        data: newCtx.data,
        path: newCtx.path,
        parent: {
          ...newCtx
        }
      });
      if (isAsync(result)) {
        return result.then((result2) => {
          return {
            status: "valid",
            value: result2.status === "valid" ? result2.value : this._def.catchValue({
              get error() {
                return new ZodError(newCtx.common.issues);
              },
              input: newCtx.data
            })
          };
        });
      } else {
        return {
          status: "valid",
          value: result.status === "valid" ? result.value : this._def.catchValue({
            get error() {
              return new ZodError(newCtx.common.issues);
            },
            input: newCtx.data
          })
        };
      }
    }
    removeCatch() {
      return this._def.innerType;
    }
  };
  ZodCatch.create = (type, params) => {
    return new ZodCatch({
      innerType: type,
      typeName: ZodFirstPartyTypeKind.ZodCatch,
      catchValue: typeof params.catch === "function" ? params.catch : () => params.catch,
      ...processCreateParams(params)
    });
  };
  var ZodNaN = class extends ZodType {
    _parse(input) {
      const parsedType = this._getType(input);
      if (parsedType !== ZodParsedType.nan) {
        const ctx = this._getOrReturnCtx(input);
        addIssueToContext(ctx, {
          code: ZodIssueCode.invalid_type,
          expected: ZodParsedType.nan,
          received: ctx.parsedType
        });
        return INVALID;
      }
      return { status: "valid", value: input.data };
    }
  };
  ZodNaN.create = (params) => {
    return new ZodNaN({
      typeName: ZodFirstPartyTypeKind.ZodNaN,
      ...processCreateParams(params)
    });
  };
  var BRAND = Symbol("zod_brand");
  var ZodBranded = class extends ZodType {
    _parse(input) {
      const { ctx } = this._processInputParams(input);
      const data = ctx.data;
      return this._def.type._parse({
        data,
        path: ctx.path,
        parent: ctx
      });
    }
    unwrap() {
      return this._def.type;
    }
  };
  var ZodPipeline = class _ZodPipeline extends ZodType {
    _parse(input) {
      const { status, ctx } = this._processInputParams(input);
      if (ctx.common.async) {
        const handleAsync = async () => {
          const inResult = await this._def.in._parseAsync({
            data: ctx.data,
            path: ctx.path,
            parent: ctx
          });
          if (inResult.status === "aborted")
            return INVALID;
          if (inResult.status === "dirty") {
            status.dirty();
            return DIRTY(inResult.value);
          } else {
            return this._def.out._parseAsync({
              data: inResult.value,
              path: ctx.path,
              parent: ctx
            });
          }
        };
        return handleAsync();
      } else {
        const inResult = this._def.in._parseSync({
          data: ctx.data,
          path: ctx.path,
          parent: ctx
        });
        if (inResult.status === "aborted")
          return INVALID;
        if (inResult.status === "dirty") {
          status.dirty();
          return {
            status: "dirty",
            value: inResult.value
          };
        } else {
          return this._def.out._parseSync({
            data: inResult.value,
            path: ctx.path,
            parent: ctx
          });
        }
      }
    }
    static create(a, b) {
      return new _ZodPipeline({
        in: a,
        out: b,
        typeName: ZodFirstPartyTypeKind.ZodPipeline
      });
    }
  };
  var ZodReadonly = class extends ZodType {
    _parse(input) {
      const result = this._def.innerType._parse(input);
      const freeze = (data) => {
        if (isValid(data)) {
          data.value = Object.freeze(data.value);
        }
        return data;
      };
      return isAsync(result) ? result.then((data) => freeze(data)) : freeze(result);
    }
    unwrap() {
      return this._def.innerType;
    }
  };
  ZodReadonly.create = (type, params) => {
    return new ZodReadonly({
      innerType: type,
      typeName: ZodFirstPartyTypeKind.ZodReadonly,
      ...processCreateParams(params)
    });
  };
  function cleanParams(params, data) {
    const p = typeof params === "function" ? params(data) : typeof params === "string" ? { message: params } : params;
    const p2 = typeof p === "string" ? { message: p } : p;
    return p2;
  }
  function custom(check, _params = {}, fatal) {
    if (check)
      return ZodAny.create().superRefine((data, ctx) => {
        const r = check(data);
        if (r instanceof Promise) {
          return r.then((r2) => {
            if (!r2) {
              const params = cleanParams(_params, data);
              const _fatal = params.fatal ?? fatal ?? true;
              ctx.addIssue({ code: "custom", ...params, fatal: _fatal });
            }
          });
        }
        if (!r) {
          const params = cleanParams(_params, data);
          const _fatal = params.fatal ?? fatal ?? true;
          ctx.addIssue({ code: "custom", ...params, fatal: _fatal });
        }
        return;
      });
    return ZodAny.create();
  }
  var late = {
    object: ZodObject.lazycreate
  };
  var ZodFirstPartyTypeKind;
  (function(ZodFirstPartyTypeKind2) {
    ZodFirstPartyTypeKind2["ZodString"] = "ZodString";
    ZodFirstPartyTypeKind2["ZodNumber"] = "ZodNumber";
    ZodFirstPartyTypeKind2["ZodNaN"] = "ZodNaN";
    ZodFirstPartyTypeKind2["ZodBigInt"] = "ZodBigInt";
    ZodFirstPartyTypeKind2["ZodBoolean"] = "ZodBoolean";
    ZodFirstPartyTypeKind2["ZodDate"] = "ZodDate";
    ZodFirstPartyTypeKind2["ZodSymbol"] = "ZodSymbol";
    ZodFirstPartyTypeKind2["ZodUndefined"] = "ZodUndefined";
    ZodFirstPartyTypeKind2["ZodNull"] = "ZodNull";
    ZodFirstPartyTypeKind2["ZodAny"] = "ZodAny";
    ZodFirstPartyTypeKind2["ZodUnknown"] = "ZodUnknown";
    ZodFirstPartyTypeKind2["ZodNever"] = "ZodNever";
    ZodFirstPartyTypeKind2["ZodVoid"] = "ZodVoid";
    ZodFirstPartyTypeKind2["ZodArray"] = "ZodArray";
    ZodFirstPartyTypeKind2["ZodObject"] = "ZodObject";
    ZodFirstPartyTypeKind2["ZodUnion"] = "ZodUnion";
    ZodFirstPartyTypeKind2["ZodDiscriminatedUnion"] = "ZodDiscriminatedUnion";
    ZodFirstPartyTypeKind2["ZodIntersection"] = "ZodIntersection";
    ZodFirstPartyTypeKind2["ZodTuple"] = "ZodTuple";
    ZodFirstPartyTypeKind2["ZodRecord"] = "ZodRecord";
    ZodFirstPartyTypeKind2["ZodMap"] = "ZodMap";
    ZodFirstPartyTypeKind2["ZodSet"] = "ZodSet";
    ZodFirstPartyTypeKind2["ZodFunction"] = "ZodFunction";
    ZodFirstPartyTypeKind2["ZodLazy"] = "ZodLazy";
    ZodFirstPartyTypeKind2["ZodLiteral"] = "ZodLiteral";
    ZodFirstPartyTypeKind2["ZodEnum"] = "ZodEnum";
    ZodFirstPartyTypeKind2["ZodEffects"] = "ZodEffects";
    ZodFirstPartyTypeKind2["ZodNativeEnum"] = "ZodNativeEnum";
    ZodFirstPartyTypeKind2["ZodOptional"] = "ZodOptional";
    ZodFirstPartyTypeKind2["ZodNullable"] = "ZodNullable";
    ZodFirstPartyTypeKind2["ZodDefault"] = "ZodDefault";
    ZodFirstPartyTypeKind2["ZodCatch"] = "ZodCatch";
    ZodFirstPartyTypeKind2["ZodPromise"] = "ZodPromise";
    ZodFirstPartyTypeKind2["ZodBranded"] = "ZodBranded";
    ZodFirstPartyTypeKind2["ZodPipeline"] = "ZodPipeline";
    ZodFirstPartyTypeKind2["ZodReadonly"] = "ZodReadonly";
  })(ZodFirstPartyTypeKind || (ZodFirstPartyTypeKind = {}));
  var instanceOfType = (cls, params = {
    message: `Input not instance of ${cls.name}`
  }) => custom((data) => data instanceof cls, params);
  var stringType = ZodString.create;
  var numberType = ZodNumber.create;
  var nanType = ZodNaN.create;
  var bigIntType = ZodBigInt.create;
  var booleanType = ZodBoolean.create;
  var dateType = ZodDate.create;
  var symbolType = ZodSymbol.create;
  var undefinedType = ZodUndefined.create;
  var nullType = ZodNull.create;
  var anyType = ZodAny.create;
  var unknownType = ZodUnknown.create;
  var neverType = ZodNever.create;
  var voidType = ZodVoid.create;
  var arrayType = ZodArray.create;
  var objectType = ZodObject.create;
  var strictObjectType = ZodObject.strictCreate;
  var unionType = ZodUnion.create;
  var discriminatedUnionType = ZodDiscriminatedUnion.create;
  var intersectionType = ZodIntersection.create;
  var tupleType = ZodTuple.create;
  var recordType = ZodRecord.create;
  var mapType = ZodMap.create;
  var setType = ZodSet.create;
  var functionType = ZodFunction.create;
  var lazyType = ZodLazy.create;
  var literalType = ZodLiteral.create;
  var enumType = ZodEnum.create;
  var nativeEnumType = ZodNativeEnum.create;
  var promiseType = ZodPromise.create;
  var effectsType = ZodEffects.create;
  var optionalType = ZodOptional.create;
  var nullableType = ZodNullable.create;
  var preprocessType = ZodEffects.createWithPreprocess;
  var pipelineType = ZodPipeline.create;
  var ostring = () => stringType().optional();
  var onumber = () => numberType().optional();
  var oboolean = () => booleanType().optional();
  var coerce = {
    string: (arg) => ZodString.create({ ...arg, coerce: true }),
    number: (arg) => ZodNumber.create({ ...arg, coerce: true }),
    boolean: (arg) => ZodBoolean.create({
      ...arg,
      coerce: true
    }),
    bigint: (arg) => ZodBigInt.create({ ...arg, coerce: true }),
    date: (arg) => ZodDate.create({ ...arg, coerce: true })
  };
  var NEVER = INVALID;

  // packages/core/src/types.ts
  var ToolActionSchema = external_exports.object({
    name: external_exports.string().describe("The name of the diagnostic tool to execute."),
    arguments: external_exports.record(external_exports.any()).describe("The key-value arguments for the chosen tool.")
  });
  var DebugReflectionSchema = external_exports.object({
    evaluation_previous_goal: external_exports.string().describe(
      "Evaluation of the last diagnostic step result. State whether the previous hypothesis was confirmed, refuted, or yielded unexpected clues."
    ),
    working_hypothesis: external_exports.string().describe(
      'Current working causal theory of the root cause (e.g. "Network 401 error caused token expiration, cascading into undefined state in UserProfile").'
    ),
    memory: external_exports.string().describe(
      "Cumulative persistent discoveries and confirmed facts retained across investigation steps."
    ),
    next_goal: external_exports.string().describe(
      "The immediate sub-goal for this step to verify or advance the hypothesis."
    ),
    action: ToolActionSchema.describe("The single diagnostic tool action to dispatch.")
  });

  // packages/core/src/DrDebugCore.ts
  var DrDebugCore = class {
    controller;
    llmClient;
    tools = /* @__PURE__ */ new Map();
    constructor(controller, llmClient, customTools) {
      this.controller = controller;
      this.llmClient = llmClient;
      const toolsToRegister = customTools || createDefaultTools();
      toolsToRegister.forEach((tool) => {
        this.tools.set(tool.name, tool);
      });
    }
    registerTool(tool) {
      this.tools.set(tool.name, tool);
    }
    getRegisteredTools() {
      return Array.from(this.tools.values());
    }
    normalizeToolName(name) {
      const cleaned = (name || "").trim().toLowerCase();
      if (this.tools.has(cleaned)) return cleaned;
      const aliases = {
        inspect_network_request: "inspect_request",
        inspect_network: "inspect_request",
        inspect_errors: "inspect_error",
        inspect_exception: "inspect_error",
        inspect_dom: "inspect_element",
        eval_js: "execute_javascript",
        eval_javascript: "execute_javascript",
        run_javascript: "execute_javascript",
        get_storage: "check_storage",
        inspect_storage: "check_storage",
        inspect_docker: "inspect_docker_logs",
        docker_logs: "inspect_docker_logs",
        check_docker_logs: "inspect_docker_logs",
        docker: "inspect_docker_logs",
        get_docker_logs: "inspect_docker_logs",
        causal_graph: "graphify_errors",
        error_graph: "graphify_errors",
        build_graph: "graphify_errors",
        graph_errors: "graphify_errors",
        generate_graph: "graphify_errors",
        finish: "done",
        complete: "done",
        conclude: "done"
      };
      return aliases[cleaned] || cleaned;
    }
    async investigate(goal, options = {}) {
      var _a, _b, _c, _d, _e, _f, _g, _h, _i, _j;
      const startTime = Date.now();
      const maxSteps = options.maxSteps ?? 8;
      const steps = [];
      const memoryStore = {};
      let cumulativeMemory = "No findings yet.";
      const toolContext = {
        controller: this.controller,
        memory: memoryStore,
        signal: options.signal
      };
      const snapshot = this.controller.getSnapshot();
      const ponytailBrief = generatePonytailDebugPrompt(snapshot);
      const initialDebugState = ponytailBrief || this.controller.serialize();
      const messages = [
        {
          role: "system",
          content: getSystemPrompt()
        },
        {
          role: "user",
          content: `Investigation Goal: "${goal}"

Current Browser State:
${initialDebugState}

Please analyze the telemetry, formulate your working hypothesis, and choose the first diagnostic action.`
        }
      ];
      const toolDefs = Array.from(this.tools.values()).map((tool) => ({
        type: "function",
        function: {
          name: tool.name,
          description: tool.description,
          parameters: tool.parameters
        }
      }));
      for (let stepNumber = 1; stepNumber <= maxSteps; stepNumber++) {
        if ((_a = options.signal) == null ? void 0 : _a.aborted) {
          return {
            goal,
            status: "aborted",
            diagnosis: "Investigation was aborted by user signal.",
            rootCause: "Aborted",
            confidence: 0,
            steps,
            durationMs: Date.now() - startTime,
            finalMemory: cumulativeMemory
          };
        }
        (_b = options.onStepStart) == null ? void 0 : _b.call(options, stepNumber);
        const response = await this.llmClient.chat(messages, toolDefs, options.signal);
        const rawContent = response.content || "";
        let reflection = null;
        try {
          let cleanContent = rawContent.trim();
          if (cleanContent.startsWith("```json")) {
            cleanContent = cleanContent.replace(/^```json\s*/, "").replace(/\s*```$/, "");
          } else if (cleanContent.startsWith("```")) {
            cleanContent = cleanContent.replace(/^```\s*/, "").replace(/\s*```$/, "");
          }
          const jsonMatch = cleanContent.match(/\{[\s\S]*\}/);
          if (jsonMatch) {
            const parsed = JSON.parse(jsonMatch[0]);
            const validated = DebugReflectionSchema.safeParse(parsed);
            if (validated.success) {
              reflection = validated.data;
            }
          }
        } catch {
        }
        if (!reflection && response.toolCalls && response.toolCalls.length > 0) {
          const firstCall = response.toolCalls[0];
          let toolArgs = {};
          try {
            toolArgs = JSON.parse(firstCall.function.arguments || "{}");
          } catch {
          }
          if (toolArgs && typeof toolArgs === "object" && toolArgs.action && toolArgs.action.name) {
            reflection = {
              evaluation_previous_goal: toolArgs.evaluation_previous_goal || "Direct tool dispatch from function call.",
              working_hypothesis: toolArgs.working_hypothesis || "Evaluating diagnostic action.",
              memory: toolArgs.memory || cumulativeMemory,
              next_goal: toolArgs.next_goal || `Execute ${toolArgs.action.name}`,
              action: {
                name: toolArgs.action.name,
                arguments: toolArgs.action.arguments || toolArgs.action.parameters || {}
              }
            };
          } else {
            reflection = {
              evaluation_previous_goal: "Direct tool dispatch from model function calling.",
              working_hypothesis: "Evaluating selected diagnostic tool.",
              memory: cumulativeMemory,
              next_goal: `Execute ${firstCall.function.name}`,
              action: {
                name: firstCall.function.name,
                arguments: toolArgs
              }
            };
          }
        }
        if (!reflection) {
          if (rawContent && rawContent.trim().length > 30) {
            const cleanText = rawContent.trim();
            let diffMatch = cleanText.match(/```(?:diff|javascript|typescript|json|tsx|jsx)?\s*([\s\S]*?)```/);
            const codeFix = diffMatch ? diffMatch[1].trim() : void 0;
            const firstLine = cleanText.split("\n").filter((l) => l.trim().length > 0)[0] || "Root cause identified.";
            const diagnosis = firstLine.replace(/^#+\s*/, "").replace(/^\*\*Diagnosis:\*\*\s*/i, "").slice(0, 200);
            const finalResult = {
              goal,
              status: "resolved",
              diagnosis,
              rootCause: cleanText,
              fix: codeFix,
              confidence: 0.92,
              filesToModify: [],
              steps,
              durationMs: Date.now() - startTime,
              finalMemory: cumulativeMemory
            };
            (_c = options.onDone) == null ? void 0 : _c.call(options, finalResult);
            return finalResult;
          }
          const executedTools = new Set(steps.map((s) => `${s.toolCall.name}:${JSON.stringify(s.toolCall.arguments)}`));
          const failedNet2 = this.controller.getNetworkRecords().filter((r) => r.isFailed || r.status && r.status >= 400);
          const consoleErrors2 = this.controller.getConsoleEntries().filter((e) => e.level === "error");
          let fallbackAction = {
            name: "inspect_request",
            arguments: { requestIndex: 0 }
          };
          let fallbackHypothesis = "Investigating runtime anomalies.";
          if (failedNet2.length > 0 && !executedTools.has('inspect_request:{"requestIndex":0}')) {
            fallbackAction = { name: "inspect_request", arguments: { requestIndex: 0 } };
            fallbackHypothesis = `Inspecting failed network transaction to ${failedNet2[0].url} (Status: ${failedNet2[0].status || "ERR"})`;
          } else if (consoleErrors2.length > 0 && !executedTools.has('inspect_error:{"errorIndex":0}')) {
            fallbackAction = { name: "inspect_error", arguments: { errorIndex: 0 } };
            fallbackHypothesis = `Inspecting runtime exception: ${consoleErrors2[0].message.slice(0, 100)}`;
          } else if (!executedTools.has("graphify_errors:{}")) {
            fallbackAction = { name: "graphify_errors", arguments: {} };
            fallbackHypothesis = "Mapping cross-layer causal error topology graph.";
          } else {
            const primaryNet = failedNet2[0];
            const primaryErr = consoleErrors2[0];
            let synthesizedDiagnosis = "Application anomaly diagnosed.";
            let synthesizedRootCause = "Root cause identified across network & runtime logs.";
            let suggestedFix = "";
            if (primaryNet) {
              synthesizedDiagnosis = `Failed network request to ${primaryNet.url} [HTTP ${primaryNet.status || "ERR"}]`;
              synthesizedRootCause = `Endpoint ${primaryNet.url} failed during execution (${primaryNet.error || primaryNet.statusText || "Server Error"}). Check if backend server at ${primaryNet.url} is running, responding on port, or experiencing a CORS block.`;
              suggestedFix = `// Verify backend server is listening and CORS headers are configured:
// Access-Control-Allow-Origin: *
// Access-Control-Allow-Methods: GET, POST, PUT, DELETE, OPTIONS`;
            } else if (primaryErr) {
              synthesizedDiagnosis = `Uncaught runtime exception: ${primaryErr.message}`;
              synthesizedRootCause = primaryErr.stack || primaryErr.message;
            }
            const analysis = new LocalDiagnosticEngine().analyze(this.controller.getSnapshot());
            const concludedResult = {
              goal,
              status: "resolved",
              diagnosis: synthesizedDiagnosis,
              rootCause: synthesizedRootCause,
              fix: suggestedFix,
              confidence: 0.9,
              filesToModify: analysis.filesToModify,
              debugContext: [
                primaryNet ? `Network: ${primaryNet.method} ${primaryNet.url} [HTTP ${primaryNet.status || "ERR"}]` : "",
                primaryErr ? `Console: ${primaryErr.message.slice(0, 100)}` : ""
              ].filter(Boolean),
              debugRoute: analysis.causalChain.length > 0 ? analysis.causalChain : void 0,
              steps,
              durationMs: Date.now() - startTime,
              finalMemory: cumulativeMemory
            };
            (_d = options.onDone) == null ? void 0 : _d.call(options, concludedResult);
            return concludedResult;
          }
          reflection = {
            evaluation_previous_goal: "Autonomous triage advancing investigation.",
            working_hypothesis: fallbackHypothesis,
            memory: cumulativeMemory,
            next_goal: `Execute ${fallbackAction.name}`,
            action: fallbackAction
          };
        }
        cumulativeMemory = reflection.memory || cumulativeMemory;
        (_e = options.onReflection) == null ? void 0 : _e.call(options, reflection);
        const actionName = this.normalizeToolName(reflection.action.name);
        const actionArgs = reflection.action.arguments || {};
        const targetTool = this.tools.get(actionName);
        (_f = options.onToolExecute) == null ? void 0 : _f.call(options, actionName, actionArgs);
        let toolResult = "";
        if (!targetTool) {
          toolResult = `Error: Tool "${actionName}" does not exist in registry. Available tools: ${Array.from(this.tools.keys()).join(", ")}`;
        } else {
          try {
            toolResult = await targetTool.execute(actionArgs, toolContext);
          } catch (err) {
            toolResult = `Tool execution error: ${err.message}`;
          }
        }
        (_g = options.onToolResult) == null ? void 0 : _g.call(options, actionName, toolResult);
        const agentStep = {
          stepNumber,
          reflection,
          toolCall: {
            name: actionName,
            arguments: actionArgs
          },
          toolResult,
          timestamp: Date.now()
        };
        steps.push(agentStep);
        if (actionName === "done") {
          const finalData = memoryStore["finalResult"] || actionArgs;
          const analysis = new LocalDiagnosticEngine().analyze(this.controller.getSnapshot());
          const result = {
            goal,
            status: "resolved",
            diagnosis: finalData.diagnosis || "Root cause identified.",
            rootCause: finalData.rootCause || "Diagnostic conclusion reached.",
            fix: finalData.fix,
            confidence: finalData.confidence ?? 0.9,
            filesToModify: finalData.filesToModify || analysis.filesToModify,
            debugContext: finalData.debugContext || [
              finalData.diagnosis || "",
              finalData.rootCause ? `Root Cause: ${finalData.rootCause.slice(0, 100)}` : ""
            ].filter(Boolean),
            debugRoute: finalData.debugRoute || (analysis.causalChain.length > 0 ? analysis.causalChain : void 0),
            steps,
            durationMs: Date.now() - startTime,
            finalMemory: cumulativeMemory
          };
          (_h = options.onDone) == null ? void 0 : _h.call(options, result);
          return result;
        }
        if (response.toolCalls && response.toolCalls.length > 0) {
          const call = response.toolCalls[0];
          messages.push({
            role: "assistant",
            content: response.content || "",
            tool_calls: response.toolCalls
          });
          messages.push({
            role: "tool",
            name: actionName,
            tool_call_id: call.id,
            content: toolResult
          });
        } else {
          messages.push({
            role: "assistant",
            content: JSON.stringify(reflection, null, 2)
          });
          messages.push({
            role: "user",
            content: `Tool Result for [${actionName}]:
${toolResult}

Evaluate this evidence and either call the next diagnostic tool or call the 'done' tool with your final diagnosis and fix.`
          });
        }
      }
      const failedNet = this.controller.getNetworkRecords().filter((r) => r.isFailed || r.status && r.status >= 400);
      const consoleErrors = this.controller.getConsoleEntries().filter((e) => e.level === "error");
      let fallbackDiagnosis = "Diagnostic investigation concluded with telemetry analysis.";
      let fallbackRootCause = ((_i = steps[steps.length - 1]) == null ? void 0 : _i.reflection.working_hypothesis) || "Evidence analyzed.";
      if (failedNet.length > 0) {
        fallbackDiagnosis = `Failed network request to ${failedNet[0].url} (Status: ${failedNet[0].status || "ERR_FAILED"})`;
        fallbackRootCause = `The web application attempted to call ${failedNet[0].method} ${failedNet[0].url} which failed (${failedNet[0].error || failedNet[0].statusText || "Connection Refused / 5xx"}). Verify that backend service on ${failedNet[0].url} is reachable.`;
      } else if (consoleErrors.length > 0) {
        fallbackDiagnosis = `Runtime exception: ${consoleErrors[0].message}`;
        fallbackRootCause = consoleErrors[0].stack || consoleErrors[0].message;
      }
      const synthesizedResult = {
        goal,
        status: "resolved",
        diagnosis: fallbackDiagnosis,
        rootCause: fallbackRootCause,
        confidence: 0.88,
        steps,
        durationMs: Date.now() - startTime,
        finalMemory: cumulativeMemory
      };
      (_j = options.onDone) == null ? void 0 : _j.call(options, synthesizedResult);
      return synthesizedResult;
    }
  };

  // packages/llms/src/LiteRTClient.ts
  var LiteRTClient = class {
    modelPath;
    modelName;
    device;
    temperature;
    maxTokens;
    engine;
    isInitialized = false;
    constructor(config = {}) {
      this.modelPath = config.modelPath || "models/gemma-2b-it.litertlm";
      this.modelName = config.modelName || "gemma-2b-it";
      this.device = config.device || "webgpu";
      this.temperature = config.temperature ?? 0.1;
      this.maxTokens = config.maxTokens ?? 2048;
      this.engine = config.engine;
    }
    async init() {
      var _a;
      if (this.isInitialized) return;
      if ((_a = this.engine) == null ? void 0 : _a.init) {
        await this.engine.init();
      }
      this.isInitialized = true;
    }
    async chat(messages, tools, signal) {
      var _a;
      await this.init();
      if (signal == null ? void 0 : signal.aborted) {
        throw new DOMException("Operation aborted", "AbortError");
      }
      const prompt = this.formatPrompt(messages, tools);
      let rawText = "";
      if ((_a = this.engine) == null ? void 0 : _a.generate) {
        rawText = await this.engine.generate(prompt, {
          maxTokens: this.maxTokens,
          temperature: this.temperature,
          signal
        });
      } else {
        rawText = this.fallbackInference(messages, tools);
      }
      return this.parseResponse(rawText);
    }
    formatPrompt(messages, tools) {
      let prompt = "";
      let toolInstructions = "";
      if (tools && tools.length > 0) {
        toolInstructions = `
You have access to the following diagnostic tools:
`;
        for (const t of tools) {
          toolInstructions += `
- ${t.function.name}: ${t.function.description}
  Schema: ${JSON.stringify(t.function.parameters)}
`;
        }
        toolInstructions += `
To call a tool, respond with a JSON object wrapped in <tool_call> tags:
<tool_call>{"name": "tool_name", "arguments": { ... }}</tool_call>
`;
      }
      for (const msg of messages) {
        if (msg.role === "system") {
          prompt += `<start_of_turn>system
${msg.content}${toolInstructions}<end_of_turn>
`;
        } else if (msg.role === "user") {
          prompt += `<start_of_turn>user
${msg.content}<end_of_turn>
`;
        } else if (msg.role === "assistant") {
          if (msg.tool_calls && msg.tool_calls.length > 0) {
            const toolCallStr = msg.tool_calls.map((tc) => `<tool_call>{"name":"${tc.function.name}","arguments":${tc.function.arguments}}</tool_call>`).join("\n");
            prompt += `<start_of_turn>model
${msg.content ? `${msg.content}
` : ""}${toolCallStr}<end_of_turn>
`;
          } else {
            prompt += `<start_of_turn>model
${msg.content}<end_of_turn>
`;
          }
        } else if (msg.role === "tool") {
          prompt += `<start_of_turn>tool
[Result for ${msg.name || "tool"}]: ${msg.content}<end_of_turn>
`;
        }
      }
      prompt += `<start_of_turn>model
`;
      return prompt;
    }
    parseResponse(text) {
      const trimmed = text.trim();
      const toolCallRegex = /<tool_call>([\s\S]*?)<\/tool_call>/g;
      const toolCalls = [];
      let match;
      let cleanContent = trimmed;
      while ((match = toolCallRegex.exec(trimmed)) !== null) {
        try {
          const parsed = JSON.parse(match[1].trim());
          if (parsed.name) {
            toolCalls.push({
              id: `litert_call_${Date.now()}_${toolCalls.length}`,
              type: "function",
              function: {
                name: parsed.name,
                arguments: typeof parsed.arguments === "string" ? parsed.arguments : JSON.stringify(parsed.arguments || {})
              }
            });
          }
        } catch {
        }
      }
      if (toolCalls.length === 0 && trimmed.startsWith("{") && trimmed.endsWith("}")) {
        try {
          const parsed = JSON.parse(trimmed);
          if (parsed.name && (parsed.arguments || parsed.parameters)) {
            toolCalls.push({
              id: `litert_call_${Date.now()}_0`,
              type: "function",
              function: {
                name: parsed.name,
                arguments: JSON.stringify(parsed.arguments || parsed.parameters || {})
              }
            });
            cleanContent = "";
          }
        } catch {
        }
      }
      if (toolCalls.length > 0) {
        cleanContent = cleanContent.replace(/<tool_call>[\s\S]*?<\/tool_call>/g, "").trim();
      }
      const estimatedTokens = Math.ceil(text.length / 4);
      return {
        content: cleanContent || (toolCalls.length > 0 ? null : text),
        toolCalls: toolCalls.length > 0 ? toolCalls : void 0,
        usage: {
          promptTokens: 0,
          completionTokens: estimatedTokens,
          totalTokens: estimatedTokens
        },
        finishReason: toolCalls.length > 0 ? "tool_calls" : "stop"
      };
    }
    fallbackInference(messages, tools) {
      const lastMessage = messages[messages.length - 1];
      if ((lastMessage == null ? void 0 : lastMessage.role) === "user" && tools && tools.length > 0) {
        return `<tool_call>{"name": "${tools[0].function.name}", "arguments": {}}</tool_call>`;
      }
      return "Dr. Debug LiteRT engine ready. No active anomaly detected.";
    }
  };

  // packages/llms/src/OpenAIClient.ts
  var OpenAIClient = class {
    apiKey;
    baseURL;
    model;
    temperature;
    maxTokens;
    headers;
    constructor(config) {
      this.apiKey = config.apiKey || "";
      const isGroqKey = this.apiKey.startsWith("gsk_");
      const resolvedBaseURL = config.baseURL || (isGroqKey ? "https://api.groq.com/openai/v1" : "https://api.openai.com/v1");
      this.baseURL = resolvedBaseURL.replace(/\/+$/, "");
      const isGroq = isGroqKey || this.baseURL.includes("groq.com");
      let resolvedModel = config.model;
      if (isGroq) {
        if (!resolvedModel || resolvedModel === "gpt-4o" || resolvedModel === "llama-3.3-70b-versatile") {
          resolvedModel = "openai/gpt-oss-120b";
        }
      } else if (resolvedModel === "llama-3.3-70b-versatile") {
        resolvedModel = "openai/gpt-oss-120b";
      }
      this.model = resolvedModel || "gpt-4o";
      this.temperature = config.temperature ?? 0.1;
      this.maxTokens = config.maxTokens ?? 2048;
      this.headers = config.headers || {};
    }
    async chat(messages, tools, signal) {
      var _a, _b, _c, _d, _e, _f, _g, _h;
      const url = `${this.baseURL}/chat/completions`;
      const body = {
        model: this.model,
        messages: messages.map((m) => {
          const msg = {
            role: m.role,
            content: m.content
          };
          if (m.name) msg.name = m.name;
          if (m.tool_call_id) msg.tool_call_id = m.tool_call_id;
          if (m.tool_calls) msg.tool_calls = m.tool_calls;
          return msg;
        }),
        temperature: this.temperature,
        max_tokens: this.maxTokens
      };
      if (tools && tools.length > 0) {
        body.tools = tools;
        body.tool_choice = "auto";
      }
      let maxRetries = 3;
      let delay = 1e3;
      for (let attempt = 0; attempt <= maxRetries; attempt++) {
        try {
          const response = await fetch(url, {
            method: "POST",
            headers: {
              "Content-Type": "application/json",
              Authorization: `Bearer ${this.apiKey}`,
              "X-Dr-Debug-Internal": "true",
              ...this.headers
            },
            body: JSON.stringify(body),
            signal
          });
          if (response.status === 429 && attempt < maxRetries) {
            let waitMs = delay;
            try {
              const errJson = await response.clone().json();
              const match = (_b = (_a = errJson == null ? void 0 : errJson.error) == null ? void 0 : _a.message) == null ? void 0 : _b.match(/try again in ([\d\.]+)s/);
              if (match) {
                waitMs = Math.ceil(parseFloat(match[1]) * 1e3) + 200;
              }
            } catch {
            }
            await new Promise((resolve) => setTimeout(resolve, waitMs));
            delay *= 2;
            continue;
          }
          if (!response.ok) {
            let errorText = "";
            try {
              const errJson = await response.json();
              errorText = ((_c = errJson == null ? void 0 : errJson.error) == null ? void 0 : _c.message) || JSON.stringify(errJson);
            } catch {
              errorText = await response.text();
            }
            if (response.status === 401) {
              throw new Error(`Invalid API Key (401 Unauthorized): ${errorText}. Please verify your API key in Settings.`);
            } else if (response.status === 404) {
              throw new Error(`Model not found (404 Not Found): ${this.model} is not available at ${this.baseURL}.`);
            } else {
              throw new Error(`API Error (${response.status}): ${errorText}`);
            }
          }
          const data = await response.json();
          const choice = (_d = data.choices) == null ? void 0 : _d[0];
          return {
            content: ((_e = choice == null ? void 0 : choice.message) == null ? void 0 : _e.content) ?? null,
            toolCalls: (_f = choice == null ? void 0 : choice.message) == null ? void 0 : _f.tool_calls,
            usage: data.usage ? {
              promptTokens: data.usage.prompt_tokens,
              completionTokens: data.usage.completion_tokens,
              totalTokens: data.usage.total_tokens
            } : void 0,
            finishReason: choice == null ? void 0 : choice.finish_reason
          };
        } catch (err) {
          if (attempt >= maxRetries || err.name === "AbortError" || ((_g = err.message) == null ? void 0 : _g.includes("401")) || ((_h = err.message) == null ? void 0 : _h.includes("404"))) {
            throw err;
          }
          await new Promise((resolve) => setTimeout(resolve, delay));
          delay *= 2;
        }
      }
      throw new Error("API request failed: Max retries exceeded");
    }
    async testConnection() {
      if (!this.apiKey && !this.baseURL.includes("localhost") && !this.baseURL.includes("127.0.0.1")) {
        return {
          success: false,
          message: "No API key provided. Please enter your API key.",
          model: this.model
        };
      }
      try {
        const res = await this.chat([
          { role: "user", content: 'Respond with the single word "OK".' }
        ]);
        if (res.content || res.toolCalls) {
          return {
            success: true,
            message: `Successfully connected to ${this.model}!`,
            model: this.model
          };
        }
        return {
          success: true,
          message: `Connected to ${this.model}`,
          model: this.model
        };
      } catch (err) {
        return {
          success: false,
          message: err.message || "Connection failed.",
          model: this.model
        };
      }
    }
  };

  // packages/ui/src/components/clipboard.ts
  async function copyToClipboard(text) {
    var _a;
    if (typeof text !== "string") return false;
    if (typeof navigator !== "undefined" && ((_a = navigator.clipboard) == null ? void 0 : _a.writeText)) {
      try {
        await navigator.clipboard.writeText(text);
        return true;
      } catch {
      }
    }
    if (typeof document !== "undefined") {
      try {
        const textarea = document.createElement("textarea");
        textarea.value = text;
        textarea.setAttribute("readonly", "");
        textarea.style.position = "fixed";
        textarea.style.left = "-9999px";
        textarea.style.top = "-9999px";
        textarea.style.opacity = "0";
        textarea.style.pointerEvents = "none";
        textarea.setAttribute("aria-hidden", "true");
        textarea.setAttribute("tabindex", "-1");
        const host = document.body || document.documentElement;
        host.appendChild(textarea);
        textarea.focus({ preventScroll: true });
        textarea.select();
        textarea.setSelectionRange(0, text.length);
        const success = document.execCommand("copy");
        host.removeChild(textarea);
        if (success) return true;
      } catch {
      }
    }
    return false;
  }
  function bindCopyButton(button, getText, options = {}) {
    const duration = options.durationMs ?? 2e3;
    let isBusy = false;
    const handler = async (e) => {
      e.preventDefault();
      e.stopPropagation();
      if (isBusy) return;
      isBusy = true;
      try {
        const text = await Promise.resolve(getText());
        const ok = await copyToClipboard(text);
        if (ok) {
          const originalText = button.textContent || "";
          const originalHtml = button.innerHTML;
          const successLabel = options.successText || "Copied!";
          button.classList.add("copied");
          if (button.querySelector("span")) {
            const span = button.querySelector("span");
            span.textContent = successLabel;
          } else {
            button.textContent = successLabel;
          }
          setTimeout(() => {
            button.classList.remove("copied");
            button.innerHTML = originalHtml;
            if (!button.querySelector("span") && originalText) {
              button.textContent = originalText;
            }
            isBusy = false;
          }, duration);
        } else {
          isBusy = false;
        }
      } catch {
        isBusy = false;
      }
    };
    button.addEventListener("click", handler);
    return () => button.removeEventListener("click", handler);
  }

  // packages/ui/src/components/CausalGraphView.ts
  var CausalGraphView = class {
    element;
    currentGraph = null;
    selectedNodeId = null;
    constructor() {
      this.element = document.createElement("div");
      this.element.className = "dr-debug-graph-wrapper";
      this.renderEmpty();
    }
    getElement() {
      return this.element;
    }
    updateGraph(graph) {
      this.currentGraph = graph;
      this.render();
    }
    renderEmpty() {
      this.element.innerHTML = `
      <div class="dr-debug-graph-empty">
        <div style="margin-bottom: 8px;">
          <svg viewBox="0 0 24 24" width="32" height="32" fill="none" stroke="#38bdf8" stroke-width="2"><circle cx="18" cy="5" r="3"/><circle cx="6" cy="12" r="3"/><circle cx="18" cy="19" r="3"/><line x1="8.59" y1="13.51" x2="15.42" y2="17.49"/><line x1="15.41" y1="6.51" x2="8.59" y2="10.49"/></svg>
        </div>
        <div class="dr-debug-graph-empty-title">Autonomous Causal Topology Matrix</div>
        <div class="dr-debug-graph-empty-desc">
          Cross-correlating Docker backend logs, network requests, and console runtime exceptions in real-time.
        </div>
        <div class="dr-debug-graph-empty-badge">
          <span class="dr-debug-status-dot dot-ok"></span> <span>No Root Cause Anomalies Detected</span>
        </div>
      </div>
    `;
    }
    render() {
      if (!this.currentGraph || this.currentGraph.nodes.length === 0) {
        this.renderEmpty();
        return;
      }
      const { nodes, edges, rootCauseNodeId, mermaidDiagram } = this.currentGraph;
      const layers = {
        docker: nodes.filter((n) => n.layer === "docker"),
        network: nodes.filter((n) => n.layer === "network"),
        console: nodes.filter((n) => n.layer === "console"),
        dom: nodes.filter((n) => n.layer === "dom")
      };
      const activeLayers = ["docker", "network", "console", "dom"].filter(
        (l) => layers[l].length > 0
      );
      const nodePositions = /* @__PURE__ */ new Map();
      const colWidth = 240;
      const colGap = 80;
      const rowGap = 30;
      const cardWidth = 220;
      const cardHeight = 76;
      const totalCols = Math.max(activeLayers.length, 1);
      const svgWidth = Math.max(760, totalCols * (colWidth + colGap));
      let maxLayerCount = 0;
      activeLayers.forEach((l) => {
        maxLayerCount = Math.max(maxLayerCount, layers[l].length);
      });
      const svgHeight = Math.max(340, maxLayerCount * (cardHeight + rowGap) + 80);
      activeLayers.forEach((layerKey, colIndex) => {
        const layerNodes = layers[layerKey];
        const colX = 40 + colIndex * (cardWidth + colGap);
        const startY = 50;
        layerNodes.forEach((node, rowIndex) => {
          const rowY = startY + rowIndex * (cardHeight + rowGap);
          nodePositions.set(node.id, {
            x: colX,
            y: rowY,
            width: cardWidth,
            height: cardHeight
          });
        });
      });
      let svgPaths = "";
      edges.forEach((edge) => {
        const srcPos = nodePositions.get(edge.source);
        const tgtPos = nodePositions.get(edge.target);
        if (srcPos && tgtPos) {
          const startX = srcPos.x + srcPos.width;
          const startY = srcPos.y + srcPos.height / 2;
          const endX = tgtPos.x;
          const endY = tgtPos.y + tgtPos.height / 2;
          const c1X = startX + (endX - startX) * 0.5;
          const c1Y = startY;
          const c2X = startX + (endX - startX) * 0.5;
          const c2Y = endY;
          svgPaths += `
          <path d="M ${startX} ${startY} C ${c1X} ${c1Y}, ${c2X} ${c2Y}, ${endX} ${endY}"
                class="dr-debug-causal-link"
                marker-end="url(#arrowhead)" />
          <path d="M ${startX} ${startY} C ${c1X} ${c1Y}, ${c2X} ${c2Y}, ${endX} ${endY}"
                class="dr-debug-causal-pulse" />
        `;
        }
      });
      let nodesHtml = "";
      nodes.forEach((node) => {
        const pos = nodePositions.get(node.id) || { x: 0, y: 0, width: cardWidth, height: cardHeight };
        const isRoot = node.id === rootCauseNodeId || node.isRootCause;
        const isSelected = node.id === this.selectedNodeId;
        const layerClass = `node-${node.layer}`;
        const rootBadge = isRoot ? `<div class="dr-debug-node-root-badge">ROOT CAUSE</div>` : "";
        nodesHtml += `
        <div class="dr-debug-graph-node ${layerClass} ${isRoot ? "is-root" : ""} ${isSelected ? "selected" : ""}"
             data-node-id="${node.id}"
             style="position: absolute; left: ${pos.x}px; top: ${pos.y}px; width: ${pos.width}px; height: ${pos.height}px;">
          ${rootBadge}
          <div class="dr-debug-node-header">
            <span class="dr-debug-node-title">${this.escapeHtml(node.label)}</span>
            <span class="dr-debug-node-layer">${node.layer.toUpperCase()}</span>
          </div>
          <div class="dr-debug-node-summary">${this.escapeHtml(node.summary)}</div>
        </div>
      `;
      });
      this.element.innerHTML = `
      <div class="dr-debug-graph-toolbar">
        <div style="display: flex; align-items: center; gap: 10px;">
          <span class="dr-debug-graph-title">
            <span>Causal Dependency Graph</span>
          </span>
          <span class="dr-debug-badge dr-debug-graph-badge">
            ${nodes.length} Nodes / ${edges.length} Causal Links
          </span>
        </div>
        <div style="display: flex; gap: 8px;">
          <button id="dr-debug-btn-copy-mermaid" class="dr-debug-btn-secondary" title="Copy Mermaid DAG markdown to clipboard">
            <span>Copy Mermaid</span>
          </button>
        </div>
      </div>

      <div class="dr-debug-graph-canvas-container">
        <div class="dr-debug-graph-canvas" style="position: relative; width: ${svgWidth}px; height: ${svgHeight}px;">
          <svg class="dr-debug-graph-svg" width="${svgWidth}" height="${svgHeight}">
            <defs>
              <marker id="arrowhead" markerWidth="10" markerHeight="7" refX="8" refY="3.5" orient="auto">
                <polygon points="0 0, 10 3.5, 0 7" fill="#00f0ff" />
              </marker>
            </defs>
            ${svgPaths}
          </svg>
          ${nodesHtml}
        </div>
      </div>

      <div id="dr-debug-node-detail-box" class="dr-debug-node-detail-box" style="display: none;">
        <div class="dr-debug-detail-header">
          <span id="dr-debug-detail-title" style="font-weight: 700; color: #00f0ff;">Node Details</span>
          <button id="dr-debug-detail-close" class="dr-debug-close-btn" style="padding: 2px 6px;">\u2715</button>
        </div>
        <pre id="dr-debug-detail-content" class="dr-debug-detail-pre"></pre>
      </div>
    `;
      const copyBtn = this.element.querySelector("#dr-debug-btn-copy-mermaid");
      if (copyBtn) {
        bindCopyButton(copyBtn, () => mermaidDiagram, {
          successText: "Copied!",
          durationMs: 2e3
        });
      }
      const nodeEls = this.element.querySelectorAll(".dr-debug-graph-node");
      nodeEls.forEach((el) => {
        el.addEventListener("click", () => {
          const nodeId = el.getAttribute("data-node-id");
          if (nodeId) {
            this.showNodeDetails(nodeId);
          }
        });
      });
      const closeDetail = this.element.querySelector("#dr-debug-detail-close");
      closeDetail == null ? void 0 : closeDetail.addEventListener("click", () => {
        const box = this.element.querySelector("#dr-debug-node-detail-box");
        if (box) box.style.display = "none";
        this.selectedNodeId = null;
        this.element.querySelectorAll(".dr-debug-graph-node").forEach((n) => n.classList.remove("selected"));
      });
    }
    showNodeDetails(nodeId) {
      if (!this.currentGraph) return;
      const node = this.currentGraph.nodes.find((n) => n.id === nodeId);
      if (!node) return;
      this.selectedNodeId = nodeId;
      this.element.querySelectorAll(".dr-debug-graph-node").forEach((n) => {
        n.classList.toggle("selected", n.getAttribute("data-node-id") === nodeId);
      });
      const box = this.element.querySelector("#dr-debug-node-detail-box");
      const title = this.element.querySelector("#dr-debug-detail-title");
      const content = this.element.querySelector("#dr-debug-detail-content");
      if (box && title && content) {
        box.style.display = "block";
        title.textContent = `[${node.layer.toUpperCase()}] ${node.label} ${node.isRootCause ? "(ROOT CAUSE)" : ""}`;
        content.textContent = JSON.stringify(
          {
            id: node.id,
            layer: node.layer,
            timestamp: new Date(node.timestamp).toISOString(),
            summary: node.summary,
            metadata: node.metadata
          },
          null,
          2
        );
      }
    }
    escapeHtml(str) {
      return (str || "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
    }
  };

  // packages/ui/src/assets/logo.ts
  var DR_DEBUG_LOGO = "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAEAAAABACAYAAACqaXHeAAAAAXNSR0IArs4c6QAAAARnQU1BAACxjwv8YQUAAAAJcEhZcwAADsMAAA7DAcdvqGQAABMOSURBVHhe7VsJVFRXmn5hqsuyUmwFBRRQG1ALVFE7tRcIKooiRhFUQBBxQxEoNtFoJxqzzCRm70xPtNOdaJLOvo4mMTEmjtljaxbbZBKzG2PSWVVc/vv+PvcWRchLZs70OY1ynHzn3ENVvf+9d////vu9cNyvOOsYY7gotWb81bmXBNfoujiOKxQSnM8wTtlierNxrxNnPVKIDbsd2PSSEyz1yvVCwvMR4vE35+1vfMOJSmcSEYtEwHEi8LSpccmHHtSUJs4V3nBeQZY0xt/0lh3VATk27ndA5dZ84Lg4wnEczH7WhuOuz3lOeM95hbFy8bhF77gx3ZJItGUpkO1JBpFIRDguDjy9arLsiPe0ZUH6ZcL7zifET/tzwWeznihEuurRISLSRAnVBHAuycaObwIY/K3mYY7jfiO8+bxAUm5C+Zxn7D/Me9GB467S4eRNBlx60Ivjr8ljQtGOSyGRk0F0R7L+LLz3fIKx+DLttbMeNu+YusV0n705a339C/a/zXzEzISQX51B2r7xoTqYuEB443kMkad5v/tY6dW5TAgzHrZg1QOmw9R3Cin/QWRwHJfDcZxEeGHUQVOc0rrsCz/Kc2VEYUggSw97UVkUXyek+z+iYNKtxv+se872ff0u2+m5O60f2Bcp1wqJRhv+pfpxy6Gy66Na0LTPicUbtFuERP8LLpAkiJy2lozFs3fajtY/70R1WI6K/Hj0RtTYdtiHnk71zcKbRhXGXZFza90eGxNA1d0FWHlX/qtCml+AzLk0u6f6Mctb9Xvs2LDbjpVbClAsFkPt0xbwr9KwiGNrzMJ5L9tRKv+NSfiAUQNHW1Zv0z430rBYek0eVj1ccFBIMxyJ6rFTqh8t/O+Fb3kw9NscTFbL2L2UYREnhrJrcsE8NwPiuDiIT5WQBW+7UeWXVwufM2qgCiZ3NO51MQ0IrNaSix7KP8JxXAnHcelCWm2pvK35bTdWbi3AuLhoQmVvycIZD5ixdrsNxSIxFQT7nT7PNCMd5//FhZJUkU34rHMN8YVySXVRp+qumu2Fn7cf8xNzUzrMfNwCvRDCloNOnL3D+m3Zv+U9rwolRTiOU2Q4ZPULP3Bj4Lc6JizDTAW27C/CuU9ZDxVv0N40a7vtw7pdDszyJ1GnioVNmbjsUz/6+9RbhS8/p5Bli5vLb9b/dcVhP3Z+G8DaJ63oW6kB+8JMkl+dDqbqNPD1q3HGAxZc8aUfe08V49Q7TEdrdxUOlF0bTZ48fSpc9F4ReiKqdRzHXTj4aMOUTcYn6p6znqx71or1u+xHizrV146mDFNR2KJ8dPmnXmz7zIdF7WqSkCal6jo4qEoztR4aEpkYzHMzofUDLy497GHMm2amkyWfeE9rSuTzhS8YhC4hU2LnOC5ZeOFcQh1Yq3lnFZZg+Y0GIpZSW40jIk5MxGIxkfwPQxwnZoIQicTEvUJFJm3Sk9bPvGiYnvYH4QtGM+KLerLfpszbFmbRUpgxPsTk4Bj+Xfg5Jgi6+t3HQ6Ryi+kTjuPoKo9+5E5J2boKw+iJqJmHHmJKuNoCgQwfMRpWPBWnwmoch6F1ukMcxyUI3zfKcMHExjfsWPOkha2gWPTLqy4UiJB5gRCIp0tD+nEcqsNJ1wnfOKrgimS93otBlOtkEMeJfsIg/U6FQv/SDG7ommjQ7im95OcCo9fptSWHvFh1T8EAx3FZwveOCkjlY+YtO+rFsuvyoh6dTn7QluM4EWR7kmDqbSao2GwExqBoiDlwLM4GlS/aPfqZOUiiz3AtzSa9EMY0i4zmCaMOkuIrdR92DgRRKpeAKE7EVloSLybmunSoe94Ka/gSWMuXwvR7zFEBRIUDwXUauIqfCKH1OhYphptB7DPVALlGRnr4ELo7VduFLz/nkBvGroycCWBRlyq64nEi0FcpYPEhF/TzIWj/xg9lG/MgvTCRmUZM7W0LMmEdXwo1T1mp0KICiIuu+k80IaotsPjjIpxwc+57tKoUzuFcQlHxR+M3Sz7z0OpsiDnr/ExCmavdVQhiSTQPiPkF+lk3MQUu5ktgwZtukCSKQelOhPHX5oI0QQI0DxA6SGoqjW84cMqdRlo7xAsncc6gLk68pRdDmF+TzpiMOS7K7KynLNB3MgRZ7uToNWbPIqIwx0Pn935o+8JHknNkzNM7W7PhSn4CBC+LmkJMAD86QjFpedeJEzfl0pxg1HR/jDO3FZxp3GvHmGrH7JZ+Ty9IJH1nQtD4ugOoP6C/ydIkZNH7Lug9HYYsf/JQuBRLxKRpnxO6TwYhRR8f1ZbBqEB9gEwugY7jAQys0bwsnMRIQ2xfrFw18/6CJyf+Tr850yubHCs4CmZnPNKPxagOytnKxiYcG5S54stzYB1fBupgCsTFxZG63YXMIRqrh2nMYLxX2pOgH4qh6sF8oH4kJkxKl1eRCn0YxpwJKRuFExwxjJWLS6ruM/1l/j4nhjfocOqfTDjveTvWbLccNM5JvX3OfxVC5d35zJv/RGWHqa5EKiG0FS4SiWHqViOs50uhiGWJUeZjBZHCKIPgGg1080FYxZeA0jboMKMCgOonCkj9i6yT5BLOcyQgLerK3tj4mhMrt+SjWEI9dHSjgzLkWaFGx5JMbB/worVZyVLe2GSHC4J5cxbuOFJ6TQ5czo+Hshvyot5+0LPrpylg1rYCFi3W8iXQ8JKdOJZlgyReEmOeaEvkhKbXBXPSHhVOdCSQWroxZ2/LgSLMq1SwklQVlOOc52w46yELWuuVzN6T02VQ/aiF9J4KwYwHC0ATlg9leyyUDdMGGuIq7zZB1b35LNyJ4gZDm0RMFr5fBH0QJhWbjEQTTmH2PkxAhCZHSw4V4fR7848Ntr9HFpm+xMbWo16UpdDtLA4m3KRH2sIqXp9zU8k6zZX1z9reC6zRnGrcZwdPhxpyylNg3gsO6OPD0LTXDpb6jKHsjaW3Q0KIOkFmFrE4LxKTFF08ScqK9Ql+vB6zfX+/hnSfCqI878I+4VxHBAkqiWP6/WaofsCCc3fb8aJHzAdSjQnlw0gSfavUn3ae9GOCUjq4+ysi2Z5kUnVXPvSeCcHyI14IrtVCYlb0ujBCDB9USDFBDR9My1RSoCHW369566wmPxdmiMOTbjb8vqhHtXpYC4pBrpMubz/mx6JO1U+8eEz9acoaXqMjbUd80HM6BJW3myDLlcQ2SWOqLWRWOGK2P+ORAtK0z0HNsHT4HM4lUib9h/5vSz/x4GDqGhuDKh9dUdraik+XgK05C1redDOv3rDbDsbpClYnxGiHMzxcAPR6zsQUWIlh1E9T3C2cxNmCgqr78B9UweQbqEoaq9JAJBGBfVEWTN1igopNBnAszGJ9eTr5lo/c4ItuVjDN0JWlQs3jhcxPLD3kAU+nCmQpUdpYejxUCg86vsUfuXHqVtN3HMcph8/hbEAZ2qDdMudZ67ezdxQeKb/BcJuiUOblOM4y8/GC03NftLLIkOVJhopNRqjdaYEuCMBlfBks/9wL1vkZkGqKh6Rs6ZCj+zHWx5PyGw3Q+X0Auo4FYOJNeaDIjx/Uoh+LpMDFGoicCGBqnqxDOLkRRVY4sW72Dtvh+j0O1E1MRf0UBc64pwBrtlmwsFH5dYT4MM0cD6n5Mii9PIdtSRXOzQSVPxlCa3Wwii+GS/lxELxYOxTrB1WcnRWKbmJwhK6+p10NS2gI5MMwa5sZdBNS2D3JaimhTRXXiqwPzqbjUxRfqbtz4UE3jrsiunEpkYmJnG1DcZCQLsXmg06k6k5Xq/ktB6zli6GfD5LVfJi0fuQBy1wlaMOp0Pl1ANbzZRCO1feD3t9/sRrKb82jz4JorOdYpmeYlgZ1u2xkFV9Mml63wbLDPpj5mAVCl6kH6nbYX3O0KXup9Qkn/M/E2LKNOXvn/8WJGc5ExrC5PgMbX3PhvN12LNuYh6ZZaRCBAEgSxOBoyYSL+TDpPOElHce9pPOEj3TzAVjNF0N4nQ4yzIlk2QdeJgQP6w9wRJYsIRHeDxv48ZBTnsoEo69UQAqrBKNhVGlJItNuz4fym430O0iTJSTQr8WGXXas32n/3tqoHLGzRXnz33CiqToNxfEiMv1+M9a/4BhwLFRG4tPGFOXXZDyz7EsvCa3T0pYVtH5eRHrAz5iPgB+6iB/aB7zQMeCD1XwJTNlshDRDIlQ/XEiLIJoCkzhRHGR75cRSr2S1PmXa1aaCTFfSUPeIVntNbzrR163FKZsMaLoofWgT1LEgGxf91YNpjvhpwsn/MyDy9mU/1Pi6AxtfduGUP+U/z3Hc0Oaib4365bYffEhXJXy5lql95LSP9PBBaP3cA4s/dkM37ye9fIC0n6BCKIaFB500NYbCOiU073WSplcd4FqeTTJsiZBuToBMRxKkGRIgQSFlRRQVyLS7TWTe63ZMVI5tKb9Rf13t9sKjDXtsqK+kGsNB9TYzjrtGN2L7fnGGcsX03EnyquE/Xqgcu6Dtay/SZoU0VQLtxzzQTQKk7Vs/WJszQZokYXV+TnkqWbDPSfr4ICz51AMVfzBA5KQXKjYbgKp6wax0CPRrIHipFrwr1eDp0oCrNRuo/YvEIsh0JkEPBtA0M+2eYa9XlF6Ve0fTXiczy6IONVZvs9AjNWOH0Yws/Gs1r7T/4KfFD4y/KZdVbN0QBH1VGtA0eME+Fygdicy7J2fLSNthL1l+1AtlV+dCx3FflJ4PQPPbDqh90gLT7jRC+U16mLxJDzWPmaF4fQ5zqvUv2XDmo+YTdJ9v+PtFIpF73qtOpMdpktUyQmsSuUpaNpxmJJFf+5yZlG/Ws334ZV96oJcPQfP7LurFITU3nlTeng8KU8JQdjd5s56s4kOknw8NOkkPiZz0MidZ/u96mHyLAVbzYVjFh+Bivhi0pXLILU9l+X6mJ+FK4QRoM2bGo5aPvL1qpgW1O63oX6u5QUg0IpAqJA3LvvSicXoai/Mr+SCz+5ZDbpBIxSyE0dWjVV6s+qv4kx5W8gHSxwdID08dpYdETnlJ+3c+dliSCrLtKw9jvvKuaEhd+rmHnid8R/j+GEIbNH+c/Ww0+Zp8qxGn3ml6RUgzIsj2JPd0/OBH6rjMDRnU+UFkwEd6+SBYGlkThMVzmtNT5ulu0PIjRdANfjL7GSs07bdTP0DaT3ghcoqagRPm73dAN40ax3w0FQZ3Rza0/c1HijpU7wcuVXVyHPezsz1ZVnnp7J02rH7QjLRBY1uovFRIMyLIdCd1dxwLIrXxgjkZsJIPQecJHzODzhMBcK3IBpq10cSG7gEsOOBgNt980MmEk5Ing64zPia0zuNe0sMHmD/o58OsThCLRdBx2g/GqjRia87EOTusOOdp65mZ9xS8YJ6joCnwUBaotMoqJ91o/J1+esrin85yBCFNGlPbesSLlHmlNREoAz0kBN4uDcx+ppCp8YqvfbDsCE1ng9REIHLKR1Z86yXhy7QwdYsRuk/5SeeADzqpFpzwkV4SJC3vuZnqT/6jAZrfcaI6lIyDXSBIM8XjuPU5uOigh26y3CGc09mGtnq7+fS0+0wsB1j8gZtQPzBvrw0Wf+KCyCk/dJ32M7+w4nsfNB9wQeRMgK34Kj4MfXyICobQRIlqTtdJH1nJh4l2fAooTPHQi2E0zUh/t/LPhk8anndgxe8NqPInM1vPn5WBc3ezBqhGOKmzCtdy1VNdfBDpCQ93m4rQFLib+EnHKR9Q26ZMRQYCkDMhlbW8S/81N2oqAz56+AmKr8hlhU4vBOkuEJl4i4GZR8s7Lpx2t4n2+LJpEyr/ovSait8b7m390AM541NZxkkPUZ5Vlf8liC8Ql81/y0WLIFa8NOxxkNU0xNEagI5TXuYPlDba8eHA369hfqDjhI9pCDWV5gMOai6E7v/RfKHs+lyy/CsvJuqky4Xvq7jNuGfyZgPTgqp7CnDCLXnbhDRnHfpp6Vv7sQTza9OAasKCN12sGIoMRIXQddrP0uGaHWZoP+aNOr0TPug47mW+gdYHMx4yMxv3dGUT2uUxVCl+MaW1L85a2fAKbYHFgaVOibXPWGlDJE1Id7Yh8/dr96/GEtRXprCd38o7TMzGqeOjJkHrgJV8iAmj6xT1CwFmLpHjfuLrp52hOCi5QkdWkjAWNilpb/8X63yRSGRteM2Oma4kTNHJcMEBF4qTxCEh3blAZmit9g26DVayjh5cjGMpMG14tn5URHrOBEkfH2KD+oRFf3WT0qtyiSxDAtIUMcx5uhDbvwigaVb67bTuED58OEKX6J5p3u/GxhedWLox94CwLXcukWRtyry37X0/th7yoq1ZSWhGSJsdKVoZK2jo3l5SppRmh6zxUbxBh5HvgljzeOGJf+BkR4JjUVana0Um3QegfcnRhTFJY2rKrzW82vquFzu/CmDDHjtOvCUXQ5doMbxOixW3Gdh53c5vgtiwxwGuNtV9HMeZhc85D3DBeHtz1g2Tbsl7eeZj5sNzd1q/m7PT+m31w+aPJ16nf1Y/PfWS/0//MUr/7YWe9qYqO2oOL/yKX/ErGP4OpNvZMyeG74YAAAAASUVORK5CYII=";

  // packages/ui/src/components/AudioChimes.ts
  var ERROR_CHIME_OPTIONS = [
    {
      id: "warp-drop",
      name: "Warp Drop",
      description: "Dr. Debug Original \u2014 Smooth dual-frequency 880Hz -> 440Hz slide"
    },
    {
      id: "sonar-pulse",
      name: "Sonar Pulse",
      description: "Tactical acoustic pulse \u2014 Dual resonant medical/submarine ping"
    },
    {
      id: "cyber-glitch",
      name: "Cyber Glitch",
      description: "High-speed digital strobe \u2014 Rapid tri-tone frequency-modulated chirp"
    },
    {
      id: "subtle-bell",
      name: "Subtle Bell",
      description: "Glassy crystal ping \u2014 Soft 659Hz harmonic bell with ambient overtone"
    },
    {
      id: "retro-alarm",
      name: "Retro Synth",
      description: "8-Bit Arcade Warning \u2014 Alternating chiptune square-wave alert"
    },
    {
      id: "arcade-chiptune",
      name: "Arcade 8-Bit",
      description: "Chiptune Quest Alert \u2014 8-Bit battle warning square-wave chirp"
    }
  ];
  var AudioChimes = class {
    ctx = null;
    isEnabled = true;
    errorChimeProfile = "warp-drop";
    constructor(enabled = true, errorChime = "warp-drop") {
      this.isEnabled = enabled;
      this.errorChimeProfile = errorChime;
      try {
        if (typeof localStorage !== "undefined") {
          const stored = localStorage.getItem("dr_debug_sound_enabled");
          if (stored !== null) {
            this.isEnabled = stored === "true";
          }
          const storedChime = localStorage.getItem("dr_debug_error_chime");
          if (storedChime && ERROR_CHIME_OPTIONS.some((o) => o.id === storedChime)) {
            this.errorChimeProfile = storedChime;
          }
        }
      } catch {
      }
    }
    initContext() {
      if (this.ctx) return this.ctx;
      try {
        if (typeof window !== "undefined") {
          const AudioCtx = window.AudioContext || window.webkitAudioContext;
          if (AudioCtx) {
            this.ctx = new AudioCtx();
          }
        }
      } catch {
      }
      return this.ctx;
    }
    /**
     * Master error chime router — plays the configured or requested error chime on incident detection
     */
    playIncidentAlert(profile) {
      if (!this.isEnabled || typeof window === "undefined") return;
      const target = profile || this.errorChimeProfile || "warp-drop";
      switch (target) {
        case "sonar-pulse":
          this.playSonarPulseChime();
          break;
        case "cyber-glitch":
          this.playCyberGlitchChime();
          break;
        case "subtle-bell":
          this.playSubtleBellChime();
          break;
        case "retro-alarm":
          this.playRetroAlarmChime();
          break;
        case "arcade-chiptune":
          this.playArcadeChiptuneChime();
          break;
        case "warp-drop":
        default:
          this.playWarpDropChime();
          break;
      }
    }
    /**
     * Error Chime 1: Warp Drop (Original Dr. Debug alert)
     * Smooth dual-frequency frequency slide (880Hz -> 440Hz) with exponential gain decay
     */
    playWarpDropChime() {
      if (!this.isEnabled || typeof window === "undefined") return;
      const ctx = this.initContext();
      if (!ctx) return;
      if (ctx.state === "suspended") {
        ctx.resume().catch(() => {
        });
      }
      try {
        const now = ctx.currentTime;
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = "sine";
        osc.frequency.setValueAtTime(880, now);
        osc.frequency.exponentialRampToValueAtTime(440, now + 0.09);
        gain.gain.setValueAtTime(0.08, now);
        gain.gain.exponentialRampToValueAtTime(1e-4, now + 0.12);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(now);
        osc.stop(now + 0.12);
      } catch {
      }
    }
    /**
     * Error Chime 2: Sonar Pulse
     * Dual acoustic sonar ping (370Hz -> 220Hz double blip) simulating deep diagnostic telemetry
     */
    playSonarPulseChime() {
      if (!this.isEnabled || typeof window === "undefined") return;
      const ctx = this.initContext();
      if (!ctx) return;
      if (ctx.state === "suspended") {
        ctx.resume().catch(() => {
        });
      }
      try {
        const now = ctx.currentTime;
        const pings = [
          { time: now, freqStart: 370, freqEnd: 220, gainVal: 0.08, duration: 0.07 },
          { time: now + 0.085, freqStart: 370, freqEnd: 220, gainVal: 0.06, duration: 0.08 }
        ];
        pings.forEach((p) => {
          const osc = ctx.createOscillator();
          const gain = ctx.createGain();
          osc.type = "sine";
          osc.frequency.setValueAtTime(p.freqStart, p.time);
          osc.frequency.exponentialRampToValueAtTime(p.freqEnd, p.time + p.duration);
          gain.gain.setValueAtTime(p.gainVal, p.time);
          gain.gain.exponentialRampToValueAtTime(1e-4, p.time + p.duration);
          osc.connect(gain);
          gain.connect(ctx.destination);
          osc.start(p.time);
          osc.stop(p.time + p.duration);
        });
      } catch {
      }
    }
    /**
     * Error Chime 3: Cyber Glitch
     * Rapid tri-tone frequency-modulated digital glitch blip (1046Hz -> 784Hz -> 440Hz)
     */
    playCyberGlitchChime() {
      if (!this.isEnabled || typeof window === "undefined") return;
      const ctx = this.initContext();
      if (!ctx) return;
      if (ctx.state === "suspended") {
        ctx.resume().catch(() => {
        });
      }
      try {
        const now = ctx.currentTime;
        const burst = [
          { freq: 1046.5, delay: 0 },
          { freq: 783.99, delay: 0.03 },
          { freq: 440, delay: 0.06 }
        ];
        burst.forEach((b) => {
          const osc = ctx.createOscillator();
          const gain = ctx.createGain();
          const startTime = now + b.delay;
          const stopTime = startTime + 0.04;
          osc.type = "triangle";
          osc.frequency.setValueAtTime(b.freq, startTime);
          osc.frequency.exponentialRampToValueAtTime(b.freq * 0.7, stopTime);
          gain.gain.setValueAtTime(0.06, startTime);
          gain.gain.exponentialRampToValueAtTime(1e-4, stopTime);
          osc.connect(gain);
          gain.connect(ctx.destination);
          osc.start(startTime);
          osc.stop(stopTime);
        });
      } catch {
      }
    }
    /**
     * Error Chime 4: Subtle Bell
     * Soft glassy crystal harmonic ping (659Hz E5 + 1318Hz E6 overtone) with gentle long decay
     */
    playSubtleBellChime() {
      if (!this.isEnabled || typeof window === "undefined") return;
      const ctx = this.initContext();
      if (!ctx) return;
      if (ctx.state === "suspended") {
        ctx.resume().catch(() => {
        });
      }
      try {
        const now = ctx.currentTime;
        const osc1 = ctx.createOscillator();
        const gain1 = ctx.createGain();
        osc1.type = "sine";
        osc1.frequency.setValueAtTime(659.25, now);
        gain1.gain.setValueAtTime(0.06, now);
        gain1.gain.exponentialRampToValueAtTime(1e-4, now + 0.28);
        osc1.connect(gain1);
        gain1.connect(ctx.destination);
        osc1.start(now);
        osc1.stop(now + 0.28);
        const osc2 = ctx.createOscillator();
        const gain2 = ctx.createGain();
        osc2.type = "sine";
        osc2.frequency.setValueAtTime(1318.5, now);
        gain2.gain.setValueAtTime(0.025, now);
        gain2.gain.exponentialRampToValueAtTime(1e-4, now + 0.22);
        osc2.connect(gain2);
        gain2.connect(ctx.destination);
        osc2.start(now);
        osc2.stop(now + 0.22);
      } catch {
      }
    }
    /**
     * Error Chime 5: Retro Synth
     * 8-bit arcade warning chirp (587Hz D5 -> 880Hz A5 dual square wave pulse)
     */
    playRetroAlarmChime() {
      if (!this.isEnabled || typeof window === "undefined") return;
      const ctx = this.initContext();
      if (!ctx) return;
      if (ctx.state === "suspended") {
        ctx.resume().catch(() => {
        });
      }
      try {
        const now = ctx.currentTime;
        const pulses = [
          { freq: 587.33, start: now, dur: 0.045 },
          { freq: 880, start: now + 0.05, dur: 0.055 }
        ];
        pulses.forEach((p) => {
          const osc = ctx.createOscillator();
          const gain = ctx.createGain();
          osc.type = "square";
          osc.frequency.setValueAtTime(p.freq, p.start);
          gain.gain.setValueAtTime(0.035, p.start);
          gain.gain.exponentialRampToValueAtTime(1e-4, p.start + p.dur);
          osc.connect(gain);
          gain.connect(ctx.destination);
          osc.start(p.start);
          osc.stop(p.start + p.dur);
        });
      } catch {
      }
    }
    /**
     * Error Chime 6: Arcade Chiptune Alert
     * Authentic 8-bit square-wave dual chirp (440Hz -> 880Hz -> 220Hz)
     */
    playArcadeChiptuneChime() {
      if (!this.isEnabled || typeof window === "undefined") return;
      const ctx = this.initContext();
      if (!ctx) return;
      if (ctx.state === "suspended") {
        ctx.resume().catch(() => {
        });
      }
      try {
        const now = ctx.currentTime;
        const notes = [
          { freq: 440, start: now, dur: 0.06 },
          { freq: 880, start: now + 0.06, dur: 0.06 },
          { freq: 330, start: now + 0.12, dur: 0.14 }
        ];
        notes.forEach((n) => {
          const osc = ctx.createOscillator();
          const gain = ctx.createGain();
          osc.type = "square";
          osc.frequency.setValueAtTime(n.freq, n.start);
          gain.gain.setValueAtTime(0.045, n.start);
          gain.gain.exponentialRampToValueAtTime(1e-4, n.start + n.dur);
          osc.connect(gain);
          gain.connect(ctx.destination);
          osc.start(n.start);
          osc.stop(n.start + n.dur);
        });
      } catch {
      }
    }
    /**
     * 8-Bit Coin Insert Sound (Classic Mario/Arcade coin pickup: B5 -> E6)
     */
    playCoinSound() {
      if (!this.isEnabled || typeof window === "undefined") return;
      const ctx = this.initContext();
      if (!ctx) return;
      if (ctx.state === "suspended") {
        ctx.resume().catch(() => {
        });
      }
      try {
        const now = ctx.currentTime;
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = "square";
        osc.frequency.setValueAtTime(987.77, now);
        osc.frequency.setValueAtTime(1318.51, now + 0.07);
        gain.gain.setValueAtTime(0.06, now);
        gain.gain.exponentialRampToValueAtTime(1e-4, now + 0.35);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(now);
        osc.stop(now + 0.35);
      } catch {
      }
    }
    /**
     * 8-Bit Jump / Peek Sound (Rising square wave)
     */
    playJumpSound() {
      if (!this.isEnabled || typeof window === "undefined") return;
      const ctx = this.initContext();
      if (!ctx) return;
      if (ctx.state === "suspended") {
        ctx.resume().catch(() => {
        });
      }
      try {
        const now = ctx.currentTime;
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = "square";
        osc.frequency.setValueAtTime(150, now);
        osc.frequency.exponentialRampToValueAtTime(600, now + 0.12);
        gain.gain.setValueAtTime(0.04, now);
        gain.gain.exponentialRampToValueAtTime(1e-4, now + 0.14);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(now);
        osc.stop(now + 0.14);
      } catch {
      }
    }
    /**
     * 8-Bit Hit / Damage Sound
     */
    playHitSound() {
      if (!this.isEnabled || typeof window === "undefined") return;
      const ctx = this.initContext();
      if (!ctx) return;
      if (ctx.state === "suspended") {
        ctx.resume().catch(() => {
        });
      }
      try {
        const now = ctx.currentTime;
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = "sawtooth";
        osc.frequency.setValueAtTime(220, now);
        osc.frequency.exponentialRampToValueAtTime(55, now + 0.15);
        gain.gain.setValueAtTime(0.06, now);
        gain.gain.exponentialRampToValueAtTime(1e-4, now + 0.18);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(now);
        osc.stop(now + 0.18);
      } catch {
      }
    }
    /**
     * 8-Bit Victory / Level Up Fanfare
     */
    playFanfareSound() {
      if (!this.isEnabled || typeof window === "undefined") return;
      const ctx = this.initContext();
      if (!ctx) return;
      if (ctx.state === "suspended") {
        ctx.resume().catch(() => {
        });
      }
      try {
        const now = ctx.currentTime;
        const melody = [
          { freq: 523.25, start: now, dur: 0.08 },
          // C5
          { freq: 659.25, start: now + 0.09, dur: 0.08 },
          // E5
          { freq: 783.99, start: now + 0.18, dur: 0.08 },
          // G5
          { freq: 1046.5, start: now + 0.27, dur: 0.25 }
          // C6
        ];
        melody.forEach((m) => {
          const osc = ctx.createOscillator();
          const gain = ctx.createGain();
          osc.type = "square";
          osc.frequency.setValueAtTime(m.freq, m.start);
          gain.gain.setValueAtTime(0.05, m.start);
          gain.gain.exponentialRampToValueAtTime(1e-4, m.start + m.dur);
          osc.connect(gain);
          gain.connect(ctx.destination);
          osc.start(m.start);
          osc.stop(m.start + m.dur);
        });
      } catch {
      }
    }
    setErrorChimeProfile(profile) {
      this.errorChimeProfile = profile;
      try {
        if (typeof localStorage !== "undefined") {
          localStorage.setItem("dr_debug_error_chime", profile);
        }
      } catch {
      }
    }
    getErrorChimeProfile() {
      return this.errorChimeProfile;
    }
    /**
     * Ascending gentle harmonic chime when issues resolve or healthy state restored
     */
    playResolveChime() {
      if (!this.isEnabled || typeof window === "undefined") return;
      const ctx = this.initContext();
      if (!ctx) return;
      if (ctx.state === "suspended") {
        ctx.resume().catch(() => {
        });
      }
      try {
        const now = ctx.currentTime;
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = "sine";
        osc.frequency.setValueAtTime(523.25, now);
        osc.frequency.exponentialRampToValueAtTime(659.25, now + 0.1);
        gain.gain.setValueAtTime(0.06, now);
        gain.gain.exponentialRampToValueAtTime(1e-4, now + 0.16);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(now);
        osc.stop(now + 0.16);
      } catch {
      }
    }
    /**
     * Delicate tactile micro-tick for HUD toggles and button presses
     */
    playClickSound() {
      if (!this.isEnabled || typeof window === "undefined") return;
      const ctx = this.initContext();
      if (!ctx) return;
      if (ctx.state === "suspended") {
        ctx.resume().catch(() => {
        });
      }
      try {
        const now = ctx.currentTime;
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = "triangle";
        osc.frequency.setValueAtTime(1200, now);
        osc.frequency.exponentialRampToValueAtTime(600, now + 0.02);
        gain.gain.setValueAtTime(0.04, now);
        gain.gain.exponentialRampToValueAtTime(1e-4, now + 0.035);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(now);
        osc.stop(now + 0.035);
      } catch {
      }
    }
    toggleSound() {
      this.isEnabled = !this.isEnabled;
      try {
        if (typeof localStorage !== "undefined") {
          localStorage.setItem("dr_debug_sound_enabled", String(this.isEnabled));
        }
      } catch {
      }
      if (this.isEnabled) {
        this.playClickSound();
      }
      return this.isEnabled;
    }
    setEnabled(enabled) {
      this.isEnabled = enabled;
      try {
        if (typeof localStorage !== "undefined") {
          localStorage.setItem("dr_debug_sound_enabled", String(this.isEnabled));
        }
      } catch {
      }
    }
    getIsEnabled() {
      return this.isEnabled;
    }
    destroy() {
      if (this.ctx) {
        try {
          this.ctx.close().catch(() => {
          });
        } catch {
        }
        this.ctx = null;
      }
    }
  };

  // packages/ui/src/components/DockerDashboardView.ts
  var DockerDashboardView = class {
    element;
    getController;
    onLaunchDiagnosis;
    onShowGuide;
    activeContainerFilter = "all";
    activeLevelFilter = "all";
    searchQuery = "";
    autoScroll = true;
    statusBanner;
    instructionsCard;
    containerGrid;
    terminalEl;
    filterBar;
    searchInput;
    // State caching to prevent aggressive DOM recreation and layout jitter
    lastContainerSignature = "";
    lastRenderedLogsCount = -1;
    lastFilterSignature = "";
    lastInstructionsMode = null;
    constructor(options) {
      this.getController = options.getController;
      this.onLaunchDiagnosis = options.onLaunchDiagnosis;
      this.onShowGuide = options.onShowGuide;
      this.element = document.createElement("div");
      this.element.className = "dr-debug-docker-dashboard";
      this.render();
    }
    getElement() {
      return this.element;
    }
    render() {
      var _a, _b;
      this.element.innerHTML = "";
      this.statusBanner = document.createElement("div");
      this.statusBanner.className = "dr-debug-docker-header";
      this.statusBanner.innerHTML = `
      <div class="dr-debug-docker-status-left">
        <span class="dr-debug-docker-status-dot offline"></span>
        <div class="dr-debug-docker-status-info">
          <div class="dr-debug-docker-title">
            <span>Docker Engine Bridge</span>
            <span class="dr-debug-docker-badge badge-stopped">BRIDGE OFFLINE</span>
          </div>
          <div class="dr-debug-docker-sub">
            Checking local daemon connection...
          </div>
        </div>
      </div>
      <div class="dr-debug-docker-status-right">
        <div class="dr-debug-docker-stat-pill pill-containers">
          <strong>0</strong> <span>Containers</span>
        </div>
        <div class="dr-debug-docker-stat-pill pill-errors">
          <strong>0</strong> <span>Panics / Errors</span>
        </div>
        <button class="dr-debug-dock-btn-refresh" id="dr-debug-dock-refresh" title="Refresh containers">
          <svg viewBox="0 0 24 24" width="12" height="12" fill="none" stroke="currentColor" stroke-width="2"><path d="M23 4v6h-6M1 20v-6h6"/><path d="M3.51 9a9 9 0 0114.85-3.36L23 10M1 14l4.64 4.36A9 9 0 0020.49 15"/></svg>
        </button>
      </div>
    `;
      (_a = this.statusBanner.querySelector("#dr-debug-dock-refresh")) == null ? void 0 : _a.addEventListener("click", () => {
        const controller = this.getController();
        if (controller) {
          const client = controller.getDockerBridgeClient();
          if (client) {
            client.fetchContainers().then((c) => controller.setDockerContainers(c));
          } else {
            controller.connectDockerBridge();
          }
        }
        this.update();
      });
      this.element.appendChild(this.statusBanner);
      this.instructionsCard = document.createElement("div");
      this.instructionsCard.className = "dr-debug-docker-instructions-wrapper";
      this.element.appendChild(this.instructionsCard);
      const containerSection = document.createElement("div");
      containerSection.className = "dr-debug-docker-section";
      containerSection.innerHTML = `
      <div class="dr-debug-docker-section-title" style="display:flex; justify-content:space-between; align-items:center;">
        <div>
          <span>Host Containers</span>
          <span class="dr-debug-docker-hint">Click a container to isolate logs</span>
        </div>
        <button class="dr-debug-tab-guide-trigger" id="dr-debug-guide-btn-docker" title="What is Docker Tab? Click for guide" aria-label="Docker Guide">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round">
            <circle cx="12" cy="12" r="10"></circle>
            <line x1="12" y1="16" x2="12" y2="12"></line>
            <line x1="12" y1="8" x2="12.01" y2="8"></line>
          </svg>
          <span>Guide</span>
        </button>
      </div>
    `;
      (_b = containerSection.querySelector("#dr-debug-guide-btn-docker")) == null ? void 0 : _b.addEventListener("click", () => {
        var _a2;
        (_a2 = this.onShowGuide) == null ? void 0 : _a2.call(this);
      });
      this.containerGrid = document.createElement("div");
      this.containerGrid.className = "dr-debug-docker-grid";
      containerSection.appendChild(this.containerGrid);
      this.element.appendChild(containerSection);
      this.filterBar = document.createElement("div");
      this.filterBar.className = "dr-debug-docker-toolbar";
      this.renderToolbar();
      this.element.appendChild(this.filterBar);
      const terminalContainer = document.createElement("div");
      terminalContainer.className = "dr-debug-docker-terminal-wrapper";
      this.terminalEl = document.createElement("div");
      this.terminalEl.className = "dr-debug-docker-terminal";
      terminalContainer.appendChild(this.terminalEl);
      this.element.appendChild(terminalContainer);
      this.update();
    }
    renderToolbar() {
      var _a;
      this.filterBar.innerHTML = `
      <div class="dr-debug-docker-filters">
        <button class="dr-debug-dock-btn ${this.activeLevelFilter === "all" ? "active" : ""}" data-level="all">All Logs</button>
        <button class="dr-debug-dock-btn ${this.activeLevelFilter === "error" ? "active" : ""}" data-level="error">Panics & Errors</button>
        <button class="dr-debug-dock-btn ${this.activeLevelFilter === "warn" ? "active" : ""}" data-level="warn">Warnings</button>
      </div>
      <div class="dr-debug-docker-search-box">
        <input type="text" class="dr-debug-dock-search" placeholder="grep container logs (regex supported)..." value="${this.escapeHtml(this.searchQuery)}" />
        <label class="dr-debug-dock-autoscroll">
          <input type="checkbox" ${this.autoScroll ? "checked" : ""} />
          <span>Auto-scroll</span>
        </label>
        <button class="dr-debug-dock-action-btn" id="dr-debug-dock-clear" title="Clear buffer">Clear</button>
        <button class="dr-debug-dock-action-btn primary" id="dr-debug-dock-copy-ai" title="Copy incident prompt">Copy for AI</button>
      </div>
    `;
      this.filterBar.querySelectorAll(".dr-debug-dock-btn").forEach((btn) => {
        btn.addEventListener("click", (e) => {
          const target = e.currentTarget;
          const level = target.dataset.level || "all";
          this.activeLevelFilter = level;
          this.lastFilterSignature = "";
          this.lastRenderedLogsCount = -1;
          this.renderToolbar();
          this.renderTerminalLogs();
        });
      });
      this.searchInput = this.filterBar.querySelector(".dr-debug-dock-search");
      this.searchInput.addEventListener("input", () => {
        this.searchQuery = this.searchInput.value;
        this.lastFilterSignature = "";
        this.lastRenderedLogsCount = -1;
        this.renderTerminalLogs();
      });
      const autoscrollCb = this.filterBar.querySelector(".dr-debug-dock-autoscroll input");
      autoscrollCb.addEventListener("change", () => {
        this.autoScroll = autoscrollCb.checked;
      });
      (_a = this.filterBar.querySelector("#dr-debug-dock-clear")) == null ? void 0 : _a.addEventListener("click", () => {
        const controller = this.getController();
        if (controller) {
          const entries = controller.getDockerLogs();
          while (entries.length > 0) entries.pop();
        }
        this.lastRenderedLogsCount = -1;
        this.lastFilterSignature = "";
        this.update();
      });
      const copyAIBtn = this.filterBar.querySelector("#dr-debug-dock-copy-ai");
      if (copyAIBtn) {
        copyAIBtn.addEventListener("click", (e) => {
          e.preventDefault();
          e.stopPropagation();
          this.copyDockerPrompt(copyAIBtn);
        });
      }
    }
    update() {
      var _a;
      const controller = this.getController();
      const containers = (controller == null ? void 0 : controller.getDockerContainers()) || [];
      const logs = (controller == null ? void 0 : controller.getDockerLogs()) || [];
      const errorLogs = logs.filter((l) => l.level === "error");
      const bridgeStatus = (_a = controller == null ? void 0 : controller.getDockerBridgeClient()) == null ? void 0 : _a.getStatus();
      const isBridgeConnected = Boolean((bridgeStatus == null ? void 0 : bridgeStatus.connected) || containers.length > 0);
      const isDaemonRunning = Boolean((bridgeStatus == null ? void 0 : bridgeStatus.daemonRunning) ?? containers.length > 0);
      this.renderStatusBanner(isBridgeConnected, isDaemonRunning, containers.length, errorLogs.length);
      this.renderInstructions(isBridgeConnected, containers.length);
      this.renderContainerGrid(containers, logs);
      this.renderTerminalLogs();
    }
    renderStatusBanner(isBridgeConnected, isDaemonRunning, containerCount, errorCount) {
      var _a, _b;
      const isHttps = typeof window !== "undefined" && ((_a = window.location) == null ? void 0 : _a.protocol) === "https:";
      const subText = isBridgeConnected ? `Connected to local daemon via port 9229 \xB7 ${containerCount} containers discovered` : isHttps ? `Bridge offline. Run \`start-docker-bridge\` or reload the extension to stream.` : `Bridge disconnected. Run \`start-docker-bridge\` or \`npx @dr-debug/mcp\` to stream host containers.`;
      const dot = this.statusBanner.querySelector(".dr-debug-docker-status-dot");
      if (dot) {
        dot.className = `dr-debug-docker-status-dot ${isBridgeConnected ? "online" : "offline"}`;
      }
      const badge = this.statusBanner.querySelector(".dr-debug-docker-badge");
      if (badge) {
        badge.className = `dr-debug-docker-badge ${isDaemonRunning ? "badge-running" : "badge-stopped"}`;
        badge.textContent = isBridgeConnected ? isDaemonRunning ? "DAEMON ACTIVE" : "DAEMON STOPPED" : "BRIDGE OFFLINE";
      }
      const sub = this.statusBanner.querySelector(".dr-debug-docker-sub");
      if (sub && ((_b = sub.textContent) == null ? void 0 : _b.trim()) !== subText) {
        sub.textContent = subText;
      }
      const containerStrong = this.statusBanner.querySelector(".pill-containers strong");
      if (containerStrong && containerStrong.textContent !== String(containerCount)) {
        containerStrong.textContent = String(containerCount);
      }
      const errPill = this.statusBanner.querySelector(".pill-errors");
      if (errPill) {
        errPill.classList.toggle("alert", errorCount > 0);
        const errStrong = errPill.querySelector("strong");
        if (errStrong && errStrong.textContent !== String(errorCount)) {
          errStrong.textContent = String(errorCount);
        }
      }
    }
    renderInstructions(isBridgeConnected, containerCount) {
      var _a;
      const mode = isBridgeConnected && containerCount > 0 ? "connected" : "guide";
      if (this.lastInstructionsMode === mode && this.instructionsCard.innerHTML) {
        return;
      }
      this.lastInstructionsMode = mode;
      if (mode === "connected") {
        this.instructionsCard.innerHTML = `
        <div class="dr-debug-dock-connected-bar">
          <div style="display:flex; align-items:center; gap:8px;">
            <span class="dr-debug-dock-dot-live"></span>
            <span class="dr-debug-dock-connected-text">Streaming host containers via port 9229</span>
          </div>
          <button class="dr-debug-dock-toggle-help" id="dr-debug-toggle-dock-help">Connection Guide \u25BE</button>
        </div>
        <div class="dr-debug-dock-help-content" id="dr-debug-dock-help-content" style="display:none;">
          ${this.getInstructionsHtml()}
        </div>
      `;
        (_a = this.instructionsCard.querySelector("#dr-debug-toggle-dock-help")) == null ? void 0 : _a.addEventListener("click", () => {
          const content = this.instructionsCard.querySelector("#dr-debug-dock-help-content");
          if (content) {
            const isHidden = content.style.display === "none";
            content.style.display = isHidden ? "flex" : "none";
            const btn = this.instructionsCard.querySelector("#dr-debug-toggle-dock-help");
            if (btn) btn.textContent = isHidden ? "Hide Guide \u25B4" : "Connection Guide \u25BE";
          }
        });
      } else {
        this.instructionsCard.innerHTML = `
        <div class="dr-debug-dock-instructions-card">
          <div class="dr-debug-dock-guide-top">
            <div style="display:flex; align-items:center; gap:8px;">
              <span class="dr-debug-status-dot dot-sys"></span>
              <span class="dr-debug-dock-guide-title">Connect Your Host Docker to Dr. Debug</span>
            </div>
            <span class="dr-debug-dock-guide-badge">ZERO-CONFIG SETUP</span>
          </div>
          <div class="dr-debug-dock-guide-desc">
            Browser sandboxes cannot access host Docker sockets directly. Run the zero-install host daemon to stream active containers and correlate backend database panics / 5xx errors directly with client crashes:
          </div>
          ${this.getInstructionsHtml()}
        </div>
      `;
      }
      this.bindCopyCmd();
    }
    getInstructionsHtml() {
      return `
      <div class="dr-debug-dock-steps-grid">
        <div class="dr-debug-dock-step-box">
          <div class="dr-debug-dock-step-head">
            <span class="dr-debug-dock-step-badge">WAY 1</span>
            <span class="dr-debug-dock-step-label">Double-Click Launcher</span>
          </div>
          <div class="dr-debug-dock-step-text">Zero terminal typing. In downloaded package:</div>
          <div class="dr-debug-dock-launcher-box">
            <span>Windows: <code>start-docker-bridge.bat</code></span>
            <span>Mac/Linux: <code>./start-docker-bridge.sh</code></span>
          </div>
        </div>

        <div class="dr-debug-dock-step-box">
          <div class="dr-debug-dock-step-head">
            <span class="dr-debug-dock-step-badge">WAY 2</span>
            <span class="dr-debug-dock-step-label">Terminal (Zero Installation)</span>
          </div>
          <div class="dr-debug-dock-step-text">Run in any terminal with Node &gt;= 18:</div>
          <div class="dr-debug-dock-cmd-line">
            <code>npx @dr-debug/mcp</code>
            <button class="dr-debug-copy-cmd-btn" id="btn-copy-dock-cmd">Copy</button>
          </div>
        </div>
      </div>
      <div class="dr-debug-dock-step-footer">
        <span>The moment the bridge starts, this tab automatically turns green and streams your live containers.</span>
      </div>
    `;
    }
    bindCopyCmd() {
      const btn = this.instructionsCard.querySelector("#btn-copy-dock-cmd");
      if (btn) {
        bindCopyButton(btn, () => "npx @dr-debug/mcp");
      }
    }
    renderContainerGrid(containers, logs) {
      var _a, _b;
      const errCounts = logs.filter((l) => l.level === "error");
      const sig = `${this.activeContainerFilter}:${containers.length}:${containers.map((c) => {
        var _a2;
        return `${c.name}:${c.state}:${(_a2 = c.ports) == null ? void 0 : _a2.join(",")}`;
      }).join("|")}:${errCounts.length}`;
      if (this.lastContainerSignature === sig && this.containerGrid.innerHTML) {
        return;
      }
      this.lastContainerSignature = sig;
      this.containerGrid.innerHTML = "";
      const allErrors = errCounts.length;
      const allCard = document.createElement("div");
      allCard.className = `dr-debug-docker-card ${this.activeContainerFilter === "all" ? "selected" : ""}`;
      allCard.innerHTML = `
      <div class="dr-debug-card-top">
        <span class="dr-debug-card-name">All Containers</span>
        ${allErrors > 0 ? `<span class="dr-debug-err-badge">${allErrors}</span>` : ""}
      </div>
      <div class="dr-debug-card-desc">Combined host log stream (${logs.length} logs)</div>
    `;
      allCard.addEventListener("click", () => {
        this.activeContainerFilter = "all";
        this.lastContainerSignature = "";
        this.lastFilterSignature = "";
        this.lastRenderedLogsCount = -1;
        this.renderContainerGrid(containers, logs);
        this.renderTerminalLogs();
      });
      this.containerGrid.appendChild(allCard);
      if (containers.length === 0) {
        const emptyNote = document.createElement("div");
        emptyNote.className = "dr-debug-dock-empty-containers";
        emptyNote.innerHTML = `
        <span>No active containers detected in local Docker buffer.</span>
        <button class="dr-debug-btn-inline" id="dr-debug-dock-connect-btn">Connect Daemon</button>
      `;
        (_a = emptyNote.querySelector("#dr-debug-dock-connect-btn")) == null ? void 0 : _a.addEventListener("click", () => {
          var _a2;
          (_a2 = this.getController()) == null ? void 0 : _a2.connectDockerBridge();
          this.update();
        });
        this.containerGrid.appendChild(emptyNote);
        return;
      }
      for (const container of containers) {
        const containerErrors = logs.filter(
          (l) => l.containerName === container.name && l.level === "error"
        ).length;
        const card = document.createElement("div");
        card.className = `dr-debug-docker-card ${this.activeContainerFilter === container.name ? "selected" : ""}`;
        card.innerHTML = `
        <div class="dr-debug-card-top">
          <span class="dr-debug-card-name">${this.escapeHtml(container.name)}</span>
          <span class="dr-debug-card-state state-${container.state || "running"}">${container.state || "running"}</span>
        </div>
        <div class="dr-debug-card-image">${this.escapeHtml(container.image || "image")}</div>
        <div class="dr-debug-card-ports">${((_b = container.ports) == null ? void 0 : _b.join(", ")) || "no ports exposed"}</div>
        ${containerErrors > 0 ? `<div class="dr-debug-card-errors"><span class="dr-debug-status-dot dot-critical"></span> ${containerErrors} panic/error events</div>` : ""}
      `;
        card.addEventListener("click", () => {
          this.activeContainerFilter = container.name;
          this.lastContainerSignature = "";
          this.lastFilterSignature = "";
          this.lastRenderedLogsCount = -1;
          this.renderContainerGrid(containers, logs);
          this.renderTerminalLogs();
        });
        this.containerGrid.appendChild(card);
      }
    }
    renderTerminalLogs() {
      const controller = this.getController();
      if (!controller) return;
      const filterSig = `${this.activeContainerFilter}:${this.activeLevelFilter}:${this.searchQuery}`;
      const filterChanged = this.lastFilterSignature !== filterSig;
      this.lastFilterSignature = filterSig;
      const logs = controller.getDockerLogs({
        container: this.activeContainerFilter !== "all" ? this.activeContainerFilter : void 0,
        level: this.activeLevelFilter !== "all" ? this.activeLevelFilter : void 0,
        grep: this.searchQuery || void 0
      });
      if (!filterChanged && logs.length === this.lastRenderedLogsCount && this.terminalEl.innerHTML) {
        return;
      }
      if (filterChanged || logs.length < this.lastRenderedLogsCount || this.lastRenderedLogsCount < 0) {
        this.terminalEl.innerHTML = "";
        if (logs.length === 0) {
          this.terminalEl.innerHTML = `
          <div class="dr-debug-dock-term-empty">
            <span>No log output recorded for current filter criteria.</span>
          </div>
        `;
          this.lastRenderedLogsCount = 0;
          return;
        }
        for (const log of logs) {
          this.appendLogRow(log);
        }
      } else {
        const newLogs = logs.slice(this.lastRenderedLogsCount);
        for (const log of newLogs) {
          this.appendLogRow(log);
        }
      }
      this.lastRenderedLogsCount = logs.length;
      if (this.autoScroll) {
        this.terminalEl.scrollTop = this.terminalEl.scrollHeight;
      }
    }
    appendLogRow(log) {
      const row = document.createElement("div");
      row.className = `dr-debug-dock-log-row log-${log.level} stream-${log.stream}`;
      const timeStr = new Date(log.timestamp).toLocaleTimeString();
      row.innerHTML = `
      <span class="dr-debug-dock-time">${timeStr}</span>
      <span class="dr-debug-dock-container-tag">${this.escapeHtml(log.containerName)}</span>
      <span class="dr-debug-dock-stream-tag">[${log.stream}]</span>
      <span class="dr-debug-dock-msg">${this.highlightErrors(this.escapeHtml(log.message))}</span>
    `;
      if (log.level === "error") {
        const diagBtn = document.createElement("button");
        diagBtn.className = "dr-debug-dock-inline-diag";
        diagBtn.innerHTML = `<span>Diagnose</span>`;
        diagBtn.title = "Launch AI investigation for this container panic";
        diagBtn.addEventListener("click", (e) => {
          var _a;
          e.stopPropagation();
          const goal = `Diagnose container ${log.containerName} error and trace downstream frontend effects: "${log.message.slice(0, 140)}"`;
          (_a = this.onLaunchDiagnosis) == null ? void 0 : _a.call(this, goal);
        });
        row.appendChild(diagBtn);
      }
      this.terminalEl.appendChild(row);
    }
    renderOfflineState() {
      this.element.innerHTML = `
      <div class="dr-debug-dock-offline-box">
        <div class="dr-debug-dock-offline-icon" style="margin-bottom: 8px;">
          <svg viewBox="0 0 24 24" width="32" height="32" fill="none" stroke="currentColor" stroke-width="1.8"><rect x="2" y="7" width="20" height="14" rx="2"/><path d="M16 3H8v4h8V3z"/></svg>
        </div>
        <h3 class="dr-debug-dock-offline-title">Docker Substrate Daemon Offline</h3>
        <p class="dr-debug-dock-offline-desc">
          Connect your local Docker engine to stream backend container panics, database connection exhausts, and correlate them with frontend network timeouts.
        </p>
        <div class="dr-debug-dock-cmd-box">
          <code>npx -y @dr-debug/mcp</code>
          <button id="dr-debug-dock-copy-cmd">Copy</button>
        </div>
      </div>
    `;
      const btn = this.element.querySelector("#dr-debug-dock-copy-cmd");
      if (btn) {
        bindCopyButton(btn, () => "npx -y @dr-debug/mcp");
      }
    }
    async copyDockerPrompt(btn) {
      const controller = this.getController();
      if (!controller) return;
      const containers = controller.getDockerContainers();
      const logs = controller.getDockerLogs({ tail: 40 });
      const errors = logs.filter((l) => l.level === "error");
      const prompt = [
        "# Docker Container Substrate Telemetry Brief",
        `Timestamp: ${(/* @__PURE__ */ new Date()).toISOString()}`,
        `Total Containers: ${containers.length} | Errors Recorded: ${errors.length}`,
        "",
        "## Active Containers:",
        containers.length > 0 ? containers.map((c) => {
          var _a;
          return `- [${c.state || "running"}] **${c.name}** (${c.image}) \u2192 ports: ${((_a = c.ports) == null ? void 0 : _a.join(", ")) || "none"}`;
        }).join("\n") : "No containers listed.",
        "",
        "## Recent Container Errors & Panics:",
        errors.length > 0 ? errors.map((e) => `[${new Date(e.timestamp).toLocaleTimeString()}] [${e.containerName}] (${e.stream}) ${e.message}`).join("\n") : "Zero container panics recorded in current buffer.",
        "",
        "## Recent Host Container Log Excerpt:",
        "```",
        logs.map((l) => `[${new Date(l.timestamp).toLocaleTimeString()}] [${l.containerName}] ${l.message}`).join("\n"),
        "```"
      ].join("\n");
      const ok = await copyToClipboard(prompt);
      if (ok) {
        const orig = btn.innerHTML;
        btn.innerHTML = "<span>Copied!</span>";
        btn.classList.add("copied");
        setTimeout(() => {
          btn.innerHTML = orig;
          btn.classList.remove("copied");
        }, 2e3);
      }
    }
    highlightErrors(text) {
      return text.replace(/(FATAL|PANIC|CRITICAL)/gi, '<strong class="dr-debug-log-fatal">$1</strong>').replace(/(ERROR|FAIL|EXCEPTION)/gi, '<span class="dr-debug-log-error">$1</span>').replace(/(WARN(?:ING)?)/gi, '<span class="dr-debug-log-warn">$1</span>');
    }
    escapeHtml(str) {
      return (str || "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
    }
  };

  // packages/ui/src/components/ErrorDashboardView.ts
  var ErrorDashboardView = class {
    element;
    matrixContainer;
    chartContainer;
    toolbarContainer;
    filterBar;
    errorListContainer;
    inspectorContainer;
    viewMode = "matrix";
    activeFilter = "all";
    activeMatrixCellKey = null;
    searchQuery = "";
    selectedErrorId = null;
    lastRenderedInspectorId = null;
    getController;
    constructor(options) {
      this.getController = options.getController;
      this.element = document.createElement("div");
      this.element.className = "dr-debug-error-dashboard";
      const header = document.createElement("div");
      header.className = "dr-debug-err-header";
      header.innerHTML = `
      <div class="dr-debug-err-title">
        <span class="dr-debug-status-dot dot-critical"></span>
        <span style="font-weight:700; letter-spacing:-0.2px;">Diagnostics & Error Matrix</span>
        <button class="dr-debug-tab-guide-trigger" id="dr-debug-guide-btn-errors" title="What is Error Matrix? Click for guide" aria-label="Error Matrix Guide">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round">
            <circle cx="12" cy="12" r="10"></circle>
            <line x1="12" y1="16" x2="12" y2="12"></line>
            <line x1="12" y1="8" x2="12.01" y2="8"></line>
          </svg>
          <span>Guide</span>
        </button>
      </div>
      <div id="dr-debug-err-stats" class="dr-debug-err-stats">
        <span class="dr-debug-stat-chip chip-5xx">0 5xx</span>
        <span class="dr-debug-stat-chip chip-4xx">0 4xx</span>
        <span class="dr-debug-stat-chip chip-js">0 JS</span>
        <span class="dr-debug-stat-chip chip-doc">0 Docker</span>
      </div>
    `;
      const guideBtn = header.querySelector("#dr-debug-guide-btn-errors");
      guideBtn == null ? void 0 : guideBtn.addEventListener("click", () => {
        var _a;
        (_a = options.onShowGuide) == null ? void 0 : _a.call(options);
      });
      this.toolbarContainer = document.createElement("div");
      this.toolbarContainer.className = "dr-debug-matrix-toolbar";
      this.renderToolbar();
      this.matrixContainer = document.createElement("div");
      this.matrixContainer.className = "dr-debug-2d-matrix";
      this.chartContainer = document.createElement("div");
      this.chartContainer.className = "dr-debug-chart-wrapper";
      this.chartContainer.style.display = "none";
      this.filterBar = document.createElement("div");
      this.filterBar.className = "dr-debug-err-filter-bar";
      this.renderFilterButtons();
      const mainView = document.createElement("div");
      mainView.className = "dr-debug-err-main-view";
      this.errorListContainer = document.createElement("div");
      this.errorListContainer.className = "dr-debug-err-list";
      this.inspectorContainer = document.createElement("div");
      this.inspectorContainer.className = "dr-debug-err-inspector";
      this.inspectorContainer.style.display = "none";
      mainView.appendChild(this.errorListContainer);
      mainView.appendChild(this.inspectorContainer);
      this.element.appendChild(header);
      this.element.appendChild(this.toolbarContainer);
      this.element.appendChild(this.matrixContainer);
      this.element.appendChild(this.chartContainer);
      this.element.appendChild(this.filterBar);
      this.element.appendChild(mainView);
    }
    getElement() {
      return this.element;
    }
    renderToolbar() {
      this.toolbarContainer.innerHTML = `
      <div class="dr-debug-mode-toggle">
        <button id="btn-mode-matrix" class="dr-debug-mode-btn ${this.viewMode === "matrix" ? "active" : ""}">
          <span>Grid View</span>
        </button>
        <button id="btn-mode-stream" class="dr-debug-mode-btn ${this.viewMode === "stream" ? "active" : ""}">
          <span>Timeline View</span>
        </button>
      </div>
      <div class="dr-debug-search-box">
        <input type="text" class="dr-debug-search-input" placeholder="Filter errors, URLs, stack traces..." value="${this.escapeHtml(this.searchQuery)}" />
      </div>
      <button id="btn-clear-matrix" class="dr-debug-copy-inline-btn" title="Clear all recorded errors and metrics" style="margin-left:auto;">
        <span>Clear</span>
      </button>
    `;
      const btnMatrix = this.toolbarContainer.querySelector("#btn-mode-matrix");
      const btnStream = this.toolbarContainer.querySelector("#btn-mode-stream");
      const btnClear = this.toolbarContainer.querySelector("#btn-clear-matrix");
      const searchInput = this.toolbarContainer.querySelector(".dr-debug-search-input");
      btnMatrix == null ? void 0 : btnMatrix.addEventListener("click", () => {
        this.viewMode = "matrix";
        this.matrixContainer.style.display = "flex";
        this.chartContainer.style.display = "none";
        this.renderToolbar();
        this.update();
      });
      btnStream == null ? void 0 : btnStream.addEventListener("click", () => {
        this.viewMode = "stream";
        this.matrixContainer.style.display = "none";
        this.chartContainer.style.display = "flex";
        this.renderToolbar();
        this.update();
      });
      btnClear == null ? void 0 : btnClear.addEventListener("click", () => {
        const controller = this.getController();
        if (controller) {
          controller.clear();
          this.selectedErrorId = null;
          this.inspectorContainer.style.display = "none";
          this.update();
        }
      });
      searchInput == null ? void 0 : searchInput.addEventListener("input", (e) => {
        this.searchQuery = e.target.value;
        this.update();
      });
    }
    renderFilterButtons() {
      const filters = [
        { id: "all", label: "All Anomalies", dotClass: "dot-critical" },
        { id: "5xx", label: "HTTP 5xx", dotClass: "dot-5xx" },
        { id: "4xx", label: "HTTP 4xx", dotClass: "dot-4xx" },
        { id: "console", label: "Runtime JS", dotClass: "dot-js" },
        { id: "docker", label: "Docker Logs", dotClass: "dot-docker" },
        { id: "system", label: "System / Heap", dotClass: "dot-sys" }
      ];
      this.filterBar.innerHTML = "";
      filters.forEach((f) => {
        const btn = document.createElement("button");
        btn.className = `dr-debug-filter-btn ${this.activeFilter === f.id && !this.activeMatrixCellKey ? "active" : ""}`;
        btn.innerHTML = `<span class="dr-debug-status-dot ${f.dotClass}"></span> <span>${f.label}</span>`;
        btn.addEventListener("click", () => {
          this.activeFilter = f.id;
          this.activeMatrixCellKey = null;
          this.renderFilterButtons();
          this.update();
        });
        this.filterBar.appendChild(btn);
      });
    }
    update() {
      var _a, _b, _c, _d, _e;
      const controller = this.getController();
      if (!controller) return;
      const state = controller.getSnapshot();
      const matrix = computeDiagnosticMatrix(state);
      this.renderMatrixGrid(matrix);
      const http5xxCount = state.network.records.filter((r) => r.status && r.status >= 500 || r.isFailed && (!r.status || r.status === 0)).length;
      const http4xxCount = state.network.records.filter((r) => r.status && r.status >= 400 && r.status < 500).length;
      const consoleCount = state.console.entries.filter((e) => e.level === "error").length;
      const dockerCount = (((_a = state.docker) == null ? void 0 : _a.logs) || []).filter((l) => l.level === "error").length;
      const statsEl = this.element.querySelector("#dr-debug-err-stats");
      if (statsEl) {
        statsEl.innerHTML = `
        <span class="dr-debug-stat-chip chip-5xx" title="Filter HTTP 5xx">${http5xxCount} 5xx</span>
        <span class="dr-debug-stat-chip chip-4xx" title="Filter HTTP 4xx">${http4xxCount} 4xx</span>
        <span class="dr-debug-stat-chip chip-js" title="Filter JS Exceptions">${consoleCount} JS</span>
        <span class="dr-debug-stat-chip chip-doc" title="Filter Docker Panics">${dockerCount} Docker</span>
      `;
        (_b = statsEl.querySelector(".chip-5xx")) == null ? void 0 : _b.addEventListener("click", () => {
          this.activeFilter = "5xx";
          this.activeMatrixCellKey = null;
          this.renderFilterButtons();
          this.update();
        });
        (_c = statsEl.querySelector(".chip-4xx")) == null ? void 0 : _c.addEventListener("click", () => {
          this.activeFilter = "4xx";
          this.activeMatrixCellKey = null;
          this.renderFilterButtons();
          this.update();
        });
        (_d = statsEl.querySelector(".chip-js")) == null ? void 0 : _d.addEventListener("click", () => {
          this.activeFilter = "console";
          this.activeMatrixCellKey = null;
          this.renderFilterButtons();
          this.update();
        });
        (_e = statsEl.querySelector(".chip-doc")) == null ? void 0 : _e.addEventListener("click", () => {
          this.activeFilter = "docker";
          this.activeMatrixCellKey = null;
          this.renderFilterButtons();
          this.update();
        });
      }
      const histogram = controller.getErrorHistogram(12);
      this.renderHistogram(histogram);
      this.renderErrorList(state);
      if (this.selectedErrorId) {
        if (this.lastRenderedInspectorId !== this.selectedErrorId || !this.inspectorContainer.innerHTML) {
          this.renderInspector(this.selectedErrorId, state);
          this.lastRenderedInspectorId = this.selectedErrorId;
        }
        this.inspectorContainer.style.display = "flex";
      } else {
        this.lastRenderedInspectorId = null;
        this.inspectorContainer.style.display = "none";
      }
    }
    renderMatrixGrid(matrix) {
      const substrates = [
        { id: "network", label: "NETWORK" },
        { id: "console", label: "RUNTIME JS" },
        { id: "docker", label: "DOCKER" },
        { id: "system", label: "SYSTEM" }
      ];
      const severities = [
        { id: "critical", label: "Critical", dotClass: "dot-critical" },
        { id: "high", label: "High", dotClass: "dot-high" },
        { id: "notice", label: "Notice", dotClass: "dot-notice" }
      ];
      let html = `
      <table class="dr-debug-matrix-table">
        <thead>
          <tr>
            <th class="dr-debug-matrix-th" style="text-align:left; width:68px;">SEVERITY</th>
    `;
      substrates.forEach((sub) => {
        html += `<th class="dr-debug-matrix-th">${sub.label}</th>`;
      });
      html += `</tr></thead><tbody>`;
      severities.forEach((sev) => {
        html += `<tr><td class="dr-debug-matrix-row-label"><span class="dr-debug-status-dot ${sev.dotClass}"></span> <span>${sev.label}</span></td>`;
        substrates.forEach((sub) => {
          const key = `${sub.id}:${sev.id}`;
          const cell = matrix.cells[key] || { count: 0 };
          const hasErrors = cell.count > 0;
          const isActive = this.activeMatrixCellKey === key;
          const countClass = cell.count > 0 ? sev.id : "zero";
          html += `
          <td class="dr-debug-matrix-cell sev-${sev.id} ${hasErrors ? "has-errors" : ""} ${isActive ? "active-filter" : ""}" data-cell-key="${key}" title="Click to filter by ${sev.label} ${sub.label}">
            <div class="dr-debug-cell-count ${countClass}">${cell.count > 0 ? cell.count : "\u2014"}</div>
            <div class="dr-debug-cell-sub">${sub.id}</div>
          </td>
        `;
        });
        html += `</tr>`;
      });
      html += `</tbody></table>`;
      this.matrixContainer.innerHTML = html;
      this.matrixContainer.querySelectorAll(".dr-debug-matrix-cell").forEach((el) => {
        el.addEventListener("click", () => {
          const key = el.getAttribute("data-cell-key");
          if (!key) return;
          if (this.activeMatrixCellKey === key) {
            this.activeMatrixCellKey = null;
          } else {
            this.activeMatrixCellKey = key;
          }
          this.renderFilterButtons();
          this.update();
        });
      });
    }
    renderHistogram(buckets) {
      const maxVal = Math.max(...buckets.map((b) => b.total), 3);
      let html = `
      <div class="dr-debug-hist-title">
        <span>Timeline Frequency</span>
        <span class="dr-debug-hist-count">${buckets.length} Windows</span>
      </div>
      <div class="dr-debug-histogram">
    `;
      buckets.forEach((b) => {
        const heightPct = Math.max(8, Math.round(b.total / maxVal * 100));
        const hasErrors = b.total > 0;
        const activeClass = hasErrors ? "has-errors" : "";
        let barSegments = "";
        if (b.total > 0) {
          const p5xx = Math.round(b.http5xx / b.total * 100);
          const p4xx = Math.round(b.http4xx / b.total * 100);
          const pJs = Math.round(b.consoleErrors / b.total * 100);
          const pDoc = Math.round(b.dockerErrors / b.total * 100);
          barSegments = `
          ${p5xx > 0 ? `<div style="height:${p5xx}%; background:#f43f5e;" title="${b.http5xx} 5xx"></div>` : ""}
          ${p4xx > 0 ? `<div style="height:${p4xx}%; background:#f59e0b;" title="${b.http4xx} 4xx"></div>` : ""}
          ${pJs > 0 ? `<div style="height:${pJs}%; background:#ec4899;" title="${b.consoleErrors} JS Errors"></div>` : ""}
          ${pDoc > 0 ? `<div style="height:${pDoc}%; background:#818cf8;" title="${b.dockerErrors} Docker Panics"></div>` : ""}
        `;
        } else {
          barSegments = `<div style="height:100%; background:rgba(56,189,248,0.15);"></div>`;
        }
        html += `
        <div class="dr-debug-hist-col" title="${b.label} \u2014 Total: ${b.total} errors">
          <div class="dr-debug-hist-bar ${activeClass}" style="height:${heightPct}%;">
            ${barSegments}
          </div>
          <span class="dr-debug-hist-label">${b.label.slice(3)}</span>
        </div>
      `;
      });
      html += `</div>`;
      this.chartContainer.innerHTML = html;
    }
    renderErrorList(state) {
      var _a;
      const items = [];
      state.network.records.forEach((r) => {
        if (r.status && r.status >= 500) {
          items.push({
            id: r.id,
            type: "5xx",
            substrate: "network",
            severity: "critical",
            title: `${r.method} ${r.url}`,
            subtitle: `Status ${r.status} ${r.statusText || "Server Error"} \xB7 ${Math.round(r.duration || 0)}ms`,
            timestamp: r.startTime,
            badge: `500 Server Error`,
            raw: r
          });
        } else if (r.status && r.status >= 400) {
          items.push({
            id: r.id,
            type: "4xx",
            substrate: "network",
            severity: "high",
            title: `${r.method} ${r.url}`,
            subtitle: `Status ${r.status} ${r.statusText || "Client Error"} \xB7 ${Math.round(r.duration || 0)}ms`,
            timestamp: r.startTime,
            badge: `${r.status} Client Error`,
            raw: r
          });
        } else if (r.isFailed) {
          items.push({
            id: r.id,
            type: "5xx",
            substrate: "network",
            severity: "critical",
            title: `${r.method} ${r.url}`,
            subtitle: `Network Error / Connection Refused \xB7 ${Math.round(r.duration || 0)}ms`,
            timestamp: r.startTime,
            badge: `Network Error`,
            raw: r
          });
        } else if (r.isSlow) {
          items.push({
            id: r.id,
            type: "4xx",
            substrate: "network",
            severity: "notice",
            title: `${r.method} ${r.url}`,
            subtitle: `Slow Latency Bottleneck \xB7 ${Math.round(r.duration || 0)}ms`,
            timestamp: r.startTime,
            badge: `Slow Network`,
            raw: r
          });
        }
      });
      state.console.entries.forEach((e) => {
        if (e.level === "error") {
          const isCritical = e.count > 3 || e.stack && e.stack.includes("Uncaught");
          items.push({
            id: e.id,
            type: "console",
            substrate: "console",
            severity: isCritical ? "critical" : "high",
            title: e.message,
            subtitle: `${e.type} (Count: ${e.count}) \xB7 ${e.stack ? e.stack.split("\n")[1] || "" : ""}`,
            timestamp: e.timestamp,
            badge: `JS Exception`,
            raw: e
          });
        } else if (e.level === "warn") {
          items.push({
            id: e.id,
            type: "console",
            substrate: "console",
            severity: "notice",
            title: e.message,
            subtitle: `Warning \xB7 Count: ${e.count}`,
            timestamp: e.timestamp,
            badge: `JS Warning`,
            raw: e
          });
        }
      });
      (((_a = state.docker) == null ? void 0 : _a.logs) || []).forEach((d) => {
        if (d.level === "error") {
          items.push({
            id: d.id,
            type: "docker",
            substrate: "docker",
            severity: "critical",
            title: `[${d.containerName}] ${d.message}`,
            subtitle: `Stream: ${d.stream} \xB7 Level: ERROR`,
            timestamp: d.timestamp,
            badge: `Docker Panic`,
            raw: d
          });
        } else if (d.level === "warn") {
          items.push({
            id: d.id,
            type: "docker",
            substrate: "docker",
            severity: "high",
            title: `[${d.containerName}] ${d.message}`,
            subtitle: `Stream: ${d.stream} \xB7 Level: WARN`,
            timestamp: d.timestamp,
            badge: `Docker Warning`,
            raw: d
          });
        }
      });
      if (state.memory && state.memory.heapUsagePercent && state.memory.heapUsagePercent > 80) {
        items.push({
          id: "mem_leak_anomaly",
          type: "system",
          substrate: "system",
          severity: state.memory.heapUsagePercent > 90 ? "critical" : "high",
          title: `High Heap Memory Saturation (${state.memory.heapUsagePercent}%)`,
          subtitle: `Used: ${Math.round((state.memory.usedJSHeapSize || 0) / (1024 * 1024))}MB \xB7 Total: ${Math.round((state.memory.totalJSHeapSize || 0) / (1024 * 1024))}MB`,
          timestamp: state.memory.timestamp,
          badge: `Memory Anomaly`,
          raw: state.memory
        });
      }
      items.sort((a, b) => b.timestamp - a.timestamp);
      const filtered = items.filter((item) => {
        if (this.activeMatrixCellKey) {
          const [sub, sev] = this.activeMatrixCellKey.split(":");
          if (item.substrate !== sub || item.severity !== sev) return false;
        }
        if (this.activeFilter !== "all") {
          if (this.activeFilter === "5xx" && item.type !== "5xx") return false;
          if (this.activeFilter === "4xx" && item.type !== "4xx") return false;
          if (this.activeFilter === "console" && item.type !== "console") return false;
          if (this.activeFilter === "docker" && item.type !== "docker") return false;
          if (this.activeFilter === "system" && item.type !== "system") return false;
        }
        if (this.searchQuery.trim()) {
          const q = this.searchQuery.toLowerCase();
          const matchTitle = (item.title || "").toLowerCase().includes(q);
          const matchSub = (item.subtitle || item.message || "").toLowerCase().includes(q);
          if (!matchTitle && !matchSub) return false;
        }
        return true;
      });
      this.errorListContainer.innerHTML = "";
      if (filtered.length === 0) {
        this.errorListContainer.innerHTML = `
        <div class="dr-debug-err-empty">
          <div>No errors matching current matrix filter.</div>
          <div class="dr-debug-err-empty-sub">Substrates healthy and within normal operating parameters.</div>
        </div>
      `;
        this.selectedErrorId = null;
        this.inspectorContainer.style.display = "none";
        return;
      }
      if (this.selectedErrorId && !filtered.some((item) => item.id === this.selectedErrorId)) {
        this.selectedErrorId = null;
      }
      if (!this.selectedErrorId && this.activeMatrixCellKey && filtered.length > 0) {
        this.selectedErrorId = filtered[0].id;
      }
      filtered.forEach((item) => {
        const card = document.createElement("div");
        const isSelected = this.selectedErrorId === item.id;
        card.className = `dr-debug-err-card type-${item.type} ${isSelected ? "selected" : ""}`;
        card.setAttribute("data-id", item.id);
        const timeAgo = this.formatTimeAgo(item.timestamp);
        const dotColorClass = item.severity === "critical" ? "dot-critical" : item.severity === "high" ? "dot-high" : "dot-notice";
        const badgeText = item.badge || item.type.toUpperCase();
        const subtitleText = item.subtitle || item.message || "";
        card.innerHTML = `
        <div class="dr-debug-err-card-header">
          <div style="display:flex; align-items:center; gap:5px;">
            <span class="dr-debug-status-dot ${dotColorClass}"></span>
            <span class="dr-debug-err-badge badge-${item.type}">${this.escapeHtml(badgeText)}</span>
          </div>
          <span class="dr-debug-err-time">${timeAgo}</span>
        </div>
        <div class="dr-debug-err-card-title">${this.escapeHtml(item.title)}</div>
        <div class="dr-debug-err-card-subtitle">${this.escapeHtml(subtitleText)}</div>
      `;
        card.addEventListener("click", () => {
          this.selectedErrorId = item.id;
          this.renderErrorList(state);
          this.renderInspector(item.id, state);
        });
        this.errorListContainer.appendChild(card);
      });
    }
    renderInspector(targetId, state) {
      var _a;
      const controller = this.getController();
      if (!controller) return;
      const networkReq = state.network.records.find((r) => r.id === targetId);
      const consoleErr = state.console.entries.find((e) => e.id === targetId);
      const dockerLog = (((_a = state.docker) == null ? void 0 : _a.logs) || []).find((d) => d.id === targetId);
      const isMem = targetId === "mem_leak_anomaly";
      this.inspectorContainer.style.display = "flex";
      this.inspectorContainer.innerHTML = "";
      const inspHeader = document.createElement("div");
      inspHeader.className = "dr-debug-insp-header";
      let titleText = "Incident Inspection";
      let statusBadge = "ERROR";
      if (networkReq) {
        titleText = `${networkReq.method} ${networkReq.url}`;
        statusBadge = `HTTP ${networkReq.status || "FAILED"}`;
      } else if (consoleErr) {
        titleText = consoleErr.message;
        statusBadge = consoleErr.type.toUpperCase();
      } else if (dockerLog) {
        titleText = `[${dockerLog.containerName}] ${dockerLog.message}`;
        statusBadge = "DOCKER";
      } else if (isMem) {
        titleText = "Heap Memory Saturation";
        statusBadge = "MEMORY";
      }
      inspHeader.innerHTML = `
      <div style="flex:1; min-width:0;">
        <div class="dr-debug-insp-badge">${statusBadge}</div>
        <div class="dr-debug-insp-title">${this.escapeHtml(titleText)}</div>
      </div>
    `;
      const closeInspBtn = document.createElement("button");
      closeInspBtn.className = "dr-debug-close-btn";
      closeInspBtn.innerHTML = "\u2715";
      closeInspBtn.title = "Close Inspector";
      closeInspBtn.addEventListener("click", () => {
        this.selectedErrorId = null;
        this.inspectorContainer.style.display = "none";
        this.update();
      });
      inspHeader.appendChild(closeInspBtn);
      const actionToolbar = document.createElement("div");
      actionToolbar.className = "dr-debug-insp-actions";
      const copyAIBtn = document.createElement("button");
      copyAIBtn.className = "dr-debug-btn-primary-glow";
      copyAIBtn.innerHTML = `<span>Copy for AI</span>`;
      copyAIBtn.title = "Copy surgical debug prompt (Ponytail Protocol \u2014 80% Token Saver) ready to paste into Claude Code or Antigravity";
      bindCopyButton(copyAIBtn, () => controller.getUnifiedAIDebugPrompt(targetId), {
        successText: "Copied AI Prompt!",
        durationMs: 2500
      });
      actionToolbar.appendChild(copyAIBtn);
      if (networkReq) {
        const replayBtn = document.createElement("button");
        replayBtn.className = "dr-debug-btn-replay";
        replayBtn.innerHTML = `<span>Replay Request</span>`;
        replayBtn.title = "Re-fetch this exact endpoint in real-time to check current server state";
        replayBtn.addEventListener("click", async () => {
          var _a2;
          replayBtn.innerHTML = `<span>Replaying...</span>`;
          try {
            const res = await fetch(networkReq.url, {
              method: networkReq.method,
              headers: networkReq.requestHeaders
            });
            replayBtn.innerHTML = `<span>Status: ${res.status}</span>`;
          } catch (err) {
            replayBtn.innerHTML = `<span>Failed: ${(_a2 = err.message) == null ? void 0 : _a2.slice(0, 15)}</span>`;
          }
          setTimeout(() => {
            replayBtn.innerHTML = `<span>Replay Request</span>`;
          }, 3e3);
        });
        actionToolbar.appendChild(replayBtn);
        const mockBtn = document.createElement("button");
        mockBtn.className = "dr-debug-btn-mock";
        mockBtn.innerHTML = `<span>Mock 200 OK</span>`;
        mockBtn.title = "Inject a mock 200 response rule to test frontend resilience";
        mockBtn.addEventListener("click", () => {
          controller.mockNetworkResponse(networkReq.url, 200, JSON.stringify({ status: "ok", mocked: true }));
          mockBtn.innerHTML = `<span>Mocked Active!</span>`;
          setTimeout(() => {
            mockBtn.innerHTML = `<span>Mock 200 OK</span>`;
          }, 2500);
        });
        actionToolbar.appendChild(mockBtn);
        const curlBtn = document.createElement("button");
        curlBtn.className = "dr-debug-btn-curl";
        curlBtn.innerHTML = `<span>Copy cURL</span>`;
        curlBtn.title = "Copy exact executable curl command for terminal reproduction";
        bindCopyButton(curlBtn, () => generateCurlCommand(networkReq), {
          successText: "Copied cURL!",
          durationMs: 2e3
        });
        actionToolbar.appendChild(curlBtn);
      }
      const synthBtn = document.createElement("button");
      synthBtn.className = "dr-debug-btn-synth";
      synthBtn.innerHTML = `<span>Synthesize Test</span>`;
      synthBtn.title = "Generate Playwright reproduction test script";
      bindCopyButton(synthBtn, () => {
        var _a2;
        const mockResult = {
          goal: "Incident Reproduction",
          status: "resolved",
          diagnosis: titleText,
          rootCause: "Incident under diagnosis",
          confidence: 0.95,
          steps: [],
          durationMs: 0,
          finalMemory: ""
        };
        return TestSynthesizer.synthesizePlaywright(
          mockResult,
          ((_a2 = controller.getInteractionReplay) == null ? void 0 : _a2.call(controller)) || [],
          networkReq
        );
      }, {
        successText: "Copied Playwright Test!",
        durationMs: 2500
      });
      actionToolbar.appendChild(synthBtn);
      const copyJsonBtn = document.createElement("button");
      copyJsonBtn.className = "dr-debug-copy-inline-btn";
      copyJsonBtn.innerHTML = `<span>JSON</span>`;
      bindCopyButton(copyJsonBtn, () => {
        const payload = networkReq || consoleErr || dockerLog || state.memory;
        return payload ? JSON.stringify(payload, null, 2) : "";
      }, {
        successText: "Copied!",
        durationMs: 2e3
      });
      actionToolbar.appendChild(copyJsonBtn);
      const body = document.createElement("div");
      body.className = "dr-debug-insp-body";
      if (networkReq) {
        const explainer = getHttpStatusExplainer(networkReq.status || 0);
        const rfcClass = networkReq.status && networkReq.status >= 500 ? "" : "type-4xx";
        body.innerHTML += `
        <div class="dr-debug-rfc-box ${rfcClass}">
          <div class="dr-debug-rfc-title"><span class="dr-debug-status-dot dot-high"></span> <span>${this.escapeHtml(explainer.title)}</span></div>
          <div class="dr-debug-rfc-desc">${this.escapeHtml(explainer.explanation)}</div>
          <div class="dr-debug-rfc-rec">Recommended Fix: ${this.escapeHtml(explainer.recommendation)}</div>
        </div>
      `;
        const curlCmd = generateCurlCommand(networkReq);
        body.innerHTML += `
        <div class="dr-debug-insp-section">
          <div class="dr-debug-insp-sec-title">Terminal Reproduction Command (cURL)</div>
          <pre class="dr-debug-curl-preview">${this.escapeHtml(curlCmd)}</pre>
        </div>
      `;
        const reqHeaders = networkReq.requestHeaders || {};
        const hasReqHeaders = Object.keys(reqHeaders).length > 0;
        body.innerHTML += `
        <div class="dr-debug-insp-section">
          <div class="dr-debug-insp-sec-title">Request Headers</div>
          <pre class="dr-debug-code-box">${hasReqHeaders ? this.escapeHtml(JSON.stringify(reqHeaders, null, 2)) : "None recorded"}</pre>
        </div>
      `;
        body.innerHTML += `
        <div class="dr-debug-insp-section">
          <div class="dr-debug-insp-sec-title">Request Body / Payload</div>
          <pre class="dr-debug-code-box">${networkReq.requestBodyPreview ? this.escapeHtml(this.prettyJsonOrRaw(networkReq.requestBodyPreview)) : "No request body sent"}</pre>
        </div>
      `;
        const resHeaders = networkReq.responseHeaders || {};
        const hasResHeaders = Object.keys(resHeaders).length > 0;
        body.innerHTML += `
        <div class="dr-debug-insp-section">
          <div class="dr-debug-insp-sec-title">Response Headers</div>
          <pre class="dr-debug-code-box">${hasResHeaders ? this.escapeHtml(JSON.stringify(resHeaders, null, 2)) : "None recorded"}</pre>
        </div>
      `;
        body.innerHTML += `
        <div class="dr-debug-insp-section">
          <div class="dr-debug-insp-sec-title">Response Body / Error Payload</div>
          <pre class="dr-debug-code-box error-highlight">${networkReq.responseBodyPreview ? this.escapeHtml(this.prettyJsonOrRaw(networkReq.responseBodyPreview)) : networkReq.error ? this.escapeHtml(networkReq.error) : "Empty response body"}</pre>
        </div>
      `;
      } else if (consoleErr) {
        body.innerHTML += `
        <div class="dr-debug-insp-section">
          <div class="dr-debug-insp-sec-title">Error Message</div>
          <pre class="dr-debug-code-box error-highlight">${this.escapeHtml(consoleErr.message)}</pre>
        </div>
      `;
        if (consoleErr.parsedStack && consoleErr.parsedStack.length > 0) {
          let framesHtml = '<div class="dr-debug-frame-list">';
          consoleErr.parsedStack.forEach((frame) => {
            const fn = frame.filename || "unknown";
            const isUserCode = !fn.includes("node_modules") && !fn.includes("chrome-extension");
            const tagClass = isUserCode ? "tag-user" : "tag-vendor";
            const tagLabel = isUserCode ? "App Code" : "Vendor";
            framesHtml += `
            <div class="dr-debug-frame-item ${isUserCode ? "user-code" : ""}">
              <div>
                <span class="dr-debug-frame-fn">${this.escapeHtml(frame.functionName || "<anonymous>")}</span>
                <div class="dr-debug-frame-loc">${this.escapeHtml(fn)}:${frame.lineno || 0}:${frame.colno || 0}</div>
              </div>
              <span class="dr-debug-frame-tag ${tagClass}">${tagLabel}</span>
            </div>
          `;
          });
          framesHtml += "</div>";
          body.innerHTML += `
          <div class="dr-debug-insp-section">
            <div class="dr-debug-insp-sec-title">Demangled Call Frames</div>
            ${framesHtml}
          </div>
        `;
        } else if (consoleErr.stack) {
          body.innerHTML += `
          <div class="dr-debug-insp-section">
            <div class="dr-debug-insp-sec-title">Call Stack Trace</div>
            <pre class="dr-debug-code-box">${this.escapeHtml(consoleErr.stack)}</pre>
          </div>
        `;
        }
      } else if (dockerLog) {
        body.innerHTML += `
        <div class="dr-debug-insp-section">
          <div class="dr-debug-insp-sec-title">Container Log Entry</div>
          <pre class="dr-debug-code-box error-highlight">${this.escapeHtml(dockerLog.message)}</pre>
        </div>
        <div class="dr-debug-insp-section">
          <div class="dr-debug-insp-sec-title">Container Metadata</div>
          <pre class="dr-debug-code-box">Container: ${this.escapeHtml(dockerLog.containerName)}
Stream: ${dockerLog.stream}
Level: ${dockerLog.level}
Timestamp: ${new Date(dockerLog.timestamp).toISOString()}</pre>
        </div>
      `;
      } else if (isMem) {
        body.innerHTML += `
        <div class="dr-debug-insp-section">
          <div class="dr-debug-insp-sec-title">Heap Memory Telemetry</div>
          <pre class="dr-debug-code-box">${this.escapeHtml(JSON.stringify(state.memory, null, 2))}</pre>
        </div>
      `;
      }
      this.inspectorContainer.appendChild(inspHeader);
      this.inspectorContainer.appendChild(actionToolbar);
      this.inspectorContainer.appendChild(body);
    }
    prettyJsonOrRaw(content) {
      try {
        const parsed = JSON.parse(content);
        return JSON.stringify(parsed, null, 2);
      } catch {
        return content;
      }
    }
    formatTimeAgo(timestamp) {
      const deltaMs = Date.now() - timestamp;
      if (deltaMs < 1e3) return "Just now";
      if (deltaMs < 6e4) return `${Math.round(deltaMs / 1e3)}s ago`;
      if (deltaMs < 36e5) return `${Math.round(deltaMs / 6e4)}m ago`;
      return new Date(timestamp).toLocaleTimeString();
    }
    escapeHtml(text) {
      return text.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
    }
  };

  // packages/ui/src/components/IncidentExporter.ts
  var IncidentExporter = class {
    /**
     * Generates a self-contained, zero-dependency HTML document and triggers browser download
     */
    exportHTML(data, filename) {
      const html = this.buildHTMLReport(data);
      if (typeof window !== "undefined" && typeof document !== "undefined") {
        try {
          const blob = new Blob([html], { type: "text/html;charset=utf-8" });
          const url = URL.createObjectURL(blob);
          const a = document.createElement("a");
          a.href = url;
          a.download = filename || `dr-debug-incident-${Date.now()}.html`;
          document.body.appendChild(a);
          a.click();
          document.body.removeChild(a);
          URL.revokeObjectURL(url);
        } catch (err) {
          console.warn("Dr. Debug: Failed to trigger HTML download", err);
        }
      }
      return html;
    }
    /**
     * Formats incident data as GitHub/Linear Flavored Markdown and copies to clipboard
     */
    async copyGitHubIssue(data) {
      const md = this.buildGitHubMarkdown(data);
      if (typeof navigator !== "undefined" && navigator.clipboard) {
        try {
          await navigator.clipboard.writeText(md);
          return true;
        } catch {
        }
      }
      if (typeof document !== "undefined") {
        try {
          const textarea = document.createElement("textarea");
          textarea.value = md;
          textarea.style.position = "fixed";
          textarea.style.opacity = "0";
          document.body.appendChild(textarea);
          textarea.select();
          const success = document.execCommand("copy");
          document.body.removeChild(textarea);
          return success;
        } catch {
          return false;
        }
      }
      return false;
    }
    buildGitHubMarkdown(data) {
      const rx = data.prescription;
      const lines = [];
      lines.push(`# \u{1FA7A} Dr. Debug Incident Report`);
      lines.push(`**Target URL:** \`${data.url}\` | **Recorded:** ${data.timestamp}`);
      lines.push(`**Environment:** ${data.userAgent} (${data.viewport.width}x${data.viewport.height})`);
      lines.push("");
      lines.push(`## \u{1F4CA} Incident Telemetry Summary`);
      lines.push(`- **Console Errors:** ${data.metrics.errorCount}`);
      lines.push(`- **Failed Network Requests:** ${data.metrics.failedNetCount}`);
      lines.push(`- **Slow Network Requests:** ${data.metrics.slowNetCount}`);
      if (data.metrics.heapMB) lines.push(`- **JS Heap Usage:** ${data.metrics.heapMB} MB`);
      lines.push("");
      if (rx == null ? void 0 : rx.rootCause) {
        lines.push(`## \u{1F4A5} Root Cause Analysis (AI Diagnosed)`);
        lines.push(rx.rootCause);
        lines.push("");
      }
      if ((rx == null ? void 0 : rx.codePatches) && rx.codePatches.length > 0) {
        lines.push(`## \u{1F6E0}\uFE0F Suggested Code Fix`);
        for (const patch of rx.codePatches) {
          lines.push(`### File: \`${patch.file}\``);
          lines.push("```diff");
          lines.push(patch.diff);
          lines.push("```");
        }
        lines.push("");
      }
      if (data.interactions && data.interactions.length > 0) {
        lines.push(`## \u{1F4CB} User Interaction Replay (Reproduction Trace)`);
        lines.push("| Event | Target | Details |");
        lines.push("|---|---|---|");
        for (const ev of data.interactions.slice(-15)) {
          lines.push(`| \`${ev.type}\` | \`${ev.target || "-"}\` | ${ev.detail || "-"} |`);
        }
        lines.push("");
      }
      if (data.errors && data.errors.length > 0) {
        lines.push(`## \u{1F6A8} Console Errors & Stack Traces`);
        for (const err of data.errors.slice(0, 5)) {
          lines.push(`\`\`\``);
          lines.push(err.message);
          if (err.stack) lines.push(err.stack);
          lines.push(`\`\`\``);
        }
        lines.push("");
      }
      if (data.networkRequests && data.networkRequests.length > 0) {
        lines.push(`## \u{1F310} Network Anomalies`);
        lines.push("| Status | Method | URL | Duration |");
        lines.push("|---|---|---|---|");
        for (const req of data.networkRequests.slice(0, 10)) {
          lines.push(`| \`${req.status}\` | ${req.method} | \`${req.url}\` | ${req.durationMs}ms |`);
        }
        lines.push("");
      }
      lines.push(`---`);
      lines.push(`*Generated autonomously by [Dr. Debug](https://github.com/SazWhatician/Dr.Debug)*`);
      return lines.join("\n");
    }
    buildHTMLReport(data) {
      var _a, _b;
      const rawJson = JSON.stringify(data, null, 2).replace(/</g, "\\u003c").replace(/>/g, "\\u003e");
      const errorsHtml = data.errors.map((err) => `
      <div class="card err-card">
        <div class="err-title">${this.escape(err.message)}</div>
        ${err.stack ? `<pre class="code-block">${this.escape(err.stack)}</pre>` : ""}
      </div>
    `).join("");
      const netHtml = data.networkRequests.map((req) => `
      <tr>
        <td><span class="badge ${req.status >= 400 ? "badge-err" : "badge-warn"}">${req.status}</span></td>
        <td><strong>${this.escape(req.method)}</strong></td>
        <td class="mono-url">${this.escape(req.url)}</td>
        <td>${req.durationMs}ms</td>
      </tr>
    `).join("");
      const interactionHtml = data.interactions.slice(-20).map((ev) => `
      <div class="timeline-row">
        <span class="timeline-badge">${this.escape(ev.type)}</span>
        <span class="timeline-target">${this.escape(ev.target || "window")}</span>
        <span class="timeline-detail">${this.escape(ev.detail || "")}</span>
      </div>
    `).join("");
      const patchesHtml = (((_a = data.prescription) == null ? void 0 : _a.codePatches) || []).map((p) => `
      <div class="patch-box">
        <div class="patch-file">\u{1F4C4} ${this.escape(p.file)}</div>
        <pre class="code-diff">${this.escape(p.diff)}</pre>
      </div>
    `).join("");
      return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>\u{1FA7A} Dr. Debug Incident Report \u2014 ${this.escape(data.url)}</title>
  <style>
    :root {
      --bg: #07090e;
      --card: rgba(15, 20, 31, 0.85);
      --border: rgba(56, 189, 248, 0.2);
      --text: #f1f5f9;
      --muted: #94a3b8;
      --accent: #00f0ff;
      --err: #f43f5e;
      --warn: #fbbf24;
      --ok: #10b981;
    }
    * { box-sizing: border-box; margin: 0; padding: 0; }
    body {
      background: var(--bg);
      color: var(--text);
      font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif;
      line-height: 1.5;
      padding: 32px 20px;
    }
    .container { max-width: 1080px; margin: 0 auto; }
    header {
      display: flex;
      justify-content: space-between;
      align-items: center;
      border-bottom: 1px solid var(--border);
      padding-bottom: 20px;
      margin-bottom: 24px;
      flex-wrap: wrap;
      gap: 16px;
    }
    .brand { display: flex; align-items: center; gap: 12px; }
    .brand h1 { font-size: 22px; font-weight: 800; letter-spacing: 0.5px; color: #fff; }
    .brand span { color: var(--accent); font-size: 13px; font-family: monospace; }
    .meta-tag {
      background: rgba(56, 189, 248, 0.1);
      border: 1px solid var(--border);
      padding: 4px 10px;
      border-radius: 6px;
      font-size: 12px;
      color: var(--accent);
      font-family: monospace;
    }
    .stats-grid {
      display: grid;
      grid-template-columns: repeat(auto-fit, minmax(180px, 1fr));
      gap: 14px;
      margin-bottom: 28px;
    }
    .stat-card {
      background: var(--card);
      border: 1px solid var(--border);
      border-radius: 10px;
      padding: 14px;
      text-align: center;
    }
    .stat-val { font-size: 26px; font-weight: 800; font-family: monospace; margin-top: 4px; }
    .stat-val.err { color: var(--err); }
    .stat-val.warn { color: var(--warn); }
    .stat-val.ok { color: var(--ok); }
    .stat-label { font-size: 11px; text-transform: uppercase; letter-spacing: 0.5px; color: var(--muted); }
    h2 { font-size: 17px; font-weight: 700; margin: 24px 0 12px 0; color: #fff; display: flex; align-items: center; gap: 8px; }
    .card {
      background: var(--card);
      border: 1px solid var(--border);
      border-radius: 10px;
      padding: 18px;
      margin-bottom: 16px;
    }
    .rca-box { border-left: 4px solid var(--accent); }
    .code-block, .code-diff {
      background: #020408;
      border: 1px solid rgba(255,255,255,0.08);
      border-radius: 6px;
      padding: 12px;
      font-family: ui-monospace, 'JetBrains Mono', Menlo, monospace;
      font-size: 12px;
      overflow-x: auto;
      margin-top: 8px;
      white-space: pre-wrap;
    }
    .patch-box { margin-top: 10px; }
    .patch-file { font-size: 13px; font-weight: 600; color: var(--accent); font-family: monospace; }
    table { width: 100%; border-collapse: collapse; font-size: 12.5px; }
    th, td { text-align: left; padding: 8px 12px; border-bottom: 1px solid rgba(255,255,255,0.06); }
    th { color: var(--muted); text-transform: uppercase; font-size: 11px; font-weight: 600; }
    .badge {
      display: inline-block;
      padding: 2px 6px;
      border-radius: 4px;
      font-size: 10px;
      font-weight: 700;
      font-family: monospace;
    }
    .badge-err { background: rgba(244,63,94,0.2); color: var(--err); border: 1px solid rgba(244,63,94,0.4); }
    .badge-warn { background: rgba(251,191,36,0.2); color: var(--warn); border: 1px solid rgba(251,191,36,0.4); }
    .mono-url { font-family: monospace; word-break: break-all; }
    .timeline-row {
      display: flex;
      align-items: center;
      gap: 12px;
      padding: 7px 0;
      border-bottom: 1px solid rgba(255,255,255,0.04);
      font-size: 12px;
    }
    .timeline-badge {
      font-family: monospace;
      background: rgba(255,255,255,0.08);
      padding: 2px 6px;
      border-radius: 4px;
      color: var(--accent);
      font-size: 10.5px;
    }
    .timeline-target { font-family: monospace; color: #fff; font-weight: 600; }
    .timeline-detail { color: var(--muted); font-size: 11px; }
    footer { margin-top: 40px; border-top: 1px solid var(--border); padding-top: 16px; font-size: 12px; color: var(--muted); text-align: center; }
  </style>
</head>
<body>
  <div class="container">
    <header>
      <div class="brand">
        <h1>\u{1FA7A} DR. DEBUG</h1>
        <span>// INCIDENT REPLAY BUNDLE</span>
      </div>
      <div class="meta-tag">${this.escape(data.timestamp)}</div>
    </header>

    <div class="stats-grid">
      <div class="stat-card">
        <div class="stat-label">Console Errors</div>
        <div class="stat-val ${data.metrics.errorCount > 0 ? "err" : "ok"}">${data.metrics.errorCount}</div>
      </div>
      <div class="stat-card">
        <div class="stat-label">Failed Requests</div>
        <div class="stat-val ${data.metrics.failedNetCount > 0 ? "err" : "ok"}">${data.metrics.failedNetCount}</div>
      </div>
      <div class="stat-card">
        <div class="stat-label">Slow Endpoints</div>
        <div class="stat-val ${data.metrics.slowNetCount > 0 ? "warn" : "ok"}">${data.metrics.slowNetCount}</div>
      </div>
      <div class="stat-card">
        <div class="stat-label">Heap Memory</div>
        <div class="stat-val ok">${data.metrics.heapMB || 48} MB</div>
      </div>
    </div>

    ${((_b = data.prescription) == null ? void 0 : _b.rootCause) ? `
      <h2>\u{1F4A5} AI Root Cause Analysis</h2>
      <div class="card rca-box">
        <p>${this.escape(data.prescription.rootCause)}</p>
        ${patchesHtml}
      </div>
    ` : ""}

    ${data.interactions.length > 0 ? `
      <h2>\u{1F4CB} Interaction Replay Timeline</h2>
      <div class="card">
        ${interactionHtml}
      </div>
    ` : ""}

    ${data.errors.length > 0 ? `
      <h2>\u{1F6A8} Console Errors</h2>
      <div>${errorsHtml}</div>
    ` : ""}

    ${data.networkRequests.length > 0 ? `
      <h2>\u{1F310} Network Anomalies</h2>
      <div class="card" style="padding: 0; overflow-x: auto;">
        <table>
          <thead>
            <tr><th>Status</th><th>Method</th><th>URL</th><th>Duration</th></tr>
          </thead>
          <tbody>
            ${netHtml}
          </tbody>
        </table>
      </div>
    ` : ""}

    <footer>
      Report generated autonomously by <strong>Dr. Debug</strong> \xB7 Target: <code>${this.escape(data.url)}</code>
    </footer>
  </div>

  <script id="dr-debug-raw-bundle" type="application/json">
${rawJson}
  <\/script>
</body>
</html>`;
    }
    escape(str) {
      if (!str) return "";
      return String(str).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&#039;");
    }
  };

  // packages/ui/src/services/DownloadMetricsService.ts
  var CACHE_KEY = "dr_debug_metrics_cache_v2";
  var CACHE_TTL_MS = 3e5;
  var BASELINE_FLOOR = 4;
  function formatDownloadCount(count) {
    if (count >= 1e4) {
      const k = (count / 1e3).toFixed(1);
      return `${k}k+`;
    }
    if (count >= 1e3) {
      return `${count.toLocaleString()}+`;
    }
    return `${count}`;
  }
  var DownloadMetricsService = class {
    inFlightPromise = null;
    getCachedMetrics() {
      try {
        const raw = localStorage.getItem(CACHE_KEY);
        if (!raw) return null;
        return JSON.parse(raw);
      } catch {
        return null;
      }
    }
    async fetchMetrics() {
      const cached = this.getCachedMetrics();
      if (cached && Date.now() - cached.timestamp < CACHE_TTL_MS) {
        return cached;
      }
      if (this.inFlightPromise) {
        return this.inFlightPromise;
      }
      this.inFlightPromise = this.doFetch(cached);
      try {
        return await this.inFlightPromise;
      } finally {
        this.inFlightPromise = null;
      }
    }
    async doFetch(cachedFallback) {
      let githubTotal = 0;
      let npmTotal = 0;
      const timeout = 3e3;
      try {
        const controller = new AbortController();
        const timer = setTimeout(() => controller.abort(), timeout);
        const res = await fetch("https://api.github.com/repos/SazWhatician/Dr.Debug/releases", {
          signal: controller.signal
        });
        clearTimeout(timer);
        if (res.ok) {
          const releases = await res.json();
          if (Array.isArray(releases)) {
            for (const rel of releases) {
              if (Array.isArray(rel.assets)) {
                for (const asset of rel.assets) {
                  githubTotal += Number(asset.download_count) || 0;
                }
              }
            }
          }
        }
      } catch {
        githubTotal = (cachedFallback == null ? void 0 : cachedFallback.github) || 0;
      }
      try {
        const controller = new AbortController();
        const timer = setTimeout(() => controller.abort(), timeout);
        const res = await fetch("https://api.npmjs.org/downloads/point/last-year/@dr-debug/mcp", {
          signal: controller.signal
        });
        clearTimeout(timer);
        if (res.ok) {
          const data = await res.json();
          npmTotal += Number(data.downloads) || 0;
        }
      } catch {
        npmTotal = (cachedFallback == null ? void 0 : cachedFallback.npm) || 0;
      }
      const webTotal = (cachedFallback == null ? void 0 : cachedFallback.web) || 0;
      const total = BASELINE_FLOOR + githubTotal + webTotal;
      const result = {
        total,
        github: githubTotal,
        npm: 0,
        web: webTotal,
        timestamp: Date.now()
      };
      try {
        localStorage.setItem(CACHE_KEY, JSON.stringify(result));
      } catch {
      }
      return result;
    }
    async recordDownloadClick() {
      const cached = this.getCachedMetrics();
      const currentTotal = cached ? cached.total : BASELINE_FLOOR;
      const nextTotal = currentTotal + 1;
      if (cached) {
        cached.total = nextTotal;
        cached.web = (cached.web || 0) + 1;
        try {
          localStorage.setItem(CACHE_KEY, JSON.stringify(cached));
        } catch {
        }
      }
      return nextTotal;
    }
  };

  // packages/ui/src/components/SettingsModal.ts
  var VALID_DR_DEBUG_THEMES = [
    "dr-debug",
    "minimal-glass",
    "monotone-skeuomorphic",
    "windows-xp",
    "arcade-8bit"
  ];
  function normalizeDrDebugTheme(theme) {
    if (!theme) return "dr-debug";
    const clean = theme.toLowerCase().trim();
    if (VALID_DR_DEBUG_THEMES.includes(clean)) {
      return clean;
    }
    return "dr-debug";
  }
  var SettingsModal = class {
    constructor(options) {
      this.options = options;
      this.element = document.createElement("div");
      this.element.className = "dr-debug-settings-overlay";
      this.element.style.display = "none";
      this.render();
      this.loadInitialSettings(options.initialSettings);
    }
    element;
    themeSelect;
    soundSelect;
    soundToggleBtn;
    errorChimeSelect;
    testChimeBtn;
    isSoundEnabled = true;
    providerSelect;
    apiKeyInput;
    apiKeyGroup;
    baseURLInput;
    modelInput;
    statusMessage;
    testBtn;
    saveBtn;
    isVisible = false;
    hasSavedApiKey = false;
    getElement() {
      return this.element;
    }
    show() {
      if (this.options.getCurrentTheme) {
        this.setTheme(this.options.getCurrentTheme());
      } else {
        try {
          const saved = localStorage.getItem("dr_debug_theme");
          if (saved) this.setTheme(normalizeDrDebugTheme(saved));
        } catch {
        }
      }
      this.isVisible = true;
      this.element.style.display = "flex";
      this.refreshDownloadMetrics(true);
    }
    hide() {
      this.isVisible = false;
      this.element.style.display = "none";
    }
    toggle() {
      if (this.isVisible) this.hide();
      else this.show();
    }
    setTheme(theme) {
      const valid = normalizeDrDebugTheme(theme);
      if (this.themeSelect) {
        this.themeSelect.value = valid;
      }
      const peekerGroup = this.element.querySelector("#dr-debug-peeker-preview-group");
      if (peekerGroup) {
        peekerGroup.style.display = valid === "arcade-8bit" ? "block" : "none";
      }
    }
    getTheme() {
      var _a;
      return normalizeDrDebugTheme((_a = this.themeSelect) == null ? void 0 : _a.value);
    }
    setSoundEnabled(enabled) {
      this.isSoundEnabled = enabled;
      if (this.soundSelect) this.soundSelect.value = enabled ? "enabled" : "muted";
      if (this.soundToggleBtn) {
        this.soundToggleBtn.innerHTML = enabled ? "\u{1F514} Sound: Enabled" : "\u{1F515} Sound: Muted";
        this.soundToggleBtn.style.color = enabled ? "#34d399" : "#94a3b8";
      }
    }
    getSoundEnabled() {
      return this.isSoundEnabled;
    }
    setErrorChime(chime) {
      if (this.errorChimeSelect) {
        this.errorChimeSelect.value = chime;
      }
    }
    getErrorChime() {
      var _a;
      return ((_a = this.errorChimeSelect) == null ? void 0 : _a.value) || "warp-drop";
    }
    updateSettings(settings) {
      if (!settings) return;
      if (settings.theme) this.setTheme(normalizeDrDebugTheme(settings.theme));
      if (settings.soundEnabled !== void 0) {
        this.setSoundEnabled(settings.soundEnabled);
      }
      if (settings.errorChime && this.errorChimeSelect) {
        this.errorChimeSelect.value = settings.errorChime;
      }
      if (settings.provider && this.providerSelect) {
        this.providerSelect.value = settings.provider;
        this.handleProviderChange();
      }
      if (settings.hasApiKey !== void 0) {
        this.hasSavedApiKey = Boolean(settings.hasApiKey);
      }
      if (settings.apiKey) {
        this.apiKeyInput.value = settings.apiKey;
        this.hasSavedApiKey = true;
      } else if (this.hasSavedApiKey) {
        this.apiKeyInput.placeholder = settings.apiKeyMasked || "\u2022\u2022\u2022\u2022\u2022\u2022\u2022\u2022 (Configured via Extension)";
      }
      if (settings.model && this.modelInput) {
        this.modelInput.value = settings.model;
      }
      if (settings.baseURL !== void 0 && this.baseURLInput) {
        this.baseURLInput.value = settings.baseURL;
      }
    }
    render() {
      var _a, _b, _c, _d;
      this.element.innerHTML = `
      <div class="dr-debug-settings-modal">
        <div class="dr-debug-settings-header">
          <div class="dr-debug-settings-title">
            <span>Dr. Debug \xB7 AI Engine Settings</span>
          </div>
          <button class="dr-debug-close-btn" id="dr-debug-settings-close">\u2715</button>
        </div>

        <div class="dr-debug-settings-body">
          <div class="dr-debug-settings-groupbox">
            <div class="dr-debug-settings-groupbox-title">Display &amp; Audio</div>
            <div class="dr-debug-form-group">
              <label class="dr-debug-form-label">Cockpit Theme</label>
              <select class="dr-debug-form-select" id="dr-debug-theme">
                <option value="dr-debug" selected>Dr.Debug (Original Obsidian Cyan)</option>
                <option value="arcade-8bit">\u{1F579}\uFE0F Arcade 8-Bit (Retro Quest &amp; Peeking Fighters)</option>
                <option value="minimal-glass">Windows XP (Luna Blue Retro)</option>
                <option value="monotone-skeuomorphic">Monotone Skeuomorphism (Dark Studio)</option>
              </select>
            </div>
            <div class="dr-debug-form-group" id="dr-debug-peeker-preview-group" style="display: none; margin-top: -4px; margin-bottom: 12px;">
              <label class="dr-debug-form-label" style="font-size: 10px; color: #ffe600; margin-bottom: 4px;">\u{1F3AE} Pop Out 8-Bit Easter Egg (Arcade Theme):</label>
              <div style="display: flex; flex-wrap: wrap; gap: 4px;">
                <button type="button" class="dr-debug-btn-outline dr-debug-btn-peeker-test" data-char="pikachu" style="padding: 2px 6px; font-size: 10px; cursor: pointer; border-radius: 4px;">\u26A1 Pikachu</button>
                <button type="button" class="dr-debug-btn-outline dr-debug-btn-peeker-test" data-char="gengar" style="padding: 2px 6px; font-size: 10px; cursor: pointer; border-radius: 4px;">\u{1F47B} Gengar</button>
                <button type="button" class="dr-debug-btn-outline dr-debug-btn-peeker-test" data-char="charizard" style="padding: 2px 6px; font-size: 10px; cursor: pointer; border-radius: 4px;">\u{1F525} Charizard</button>
                <button type="button" class="dr-debug-btn-outline dr-debug-btn-peeker-test" data-char="bulbasaur" style="padding: 2px 6px; font-size: 10px; cursor: pointer; border-radius: 4px;">\u{1F343} Bulbasaur</button>
                <button type="button" class="dr-debug-btn-outline dr-debug-btn-peeker-test" data-char="ryu" style="padding: 2px 6px; font-size: 10px; cursor: pointer; border-radius: 4px;">\u{1F94B} Ryu</button>
                <button type="button" class="dr-debug-btn-outline dr-debug-btn-peeker-test" data-char="spiderman" style="padding: 2px 6px; font-size: 10px; cursor: pointer; border-radius: 4px;">\u{1F577}\uFE0F Spidey</button>
              </div>
            </div>
            <div class="dr-debug-form-group">
              <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:4px;">
                <label class="dr-debug-form-label" style="margin-bottom:0;">Tactile Audio HUD</label>
                <button type="button" id="dr-debug-btn-sound-toggle" class="dr-debug-btn-outline" style="flex: 0 0 auto; padding: 1px 6px; font-size: 9.5px; height: 18px; line-height: 1; border-radius: 4px; cursor: pointer;">
                  \u{1F514} Sound: Enabled
                </button>
              </div>
              <select class="dr-debug-form-select" id="dr-debug-sound">
                <option value="enabled" selected>Sound FX Enabled (Tactile audio chimes on incident)</option>
                <option value="muted">Muted (Silent HUD)</option>
              </select>
            </div>
            <div class="dr-debug-form-group" id="dr-debug-error-chime-group">
              <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:4px;">
                <label class="dr-debug-form-label" style="margin-bottom:0;">Incident Error Chime (6 Sounds)</label>
                <button type="button" id="dr-debug-btn-test-chime" class="dr-debug-btn-outline" style="flex: 0 0 auto; padding: 1px 6px; font-size: 9.5px; height: 18px; line-height: 1; border-radius: 4px; cursor: pointer;" title="Preview selected error chime">
                  \u25B6 Preview Chime
                </button>
              </div>
              <select class="dr-debug-form-select" id="dr-debug-error-chime">
                <option value="warp-drop" selected>1. Warp Drop (Default \xB7 880Hz Slide)</option>
                <option value="sonar-pulse">2. Sonar Pulse (Dual Acoustic Ping)</option>
                <option value="cyber-glitch">3. Cyber Glitch (Tri-Tone Digital Strobe)</option>
                <option value="subtle-bell">4. Subtle Bell (Glassy Ambient Ping)</option>
                <option value="retro-alarm">5. Retro Synth (8-Bit Arcade Warning)</option>
                <option value="arcade-chiptune">6. Arcade Chiptune (8-Bit Square Wave)</option>
              </select>
            </div>
          </div>

          <div class="dr-debug-settings-groupbox">
            <div class="dr-debug-settings-groupbox-title">AI Reasoning Substrate</div>
            <div class="dr-debug-form-group">
              <label class="dr-debug-form-label">Model Provider</label>
              <select class="dr-debug-form-select" id="dr-debug-provider">
                <option value="groq" selected>Groq LPU (Ultra-Fast \xB7 openai/gpt-oss-120b)</option>
                <option value="openai">OpenAI (GPT-4o / GPT-4o-mini)</option>
                <option value="gemini">Gemini Flash (gemini-flash-latest)</option>
                <option value="litert">LiteRT / Local (On-Device)</option>
              </select>
            </div>

            <div class="dr-debug-form-group" id="dr-debug-api-key-group">
              <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:4px;">
                <label class="dr-debug-form-label" style="margin-bottom:0;">API Key</label>
                <span id="dr-debug-key-hint" class="dr-debug-key-hint">Show</span>
              </div>
              <input type="password" class="dr-debug-form-input" id="dr-debug-api-key" placeholder="gsk_... or sk-..." />
            </div>

            <div class="dr-debug-form-group">
              <label class="dr-debug-form-label">Model Name</label>
              <input type="text" class="dr-debug-form-input" id="dr-debug-model" value="openai/gpt-oss-120b" />
            </div>

            <div class="dr-debug-form-group">
              <label class="dr-debug-form-label">Base URL (Optional override)</label>
              <input type="text" class="dr-debug-form-input" id="dr-debug-base-url" placeholder="https://api.groq.com/openai/v1" />
            </div>
          </div>

          <div id="dr-debug-settings-status" class="dr-debug-settings-status"></div>

          <div class="dr-debug-settings-actions">
            <button id="dr-debug-btn-test-conn" class="dr-debug-btn-outline">
              <span>Test Connection</span>
            </button>
            <button id="dr-debug-btn-save-settings" class="dr-debug-btn">
              <span>Save Settings</span>
            </button>
          </div>

          <div class="dr-debug-settings-update-banner">
            <div class="dr-debug-update-meta">
              <span class="dr-debug-update-tag">OFFICIAL RELEASE</span>
              <span class="dr-debug-update-version">Dr. Debug v0.1.21</span>
              <span class="dr-debug-downloads-pill" id="dr-debug-hud-downloads">\u{1F4E5} 4 Downloads</span>
            </div>
            <button type="button" id="dr-debug-btn-check-update" class="dr-debug-btn-update">
              <span>Check for Updates</span>
              <span class="dr-debug-update-arrow">\u2197</span>
            </button>
          </div>


          <div class="dr-debug-settings-footer">
            Created by <a href="https://github.com/SazWhatician" target="_blank" rel="noopener noreferrer" class="dr-debug-link-author">Saswat Mohanty (@SazWhatician)</a> \xB7 <a href="https://www.linkedin.com/in/saswat-mohanty-0a4549331/" target="_blank" rel="noopener noreferrer" class="dr-debug-link-social">LinkedIn</a>
          </div>
        </div>
      </div>
    `;
      this.themeSelect = this.element.querySelector("#dr-debug-theme");
      const handleThemeApply = () => {
        var _a2, _b2;
        const theme = normalizeDrDebugTheme(this.themeSelect.value);
        const peekerGroup = this.element.querySelector("#dr-debug-peeker-preview-group");
        if (peekerGroup) {
          peekerGroup.style.display = theme === "arcade-8bit" ? "block" : "none";
        }
        (_b2 = (_a2 = this.options).onThemeChange) == null ? void 0 : _b2.call(_a2, theme);
      };
      this.themeSelect.addEventListener("change", handleThemeApply);
      this.themeSelect.addEventListener("input", handleThemeApply);
      this.themeSelect.addEventListener("click", handleThemeApply);
      const peekerButtons = this.element.querySelectorAll(".dr-debug-btn-peeker-test");
      peekerButtons.forEach((btn) => {
        btn.addEventListener("click", (e) => {
          var _a2, _b2;
          e.stopPropagation();
          const char = btn.getAttribute("data-char");
          (_b2 = (_a2 = this.options).onPeekEasterEgg) == null ? void 0 : _b2.call(_a2, char);
        });
      });
      this.soundSelect = this.element.querySelector("#dr-debug-sound");
      this.soundToggleBtn = this.element.querySelector("#dr-debug-btn-sound-toggle");
      const syncSoundUI = (enabled) => {
        var _a2, _b2;
        this.isSoundEnabled = enabled;
        if (this.soundSelect) this.soundSelect.value = enabled ? "enabled" : "muted";
        if (this.soundToggleBtn) {
          this.soundToggleBtn.innerHTML = enabled ? "\u{1F514} Sound: Enabled" : "\u{1F515} Sound: Muted";
          this.soundToggleBtn.style.color = enabled ? "#34d399" : "#94a3b8";
        }
        try {
          localStorage.setItem("dr_debug_sound_fx", enabled ? "true" : "false");
        } catch {
        }
        (_b2 = (_a2 = this.options).onSoundChange) == null ? void 0 : _b2.call(_a2, enabled);
      };
      (_a = this.soundSelect) == null ? void 0 : _a.addEventListener("change", () => {
        syncSoundUI(this.soundSelect.value === "enabled");
      });
      (_b = this.soundToggleBtn) == null ? void 0 : _b.addEventListener("click", () => {
        syncSoundUI(!this.isSoundEnabled);
      });
      this.errorChimeSelect = this.element.querySelector("#dr-debug-error-chime");
      this.testChimeBtn = this.element.querySelector("#dr-debug-btn-test-chime");
      (_c = this.errorChimeSelect) == null ? void 0 : _c.addEventListener("change", () => {
        var _a2, _b2, _c2, _d2;
        const chime = this.errorChimeSelect.value || "warp-drop";
        try {
          localStorage.setItem("dr_debug_error_chime", chime);
        } catch {
        }
        (_b2 = (_a2 = this.options).onErrorChimeChange) == null ? void 0 : _b2.call(_a2, chime);
        (_d2 = (_c2 = this.options).onTestChime) == null ? void 0 : _d2.call(_c2, chime);
      });
      (_d = this.testChimeBtn) == null ? void 0 : _d.addEventListener("click", () => {
        var _a2, _b2, _c2;
        const chime = ((_a2 = this.errorChimeSelect) == null ? void 0 : _a2.value) || "warp-drop";
        (_c2 = (_b2 = this.options).onTestChime) == null ? void 0 : _c2.call(_b2, chime);
      });
      this.providerSelect = this.element.querySelector("#dr-debug-provider");
      this.apiKeyInput = this.element.querySelector("#dr-debug-api-key");
      this.apiKeyGroup = this.element.querySelector("#dr-debug-api-key-group");
      this.modelInput = this.element.querySelector("#dr-debug-model");
      this.baseURLInput = this.element.querySelector("#dr-debug-base-url");
      this.statusMessage = this.element.querySelector("#dr-debug-settings-status");
      this.testBtn = this.element.querySelector("#dr-debug-btn-test-conn");
      this.saveBtn = this.element.querySelector("#dr-debug-btn-save-settings");
      const closeBtn = this.element.querySelector("#dr-debug-settings-close");
      closeBtn.addEventListener("click", () => this.hide());
      const keyHint = this.element.querySelector("#dr-debug-key-hint");
      keyHint.addEventListener("click", () => {
        if (this.apiKeyInput.type === "password") {
          this.apiKeyInput.type = "text";
          keyHint.textContent = "Hide";
        } else {
          this.apiKeyInput.type = "password";
          keyHint.textContent = "Show";
        }
      });
      this.providerSelect.addEventListener("change", () => this.handleProviderChange());
      this.testBtn.addEventListener("click", () => this.handleTestConnection());
      this.saveBtn.addEventListener("click", () => this.handleSave());
      const checkUpdateBtn = this.element.querySelector("#dr-debug-btn-check-update");
      checkUpdateBtn == null ? void 0 : checkUpdateBtn.addEventListener("click", () => {
        if (checkUpdateBtn) this.handleCheckUpdate(checkUpdateBtn);
      });
      this.refreshDownloadMetrics(false);
    }
    refreshDownloadMetrics(fetchRemote) {
      const metricsService = new DownloadMetricsService();
      const cachedMetrics = metricsService.getCachedMetrics();
      const hudDownloads = this.element.querySelector("#dr-debug-hud-downloads");
      if (hudDownloads && (cachedMetrics == null ? void 0 : cachedMetrics.total)) {
        hudDownloads.textContent = `\u{1F4E5} ${formatDownloadCount(cachedMetrics.total)} Downloads`;
      }
      if (!fetchRemote) return;
      metricsService.fetchMetrics().then((metrics) => {
        if (hudDownloads && (metrics == null ? void 0 : metrics.total)) {
          hudDownloads.textContent = `\u{1F4E5} ${formatDownloadCount(metrics.total)} Downloads`;
        }
      }).catch(() => null);
    }
    handleProviderChange() {
      const provider = this.providerSelect.value;
      if (provider === "groq") {
        this.apiKeyGroup.style.display = "block";
        this.modelInput.value = "openai/gpt-oss-120b";
        this.baseURLInput.value = "https://api.groq.com/openai/v1";
      } else if (provider === "openai") {
        this.apiKeyGroup.style.display = "block";
        this.modelInput.value = "gpt-4o";
        this.baseURLInput.value = "";
      } else if (provider === "gemini") {
        this.apiKeyGroup.style.display = "block";
        this.modelInput.value = "gemini-flash-latest";
        this.baseURLInput.value = "https://generativelanguage.googleapis.com/v1beta/openai/";
      } else if (provider === "litert") {
        this.apiKeyGroup.style.display = "none";
        this.modelInput.value = "litert";
        this.baseURLInput.value = "";
      }
    }
    async handleTestConnection() {
      this.testBtn.disabled = true;
      this.testBtn.textContent = "Testing...";
      this.statusMessage.textContent = "Testing connection with LLM endpoint...";
      this.statusMessage.style.color = "#38bdf8";
      const settings = this.getFormValues();
      if (!settings.apiKey && this.hasSavedApiKey) {
        settings.hasApiKey = true;
      }
      try {
        const result = await this.options.onTestConnection(settings);
        if (result.success) {
          this.statusMessage.textContent = result.message;
          this.statusMessage.style.color = "#34d399";
        } else {
          this.statusMessage.textContent = result.message;
          this.statusMessage.style.color = "#fb7185";
        }
      } catch (err) {
        this.statusMessage.textContent = `Error: ${err.message}`;
        this.statusMessage.style.color = "#fb7185";
      } finally {
        this.testBtn.disabled = false;
        this.testBtn.textContent = "Test Connection";
      }
    }
    handleSave() {
      const settings = this.getFormValues();
      try {
        localStorage.setItem("dr_debug_settings", JSON.stringify(settings));
      } catch {
      }
      this.options.onSave(settings);
      this.statusMessage.textContent = "Settings saved & active!";
      this.statusMessage.style.color = "#34d399";
      setTimeout(() => {
        this.hide();
        this.statusMessage.textContent = "";
      }, 1200);
    }
    getFormValues() {
      var _a, _b;
      const provider = this.providerSelect.value;
      const apiKey = this.apiKeyInput.value.trim();
      let model = this.modelInput.value.trim();
      if (!model || model === "llama-3.3-70b-versatile") {
        model = provider === "groq" ? "openai/gpt-oss-120b" : provider === "gemini" ? "gemini-flash-latest" : "gpt-4o";
      }
      const baseURL = this.baseURLInput.value.trim() || void 0;
      const theme = normalizeDrDebugTheme((_a = this.themeSelect) == null ? void 0 : _a.value);
      const soundEnabled = this.soundSelect ? this.soundSelect.value === "enabled" : this.isSoundEnabled;
      const errorChime = ((_b = this.errorChimeSelect) == null ? void 0 : _b.value) || "warp-drop";
      return {
        provider,
        apiKey: apiKey || void 0,
        hasApiKey: this.hasSavedApiKey || Boolean(apiKey),
        model,
        baseURL,
        theme,
        soundEnabled,
        errorChime,
        enableUI: true
      };
    }
    loadInitialSettings(settings) {
      var _a, _b;
      let loaded = settings;
      if (!loaded) {
        try {
          const raw = localStorage.getItem("dr_debug_settings");
          if (raw) loaded = JSON.parse(raw);
        } catch {
        }
      }
      try {
        const savedSound = localStorage.getItem("dr_debug_sound_fx");
        if (savedSound !== null) {
          this.setSoundEnabled(savedSound !== "false");
        }
      } catch {
      }
      try {
        const savedChime = localStorage.getItem("dr_debug_error_chime");
        if (savedChime && this.errorChimeSelect) {
          this.errorChimeSelect.value = savedChime;
        }
      } catch {
      }
      let themeToApply = "dr-debug";
      if (loaded == null ? void 0 : loaded.theme) {
        themeToApply = normalizeDrDebugTheme(loaded.theme);
      } else {
        try {
          const savedTheme = localStorage.getItem("dr_debug_theme");
          if (savedTheme) {
            themeToApply = normalizeDrDebugTheme(savedTheme);
          }
        } catch {
        }
      }
      if (this.themeSelect) {
        this.themeSelect.value = themeToApply;
      }
      (_b = (_a = this.options).onThemeChange) == null ? void 0 : _b.call(_a, themeToApply);
      if (loaded) {
        if (loaded.errorChime && this.errorChimeSelect) {
          this.errorChimeSelect.value = loaded.errorChime;
        }
        if (loaded.model === "llama-3.3-70b-versatile") {
          loaded.model = "openai/gpt-oss-120b";
        }
        if (loaded.hasApiKey) {
          this.hasSavedApiKey = true;
          this.apiKeyInput.placeholder = loaded.apiKeyMasked || "\u2022\u2022\u2022\u2022\u2022\u2022\u2022\u2022 (Configured via Extension)";
        }
        if (loaded.soundEnabled !== void 0) {
          this.setSoundEnabled(Boolean(loaded.soundEnabled));
        }
        if (loaded.provider) this.providerSelect.value = loaded.provider;
        if (loaded.apiKey) this.apiKeyInput.value = loaded.apiKey;
        if (loaded.baseURL) this.baseURLInput.value = loaded.baseURL;
        this.handleProviderChange();
        if (loaded.model) this.modelInput.value = loaded.model;
        if (loaded.apiKey) this.apiKeyInput.value = loaded.apiKey;
      }
    }
    async handleCheckUpdate(btn) {
      var _a, _b;
      const originalText = btn.innerHTML;
      const currentVersion = "0.1.21";
      btn.disabled = true;
      btn.innerHTML = `<span>Checking...</span>`;
      btn.style.opacity = "0.85";
      const bannerMeta = this.element.querySelector(".dr-debug-update-meta");
      try {
        let latestVersion = currentVersion;
        try {
          const controller = new AbortController();
          const timeout = setTimeout(() => controller.abort(), 4e3);
          const res = await fetch("https://api.github.com/repos/SazWhatician/Dr.Debug/releases/latest", {
            signal: controller.signal
          });
          clearTimeout(timeout);
          if (res.ok) {
            const data = await res.json();
            latestVersion = (data.tag_name || "").replace(/^v/, "").trim() || currentVersion;
          }
        } catch {
          try {
            const daemonRes = await fetch("http://127.0.0.1:9229/");
            if (daemonRes.ok) {
              const daemonData = await daemonRes.json();
              if (daemonData.version) latestVersion = daemonData.version;
            }
          } catch {
          }
        }
        const isUpToDate = this.isVersionGreaterOrEqual(currentVersion, latestVersion);
        if (isUpToDate) {
          btn.innerHTML = `<span>\u2705 Up to Date</span>`;
          btn.style.background = "linear-gradient(135deg, rgba(16, 185, 129, 0.25) 0%, rgba(5, 150, 105, 0.35) 100%)";
          btn.style.borderColor = "rgba(16, 185, 129, 0.6)";
          btn.style.color = "#34d399";
          if (bannerMeta) {
            (_a = this.element.querySelector("#dr-debug-update-status-msg")) == null ? void 0 : _a.remove();
            const statusSpan = document.createElement("span");
            statusSpan.id = "dr-debug-update-status-msg";
            statusSpan.className = "dr-debug-update-status-msg up-to-date";
            statusSpan.textContent = `You're on the latest release (v${currentVersion})`;
            bannerMeta.appendChild(statusSpan);
          }
          setTimeout(() => {
            btn.disabled = false;
            btn.innerHTML = originalText;
            btn.style.background = "";
            btn.style.borderColor = "";
            btn.style.color = "";
            btn.style.opacity = "1";
          }, 5e3);
          return;
        }
        btn.disabled = false;
        btn.style.opacity = "1";
        btn.style.background = "linear-gradient(135deg, #2563eb 0%, #1d4ed8 100%)";
        btn.style.borderColor = "#60a5fa";
        btn.style.color = "#ffffff";
        btn.innerHTML = `<span>\u26A1 1-Click Update</span>`;
        if (bannerMeta) {
          (_b = this.element.querySelector("#dr-debug-update-status-msg")) == null ? void 0 : _b.remove();
          const statusSpan = document.createElement("span");
          statusSpan.id = "dr-debug-update-status-msg";
          statusSpan.className = "dr-debug-update-status-msg update-available";
          statusSpan.textContent = `v${latestVersion} available! Click to update.`;
          bannerMeta.appendChild(statusSpan);
        }
        btn.onclick = async (e) => {
          e.preventDefault();
          e.stopPropagation();
          btn.disabled = true;
          btn.innerHTML = `<span>Updating...</span>`;
          try {
            const updateReq = await fetch("http://127.0.0.1:9229/update-extension", { method: "POST" });
            if (updateReq.ok) {
              btn.innerHTML = `<span>\u2705 Updated! Reloading...</span>`;
              setTimeout(() => {
                if (typeof chrome !== "undefined" && chrome.runtime && chrome.runtime.reload) {
                  chrome.runtime.reload();
                } else {
                  window.location.reload();
                }
              }, 1200);
              return;
            }
          } catch {
          }
          btn.innerHTML = `<span>\u26A1 Updating Assistant Active</span>`;
          const zipUrl = "https://dr-debug.vercel.app/dr-debug-extension.zip";
          if (typeof chrome !== "undefined" && chrome.tabs && chrome.tabs.create) {
            chrome.tabs.create({ url: zipUrl });
          } else if (typeof window !== "undefined") {
            const dlAnchor = document.createElement("a");
            dlAnchor.href = zipUrl;
            dlAnchor.download = "dr-debug-extension.zip";
            dlAnchor.target = "_blank";
            document.body.appendChild(dlAnchor);
            dlAnchor.click();
            setTimeout(() => dlAnchor.remove(), 1200);
          }
          this.showUpdateAssistant(latestVersion);
        };
      } catch {
        btn.disabled = false;
        btn.innerHTML = originalText;
        btn.style.opacity = "1";
      }
    }
    showUpdateAssistant(latestVersion) {
      var _a;
      const existing = this.element.querySelector("#dr-debug-update-assistant");
      if (existing) {
        existing.remove();
      }
      const drawer = document.createElement("div");
      drawer.className = "dr-debug-update-assistant";
      drawer.id = "dr-debug-update-assistant";
      drawer.innerHTML = `
      <div class="dr-debug-update-assistant-header">
        <div class="dr-debug-update-assistant-title">
          <span class="dr-debug-assistant-icon">\u{1F680}</span>
          <strong>Dr. Debug Update Assistant (v${latestVersion})</strong>
        </div>
        <button type="button" class="dr-debug-assistant-close" id="dr-debug-close-assistant">\xD7</button>
      </div>
      <p class="dr-debug-assistant-desc">
        Download for <code>dr-debug-extension.zip</code> has started. Follow any of these quick paths:
      </p>
      
      <div class="dr-debug-update-methods">
        <div class="dr-debug-method-card">
          <div class="dr-debug-method-head">
            <span class="dr-debug-method-badge">ZERO TERMINAL</span>
            <span>1. Double-Click In Your Folder</span>
          </div>
          <p class="dr-debug-method-text">
            Inside your extracted Dr. Debug extension folder, double-click <code>update.bat</code> (Windows) or <code>update.sh</code> (Mac/Linux).
          </p>
        </div>

        <div class="dr-debug-method-card">
          <div class="dr-debug-method-head">
            <span class="dr-debug-method-badge">1-CLICK TERMINAL</span>
            <span>2. One-Liner (Auto Overwrite)</span>
          </div>
          <div class="dr-debug-cmd-box">
            <code class="dr-debug-update-cmd" id="dr-debug-cmd-text">powershell -c "Invoke-WebRequest -Uri https://dr-debug.vercel.app/dr-debug-extension.zip -OutFile u.zip; Expand-Archive u.zip . -Force; Remove-Item u.zip"</code>
            <button type="button" class="dr-debug-btn-copy-cmd" id="dr-debug-btn-copy-cmd">Copy</button>
          </div>
        </div>

        <div class="dr-debug-method-card">
          <div class="dr-debug-method-head">
            <span class="dr-debug-method-badge">BROWSER RELOAD</span>
            <span>3. Reload In Chrome</span>
          </div>
          <p class="dr-debug-method-text">
            Go to <code>chrome://extensions</code> in Chrome and click the \u{1F504} reload icon on Dr. Debug.
          </p>
          <button type="button" class="dr-debug-btn-open-extensions" id="dr-debug-btn-open-extensions">
            <span>Open chrome://extensions \u2197</span>
          </button>
        </div>
      </div>
    `;
      const contentArea = this.element.querySelector(".dr-debug-settings-content") || this.element;
      contentArea.appendChild(drawer);
      (_a = drawer.querySelector("#dr-debug-close-assistant")) == null ? void 0 : _a.addEventListener("click", () => {
        drawer.remove();
      });
      const copyBtn = drawer.querySelector("#dr-debug-btn-copy-cmd");
      const cmdText = drawer.querySelector("#dr-debug-cmd-text");
      copyBtn == null ? void 0 : copyBtn.addEventListener("click", async () => {
        if (cmdText == null ? void 0 : cmdText.textContent) {
          try {
            if (navigator.clipboard) {
              await navigator.clipboard.writeText(cmdText.textContent);
            }
          } catch {
          }
          copyBtn.textContent = "Copied! \u2713";
          setTimeout(() => {
            copyBtn.textContent = "Copy";
          }, 2e3);
        }
      });
      const extBtn = drawer.querySelector("#dr-debug-btn-open-extensions");
      extBtn == null ? void 0 : extBtn.addEventListener("click", () => {
        const url = "chrome://extensions";
        if (typeof chrome !== "undefined" && chrome.tabs && chrome.tabs.create) {
          chrome.tabs.create({ url });
        } else {
          window.open(url, "_blank");
        }
      });
    }
    isVersionGreaterOrEqual(v1, v2) {
      const parts1 = v1.split(".").map(Number);
      const parts2 = v2.split(".").map(Number);
      for (let i = 0; i < Math.max(parts1.length, parts2.length); i++) {
        const p1 = parts1[i] || 0;
        const p2 = parts2[i] || 0;
        if (p1 > p2) return true;
        if (p1 < p2) return false;
      }
      return true;
    }
  };

  // packages/ui/src/components/CockpitPanel.ts
  var TAB_GUIDES = {
    errors: {
      key: "errors",
      title: "Error Matrix",
      badge: "2D Anomaly Heatmap",
      icon: '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2"><rect x="3" y="3" width="18" height="18" rx="2"/><path d="M3 9h18M3 15h18M9 3v18M15 3v18"/></svg>',
      description: "Aggregates, categorizes, and correlates every runtime anomaly detected in your app \u2014 across Console exceptions, HTTP network failures, DOM/React crashes, and Docker backend logs \u2014 into a unified 2D Substrate \xD7 Severity matrix and chronological timeline.",
      tips: [
        { bullet: "\u2022", text: "<strong>Grid & Timeline Switcher:</strong> Toggle between the 2D Substrate Heatmap to spot anomaly clusters and the Timeline Stream for real-time chronological order." },
        { bullet: "\u2022", text: "<strong>Sub-Second Search:</strong> Type in the search box to filter anomalies by endpoint, error message, or HTTP status, or click substrate pills (Network, Console, React, Docker)." },
        { bullet: "\u2022", text: "<strong>Drilldown Inspector:</strong> Click on any error row down the list to inspect demangled stack frames, HTTP request headers, RFC status code diagnosis, and 1-click terminal cURL commands." },
        { bullet: "\u2022", text: '<strong>AI Prompt Generator:</strong> Click <strong>"Ask Dr. Debug AI"</strong> or <strong>"Diagnose"</strong> on any error down the list to automatically populate the investigation prompt and launch autonomous root-cause debugging.' }
      ]
    },
    triage: {
      key: "triage",
      title: "Live Telemetry",
      badge: "Real-Time Health & V8 Vitals",
      icon: '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2"><path d="M22 12h-4l-3 9L9 3l-3 9H2"/></svg>',
      description: "Continuously monitors and triages real-time telemetry from your application runtime \u2014 capturing live unhandled exceptions, network latency anomalies, and active V8 heap memory allocations.",
      tips: [
        { bullet: "\u2022", text: "<strong>Live Exception Feed:</strong> Watch unhandled runtime exceptions with demangled stack traces in real time as they occur." },
        { bullet: "\u2022", text: "<strong>Network Anomaly Tracker:</strong> Automatically flags slow requests (>1000ms latency) and failed HTTP responses (4xx/5xx status codes)." },
        { bullet: "\u2022", text: "<strong>V8 Memory Subsystem:</strong> Monitors active used vs allocated JavaScript heap memory in real time to catch memory leaks and runaway closures." },
        { bullet: "\u2022", text: "<strong>Quick-Copy Diagnostics:</strong> Click the copy icon on any telemetry item to instantly copy the raw exception trace or endpoint payload." }
      ]
    },
    graph: {
      key: "graph",
      title: "Causal Graph",
      badge: "Multi-Layer Causal Topology (DAG)",
      icon: '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2"><circle cx="18" cy="5" r="3"/><circle cx="6" cy="12" r="3"/><circle cx="18" cy="19" r="3"/><line x1="8.59" y1="13.51" x2="15.42" y2="17.49"/><line x1="15.41" y1="6.51" x2="8.59" y2="10.49"/></svg>',
      description: "Constructs an interactive Directed Acyclic Graph (DAG) visualizing how upstream failures (such as backend database drops or Docker 500s) propagate through HTTP network layers and trigger downstream client JavaScript and UI errors.",
      tips: [
        { bullet: "\u2022", text: "<strong>Locate Root Cause:</strong> Look for the node marked with the pulsing <strong>ROOT CAUSE</strong> indicator to identify the exact origin of the breakdown." },
        { bullet: "\u2022", text: "<strong>Animated Pulse Links:</strong> Follow animated pulse paths showing the directional propagation of failure from backend to client UI." },
        { bullet: "\u2022", text: "<strong>Node Detail Inspector:</strong> Click on any node in the graph to view timestamp, substrate layer (Docker, Network, Console, UI), severity, and captured payload evidence." },
        { bullet: "\u2022", text: '<strong>Mermaid Export:</strong> Click <strong>"Copy Graph"</strong> in the top action bar to export the full architecture topology as a Mermaid diagram for documentation or PRs.' }
      ]
    },
    docker: {
      key: "docker",
      title: "Docker Containers",
      badge: "Full-Stack Host Engine Bridge",
      icon: '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2"><rect x="2" y="7" width="20" height="14" rx="2"/><path d="M16 3H8v4h8V3z"/></svg>',
      description: "Bridges your browser directly with your local Docker daemon (via the zero-install MCP bridge) to stream active container states, inspect terminal logs, and correlate backend server crashes with client-side bugs.",
      tips: [
        { bullet: "\u2022", text: "<strong>Start the Host Bridge:</strong> Run <code>npx @dr-debug/mcp</code> or double-click <code>start-docker-bridge.bat</code> (Windows) / <code>.sh</code> (Mac/Linux). The indicator turns green once connected." },
        { bullet: "\u2022", text: "<strong>Container Telemetry:</strong> Monitor running container states, health status, exposed ports, and real-time CPU/memory consumption." },
        { bullet: "\u2022", text: "<strong>Live Terminal Log Feed:</strong> Filter and search through real-time stdout/stderr streams from backend microservices (Node, Python, Go, Spring, Postgres, Redis)." },
        { bullet: "\u2022", text: "<strong>Cross-Layer AI Diagnosis:</strong> When a backend container panics or logs a 500 error, Dr. Debug highlights it and enables 1-click AI diagnosis correlating server logs with browser errors." }
      ]
    },
    timeline: {
      key: "timeline",
      title: "Investigation Timeline",
      badge: "Autonomous Re-Act Trajectory",
      icon: '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="10"/><polyline points="12 6 12 12 16 14"/></svg>',
      description: "Displays the step-by-step diagnostic reasoning trajectory of Dr. Debug\u2019s autonomous AI agent as it investigates an incident \u2014 showing every hypothesis, tool execution, DOM inspection, and telemetry check.",
      tips: [
        { bullet: "\u2022", text: "<strong>Observe AI Reasoning:</strong> Watch the agent formulate hypotheses and explain its internal reasoning (<code>AI Reasoning</code>) at each diagnostic step." },
        { bullet: "\u2022", text: "<strong>Inspect Dispatched Tools:</strong> Review each tool executed by the agent (DOM queries, network logs, console snapshots, Docker inspection)." },
        { bullet: "\u2022", text: "<strong>Examine Tool Outputs:</strong> Expand individual step cards to review the exact diagnostic evidence gathered by the agent." },
        { bullet: "\u2022", text: "<strong>Copy Step Evidence:</strong> Click the copy button on any step header to copy that specific finding and tool observation to your clipboard." }
      ]
    },
    prescription: {
      key: "prescription",
      title: "Prescription & Fix",
      badge: "Verified Root Cause & Patch",
      icon: '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2"><path d="M12 2v20M2 12h20"/></svg>',
      description: "Provides the definitive diagnostic prescription formulated by Dr. Debug \u2014 containing verified root cause explanations, affected source files, confidence rating, and verified code diff patches.",
      tips: [
        { bullet: "\u2022", text: "<strong>Diagnostic Finding & Root Cause:</strong> Read the plain-English explanation of why the failure occurred and its underlying causal mechanism." },
        { bullet: "\u2022", text: "<strong>Target Files to Patch:</strong> See the exact source files identified by the agent that need code remediation." },
        { bullet: "\u2022", text: "<strong>Unified Code Diff:</strong> Review the color-coded code patch (+ additions in green, - deletions in red) formulated to fix the bug." },
        { bullet: "\u2022", text: '<strong>Copy Remediation Plan:</strong> Click <strong>"Copy remediation plan"</strong> to copy the unified diff patch to your clipboard.' },
        { bullet: "\u2022", text: '<strong>Hand Off to Coding Agent:</strong> Click <strong>"Copy full brief for AI"</strong> to export a comprehensive Markdown brief formatted for Claude Code, Antigravity, or Cursor.' }
      ]
    }
  };
  var CockpitPanel = class {
    constructor(onCloseOrOptions, legacyOnInvestigate) {
      this.onCloseOrOptions = onCloseOrOptions;
      this.legacyOnInvestigate = legacyOnInvestigate;
      const options = typeof onCloseOrOptions === "function" ? {
        onClose: onCloseOrOptions,
        onInvestigate: legacyOnInvestigate || (() => {
        }),
        getController: () => {
          var _a;
          return typeof window !== "undefined" ? (_a = window.__DR_DEBUG__) == null ? void 0 : _a.getController() : void 0;
        }
      } : onCloseOrOptions;
      this.options = options;
      this.onInvestigateHandler = options.onInvestigate;
      this.getSessionPrompt = options.getSessionPrompt;
      this.audioChimes = options.audioChimes || new AudioChimes();
      this.stethoscopeInspector = options.stethoscopeInspector;
      this.incidentExporter = options.incidentExporter || new IncidentExporter();
      this.element = document.createElement("div");
      this.element.className = "dr-debug-modal hidden";
      const header = document.createElement("div");
      header.className = "dr-debug-header";
      const brand = document.createElement("div");
      brand.className = "dr-debug-brand";
      brand.innerHTML = `
      <img src="${DR_DEBUG_LOGO}" class="dr-debug-logo header-logo" alt="Dr. Debug" />
      <div>
        <div class="dr-debug-title-text">
          <span class="dr-debug-brand-bold">DR. DEBUG</span>
          <span class="dr-debug-brand-sub"><span class="dr-debug-brand-sep">//</span> COCKPIT</span>
        </div>
      </div>
    `;
      const metricsWrapper = document.createElement("div");
      metricsWrapper.className = "dr-debug-header-metrics";
      this.heapMetricBadge = document.createElement("div");
      this.heapMetricBadge.className = "dr-debug-metric-badge";
      this.heapMetricBadge.innerHTML = `<span class="dr-debug-status-dot dot-sys"></span> <span id="dr-debug-heap-val">Heap: 48MB</span>`;
      this.uptimeMetricBadge = document.createElement("div");
      this.uptimeMetricBadge.className = "dr-debug-metric-badge";
      this.uptimeMetricBadge.innerHTML = `<span class="dr-debug-status-dot dot-notice"></span> <span id="dr-debug-uptime-val">00:00</span>`;
      const exportBtn = this.makeSessionPromptButton(
        "dr-debug-export-btn",
        "Copy for AI",
        "Copy surgical, minimal incident brief (Ponytail Protocol \u2014 80% Token Saver) for Claude Code, Antigravity & Cursor"
      );
      this.settingsBtn = document.createElement("button");
      this.settingsBtn.className = "dr-debug-close-btn";
      this.settingsBtn.id = "dr-debug-settings-btn";
      this.settingsBtn.innerHTML = "\u2699";
      this.settingsBtn.title = "AI Settings & API Keys";
      this.settingsBtn.addEventListener("click", () => {
        this.settingsModal.setTheme(this.currentTheme);
        this.settingsModal.toggle();
      });
      this.maximizeBtn = document.createElement("button");
      this.maximizeBtn.className = "dr-debug-close-btn";
      this.maximizeBtn.innerHTML = "\u2922";
      this.maximizeBtn.title = "Expand to full page";
      this.maximizeBtn.addEventListener("click", () => this.toggleMaximize());
      const closeBtn = document.createElement("button");
      closeBtn.className = "dr-debug-close-btn";
      closeBtn.innerHTML = "\u2715";
      closeBtn.title = "Close Cockpit";
      closeBtn.addEventListener("click", () => options.onClose());
      metricsWrapper.appendChild(this.heapMetricBadge);
      metricsWrapper.appendChild(this.uptimeMetricBadge);
      metricsWrapper.appendChild(exportBtn);
      metricsWrapper.appendChild(this.settingsBtn);
      metricsWrapper.appendChild(this.maximizeBtn);
      metricsWrapper.appendChild(closeBtn);
      header.appendChild(brand);
      header.appendChild(metricsWrapper);
      const tabs = document.createElement("div");
      tabs.className = "dr-debug-tabs";
      this.tabErrors = this.createTabButton("errors", `<span>Error Matrix</span>`, true);
      this.tabTriage = this.createTabButton("triage", `<span>Telemetry</span>`, false);
      this.tabGraph = this.createTabButton("graph", `<span>Causal Graph</span>`, false);
      this.tabDocker = this.createTabButton("docker", `<span>Docker</span>`, false);
      this.tabTimeline = this.createTabButton("timeline", `<span>Timeline</span>`, false);
      this.tabPrescription = this.createTabButton("prescription", `<span>Prescription</span>`, false);
      tabs.appendChild(this.tabErrors);
      tabs.appendChild(this.tabTriage);
      tabs.appendChild(this.tabGraph);
      tabs.appendChild(this.tabDocker);
      tabs.appendChild(this.tabTimeline);
      tabs.appendChild(this.tabPrescription);
      this.tabInfoBackdrop = document.createElement("div");
      this.tabInfoBackdrop.className = "dr-debug-tab-info-backdrop";
      this.tabInfoBackdrop.style.display = "none";
      this.tabInfoBackdrop.addEventListener("click", () => this.hideTabInfo());
      this.tabInfoCard = document.createElement("div");
      this.tabInfoCard.className = "dr-debug-tab-info-card";
      this.tabInfoCard.id = "dr-debug-tab-info-card";
      this.tabInfoCard.style.display = "none";
      const body = document.createElement("div");
      body.className = "dr-debug-body";
      this.bodyElement = body;
      this.timelineContainer = document.createElement("div");
      this.timelineContainer.style.display = "none";
      this.timelineContainer.style.flexDirection = "column";
      this.timelineContainer.style.gap = "10px";
      this.errorDashboardView = new ErrorDashboardView({
        getController: () => {
          var _a, _b;
          return ((_a = options.getController) == null ? void 0 : _a.call(options)) || (typeof window !== "undefined" ? (_b = window.__DR_DEBUG__) == null ? void 0 : _b.getController() : void 0);
        },
        onLaunchDiagnosis: (goal) => {
          this.queryInput.value = goal;
          this.triggerInvestigate();
        },
        onShowGuide: () => this.showTabInfo("errors")
      });
      this.errorsContainer = document.createElement("div");
      this.errorsContainer.style.display = "flex";
      this.errorsContainer.style.flexDirection = "column";
      this.errorsContainer.style.gap = "10px";
      this.errorsContainer.appendChild(this.errorDashboardView.getElement());
      this.triageContainer = document.createElement("div");
      this.triageContainer.style.display = "none";
      this.triageContainer.style.flexDirection = "column";
      this.triageContainer.style.gap = "10px";
      const initialTriageWrapper = document.createElement("div");
      initialTriageWrapper.style.display = "flex";
      initialTriageWrapper.style.justifyContent = "space-between";
      initialTriageWrapper.style.alignItems = "center";
      initialTriageWrapper.appendChild(this.createInTabHeader("triage", "Telemetry & Health Substrate", "dot-sys"));
      const initExportBtn = document.createElement("button");
      initExportBtn.className = "dr-debug-btn-outline";
      initExportBtn.id = "dr-debug-tab-export-html-init";
      initExportBtn.innerHTML = "<span>\u{1F4E6} Export HTML</span>";
      initExportBtn.title = "Export standalone offline HTML replay bundle with all traces and fixes";
      initExportBtn.style.fontSize = "11px";
      initExportBtn.style.padding = "3px 8px";
      initExportBtn.addEventListener("click", () => {
        var _a;
        ((_a = options.onExportIncidentBundle) == null ? void 0 : _a.call(options)) || this.exportIncidentBundle();
      });
      initialTriageWrapper.appendChild(initExportBtn);
      this.triageContainer.appendChild(initialTriageWrapper);
      this.graphContainer = document.createElement("div");
      this.graphContainer.style.display = "none";
      this.graphContainer.style.flexDirection = "column";
      this.graphContainer.style.gap = "10px";
      this.graphContainer.appendChild(this.createInTabHeader("graph", "Causal Error & Anomaly Map", "dot-notice"));
      this.graphContainer.appendChild(this.causalGraphView.getElement());
      this.dockerDashboardView = new DockerDashboardView({
        getController: () => {
          var _a, _b;
          return ((_a = options.getController) == null ? void 0 : _a.call(options)) || (typeof window !== "undefined" ? (_b = window.__DR_DEBUG__) == null ? void 0 : _b.getController() : void 0);
        },
        onLaunchDiagnosis: (goal) => {
          this.queryInput.value = goal;
          this.triggerInvestigate();
        },
        onShowGuide: () => this.showTabInfo("docker")
      });
      this.dockerContainer = document.createElement("div");
      this.dockerContainer.style.display = "none";
      this.dockerContainer.style.flexDirection = "column";
      this.dockerContainer.style.gap = "10px";
      this.dockerContainer.appendChild(this.dockerDashboardView.getElement());
      this.prescriptionContainer = document.createElement("div");
      this.prescriptionContainer.style.display = "none";
      this.prescriptionContainer.style.flexDirection = "column";
      this.prescriptionContainer.style.gap = "10px";
      body.appendChild(this.timelineContainer);
      body.appendChild(this.errorsContainer);
      body.appendChild(this.triageContainer);
      body.appendChild(this.graphContainer);
      body.appendChild(this.dockerContainer);
      body.appendChild(this.prescriptionContainer);
      this.settingsModal = new SettingsModal({
        getCurrentTheme: () => this.currentTheme,
        onSave: (settings) => {
          var _a, _b, _c;
          if (settings.theme) {
            this.setTheme(settings.theme);
          }
          if (settings.soundEnabled !== void 0) {
            this.audioChimes.setEnabled(settings.soundEnabled);
          }
          if (settings.errorChime) {
            this.audioChimes.setErrorChimeProfile(settings.errorChime);
          }
          (_a = options.onSaveSettings) == null ? void 0 : _a.call(options, settings);
          if (typeof window !== "undefined" && window.__DR_DEBUG__) {
            (_c = (_b = window.__DR_DEBUG__).updateLLMConfig) == null ? void 0 : _c.call(_b, settings);
          }
        },
        onThemeChange: (theme) => {
          this.setTheme(theme);
        },
        onSoundChange: (enabled) => {
          this.audioChimes.setEnabled(enabled);
        },
        onErrorChimeChange: (chime) => {
          this.audioChimes.setErrorChimeProfile(chime);
        },
        onTestChime: (chime) => {
          this.audioChimes.playIncidentAlert(chime);
        },
        onPeekEasterEgg: options.onPeekEasterEgg,
        onTestConnection: async (settings) => {
          var _a;
          if (options.onTestConnection) {
            return await options.onTestConnection(settings);
          }
          if (typeof window !== "undefined" && ((_a = window.__DR_DEBUG__) == null ? void 0 : _a.testLLMConnection)) {
            return await window.__DR_DEBUG__.testLLMConnection(settings);
          }
          return { success: true, message: "Settings validated" };
        }
      });
      this.element.appendChild(this.settingsModal.getElement());
      const initialTheme = this.settingsModal.getTheme();
      this.setTheme(initialTheme);
      const actionBar = document.createElement("div");
      actionBar.className = "dr-debug-action-bar";
      const statusRow = document.createElement("div");
      statusRow.className = "dr-debug-action-status";
      this.actionStatusDot = document.createElement("span");
      this.actionStatusDot.className = "dr-debug-status-dot dot-ok";
      this.actionStatusText = document.createElement("span");
      this.actionStatusText.className = "dr-debug-status-text";
      this.actionStatusText.id = "dr-debug-action-status-text";
      this.actionStatusText.textContent = "Substrate ready";
      statusRow.appendChild(this.actionStatusDot);
      statusRow.appendChild(this.actionStatusText);
      const controlsRow = document.createElement("div");
      controlsRow.className = "dr-debug-action-controls";
      this.queryButton = document.createElement("button");
      this.queryButton.id = "dr-debug-query-submit";
      this.queryButton.className = "dr-debug-btn dr-debug-btn-action";
      this.queryButton.innerHTML = `
      <span class="dr-debug-action-icon">\u26A1</span>
      <span class="dr-debug-action-label" id="dr-debug-btn-action-label">Generate AI Debug Route & Solution</span>
    `;
      this.queryButton.addEventListener("click", () => this.triggerInvestigate());
      this.customQueryToggleBtn = document.createElement("button");
      this.customQueryToggleBtn.type = "button";
      this.customQueryToggleBtn.id = "dr-debug-toggle-custom-query";
      this.customQueryToggleBtn.className = "dr-debug-btn-icon-only";
      this.customQueryToggleBtn.title = "Add custom diagnosis query / hint";
      this.customQueryToggleBtn.innerHTML = `<span>\u270F\uFE0F</span>`;
      this.customQueryToggleBtn.addEventListener("click", () => {
        const isHidden = this.customQueryDrawer.style.display === "none";
        this.customQueryDrawer.style.display = isHidden ? "block" : "none";
        if (isHidden) this.queryInput.focus();
      });
      controlsRow.appendChild(this.queryButton);
      controlsRow.appendChild(this.customQueryToggleBtn);
      this.stethoscopeBtn = document.createElement("button");
      this.stethoscopeBtn.type = "button";
      this.stethoscopeBtn.id = "dr-debug-btn-stethoscope";
      this.stethoscopeBtn.className = "dr-debug-btn-icon-only";
      this.stethoscopeBtn.title = "Stethoscope: Click any element on page to inspect state & components (Esc to exit)";
      this.stethoscopeBtn.innerHTML = `<span>\u{1FA7A}</span>`;
      this.stethoscopeBtn.addEventListener("click", () => {
        var _a, _b;
        if (this.stethoscopeInspector) {
          const active = this.stethoscopeInspector.toggle();
          (_a = this.stethoscopeBtn) == null ? void 0 : _a.classList.toggle("active", active);
        } else {
          (_b = options.onToggleStethoscope) == null ? void 0 : _b.call(options);
        }
      });
      controlsRow.appendChild(this.stethoscopeBtn);
      this.customQueryDrawer = document.createElement("div");
      this.customQueryDrawer.className = "dr-debug-custom-query-drawer";
      this.customQueryDrawer.id = "dr-debug-custom-query-drawer";
      this.customQueryDrawer.style.display = "none";
      this.queryInput = document.createElement("input");
      this.queryInput.className = "dr-debug-input";
      this.queryInput.id = "dr-debug-input";
      this.queryInput.placeholder = "Optional custom goal (e.g. Why did /api/cart return 500?)...";
      this.queryInput.addEventListener("keydown", (e) => {
        if (e.key === "Enter") this.triggerInvestigate();
      });
      this.customQueryDrawer.appendChild(this.queryInput);
      actionBar.appendChild(statusRow);
      actionBar.appendChild(controlsRow);
      actionBar.appendChild(this.customQueryDrawer);
      this.element.appendChild(header);
      this.element.appendChild(tabs);
      this.element.appendChild(this.tabInfoBackdrop);
      this.element.appendChild(this.tabInfoCard);
      this.element.appendChild(body);
      this.element.appendChild(actionBar);
      this.element.addEventListener("keydown", (e) => {
        if (e.key === "Escape" && this.isTabInfoVisible()) {
          e.stopPropagation();
          this.hideTabInfo();
        }
      });
      const creditFooter = document.createElement("div");
      creditFooter.className = "dr-debug-cockpit-footer";
      creditFooter.innerHTML = `
      <span>Dr. Debug by <a href="https://github.com/SazWhatician" target="_blank" rel="noopener noreferrer" class="dr-debug-footer-author">Saswat Mohanty (@SazWhatician)</a></span>
      <span class="dr-debug-footer-sep">\xB7</span>
      <a href="https://www.linkedin.com/in/saswat-mohanty-0a4549331/" target="_blank" rel="noopener noreferrer" class="dr-debug-footer-link">LinkedIn</a>
    `;
      this.element.appendChild(creditFooter);
      this.renderEmptyTimeline();
      this.renderEmptyPrescription();
      this.startUptimeTicker();
      this.restoreSavedSize();
      this.initResizable();
      this.initDraggable(header);
      this.errorDashboardView.update();
    }
    element;
    bodyElement;
    timelineContainer;
    errorsContainer;
    triageContainer;
    graphContainer;
    prescriptionContainer;
    dockerContainer;
    errorDashboardView;
    dockerDashboardView;
    settingsModal;
    causalGraphView = new CausalGraphView();
    queryInput;
    queryButton;
    actionStatusText;
    actionStatusDot;
    customQueryDrawer;
    customQueryToggleBtn;
    tabTimeline;
    tabErrors;
    tabTriage;
    tabGraph;
    tabDocker;
    tabPrescription;
    tabInfoBackdrop;
    tabInfoCard;
    activeInfoTab = null;
    currentTheme = "dr-debug";
    heapMetricBadge;
    uptimeMetricBadge;
    activeTab = "errors";
    steps = [];
    startTime = Date.now();
    isMaximized = false;
    maximizeBtn;
    settingsBtn;
    thinkingCard = null;
    onInvestigateHandler;
    audioChimes;
    stethoscopeInspector;
    incidentExporter;
    lastPrescription = null;
    stethoscopeBtn;
    getSessionPrompt;
    options;
    getElement() {
      return this.element;
    }
    show() {
      this.element.classList.remove("hidden");
      if (this.activeTab === "errors") {
        this.errorDashboardView.update();
      }
    }
    hide() {
      this.element.classList.add("hidden");
    }
    toggle() {
      this.element.classList.toggle("hidden");
    }
    isVisible() {
      return !this.element.classList.contains("hidden");
    }
    setBusy(busy) {
      this.queryInput.disabled = busy;
      this.queryButton.disabled = busy;
      this.queryButton.innerHTML = busy ? `<span class="dr-debug-action-icon">\u23F3</span> <span class="dr-debug-action-label">Synthesizing Route & Solution...</span>` : `<span class="dr-debug-action-icon">\u26A1</span> <span class="dr-debug-action-label" id="dr-debug-btn-action-label">Generate AI Debug Route & Solution</span>`;
    }
    switchTab(tab) {
      var _a, _b;
      if (this.isTabInfoVisible()) {
        this.hideTabInfo();
      }
      this.activeTab = tab;
      this.tabTimeline.classList.toggle("active", tab === "timeline");
      this.tabErrors.classList.toggle("active", tab === "errors");
      this.tabTriage.classList.toggle("active", tab === "triage");
      this.tabGraph.classList.toggle("active", tab === "graph");
      this.tabDocker.classList.toggle("active", tab === "docker");
      this.tabPrescription.classList.toggle("active", tab === "prescription");
      this.timelineContainer.style.display = tab === "timeline" ? "flex" : "none";
      this.errorsContainer.style.display = tab === "errors" ? "flex" : "none";
      this.triageContainer.style.display = tab === "triage" ? "flex" : "none";
      this.graphContainer.style.display = tab === "graph" ? "flex" : "none";
      this.dockerContainer.style.display = tab === "docker" ? "flex" : "none";
      this.prescriptionContainer.style.display = tab === "prescription" ? "flex" : "none";
      if (tab === "errors") {
        this.errorDashboardView.update();
      } else if (tab === "docker") {
        this.dockerDashboardView.update();
      } else if (tab === "graph") {
        const controller = typeof this.onCloseOrOptions === "object" && ((_b = (_a = this.onCloseOrOptions).getController) == null ? void 0 : _b.call(_a));
        if (controller) {
          this.causalGraphView.updateGraph(controller.getCausalGraph());
        }
      }
    }
    updateErrors() {
      if (this.activeTab === "errors" && this.isVisible()) {
        this.errorDashboardView.update();
      }
    }
    updateDocker() {
      var _a, _b, _c;
      if (this.activeTab === "docker" && this.isVisible()) {
        this.dockerDashboardView.update();
      }
      const controller = typeof this.onCloseOrOptions === "object" && ((_b = (_a = this.onCloseOrOptions).getController) == null ? void 0 : _b.call(_a));
      if (controller) {
        const errorCount = (((_c = controller.getDockerLogs) == null ? void 0 : _c.call(controller)) || []).filter((l) => l.level === "error").length;
        const newHtml = errorCount > 0 ? `<span>Docker <span style="background:rgba(244,63,94,0.25);color:#fda4af;border:1px solid rgba(244,63,94,0.5);padding:1px 5px;border-radius:9999px;font-size:9px;font-weight:700">${errorCount}</span></span>` : `<span>Docker</span>`;
        if (this.tabDocker.innerHTML !== newHtml) {
          this.tabDocker.innerHTML = newHtml;
        }
      }
    }
    clearTimeline() {
      this.steps = [];
      this.renderEmptyTimeline();
      this.renderEmptyPrescription();
    }
    renderEmptyTimeline() {
      this.timelineContainer.innerHTML = "";
      this.timelineContainer.appendChild(this.createInTabHeader("timeline", "Diagnostic RCA Timeline", "dot-warn"));
      const emptyBox = document.createElement("div");
      emptyBox.className = "dr-debug-timeline-empty";
      emptyBox.innerHTML = `
      <div class="dr-debug-radar-ring">
        <img src="${DR_DEBUG_LOGO}" class="dr-debug-logo radar-logo" alt="Dr. Debug" />
      </div>
      <strong class="dr-debug-empty-title">Autonomous Diagnostic Observer Active</strong>
      <p class="dr-debug-empty-desc">
        Dr. Debug is continuously analyzing DOM mutations, network traffic, and console telemetry. Click <strong>Diagnose</strong> to launch autonomous RCA.
      </p>
    `;
      this.timelineContainer.appendChild(emptyBox);
    }
    renderEmptyPrescription() {
      this.prescriptionContainer.innerHTML = "";
      this.prescriptionContainer.appendChild(this.createInTabHeader("prescription", "Remediation & Root Cause Prescription", "dot-ok"));
      const emptyBox = document.createElement("div");
      emptyBox.className = "dr-debug-timeline-empty";
      emptyBox.innerHTML = `
      <div class="dr-debug-radar-ring">
        <img src="${DR_DEBUG_LOGO}" class="dr-debug-logo radar-logo" alt="Dr. Debug" />
      </div>
      <strong class="dr-debug-empty-title">No Prescription Generated Yet</strong>
      <p class="dr-debug-empty-desc">
        Launch a diagnosis to formulate verified code fixes, root causes, and unified diff patches.
      </p>
    `;
      this.prescriptionContainer.appendChild(emptyBox);
    }
    addStep(step) {
      this.clearThinking();
      if (this.steps.length === 0) {
        this.timelineContainer.innerHTML = "";
        this.timelineContainer.appendChild(this.createInTabHeader("timeline", "Diagnostic RCA Timeline", "dot-warn"));
      }
      this.steps.push(step);
      const stepCard = document.createElement("div");
      stepCard.className = "dr-debug-step-card";
      const header = document.createElement("div");
      header.className = "dr-debug-step-header";
      const left = document.createElement("div");
      left.className = "dr-debug-step-left";
      const numSpan = document.createElement("span");
      numSpan.className = "dr-debug-step-pill";
      numSpan.textContent = `Step ${step.stepNumber}`;
      const toolBadge = document.createElement("span");
      toolBadge.className = "dr-debug-step-tool";
      toolBadge.textContent = step.toolName;
      left.appendChild(numSpan);
      left.appendChild(toolBadge);
      const right = document.createElement("div");
      right.className = "dr-debug-step-right";
      if (step.toolOutput) right.appendChild(this.makeCopyBtn(step.toolOutput));
      header.appendChild(left);
      header.appendChild(right);
      stepCard.appendChild(header);
      const reasoningLabel = document.createElement("div");
      reasoningLabel.className = "dr-debug-step-reasoning-label";
      reasoningLabel.textContent = "AI Reasoning";
      const thought = document.createElement("div");
      thought.className = "dr-debug-step-thought";
      thought.textContent = step.hypothesis;
      stepCard.appendChild(reasoningLabel);
      stepCard.appendChild(thought);
      if (step.toolOutput) {
        const outputLabel = document.createElement("div");
        outputLabel.className = "dr-debug-step-output-label";
        outputLabel.textContent = "Tool Output";
        const output = document.createElement("div");
        output.className = "dr-debug-step-output";
        output.textContent = step.toolOutput;
        stepCard.appendChild(outputLabel);
        stepCard.appendChild(output);
      }
      this.timelineContainer.appendChild(stepCard);
      this.scrollTimelineToBottom();
    }
    scrollTimelineToBottom() {
      this.timelineContainer.scrollTop = this.timelineContainer.scrollHeight;
      if (this.bodyElement) {
        this.bodyElement.scrollTop = this.bodyElement.scrollHeight;
      }
    }
    showPrescription(prescription) {
      this.lastPrescription = prescription;
      this.timelineContainer.appendChild(this.buildPrescriptionCard(prescription));
      this.prescriptionContainer.innerHTML = "";
      this.prescriptionContainer.appendChild(this.createInTabHeader("prescription", "Remediation & Root Cause Prescription", "dot-ok"));
      this.prescriptionContainer.appendChild(this.buildPrescriptionCard(prescription));
      this.scrollTimelineToBottom();
      this.switchTab("prescription");
    }
    buildPrescriptionCard(prescription) {
      const card = document.createElement("div");
      card.className = "dr-debug-prescription-card";
      const header = document.createElement("div");
      header.className = "dr-debug-presc-header";
      const title = document.createElement("div");
      title.className = "dr-debug-presc-title";
      title.innerHTML = `
      <img src="${DR_DEBUG_LOGO}" class="dr-debug-logo" alt="Dr. Debug" style="display:inline-block; vertical-align:middle;" />
      <span>AI Incident Diagnosis & Solution</span>
    `;
      const badges = document.createElement("div");
      badges.className = "dr-debug-presc-badges";
      const tokenChip = document.createElement("span");
      tokenChip.className = "dr-debug-token-badge";
      tokenChip.textContent = "Ponytail Protocol (95% Token Saver)";
      const confChip = document.createElement("div");
      confChip.className = "dr-debug-confidence-chip";
      confChip.textContent = `${Math.round((prescription.confidence ?? 0.95) * 100)}% Confidence`;
      badges.appendChild(tokenChip);
      badges.appendChild(confChip);
      header.appendChild(title);
      header.appendChild(badges);
      card.appendChild(header);
      const tier1 = document.createElement("div");
      tier1.className = "dr-debug-presc-tier";
      tier1.innerHTML = `
      <div class="dr-debug-tier-header">
        <span class="dr-debug-tier-num">1</span>
        <span class="dr-debug-presc-label">Debug Context (The Evidence)</span>
      </div>
      <div class="dr-debug-presc-text dr-debug-finding-text">${this.escapeHtml(prescription.diagnosis)}</div>
    `;
      if (prescription.debugContext && prescription.debugContext.length > 0) {
        const ctxList = document.createElement("div");
        ctxList.className = "dr-debug-context-list";
        prescription.debugContext.forEach((item) => {
          const chip = document.createElement("div");
          chip.className = "dr-debug-context-item";
          chip.innerHTML = `<span class="dr-debug-context-bullet">\u2022</span> <span>${this.escapeHtml(item)}</span>`;
          ctxList.appendChild(chip);
        });
        tier1.appendChild(ctxList);
      }
      const rcaBox = document.createElement("div");
      rcaBox.className = "dr-debug-rca-box";
      rcaBox.innerHTML = `
      <div class="dr-debug-presc-label" style="font-size: 9.5px; opacity: 0.85; margin-bottom: 2px;">Root Cause Mechanism</div>
      <div class="dr-debug-presc-text">${this.escapeHtml(prescription.rootCause)}</div>
    `;
      tier1.appendChild(rcaBox);
      card.appendChild(tier1);
      const tier2 = document.createElement("div");
      tier2.className = "dr-debug-presc-tier";
      tier2.innerHTML = `
      <div class="dr-debug-tier-header">
        <span class="dr-debug-tier-num">2</span>
        <span class="dr-debug-presc-label">Debug Route (Causal Investigation Path)</span>
      </div>
    `;
      const routeFlow = document.createElement("div");
      routeFlow.className = "dr-debug-route-flow";
      const routeItems = prescription.debugRoute && prescription.debugRoute.length > 0 ? prescription.debugRoute : [
        "User Interaction / Substrate Event",
        prescription.diagnosis.slice(0, 70),
        prescription.rootCause.slice(0, 70)
      ];
      routeItems.forEach((step, idx) => {
        if (idx > 0) {
          const arrow = document.createElement("span");
          arrow.className = "dr-debug-route-arrow";
          arrow.textContent = "\u2794";
          routeFlow.appendChild(arrow);
        }
        const stepBadge = document.createElement("div");
        stepBadge.className = "dr-debug-route-step";
        stepBadge.innerHTML = `<span class="dr-debug-step-idx">${idx + 1}</span> <span>${this.escapeHtml(step)}</span>`;
        routeFlow.appendChild(stepBadge);
      });
      tier2.appendChild(routeFlow);
      if (prescription.steps && prescription.steps.length > 0) {
        const stepsList = document.createElement("div");
        stepsList.className = "dr-debug-step-list";
        stepsList.style.marginTop = "10px";
        prescription.steps.forEach((step, idx) => {
          const stepEl = document.createElement("div");
          stepEl.className = "dr-debug-plan-step";
          stepEl.innerHTML = `
          <span class="dr-debug-step-badge">${idx + 1}</span>
          <div class="dr-debug-step-content">
            <div class="dr-debug-step-action">${this.escapeHtml(step.action)}</div>
            ${step.reasoning ? `<div class="dr-debug-step-reason">${this.escapeHtml(step.reasoning)}</div>` : ""}
          </div>
        `;
          stepsList.appendChild(stepEl);
        });
        tier2.appendChild(stepsList);
      }
      card.appendChild(tier2);
      const tier3 = document.createElement("div");
      tier3.className = "dr-debug-presc-tier";
      tier3.innerHTML = `
      <div class="dr-debug-tier-header">
        <span class="dr-debug-tier-num">3</span>
        <span class="dr-debug-presc-label">Solution & Code Patch</span>
      </div>
    `;
      if (prescription.filesToModify && prescription.filesToModify.length > 0) {
        const sectionFiles = document.createElement("div");
        sectionFiles.className = "dr-debug-presc-section";
        sectionFiles.innerHTML = `
        <div class="dr-debug-presc-label">Target Files To Patch</div>
        <div class="dr-debug-presc-files">
          ${prescription.filesToModify.map((f) => this.escapeHtml(f)).join(" &nbsp;|&nbsp; ")}
        </div>
      `;
        tier3.appendChild(sectionFiles);
      }
      if (prescription.fix) {
        const sectionFix = document.createElement("div");
        sectionFix.className = "dr-debug-presc-section";
        const diffContainer = document.createElement("div");
        diffContainer.className = "dr-debug-prescription-diff";
        diffContainer.innerHTML = this.formatDiffHtml(prescription.fix);
        const copyBtn = document.createElement("button");
        copyBtn.className = "dr-debug-copy-btn";
        const idle = `<span>Copy Remediation Plan</span>`;
        copyBtn.innerHTML = idle;
        this.bindCopyFeedback(
          copyBtn,
          () => prescription.fix,
          idle,
          `<span>Copied</span>`
        );
        sectionFix.appendChild(diffContainer);
        sectionFix.appendChild(copyBtn);
        tier3.appendChild(sectionFix);
      }
      const handoff = document.createElement("div");
      handoff.className = "dr-debug-presc-section dr-debug-handoff";
      handoff.innerHTML = `
      <div class="dr-debug-presc-label">Hand off to an external coding agent</div>
      <div class="dr-debug-handoff-desc">
        Exports this complete session \u2014 every finding with verified evidence, the causal debug route, demangled stacks,
        cURL reproduction, backend Docker logs, and chronological timeline \u2014 as a surgical Markdown brief for Claude Code, Antigravity, or Cursor.
      </div>
    `;
      handoff.appendChild(
        this.makeSessionPromptButton(
          "dr-debug-copy-btn primary",
          "Copy surgical brief for AI",
          "Copy the complete session brief as Markdown (Ponytail Protocol \u2014 95% Token Saver)"
        )
      );
      const exportHtmlBtn = document.createElement("button");
      exportHtmlBtn.className = "dr-debug-btn-outline";
      exportHtmlBtn.style.marginTop = "6px";
      exportHtmlBtn.style.marginRight = "6px";
      exportHtmlBtn.innerHTML = "<span>\u{1F4E6} Export Incident HTML</span>";
      exportHtmlBtn.title = "Export self-contained HTML replay bundle with all logs and code fixes";
      exportHtmlBtn.addEventListener("click", () => {
        this.exportIncidentBundle();
      });
      const copyIssueBtn = document.createElement("button");
      copyIssueBtn.className = "dr-debug-btn-outline";
      copyIssueBtn.style.marginTop = "6px";
      copyIssueBtn.innerHTML = "<span>\u{1F4CB} Copy GitHub Issue MD</span>";
      copyIssueBtn.title = "Copy GitHub/Linear formatted bug report to clipboard";
      copyIssueBtn.addEventListener("click", async () => {
        const ok = await this.copyGitHubIssue();
        if (ok) {
          copyIssueBtn.innerHTML = "<span>\u2713 Copied to Clipboard!</span>";
          setTimeout(() => {
            copyIssueBtn.innerHTML = "<span>\u{1F4CB} Copy GitHub Issue MD</span>";
          }, 2e3);
        }
      });
      handoff.appendChild(exportHtmlBtn);
      handoff.appendChild(copyIssueBtn);
      tier3.appendChild(handoff);
      card.appendChild(tier3);
      return card;
    }
    updateTriage(telemetry) {
      var _a, _b, _c;
      this.triageContainer.innerHTML = "";
      const headerWrapper = document.createElement("div");
      headerWrapper.style.display = "flex";
      headerWrapper.style.justifyContent = "space-between";
      headerWrapper.style.alignItems = "center";
      headerWrapper.style.marginBottom = "4px";
      const header = this.createInTabHeader("triage", "Telemetry & Health Substrate", "dot-sys");
      headerWrapper.appendChild(header);
      const triageActions = document.createElement("div");
      triageActions.style.display = "flex";
      triageActions.style.alignItems = "center";
      triageActions.style.gap = "6px";
      const exportHtmlBtn = document.createElement("button");
      exportHtmlBtn.className = "dr-debug-btn-outline";
      exportHtmlBtn.id = "dr-debug-tab-export-html";
      exportHtmlBtn.innerHTML = "<span>\u{1F4E6} Export HTML</span>";
      exportHtmlBtn.title = "Export self-contained offline HTML replay bundle with all traces and fixes";
      exportHtmlBtn.style.fontSize = "11px";
      exportHtmlBtn.style.padding = "3px 8px";
      exportHtmlBtn.addEventListener("click", () => {
        this.exportIncidentBundle();
      });
      triageActions.appendChild(exportHtmlBtn);
      const copyAllBtn = this.makeSessionPromptButton(
        "dr-debug-export-btn",
        "Copy for AI",
        "Copy surgical, minimal incident brief (Ponytail Protocol \u2014 80% Token Saver) for Claude Code, Antigravity & Cursor"
      );
      copyAllBtn.style.marginRight = "4px";
      triageActions.appendChild(copyAllBtn);
      headerWrapper.appendChild(triageActions);
      this.triageContainer.appendChild(headerWrapper);
      if (telemetry.memory && telemetry.memory.usedMB) {
        this.heapMetricBadge.innerHTML = `<span class="dr-debug-status-dot dot-sys"></span> <span id="dr-debug-heap-val">Heap: ${telemetry.memory.usedMB}MB</span>`;
      }
      const ctrl = this.getControllerInstance();
      const allRecords = ((_a = ctrl == null ? void 0 : ctrl.getNetworkRecords) == null ? void 0 : _a.call(ctrl)) || [];
      const errorCount = (telemetry.errors || []).length;
      const failNetCount = allRecords.filter((r) => r.isFailed).length;
      const totalIssues = errorCount + failNetCount;
      if (this.actionStatusText && this.actionStatusDot) {
        if (totalIssues > 0) {
          this.actionStatusDot.className = "dr-debug-status-dot dot-err";
          this.actionStatusText.textContent = `${totalIssues} active issue${totalIssues === 1 ? "" : "s"} detected (${errorCount} error${errorCount === 1 ? "" : "s"}, ${failNetCount} failed API${failNetCount === 1 ? "" : "s"})`;
          (_b = this.queryButton) == null ? void 0 : _b.classList.add("pulse");
        } else {
          this.actionStatusDot.className = "dr-debug-status-dot dot-ok";
          this.actionStatusText.textContent = "Substrate healthy (no active runtime errors)";
          (_c = this.queryButton) == null ? void 0 : _c.classList.remove("pulse");
        }
      }
      if (telemetry.errors.length > 0) {
        for (const errItem of telemetry.errors) {
          const isObj = typeof errItem === "object" && errItem !== null;
          const errMsg = isObj ? errItem.message || JSON.stringify(errItem) : String(errItem);
          const errId = isObj ? errItem.id : void 0;
          const item = document.createElement("div");
          item.className = "dr-debug-telemetry-item error";
          item.innerHTML = `
          <div class="dr-debug-telemetry-meta">
            <span class="dr-debug-telemetry-tag error"><span class="dr-debug-status-dot dot-critical"></span> RUNTIME EXCEPTION</span>
            <span class="dr-debug-telemetry-time">Just now</span>
            <div class="dr-debug-telemetry-actions" style="margin-left:auto; display:flex; gap:6px; align-items:center;"></div>
          </div>
          <div class="dr-debug-telemetry-payload">
            ${this.escapeHtml(errMsg)}
          </div>
        `;
          const actionsDiv = item.querySelector(".dr-debug-telemetry-actions");
          actionsDiv.appendChild(this.makeAIPromptButton(errId, errMsg));
          actionsDiv.appendChild(this.makeCopyBtn(errMsg));
          this.triageContainer.appendChild(item);
        }
      }
      if (telemetry.slowRequests.length > 0) {
        for (const reqItem of telemetry.slowRequests) {
          const isObj = typeof reqItem === "object" && reqItem !== null;
          let reqSummary = "";
          let reqId;
          let isFail = false;
          let curlCmd;
          if (isObj) {
            reqId = reqItem.id;
            isFail = !!reqItem.isFailed || reqItem.status && reqItem.status >= 400;
            reqSummary = `${reqItem.method} ${reqItem.url} ${reqItem.status ? `[${reqItem.status}]` : ""} (${Math.round(reqItem.duration || 0)}ms)`;
            curlCmd = reqItem.curl || (reqItem.method && reqItem.url ? `curl -X ${reqItem.method} "${reqItem.url}"` : void 0);
          } else {
            reqSummary = String(reqItem);
            isFail = reqSummary.includes("[50") || reqSummary.includes("[40") || reqSummary.includes("[0]");
            const matched = allRecords.find((r) => reqSummary.includes(r.url) || reqSummary.includes(r.id));
            if (matched) {
              reqId = matched.id;
              curlCmd = matched.curl || `curl -X ${matched.method} "${matched.url}"`;
            }
          }
          const item = document.createElement("div");
          item.className = `dr-debug-telemetry-item ${isFail ? "net-fail" : "warn"}`;
          item.innerHTML = `
          <div class="dr-debug-telemetry-meta">
            <span class="dr-debug-telemetry-tag ${isFail ? "net-fail" : "warn"}">
              <span class="dr-debug-status-dot ${isFail ? "dot-critical" : "dot-warn"}"></span>
              ${isFail ? "HTTP NETWORK ANOMALY" : "LATENCY ANOMALY"}
            </span>
            <span class="dr-debug-telemetry-time">Substrate trace</span>
            <div class="dr-debug-telemetry-actions" style="margin-left:auto; display:flex; gap:6px; align-items:center;"></div>
          </div>
          <div class="dr-debug-telemetry-payload">
            ${this.escapeHtml(reqSummary)}
          </div>
        `;
          const actionsDiv = item.querySelector(".dr-debug-telemetry-actions");
          actionsDiv.appendChild(this.makeAIPromptButton(reqId, reqSummary));
          if (curlCmd) {
            actionsDiv.appendChild(this.makeCurlButton(curlCmd));
          }
          actionsDiv.appendChild(this.makeNetworkMockButton(reqItem));
          actionsDiv.appendChild(this.makeReplayButton(reqItem));
          actionsDiv.appendChild(this.makeCopyBtn(reqSummary));
          this.triageContainer.appendChild(item);
        }
      }
      if (telemetry.memory) {
        const item = document.createElement("div");
        item.className = "dr-debug-telemetry-item ok";
        item.innerHTML = `
        <div class="dr-debug-telemetry-meta">
          <span class="dr-debug-telemetry-tag ok"><span class="dr-debug-status-dot dot-ok"></span> V8 MEMORY SUBSYSTEM</span>
          <span class="dr-debug-telemetry-time">Live Snapshot</span>
        </div>
        <div class="dr-debug-telemetry-text">
          Used Heap: <strong>${telemetry.memory.usedMB || 0} MB</strong> / Allocated: <strong>${telemetry.memory.totalMB || 0} MB</strong>
        </div>
      `;
        this.triageContainer.appendChild(item);
      }
      if (this.triageContainer.children.length === 1) {
        const emptyState = document.createElement("div");
        emptyState.className = "dr-debug-triage-empty";
        emptyState.innerHTML = `
        <div class="dr-debug-status-dot dot-ok" style="width: 12px; height: 12px; margin-bottom: 8px;"></div>
        <strong class="dr-debug-triage-empty-title">Substrate is completely healthy.</strong>
        <p class="dr-debug-triage-empty-desc">Zero unhandled exceptions, zero network timeouts recorded.</p>
      `;
        this.triageContainer.appendChild(emptyState);
      }
    }
    getControllerInstance() {
      if (typeof this.onCloseOrOptions === "object" && this.onCloseOrOptions.getController) {
        const ctrl = this.onCloseOrOptions.getController();
        if (ctrl) return ctrl;
      }
      if (typeof window !== "undefined" && window.__DR_DEBUG__) {
        return window.__DR_DEBUG__.getController();
      }
      return void 0;
    }
    makeAIPromptButton(targetId, fallbackText) {
      const btn = document.createElement("button");
      btn.className = "dr-debug-copy-inline-btn primary";
      btn.title = "Copy surgical debug prompt with Ponytail Minimality Protocol for AI coding agents";
      btn.innerHTML = `<span>Copy for AI</span>`;
      btn.addEventListener("click", async (e) => {
        e.stopPropagation();
        const ctrl = this.getControllerInstance();
        let text = "";
        if (ctrl) {
          text = ctrl.getUnifiedAIDebugPrompt(targetId);
        }
        if (!text && this.getSessionPrompt) {
          text = this.getSessionPrompt();
        }
        if (!text) {
          text = fallbackText || "No detailed telemetry found.";
        }
        const ok = await this.copyToClipboard(text);
        btn.innerHTML = ok ? `<span>Copied AI Prompt!</span>` : `<span>Copy failed</span>`;
        btn.classList.toggle("copied", ok);
        setTimeout(() => {
          btn.innerHTML = `<span>Copy for AI</span>`;
          btn.classList.remove("copied");
        }, 2500);
      });
      return btn;
    }
    makeCurlButton(curlCmd) {
      const btn = document.createElement("button");
      btn.className = "dr-debug-copy-inline-btn";
      btn.title = "Copy executable curl command for terminal reproduction";
      btn.innerHTML = `<span>cURL</span>`;
      this.bindCopyFeedback(btn, () => curlCmd, `<span>cURL</span>`, `<span>Copied cURL!</span>`);
      return btn;
    }
    showThinking(message) {
      if (this.thinkingCard) this.thinkingCard.remove();
      if (this.steps.length === 0) this.timelineContainer.innerHTML = "";
      this.thinkingCard = document.createElement("div");
      this.thinkingCard.className = "dr-debug-thinking-card";
      this.thinkingCard.innerHTML = `
      <div class="dr-debug-thinking-pulse"></div>
      <div class="dr-debug-thinking-body">
        <div class="dr-debug-thinking-label">Dr. Debug \xB7 Reasoning</div>
        <div class="dr-debug-thinking-text">${this.escapeHtml(message)}</div>
      </div>
    `;
      this.timelineContainer.appendChild(this.thinkingCard);
      this.scrollTimelineToBottom();
      if (this.activeTab !== "timeline") this.switchTab("timeline");
    }
    clearThinking() {
      if (this.thinkingCard) {
        this.thinkingCard.remove();
        this.thinkingCard = null;
      }
    }
    updateCausalGraph(graph) {
      if (this.activeTab === "graph" && this.isVisible()) {
        this.causalGraphView.updateGraph(graph);
      }
      const newHtml = graph.nodes.length > 0 ? `<span>Causal Graph <span style="background:rgba(251,146,60,0.2);color:#fb923c;border:1px solid rgba(251,146,60,0.4);padding:1px 5px;border-radius:9999px;font-size:9px;font-weight:700">${graph.nodes.length}</span></span>` : `<span>Causal Graph</span>`;
      if (this.tabGraph.innerHTML !== newHtml) {
        this.tabGraph.innerHTML = newHtml;
      }
    }
    toggleMaximize() {
      this.isMaximized = !this.isMaximized;
      this.element.classList.toggle("maximized", this.isMaximized);
      this.maximizeBtn.innerHTML = this.isMaximized ? "\u2921" : "\u2922";
      this.maximizeBtn.title = this.isMaximized ? "Restore size" : "Expand to full page";
      if (this.isMaximized) {
        this.element.style.left = "";
        this.element.style.top = "";
        this.element.style.right = "";
        this.element.style.bottom = "";
      }
    }
    /**
     * Clipboard write that reports whether it actually succeeded.
     */
    async copyToClipboard(text) {
      return await copyToClipboard(text);
    }
    /** Wires a button to a copy action with honest success/failure feedback. */
    bindCopyFeedback(btn, getText, idleHtml, okHtml, failHtml = "<span>Copy failed</span>") {
      btn.addEventListener("click", async (e) => {
        e.stopPropagation();
        const text = getText();
        if (!text) {
          btn.innerHTML = "<span>Nothing to copy</span>";
          setTimeout(() => {
            btn.innerHTML = idleHtml;
          }, 1800);
          return;
        }
        const ok = await this.copyToClipboard(text);
        btn.innerHTML = ok ? okHtml : failHtml;
        btn.classList.toggle("copied", ok);
        setTimeout(() => {
          btn.innerHTML = idleHtml;
          btn.classList.remove("copied");
        }, 2200);
      });
    }
    makeSessionPromptButton(className, label, title) {
      const btn = document.createElement("button");
      btn.className = className;
      btn.title = title;
      const idle = `<span>${label}</span>`;
      btn.innerHTML = idle;
      this.bindCopyFeedback(
        btn,
        () => {
          var _a;
          return ((_a = this.getSessionPrompt) == null ? void 0 : _a.call(this)) || "";
        },
        idle,
        "<span>Copied for AI</span>"
      );
      return btn;
    }
    makeCopyBtn(text) {
      const btn = document.createElement("button");
      btn.className = "dr-debug-copy-inline";
      btn.title = "Copy to clipboard";
      const idle = `<svg viewBox="0 0 24 24" width="12" height="12" fill="none" stroke="currentColor" stroke-width="2"><rect x="9" y="9" width="13" height="13" rx="2"/><path d="M5 15H4a2 2 0 01-2-2V4a2 2 0 012-2h9a2 2 0 012 2v1"/></svg>`;
      const copied = `<svg viewBox="0 0 24 24" width="12" height="12" fill="none" stroke="currentColor" stroke-width="2.2"><path d="M20 6L9 17l-5-5"/></svg>`;
      btn.innerHTML = idle;
      this.bindCopyFeedback(btn, () => text, idle, copied, "!");
      return btn;
    }
    startUptimeTicker() {
      setInterval(() => {
        const sec = Math.floor((Date.now() - this.startTime) / 1e3);
        const m = Math.floor(sec / 60).toString().padStart(2, "0");
        const s = (sec % 60).toString().padStart(2, "0");
        const el = this.element.querySelector("#dr-debug-uptime-val");
        if (el) el.textContent = `${m}:${s}`;
      }, 1e3);
    }
    triggerInvestigate() {
      const customQuery = this.queryInput.value.trim();
      const query = customQuery || "Diagnose active incident, trace causal debug route, and synthesize verified code patch.";
      this.setBusy(true);
      this.switchTab("timeline");
      this.onInvestigateHandler(query);
    }
    formatDiffHtml(diff) {
      return diff.split("\n").map((line) => {
        if (line.startsWith("+++") || line.startsWith("---") || line.startsWith("@@")) {
          return `<div class="dr-debug-diff-meta">${this.escapeHtml(line)}</div>`;
        }
        if (line.startsWith("+")) return `<span class="dr-debug-diff-add">${this.escapeHtml(line)}</span>`;
        if (line.startsWith("-")) return `<span class="dr-debug-diff-del">${this.escapeHtml(line)}</span>`;
        return `<div>${this.escapeHtml(line)}</div>`;
      }).join("");
    }
    escapeHtml(str) {
      return str.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
    }
    restoreSavedSize() {
      if (typeof localStorage === "undefined" || typeof window === "undefined") return;
      try {
        const raw = localStorage.getItem("dr_debug_cockpit_size");
        if (!raw) return;
        const size = JSON.parse(raw);
        if (size && typeof size.width === "number" && typeof size.height === "number") {
          const winW = window.innerWidth || 1024;
          const winH = window.innerHeight || 768;
          const validW = Math.max(360, Math.min(winW - 24, size.width));
          const validH = Math.max(340, Math.min(winH - 30, size.height));
          this.element.style.width = `${validW}px`;
          this.element.style.height = `${validH}px`;
        }
      } catch {
      }
    }
    resetSize() {
      this.element.style.width = "";
      this.element.style.height = "";
      try {
        if (typeof localStorage !== "undefined") {
          localStorage.removeItem("dr_debug_cockpit_size");
        }
      } catch {
      }
    }
    resetLayout() {
      this.resetSize();
      this.element.style.left = "";
      this.element.style.top = "";
      this.element.style.right = "";
      this.element.style.bottom = "";
      if (this.isMaximized) {
        this.toggleMaximize();
      }
    }
    initResizable() {
      const handleT = document.createElement("div");
      handleT.className = "dr-debug-resize-handle dr-debug-resize-t";
      handleT.title = "Drag to resize Cockpit height";
      const handleB = document.createElement("div");
      handleB.className = "dr-debug-resize-handle dr-debug-resize-b";
      handleB.title = "Drag to resize Cockpit height";
      const handleL = document.createElement("div");
      handleL.className = "dr-debug-resize-handle dr-debug-resize-l";
      handleL.title = "Drag to resize Cockpit width";
      const handleR = document.createElement("div");
      handleR.className = "dr-debug-resize-handle dr-debug-resize-r";
      handleR.title = "Drag to resize Cockpit width";
      const handleTL = document.createElement("div");
      handleTL.className = "dr-debug-resize-handle dr-debug-resize-tl";
      handleTL.title = "Drag to resize Cockpit dynamically";
      const gripTL = document.createElement("div");
      gripTL.className = "dr-debug-resize-corner-grip";
      handleTL.appendChild(gripTL);
      const handleTR = document.createElement("div");
      handleTR.className = "dr-debug-resize-handle dr-debug-resize-tr";
      handleTR.title = "Drag to resize Cockpit dynamically";
      const handleBL = document.createElement("div");
      handleBL.className = "dr-debug-resize-handle dr-debug-resize-bl";
      handleBL.title = "Drag to resize Cockpit dynamically";
      const handleBR = document.createElement("div");
      handleBR.className = "dr-debug-resize-handle dr-debug-resize-br";
      handleBR.title = "Drag to resize Cockpit dynamically";
      const gripBR = document.createElement("div");
      gripBR.className = "dr-debug-resize-corner-grip-br";
      handleBR.appendChild(gripBR);
      this.element.appendChild(handleT);
      this.element.appendChild(handleB);
      this.element.appendChild(handleL);
      this.element.appendChild(handleR);
      this.element.appendChild(handleTL);
      this.element.appendChild(handleTR);
      this.element.appendChild(handleBL);
      this.element.appendChild(handleBR);
      const attachResizeHandler = (handle, edge) => {
        let isResizing = false;
        let startX = 0;
        let startY = 0;
        let startLeft = 0;
        let startTop = 0;
        let startRight = 0;
        let startBottom = 0;
        let startWidth = 0;
        let startHeight = 0;
        let isPositionedByLeft = false;
        let isPositionedByTop = false;
        const handleResizeStart = (clientX, clientY, pointerId) => {
          if (this.isMaximized) return;
          isResizing = true;
          startX = clientX;
          startY = clientY;
          const rect = this.element.getBoundingClientRect();
          startLeft = rect.left;
          startTop = rect.top;
          startRight = rect.right;
          startBottom = rect.bottom;
          startWidth = rect.width;
          startHeight = rect.height;
          isPositionedByLeft = this.element.style.left !== "" && this.element.style.left !== "auto";
          isPositionedByTop = this.element.style.top !== "" && this.element.style.top !== "auto";
          this.element.classList.add("dr-debug-resizing");
          if (pointerId !== void 0 && typeof handle.setPointerCapture === "function") {
            try {
              handle.setPointerCapture(pointerId);
            } catch {
            }
          }
        };
        const handleResizeMove = (clientX, clientY) => {
          if (!isResizing) return;
          const winW = typeof window !== "undefined" ? window.innerWidth : 1920;
          const winH = typeof window !== "undefined" ? window.innerHeight : 1080;
          const minW = Math.min(380, winW - 32);
          const maxW = winW - 16;
          const minH = 340;
          const maxH = winH - 20;
          const isLeft = edge === "left" || edge === "top-left" || edge === "bottom-left";
          const isRight = edge === "right" || edge === "top-right" || edge === "bottom-right";
          const isTop = edge === "top" || edge === "top-left" || edge === "top-right";
          const isBottom = edge === "bottom" || edge === "bottom-left" || edge === "bottom-right";
          if (isLeft) {
            const deltaX = clientX - startX;
            const maxAllowedLeft = startRight - minW;
            const minAllowedLeft = Math.max(8, startRight - maxW);
            const targetLeft = Math.max(minAllowedLeft, Math.min(maxAllowedLeft, startLeft + deltaX));
            const newW = startRight - targetLeft;
            if (isPositionedByLeft) {
              this.element.style.left = `${targetLeft}px`;
            }
            this.element.style.width = `${newW}px`;
          } else if (isRight) {
            const deltaX = clientX - startX;
            const maxAllowedRight = Math.min(winW - 8, startLeft + maxW);
            const minAllowedRight = startLeft + minW;
            const targetRight = Math.max(minAllowedRight, Math.min(maxAllowedRight, startRight + deltaX));
            const newW = targetRight - startLeft;
            if (!isPositionedByLeft) {
              this.element.style.left = `${startLeft}px`;
              this.element.style.right = "auto";
              isPositionedByLeft = true;
            }
            this.element.style.width = `${newW}px`;
          }
          if (isTop) {
            const deltaY = clientY - startY;
            const maxAllowedTop = startBottom - minH;
            const minAllowedTop = Math.max(8, startBottom - maxH);
            const targetTop = Math.max(minAllowedTop, Math.min(maxAllowedTop, startTop + deltaY));
            const newH = startBottom - targetTop;
            if (isPositionedByTop) {
              this.element.style.top = `${targetTop}px`;
            }
            this.element.style.height = `${newH}px`;
          } else if (isBottom) {
            const deltaY = clientY - startY;
            const maxAllowedBottom = Math.min(winH - 8, startTop + maxH);
            const minAllowedBottom = startTop + minH;
            const targetBottom = Math.max(minAllowedBottom, Math.min(maxAllowedBottom, startBottom + deltaY));
            const newH = targetBottom - startTop;
            if (!isPositionedByTop) {
              this.element.style.top = `${startTop}px`;
              this.element.style.bottom = "auto";
              isPositionedByTop = true;
            }
            this.element.style.height = `${newH}px`;
          }
        };
        const handleResizeEnd = (pointerId) => {
          if (!isResizing) return;
          isResizing = false;
          this.element.classList.remove("dr-debug-resizing");
          if (pointerId !== void 0 && typeof handle.releasePointerCapture === "function") {
            try {
              handle.releasePointerCapture(pointerId);
            } catch {
            }
          }
          const rect = this.element.getBoundingClientRect();
          try {
            if (typeof localStorage !== "undefined") {
              localStorage.setItem(
                "dr_debug_cockpit_size",
                JSON.stringify({ width: Math.round(rect.width), height: Math.round(rect.height) })
              );
            }
          } catch {
          }
        };
        if (typeof window !== "undefined" && "PointerEvent" in window) {
          handle.addEventListener("pointerdown", (e) => {
            if (e.button !== 0) return;
            e.preventDefault();
            e.stopPropagation();
            handleResizeStart(e.clientX, e.clientY, e.pointerId);
          });
          handle.addEventListener("pointermove", (e) => {
            handleResizeMove(e.clientX, e.clientY);
          });
          handle.addEventListener("pointerup", (e) => {
            handleResizeEnd(e.pointerId);
          });
          handle.addEventListener("pointercancel", (e) => {
            handleResizeEnd(e.pointerId);
          });
        }
        handle.addEventListener("mousedown", (e) => {
          if (e.button !== 0 || isResizing) return;
          e.preventDefault();
          e.stopPropagation();
          handleResizeStart(e.clientX, e.clientY);
          const onMouseMove = (ev) => handleResizeMove(ev.clientX, ev.clientY);
          const onMouseUp = () => {
            handleResizeEnd();
            window.removeEventListener("mousemove", onMouseMove);
            window.removeEventListener("mouseup", onMouseUp);
          };
          window.addEventListener("mousemove", onMouseMove);
          window.addEventListener("mouseup", onMouseUp);
        });
      };
      attachResizeHandler(handleT, "top");
      attachResizeHandler(handleB, "bottom");
      attachResizeHandler(handleL, "left");
      attachResizeHandler(handleR, "right");
      attachResizeHandler(handleTL, "top-left");
      attachResizeHandler(handleTR, "top-right");
      attachResizeHandler(handleBL, "bottom-left");
      attachResizeHandler(handleBR, "bottom-right");
    }
    initDraggable(header) {
      let isDragging = false;
      let startX = 0;
      let startY = 0;
      let initialX = 0;
      let initialY = 0;
      const handleDragStart = (clientX, clientY, target, pointerId) => {
        if (this.isMaximized) return;
        if (target.closest(".dr-debug-close-btn") || target.tagName === "BUTTON" || target.tagName === "INPUT" || target.tagName === "A") {
          return;
        }
        isDragging = true;
        startX = clientX;
        startY = clientY;
        const rect = this.element.getBoundingClientRect();
        initialX = rect.left;
        initialY = rect.top;
        this.element.style.left = `${initialX}px`;
        this.element.style.top = `${initialY}px`;
        this.element.style.right = "auto";
        this.element.style.bottom = "auto";
        if (pointerId !== void 0 && typeof header.setPointerCapture === "function") {
          try {
            header.setPointerCapture(pointerId);
          } catch {
          }
        }
      };
      const handleDragMove = (clientX, clientY) => {
        if (!isDragging) return;
        const dx = clientX - startX;
        const dy = clientY - startY;
        let newX = initialX + dx;
        let newY = initialY + dy;
        const winW = typeof window !== "undefined" ? window.innerWidth : 1920;
        const winH = typeof window !== "undefined" ? window.innerHeight : 1080;
        const maxX = winW - this.element.offsetWidth - 8;
        const maxY = winH - this.element.offsetHeight - 8;
        newX = Math.max(8, Math.min(newX, maxX));
        newY = Math.max(8, Math.min(newY, maxY));
        this.element.style.left = `${newX}px`;
        this.element.style.top = `${newY}px`;
      };
      const handleDragEnd = (pointerId) => {
        if (!isDragging) return;
        isDragging = false;
        if (pointerId !== void 0 && typeof header.releasePointerCapture === "function") {
          try {
            header.releasePointerCapture(pointerId);
          } catch {
          }
        }
      };
      if (typeof window !== "undefined" && "PointerEvent" in window) {
        header.addEventListener("pointerdown", (e) => {
          if (e.button !== 0) return;
          handleDragStart(e.clientX, e.clientY, e.target, e.pointerId);
        });
        header.addEventListener("pointermove", (e) => {
          handleDragMove(e.clientX, e.clientY);
        });
        header.addEventListener("pointerup", (e) => {
          handleDragEnd(e.pointerId);
        });
        header.addEventListener("pointercancel", (e) => {
          handleDragEnd(e.pointerId);
        });
      }
      header.addEventListener("mousedown", (e) => {
        if (e.button !== 0 || isDragging) return;
        handleDragStart(e.clientX, e.clientY, e.target);
        const onMouseMove = (ev) => handleDragMove(ev.clientX, ev.clientY);
        const onMouseUp = () => {
          handleDragEnd();
          window.removeEventListener("mousemove", onMouseMove);
          window.removeEventListener("mouseup", onMouseUp);
        };
        window.addEventListener("mousemove", onMouseMove);
        window.addEventListener("mouseup", onMouseUp);
      });
    }
    createInTabHeader(tabKey, title, dotClass = "dot-sys") {
      var _a;
      const header = document.createElement("div");
      header.className = "dr-debug-tab-view-header";
      header.innerHTML = `
      <div class="dr-debug-tab-view-title">
        <span class="dr-debug-status-dot ${dotClass}"></span>
        <span>${title}</span>
      </div>
      <button class="dr-debug-tab-guide-trigger" id="dr-debug-guide-btn-${tabKey}" title="What is ${title}? Click for guide" aria-label="${title} Guide">
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round">
          <circle cx="12" cy="12" r="10"></circle>
          <line x1="12" y1="16" x2="12" y2="12"></line>
          <line x1="12" y1="8" x2="12.01" y2="8"></line>
        </svg>
        <span>Guide</span>
      </button>
    `;
      (_a = header.querySelector(`#dr-debug-guide-btn-${tabKey}`)) == null ? void 0 : _a.addEventListener("click", (e) => {
        e.stopPropagation();
        this.toggleTabInfo(tabKey);
      });
      return header;
    }
    createTabButton(tabKey, labelHtml, isActive) {
      const button = document.createElement("button");
      button.className = `dr-debug-tab${isActive ? " active" : ""}`;
      button.setAttribute("data-tab", tabKey);
      button.innerHTML = labelHtml;
      button.addEventListener("click", () => {
        this.switchTab(tabKey);
      });
      return button;
    }
    renderTabInfoCard(tabKey) {
      const guide = TAB_GUIDES[tabKey];
      const isActive = this.activeTab === tabKey;
      this.tabInfoCard.innerHTML = `
      <div class="dr-debug-tab-info-header">
        <div class="dr-debug-tab-info-title-box">
          <span class="dr-debug-tab-info-icon">${guide.icon}</span>
          <span class="dr-debug-tab-info-title">${guide.title}</span>
          <span class="dr-debug-tab-info-badge">${guide.badge}</span>
        </div>
        <button class="dr-debug-close-btn" id="dr-debug-tab-info-close" title="Close Guide">\u2715</button>
      </div>
      <div class="dr-debug-tab-info-body">
        <div class="dr-debug-tab-info-section">
          <div class="dr-debug-tab-info-sec-title"><span>What This Tab Does</span></div>
          <div class="dr-debug-tab-info-desc">${guide.description}</div>
        </div>
        <div class="dr-debug-tab-info-section">
          <div class="dr-debug-tab-info-sec-title"><span>How To Use It</span></div>
          <ul class="dr-debug-tab-info-tips">
            ${guide.tips.map(
        (tip) => `
              <li class="dr-debug-tab-info-tip-item">
                <span class="dr-debug-tab-info-tip-bullet">${tip.bullet}</span>
                <span class="dr-debug-tab-info-tip-text">${tip.text}</span>
              </li>
            `
      ).join("")}
          </ul>
        </div>
      </div>
      <div class="dr-debug-tab-info-footer">
        <div class="dr-debug-tab-info-status ${isActive ? "active" : ""}">
          <span>${isActive ? "\u25CF Active Tab" : "\u25CB Inactive Tab"}</span>
        </div>
        <div class="dr-debug-tab-info-actions">
          ${!isActive ? `<button class="dr-debug-tab-info-btn-switch" id="dr-debug-tab-info-switch">
                  <span>Switch to ${guide.title}</span>
                </button>` : ""}
          <button class="dr-debug-tab-info-btn-gotit" id="dr-debug-tab-info-gotit">Got it</button>
        </div>
      </div>
    `;
      const closeBtn = this.tabInfoCard.querySelector("#dr-debug-tab-info-close");
      closeBtn == null ? void 0 : closeBtn.addEventListener("click", () => this.hideTabInfo());
      const gotItBtn = this.tabInfoCard.querySelector("#dr-debug-tab-info-gotit");
      gotItBtn == null ? void 0 : gotItBtn.addEventListener("click", () => this.hideTabInfo());
      const switchBtn = this.tabInfoCard.querySelector("#dr-debug-tab-info-switch");
      switchBtn == null ? void 0 : switchBtn.addEventListener("click", () => {
        this.switchTab(tabKey);
        this.hideTabInfo();
      });
    }
    showTabInfo(tabKey) {
      this.activeInfoTab = tabKey;
      this.renderTabInfoCard(tabKey);
      this.tabInfoBackdrop.style.display = "block";
      this.tabInfoCard.style.display = "flex";
    }
    hideTabInfo() {
      this.activeInfoTab = null;
      this.tabInfoBackdrop.style.display = "none";
      this.tabInfoCard.style.display = "none";
    }
    toggleTabInfo(tabKey) {
      if (this.isTabInfoVisible() && this.activeInfoTab === tabKey) {
        this.hideTabInfo();
      } else {
        this.showTabInfo(tabKey);
      }
    }
    isTabInfoVisible() {
      return this.tabInfoCard.style.display === "flex";
    }
    getActiveTabInfo() {
      return this.activeInfoTab;
    }
    setTheme(theme) {
      var _a, _b, _c;
      const validTheme = normalizeDrDebugTheme(theme);
      this.currentTheme = validTheme;
      this.element.classList.remove(
        "theme-minimal-glass",
        "theme-windows-xp",
        "theme-monotone-skeuomorphic",
        "theme-arcade-8bit"
      );
      if (validTheme === "minimal-glass" || validTheme === "windows-xp") {
        this.element.classList.add("theme-minimal-glass");
      } else if (validTheme === "monotone-skeuomorphic") {
        this.element.classList.add("theme-monotone-skeuomorphic");
      } else if (validTheme === "arcade-8bit") {
        this.element.classList.add("theme-arcade-8bit");
      }
      try {
        localStorage.setItem("dr_debug_theme", validTheme);
      } catch {
      }
      (_a = this.settingsModal) == null ? void 0 : _a.setTheme(validTheme);
      (_c = (_b = this.options).onThemeChange) == null ? void 0 : _c.call(_b, validTheme);
    }
    getTheme() {
      return this.currentTheme;
    }
    updateSettings(settings) {
      if (settings.theme) {
        this.setTheme(settings.theme);
      }
      this.settingsModal.updateSettings(settings);
      if (settings.errorChime) {
        this.audioChimes.setErrorChimeProfile(settings.errorChime);
      }
    }
    openCustomQuery(query) {
      if (this.queryInput) {
        this.queryInput.value = query;
      }
      if (this.customQueryDrawer) {
        this.customQueryDrawer.style.display = "block";
      }
    }
    makeNetworkMockButton(reqItem) {
      const btn = document.createElement("button");
      btn.className = "dr-debug-mock-chip";
      btn.textContent = "Mock 500";
      btn.title = "Mock 500: Intercept matching requests and return HTTP 500 response";
      btn.addEventListener("click", (e) => {
        var _a;
        e.stopPropagation();
        const ctrl = this.getControllerInstance();
        const mockInterceptor = (_a = ctrl == null ? void 0 : ctrl.getNetworkMock) == null ? void 0 : _a.call(ctrl);
        const url = typeof reqItem === "object" ? reqItem.url : String(reqItem);
        if (mockInterceptor) {
          mockInterceptor.addRule({
            urlPattern: url,
            mockStatus: 500,
            mockBody: JSON.stringify({ error: "Mocked 500 Internal Server Error (Dr. Debug Mock Substrate)" }),
            isActive: true
          });
          btn.textContent = "Mock Active";
          btn.style.background = "rgba(244,63,94,0.3)";
          btn.style.color = "#fff";
        } else {
          btn.textContent = "Mock Rule Added";
        }
      });
      return btn;
    }
    makeReplayButton(reqItem) {
      const btn = document.createElement("button");
      btn.className = "dr-debug-mock-chip";
      btn.textContent = "Replay \u21BA";
      btn.title = "Replay Request: Re-sends this request in the current browser session";
      btn.addEventListener("click", async (e) => {
        e.stopPropagation();
        const url = typeof reqItem === "object" ? reqItem.url : String(reqItem);
        const method = typeof reqItem === "object" ? reqItem.method || "GET" : "GET";
        btn.textContent = "Replaying...";
        try {
          await fetch(url, { method });
          btn.textContent = "Replayed \u2713";
        } catch {
          btn.textContent = "Replayed (Failed)";
        }
        setTimeout(() => {
          btn.textContent = "Replay \u21BA";
        }, 2e3);
      });
      return btn;
    }
    exportIncidentBundle() {
      var _a, _b, _c, _d;
      const ctrl = this.getControllerInstance();
      const rawTelemetry = ctrl ? ctrl.getTelemetry() : { errors: [], slowRequests: [] };
      const interactions = ((_a = ctrl == null ? void 0 : ctrl.getInteractions) == null ? void 0 : _a.call(ctrl)) || [];
      const bundleData = {
        timestamp: (/* @__PURE__ */ new Date()).toISOString(),
        url: typeof window !== "undefined" ? window.location.href : "http://localhost",
        userAgent: typeof navigator !== "undefined" ? navigator.userAgent : "Browser",
        viewport: {
          width: typeof window !== "undefined" ? window.innerWidth : 1920,
          height: typeof window !== "undefined" ? window.innerHeight : 1080
        },
        metrics: {
          errorCount: ((_b = rawTelemetry.errors) == null ? void 0 : _b.length) || 0,
          failedNetCount: ((_c = rawTelemetry.failedRequests) == null ? void 0 : _c.length) || 0,
          slowNetCount: ((_d = rawTelemetry.slowRequests) == null ? void 0 : _d.length) || 0
        },
        errors: (rawTelemetry.errors || []).map((e) => ({
          message: typeof e === "string" ? e : e.message || "Unknown error",
          stack: typeof e === "object" ? e.stack : void 0,
          timestamp: e.timestamp || Date.now()
        })),
        networkRequests: (rawTelemetry.network || rawTelemetry.failedRequests || []).map((r) => ({
          url: r.url || "",
          method: r.method || "GET",
          status: r.status || 0,
          durationMs: r.duration || 0,
          error: r.error
        })),
        interactions: interactions.map((i) => ({
          type: i.type,
          timestamp: i.timestamp,
          target: i.target,
          detail: i.detail
        })),
        prescription: this.lastPrescription ? {
          rootCause: this.lastPrescription.rootCause,
          steps: this.lastPrescription.steps,
          codePatches: this.lastPrescription.codePatches
        } : void 0
      };
      this.incidentExporter.exportHTML(bundleData);
    }
    async copyGitHubIssue() {
      var _a, _b, _c, _d;
      const ctrl = this.getControllerInstance();
      const rawTelemetry = ctrl ? ctrl.getTelemetry() : { errors: [], slowRequests: [] };
      const interactions = ((_a = ctrl == null ? void 0 : ctrl.getInteractions) == null ? void 0 : _a.call(ctrl)) || [];
      const bundleData = {
        timestamp: (/* @__PURE__ */ new Date()).toISOString(),
        url: typeof window !== "undefined" ? window.location.href : "http://localhost",
        userAgent: typeof navigator !== "undefined" ? navigator.userAgent : "Browser",
        viewport: {
          width: typeof window !== "undefined" ? window.innerWidth : 1920,
          height: typeof window !== "undefined" ? window.innerHeight : 1080
        },
        metrics: {
          errorCount: ((_b = rawTelemetry.errors) == null ? void 0 : _b.length) || 0,
          failedNetCount: ((_c = rawTelemetry.failedRequests) == null ? void 0 : _c.length) || 0,
          slowNetCount: ((_d = rawTelemetry.slowRequests) == null ? void 0 : _d.length) || 0
        },
        errors: (rawTelemetry.errors || []).map((e) => ({
          message: typeof e === "string" ? e : e.message || "Unknown error",
          stack: typeof e === "object" ? e.stack : void 0,
          timestamp: e.timestamp || Date.now()
        })),
        networkRequests: (rawTelemetry.network || rawTelemetry.failedRequests || []).map((r) => ({
          url: r.url || "",
          method: r.method || "GET",
          status: r.status || 0,
          durationMs: r.duration || 0,
          error: r.error
        })),
        interactions: interactions.map((i) => ({
          type: i.type,
          timestamp: i.timestamp,
          target: i.target,
          detail: i.detail
        })),
        prescription: this.lastPrescription ? {
          rootCause: this.lastPrescription.rootCause,
          steps: this.lastPrescription.steps,
          codePatches: this.lastPrescription.codePatches
        } : void 0
      };
      return this.incidentExporter.copyGitHubIssue(bundleData);
    }
  };

  // packages/ui/src/components/FloatingPill.ts
  var FloatingPill = class {
    element;
    badgeText;
    equalizer;
    audioChimes;
    isDragging = false;
    startX = 0;
    startY = 0;
    initialX = 0;
    initialY = 0;
    hasMoved = false;
    isCollapsed = false;
    previousTotalIssues = 0;
    currentTheme = "dr-debug";
    constructor(onClick, audioChimes, onEasterEgg) {
      this.audioChimes = audioChimes || new AudioChimes();
      this.element = document.createElement("div");
      this.element.className = "dr-debug-pill";
      this.element.title = "Dr. Debug - Click to open Cockpit \xB7 Double-click to collapse \xB7 Alt+Click for Easter Egg";
      this.equalizer = document.createElement("div");
      this.equalizer.className = "dr-debug-equalizer";
      for (let i = 0; i < 3; i++) {
        const bar = document.createElement("div");
        bar.className = "dr-debug-eq-bar";
        this.equalizer.appendChild(bar);
      }
      const icon = document.createElement("span");
      icon.className = "dr-debug-pill-icon";
      const img = document.createElement("img");
      img.src = DR_DEBUG_LOGO;
      img.className = "dr-debug-logo pill-logo";
      img.alt = "Dr. Debug";
      icon.appendChild(img);
      this.badgeText = document.createElement("div");
      this.badgeText.className = "dr-debug-pill-badge";
      this.renderBadge("Dr. Debug", "ACTIVE", "ok");
      this.element.appendChild(this.equalizer);
      this.element.appendChild(icon);
      this.element.appendChild(this.badgeText);
      this.element.addEventListener("click", (e) => {
        if (this.hasMoved) return;
        if ((e.altKey || e.shiftKey) && this.currentTheme === "arcade-8bit") {
          onEasterEgg == null ? void 0 : onEasterEgg();
          return;
        }
        if (this.isCollapsed) {
          this.expand();
        } else {
          onClick();
        }
      });
      this.element.addEventListener("dblclick", (e) => {
        e.stopPropagation();
        this.toggleCollapse();
      });
      this.restoreSavedPosition();
      this.initDraggable();
    }
    getElement() {
      return this.element;
    }
    getIsCollapsed() {
      return this.isCollapsed;
    }
    collapse() {
      if (this.isCollapsed) return;
      this.isCollapsed = true;
      this.element.classList.add("dr-debug-pill-collapsed");
      this.element.title = "Dr. Debug (Collapsed) \u2014 Click to expand HUD";
      this.audioChimes.playClickSound();
    }
    expand() {
      if (!this.isCollapsed) return;
      this.isCollapsed = false;
      this.element.classList.remove("dr-debug-pill-collapsed");
      this.element.title = "Dr. Debug - Click to open Cockpit \xB7 Double-click to collapse";
      this.audioChimes.playClickSound();
    }
    toggleCollapse() {
      if (this.isCollapsed) {
        this.expand();
      } else {
        this.collapse();
      }
      return this.isCollapsed;
    }
    /**
     * Smoothly recenters the floating pill to its default home position (bottom-right: 24px, 24px),
     * uncollapses if collapsed, clears saved position, and gives audio/visual feedback.
     */
    recenter() {
      this.element.style.left = "";
      this.element.style.top = "";
      this.element.style.right = "24px";
      this.element.style.bottom = "24px";
      if (this.isCollapsed) {
        this.expand();
      }
      try {
        if (typeof localStorage !== "undefined") {
          localStorage.removeItem("dr_debug_pill_pos");
        }
      } catch {
      }
      this.audioChimes.playClickSound();
      this.element.classList.remove("dr-debug-pill-recentered");
      void this.element.offsetWidth;
      this.element.classList.add("dr-debug-pill-recentered");
      setTimeout(() => {
        this.element.classList.remove("dr-debug-pill-recentered");
      }, 1200);
    }
    restoreSavedPosition() {
      if (typeof localStorage === "undefined" || typeof window === "undefined") return;
      try {
        const raw = localStorage.getItem("dr_debug_pill_pos");
        if (!raw) return;
        const pos = JSON.parse(raw);
        if (pos && typeof pos.top === "number" && (pos.side === "left" || pos.side === "right")) {
          const maxY = Math.max(8, (window.innerHeight || 800) - 50);
          const validTop = Math.max(8, Math.min(maxY, pos.top));
          const validOffset = typeof pos.offset === "number" ? pos.offset : 20;
          this.element.style.top = `${validTop}px`;
          this.element.style.bottom = "auto";
          if (pos.side === "left") {
            this.element.style.left = `${validOffset}px`;
            this.element.style.right = "auto";
          } else {
            this.element.style.left = "auto";
            this.element.style.right = `${validOffset}px`;
          }
        }
      } catch {
      }
    }
    renderBadge(title, chipText, chipClass) {
      if (typeof document === "undefined") return;
      while (this.badgeText.firstChild) {
        this.badgeText.removeChild(this.badgeText.firstChild);
      }
      const titleSpan = document.createElement("span");
      titleSpan.className = "dr-debug-pill-title";
      titleSpan.textContent = title;
      const chipSpan = document.createElement("span");
      chipSpan.className = `dr-debug-chip ${chipClass}`;
      chipSpan.textContent = chipText;
      this.badgeText.appendChild(titleSpan);
      this.badgeText.appendChild(document.createTextNode(" "));
      this.badgeText.appendChild(chipSpan);
    }
    updateStatus(errorCount, failedNetCount = 0, slowNetCount = 0, isRunning = false) {
      if (typeof document === "undefined") return;
      if (isRunning) {
        this.renderBadge("Dr. Debug", "DIAGNOSING", "run");
        return;
      }
      const totalIssues = errorCount + failedNetCount + slowNetCount;
      if (totalIssues > this.previousTotalIssues && (errorCount > 0 || failedNetCount > 0)) {
        this.audioChimes.playIncidentAlert();
      }
      this.previousTotalIssues = totalIssues;
      if (totalIssues > 0) {
        this.element.classList.add("has-incident");
        while (this.badgeText.firstChild) {
          this.badgeText.removeChild(this.badgeText.firstChild);
        }
        const chips = [];
        if (errorCount > 0) chips.push({ text: `${errorCount} ERR`, cls: "err" });
        if (failedNetCount > 0) chips.push({ text: `${failedNetCount} NET`, cls: "net" });
        if (slowNetCount > 0) chips.push({ text: `${slowNetCount} SLOW`, cls: "net" });
        chips.forEach((c, idx) => {
          if (idx > 0) this.badgeText.appendChild(document.createTextNode(" "));
          const chipSpan = document.createElement("span");
          chipSpan.className = `dr-debug-chip ${c.cls}`;
          chipSpan.textContent = c.text;
          this.badgeText.appendChild(chipSpan);
        });
      } else {
        this.element.classList.remove("has-incident");
        this.renderBadge("Dr. Debug", "HEALTHY", "ok");
      }
    }
    initDraggable() {
      const handleDragStart = (clientX, clientY, pointerId) => {
        this.isDragging = true;
        this.hasMoved = false;
        this.startX = clientX;
        this.startY = clientY;
        const rect = this.element.getBoundingClientRect();
        this.initialX = rect.left;
        this.initialY = rect.top;
        this.element.classList.add("dr-debug-pill-dragging");
        if (pointerId !== void 0 && typeof this.element.setPointerCapture === "function") {
          try {
            this.element.setPointerCapture(pointerId);
          } catch {
          }
        }
      };
      const handleDragMove = (clientX, clientY) => {
        if (!this.isDragging) return;
        const dx = clientX - this.startX;
        const dy = clientY - this.startY;
        if (Math.abs(dx) > 3 || Math.abs(dy) > 3) {
          this.hasMoved = true;
          const pillW = this.element.offsetWidth || 140;
          const pillH = this.element.offsetHeight || 38;
          const winW = typeof window !== "undefined" ? window.innerWidth : 1024;
          const winH = typeof window !== "undefined" ? window.innerHeight : 768;
          const minX = 8;
          const maxX = Math.max(minX, winW - pillW - 8);
          const minY = 8;
          const maxY = Math.max(minY, winH - pillH - 8);
          const clampedX = Math.max(minX, Math.min(maxX, this.initialX + dx));
          const clampedY = Math.max(minY, Math.min(maxY, this.initialY + dy));
          this.element.style.left = `${clampedX}px`;
          this.element.style.top = `${clampedY}px`;
          this.element.style.right = "auto";
          this.element.style.bottom = "auto";
        }
      };
      const handleDragEnd = (pointerId) => {
        if (!this.isDragging) return;
        this.isDragging = false;
        this.element.classList.remove("dr-debug-pill-dragging");
        if (pointerId !== void 0 && typeof this.element.releasePointerCapture === "function") {
          try {
            this.element.releasePointerCapture(pointerId);
          } catch {
          }
        }
        if (this.hasMoved) {
          const rect = this.element.getBoundingClientRect();
          const winW = typeof window !== "undefined" ? window.innerWidth : 1024;
          const winH = typeof window !== "undefined" ? window.innerHeight : 768;
          const snapPadding = 20;
          const isNearLeftEdge = rect.left < 50;
          const isNearRightEdge = rect.right > winW - 50;
          let side;
          if (rect.left < winW / 2) {
            this.element.style.left = `${snapPadding}px`;
            this.element.style.right = "auto";
            side = "left";
          } else {
            this.element.style.left = "auto";
            this.element.style.right = `${snapPadding}px`;
            side = "right";
          }
          const maxY = Math.max(8, winH - rect.height - 8);
          const clampedY = Math.max(8, Math.min(maxY, rect.top));
          this.element.style.top = `${clampedY}px`;
          this.element.style.bottom = "auto";
          try {
            if (typeof localStorage !== "undefined") {
              localStorage.setItem(
                "dr_debug_pill_pos",
                JSON.stringify({ side, top: clampedY, offset: snapPadding })
              );
            }
          } catch {
          }
          if (isNearLeftEdge || isNearRightEdge) {
            this.collapse();
          }
        }
      };
      if (typeof window !== "undefined" && "PointerEvent" in window) {
        this.element.addEventListener("pointerdown", (e) => {
          if (e.button !== 0) return;
          handleDragStart(e.clientX, e.clientY, e.pointerId);
        });
        this.element.addEventListener("pointermove", (e) => {
          handleDragMove(e.clientX, e.clientY);
        });
        this.element.addEventListener("pointerup", (e) => {
          handleDragEnd(e.pointerId);
        });
        this.element.addEventListener("pointercancel", (e) => {
          handleDragEnd(e.pointerId);
        });
      }
      this.element.addEventListener("mousedown", (e) => {
        if (e.button !== 0) return;
        if (this.isDragging) return;
        handleDragStart(e.clientX, e.clientY);
        const onMouseMove = (ev) => handleDragMove(ev.clientX, ev.clientY);
        const onMouseUp = () => {
          handleDragEnd();
          window.removeEventListener("mousemove", onMouseMove);
          window.removeEventListener("mouseup", onMouseUp);
        };
        window.addEventListener("mousemove", onMouseMove);
        window.addEventListener("mouseup", onMouseUp);
      });
    }
    setTheme(theme) {
      this.currentTheme = theme;
      this.element.classList.remove(
        "theme-minimal-glass",
        "theme-windows-xp",
        "theme-monotone-skeuomorphic",
        "theme-arcade-8bit"
      );
      if (theme === "minimal-glass" || theme === "windows-xp") {
        this.element.classList.add("theme-minimal-glass");
      } else if (theme === "monotone-skeuomorphic") {
        this.element.classList.add("theme-monotone-skeuomorphic");
      } else if (theme === "arcade-8bit") {
        this.element.classList.add("theme-arcade-8bit");
      }
    }
    getAudioChimes() {
      return this.audioChimes;
    }
  };

  // packages/ui/src/components/StethoscopeInspector.ts
  var StethoscopeInspector = class {
    isActive = false;
    options;
    overlayEl = null;
    badgeEl = null;
    currentTarget = null;
    hoveredListeners = null;
    constructor(options = {}) {
      this.options = options;
    }
    getIsActive() {
      return this.isActive;
    }
    toggle() {
      if (this.isActive) {
        this.deactivate();
      } else {
        this.activate();
      }
      return this.isActive;
    }
    activate() {
      var _a, _b, _c;
      if (this.isActive || typeof document === "undefined") return;
      this.isActive = true;
      this.createOverlay();
      const onMove = (e) => {
        var _a2, _b2;
        if (!this.isActive) return;
        const target = e.target;
        if (!target || ((_a2 = target.id) == null ? void 0 : _a2.startsWith("dr-debug")) || ((_b2 = target.closest) == null ? void 0 : _b2.call(target, "#dr-debug-root"))) {
          this.hideOverlay();
          return;
        }
        this.currentTarget = target;
        this.updateOverlay(target);
      };
      const onClick = (e) => {
        var _a2, _b2, _c2, _d;
        if (!this.isActive) return;
        const target = e.target;
        if (((_a2 = target == null ? void 0 : target.id) == null ? void 0 : _a2.startsWith("dr-debug")) || ((_b2 = target == null ? void 0 : target.closest) == null ? void 0 : _b2.call(target, "#dr-debug-root"))) return;
        e.preventDefault();
        e.stopPropagation();
        if (this.currentTarget) {
          const info = this.inspectElement(this.currentTarget);
          (_d = (_c2 = this.options).onElementInspected) == null ? void 0 : _d.call(_c2, info);
          this.deactivate();
        }
      };
      const onKeyDown = (e) => {
        if (e.key === "Escape") {
          this.deactivate();
        }
      };
      this.hoveredListeners = { move: onMove, click: onClick, keydown: onKeyDown };
      window.addEventListener("mousemove", onMove, true);
      window.addEventListener("click", onClick, true);
      window.addEventListener("keydown", onKeyDown, true);
      (_a = document.body) == null ? void 0 : _a.classList.add("dr-debug-stethoscope-active");
      (_c = (_b = this.options).onToggle) == null ? void 0 : _c.call(_b, true);
    }
    deactivate() {
      var _a, _b, _c;
      if (!this.isActive) return;
      this.isActive = false;
      if (this.hoveredListeners) {
        window.removeEventListener("mousemove", this.hoveredListeners.move, true);
        window.removeEventListener("click", this.hoveredListeners.click, true);
        window.removeEventListener("keydown", this.hoveredListeners.keydown, true);
        this.hoveredListeners = null;
      }
      this.hideOverlay();
      if (typeof document !== "undefined") {
        (_a = document.body) == null ? void 0 : _a.classList.remove("dr-debug-stethoscope-active");
      }
      this.currentTarget = null;
      (_c = (_b = this.options).onToggle) == null ? void 0 : _c.call(_b, false);
    }
    createOverlay() {
      if (typeof document === "undefined" || this.overlayEl) return;
      this.overlayEl = document.createElement("div");
      this.overlayEl.className = "dr-debug-stethoscope-overlay";
      this.overlayEl.style.display = "none";
      this.badgeEl = document.createElement("div");
      this.badgeEl.className = "dr-debug-stethoscope-badge";
      this.badgeEl.style.display = "none";
      document.body.appendChild(this.overlayEl);
      document.body.appendChild(this.badgeEl);
    }
    updateOverlay(el) {
      if (!this.overlayEl || !this.badgeEl) return;
      const rect = el.getBoundingClientRect();
      this.overlayEl.style.display = "block";
      this.overlayEl.style.top = `${rect.top + window.scrollY}px`;
      this.overlayEl.style.left = `${rect.left + window.scrollX}px`;
      this.overlayEl.style.width = `${rect.width}px`;
      this.overlayEl.style.height = `${rect.height}px`;
      const tag = el.tagName.toLowerCase();
      const id = el.id ? `#${el.id}` : "";
      const cls = typeof el.className === "string" && el.className ? `.${el.className.split(/\s+/).slice(0, 2).join(".")}` : "";
      const compName = this.detectComponentName(el);
      this.badgeEl.style.display = "flex";
      this.badgeEl.innerHTML = `
      <span class="badge-tag">&lt;${tag}${id}${cls}&gt;</span>
      ${compName ? `<span class="badge-comp">\u269B ${compName}</span>` : ""}
      <span class="badge-dims">${Math.round(rect.width)}\xD7${Math.round(rect.height)}</span>
    `;
      const badgeTop = rect.top + window.scrollY - 28;
      this.badgeEl.style.top = `${badgeTop > 5 ? badgeTop : rect.bottom + window.scrollY + 6}px`;
      this.badgeEl.style.left = `${Math.max(8, rect.left + window.scrollX)}px`;
    }
    hideOverlay() {
      if (this.overlayEl) this.overlayEl.style.display = "none";
      if (this.badgeEl) this.badgeEl.style.display = "none";
    }
    inspectElement(el) {
      var _a;
      const rect = el.getBoundingClientRect();
      const selector = this.getSelector(el);
      const compName = this.detectComponentName(el);
      const attributes = {};
      if (el.attributes) {
        for (let i = 0; i < el.attributes.length; i++) {
          const attr = el.attributes[i];
          if (!attr.name.startsWith("data-dr-debug")) {
            attributes[attr.name] = attr.value.slice(0, 80);
          }
        }
      }
      return {
        selector,
        tagName: el.tagName.toLowerCase(),
        id: el.id || "",
        className: typeof el.className === "string" ? el.className : "",
        componentName: compName,
        dimensions: {
          width: Math.round(rect.width),
          height: Math.round(rect.height),
          top: Math.round(rect.top),
          left: Math.round(rect.left)
        },
        textContentSnippet: ((_a = el.textContent) == null ? void 0 : _a.trim().slice(0, 80)) || "",
        attributes
      };
    }
    detectComponentName(el) {
      var _a, _b, _c, _d;
      try {
        const keys = Object.keys(el);
        const fiberKey = keys.find((k) => k.startsWith("__reactFiber$") || k.startsWith("__reactInternalInstance$"));
        if (fiberKey) {
          let fiber = el[fiberKey];
          while (fiber) {
            if (typeof fiber.type === "function") {
              return fiber.type.displayName || fiber.type.name || void 0;
            }
            if (typeof fiber.type === "string") {
            } else if (fiber.type && typeof fiber.type === "object") {
              return fiber.type.displayName || fiber.type.name || void 0;
            }
            fiber = fiber.return;
          }
        }
        if (el.__vueParentComponent) {
          return ((_b = (_a = el.__vueParentComponent) == null ? void 0 : _a.type) == null ? void 0 : _b.name) || ((_d = (_c = el.__vueParentComponent) == null ? void 0 : _c.type) == null ? void 0 : _d.__name);
        }
      } catch {
      }
      return void 0;
    }
    highlightFailingElements(selectors) {
      var _a;
      if (typeof document === "undefined") return;
      document.querySelectorAll(".dr-debug-error-boundary-outline").forEach((node) => {
        node.classList.remove("dr-debug-error-boundary-outline");
      });
      for (const sel of selectors) {
        try {
          const el = document.querySelector(sel);
          if (el && !((_a = el.id) == null ? void 0 : _a.startsWith("dr-debug"))) {
            el.classList.add("dr-debug-error-boundary-outline");
          }
        } catch {
        }
      }
    }
    getSelector(el) {
      if (el.id) return `#${el.id}`;
      const tag = el.tagName.toLowerCase();
      const cls = typeof el.className === "string" && el.className ? `.${el.className.split(/\s+/).slice(0, 2).join(".")}` : "";
      return `${tag}${cls}`;
    }
    destroy() {
      var _a, _b;
      this.deactivate();
      if ((_a = this.overlayEl) == null ? void 0 : _a.parentNode) {
        this.overlayEl.parentNode.removeChild(this.overlayEl);
      }
      if ((_b = this.badgeEl) == null ? void 0 : _b.parentNode) {
        this.badgeEl.parentNode.removeChild(this.badgeEl);
      }
      this.overlayEl = null;
      this.badgeEl = null;
    }
  };

  // packages/ui/src/components/pokemonSprites.ts
  var PIKACHU_SPRITE_DATA = "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAC0AAAAsCAYAAADxRjE/AAAAAXNSR0IArs4c6QAAAARnQU1BAACxjwv8YQUAAAAJcEhZcwAADsMAAA7DAcdvqGQAAALgSURBVGhDvZe9cdwwEIUZugSHDC90CSqB4YUqxSUodOgyGLoMh1fChZed5kF40GJ3AYIEeG/mjTQg8PBpiR9qmgbocrk8Yd0+Upxj2DwIWpbr2NAoZg7PZ+jo4PdfP1Lu6OwMmuF/lqkrHBn323IOMCRfISa6r3MXNMaGnAjN/KHQEAL/f3xPdhQ8AK/zd85tOQcY4uuUPgytck6DxqbRFdpbbQ8YGU3AGLxnMiqAF6CZqS3HG+g9wBykQ7ekq00wrPXH/W9m9sEz9tNVRp6ew8gbeBQc4zSodjaXWlpNwJAHDaMaum9NMkeDGljH3cB0KziXwzTZoyvzOoc+uh/GN0FvAdMt4HE5PR+PxxeQkwPj0mCf7Lhc57HQcG2NMyfu+BxGmVXmjZeetRyTe4DpUmg68uJRxdeO9uy2FH1kv/BznUPfarVHQgPg9vHb9G/x7fr2/Df/TODxTRRlAqqOoR54gL6+pb48g1lR/O4VCWMITfAtaKi6aTxoD1xDsz/aJZDOPApN1eEFcA1cjwNIev06UyyNo9CUhXeAvXAPmmBelZlN4LBhW4+9gr7gHVgPmCqBu3Zy4c0TpEEGPga6oeZrz7MDql3K36Ww83NoV9kJ4cC0uhs6fXZuhHlHmoYpOV1ADfM0SULzg0j3gWpLg5vMs3djluZokgTeAq9B18DNG+qFxuD0/RCBabm2M2DAONByX9SAS0XZLUARfgs6VVSDxwpmwLKfaB8CLWSATbVkVVU7/nvhkkvfI6Ly8lk+bZ+yStTWcQYV22SlZeVjXmpHYUaBJxAYwF6VtdlXA3uwzrNuGWgNWLUDVvMoaCiEcYkYMM8OUItHQlOnQjNfT9qtdPFoyE5gAX2OiuAKQp7vtO7zEuCoKkAJ2IPH768AporgPOpoHpM0wbmx5aX1ChkIcT57cqst/tBzZdZ1+79MqboED5fV2eDmgjl4XOllpJ+PVloOYiOdPukIvQz2E5Xco4ELdrsZAAAAAElFTkSuQmCC";
  var GENGAR_SPRITE_DATA = "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAADIAAAA2CAYAAACFrsqnAAAAAXNSR0IArs4c6QAAAARnQU1BAACxjwv8YQUAAAAJcEhZcwAADsMAAA7DAcdvqGQAAAOdSURBVGhD1Zi9cVRBEIQJQSFgEgImpsKQSQiYMgkDUyEoBExMhYCJKU9Uq6pF69Ps773TFVPVdbx9szP97axOlD58uGDcfvn+JHH9vwoB/Li5e7r+dL0F4kOQrq6utmqcFGp8f3v3DLEKkuZVQzocRAVpilfHU0jlHubnWpo3wDSEmlh8x7BJ57qxjVUQzrcp7u8BLIFkkR6U1mTCeTbFZyoBCJbmJefnvikIRRrKggTSv/k+zRKgpaqfa2bOEISnnoZYXMr86uRWRRC+m4LQi9yYMGyQ2jVNpcmEqAD06QMsgZzkIk52QX32QPiuOlmKRq3qnb3kob8CSbqkNUwWTcM9AK/n5wxAS3nNS4ik0wZeMcnXK2H0SfPngpCqn8M318uTsHjFCJNFW6J5ikZ78jRcm+/fTKbaXMH4edV8yj04bSp75jTy/QuEoypKAxXgjBLUfX5ff+yC8OAk5nS/tVogLr4Cw4lprwCsFRC+l0oQRVWYIDZA05USQk0TogeS6y2I8lo5qqlkwTzRGZgehERj7Om+XJOa03D0ClZXg+Yp7yHMz8//QJRT9W1BSEOQ1lRsLM3YHM0nhHMI4prKefj1UIK01L1WGSya5vRMkNFkdPo9iFWQ4TQcORWa9LNN0fSMfJUMcTYQhWEI8vjn8cUIDfbkPQRYBVEevQ6jMiwQ6evNt1fmRpJZ7dGna0gGUW2arrQ0DYc2EcRGbMoaPXtPQhjEPWiaUt4WiKIHkoZGz9L93f2zdkGkbRBtTBAVq4yOnlvrFwNR08oQn6vTr/Jy4jRdaRuEV2sWZGYtp3F2EEUFQ5N8bq3lpFiXpiudBFJdL5qsrhJzcp3TuAiIYSqDIzjnEWIWRPvobymqxoQhSLWmPVUtGq50MoSimophWl8AudYCWAE56Vo5/H8vGiBQS8ynaJpSjUNAFDOGdkTTlQ4FGU1lVzTd0mEgCp3MkTA029OhIGp+FAyNjqS+9LMdBsgGNDgSDa7osKmoWPXnS4mGd8339h0GovHmXxB9zY4SD4AwZwNRI/+uoKlZ5V5CvCuI5e96Gh3pIiAKw7ChmxpoZUo9GObRz3aoGJtVTQ2jT4qQOcleTefS01asgHCvo7qC1VSYM6q7HCrWg5hpSBg+tzSquxQGYZPVhjTP50qH/pwoek1nIBzKzVq9ujv1h9FruNPIQBa/EE6tX4Yh+Hlkk+qgDHdUjzenl2LuKcGDOkePdwsbbwH8BalGFoohl5T8AAAAAElFTkSuQmCC";
  var CHARIZARD_SPRITE_DATA = "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAEQAAABPCAYAAABS1GNxAAAAAXNSR0IArs4c6QAAAARnQU1BAACxjwv8YQUAAAAJcEhZcwAADsMAAA7DAcdvqGQAAAaJSURBVHhe7Zs9ctxGEIUZOnTo0KFDH4FHUKiQR3DoUEfwEXwEHWNDhw4dOnTITK4G8aCHb3oGM1gApEy/qlfaBWb650MDu0VSDw+vqL8ev/8Srr1/dxKAzFz7bkQQ7x5IKAD88/v/UFYKAM9/lFDeJRg1HlMiKP7a13Cv9OnnH76EefzNKyvcpyEguHkr+T4p4v39+eNkxn7T2ircJ8M9AuT24XEy17w5RdFRaA1IbUo4IRUoL7E//TRZubhI00lz3SWarqIV7OccBIEQRgPMEl8OKN44z3s9rOkwZeRZDJNHc7pV/JbhdPC9x+CU7HE2VXcpa5zHdNV8H6cimw7/1KkACRVNZrlpB8mAu5Q1XjNhhLxht08EITHGrCJfHJO/e/xQtcAw4LB6QbSAhNR0BiabGu6XvJ4WhB9/+a1wHGe8IRGGX43aPV0DEqpNSjYx3CupphoMQqAZr1sOg0ndBFMD4s+GDETPdIRaQNh8ZsbbFJ8XTJrZ7+3soRpyIJwSTQb3ZLoUCG8RJmzZoWRAQrUp6ZkM6XIgGn8m23IPECmajzUBI/7thRFqAQkTAM14TQkIk/RaULaAhHwae9ZL3ySQ3ib3QLkMiGDcA0TubdCB1B7GLtXYAhImhLuAMPge9wIJ+YXYguIATwWyNR1xPszjNY/cBgQiKNleAanVKRPCoUD8XO2qZMB6gYQyKAmYao2ZCaIbSAtGeAuIrhrH2PcwZ6YaFAfTqpMmiF4gzSQskkAcBs8TJBNnYj7f36ozM0EMAWGwVlN+TjA4HY39mwX5NGjPKAyZME4BEspgxHHul/1qx95VBbmmmJq8Vo0tE8ZdQPzKCIiunsNgg4wjD0BZxVdub5KxW94FJIOicw4h3nuxPh2uLJa7BcSBE4Y3yWM1jwJJv5AJBpunMxghxZAr+4r9fotuweiF4jDmutqqAWETmZOmqhAyq2nF6AGiJlmvzLW+3upsy6H0NiPP47+4Z7JoByMYbIrNORRCJJzdQEZhyLyye6CEVUMLSNZgll+xtKf13KqpKHDELGYvlHBt9N0s3qcrgxKvR6Gsipoamn9Pq2O6EmxA62muGXELCgs3FTXQ3FDTqhjCmILdbsV3ENoT+7OFRXFfzf48ECAWnqjItwsI70NvMs4/Pz9PZtFugUhGc4pRy5E5g68YiJ2pADEKJLRs8mLmLzMTjJ4mPKDgCIS/bkGpHa/lycQ8e4CEVgWzIS94LmoFzwtlHBYms9lee23rFr4qy8s1m/IgLEL2+9qTEWCPGXuPDUwxoczn5zflV7vmOah+l1JMFAtombHvtWpjT57TzzU1CsN+27YkY/LaMcYdsU8Dz10KRLeIwyCQ7BY6EobHVc3MQSBaNwSkE4bUBFK7hRiz14rDxgVFNR0GhDD8fSVBCsTXpTD+/LV0AqBlBwIoq+OseQhIbPaE/jq+ezC4A/GJyNZNsQghc9J8y2yeoFjLKJBQkWwOyuATAMHQN1eNtK+b4LLxLSfNZ2bzLSC81azGLhUQ/P6NfwOCjun24hUZmg46AZBZF0c1bAGxffuV0E0Lw7aXAtjoiBMA8jyJxXHZgQiWG7X2y6eCUNy4VUIvydnkqJNm54ZWV5xuXbx5/24tyVvOJqRobq/zhpbc2bS0zt0LJFQ0r/u2AuQlMRvb6wTIAuV2K6Ylu1jJ3vvkzeP2IIzp2KFAwgkQNc9nhKbidCBqXp8wXBNaFcem7nECgxD8gi1Q5gnytTOkY+RgsnOrQtnUvU5AOBABUB1eq0DY1JyrAoa+8bKpe4xv0ZkFwKfFQVwGJCt0ghQ/oGZje90BRLbGCxinA6kVuQA5CEotT81qPpsS9nCoWoUeBmX+/3uM33JrStjDoeoG4mbDNNcfBGQ69/njeUB6iqxCGbRGn/FrxkSsYrGPw9QDJCtoj3WlGb/mNwmkVdSoi9HfcJZbH8vs4zDVxtiLyQrbYz4cmbOV/3QQUvaRtmUVx4a3TCByCwRyXqNRKLE+PALG9zBery+DMgJkbopK4QiCf0p9E0BCPVAqMFbKINCCx/hbvhTIrKIIeqQoh0PPS4r4NcfzZST3kSqKcZ9QVJGD1sP2cihPT09ff6R3uxWFvQYUh3FS7lwBI36SJihhf/0aQAjjpNxVTcmmP7map8Rfw0ergJG58ivZU8Wm+f4sTTmW5ucfI+q1/i5OfzB4QT1vQlOjalqN+3t/xnHzf1mcgmVKLpzYNyc2zfcP/wIRvV3JSVn2twAAAABJRU5ErkJggg==";
  var BULBASAUR_SPRITE_DATA = "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAACMAAAApCAYAAAC/QpA/AAAAAXNSR0IArs4c6QAAAARnQU1BAACxjwv8YQUAAAAJcEhZcwAADsMAAA7DAcdvqGQAAAJxSURBVFhHzdY9UsMwEAXgHMElJWVKSsqUKTlCSsocgSPkCJSUlCkpU6bkCBzBXZjn4Wmen1eSnR+HndlJsOTdz5KcYbEYGS+b5YnpY7MGAO/H1Wn78dTl3VBsTETTNOm7z71poClWBMnVIUxXaDYYQcQ4aFYYEbpKBEUo3U6vdVGg8L7dJgy/R6gIdjUQmyP1ewTSFbk6qASJMCXQv8JcBKpBapgIdDOMIxzC5v73w3qd0nuGgRtRfArGITnM8243SO/fC/1hU4wDHMEnjjAO2Rw/UxZBitGm/rdDWJigEmY0iAW0uR9GRWjhCBNBHFMERc1xTQ9griDGapAIVDzULFgDKIRJkDfXcdZjTV53Rxd6w9vPV0pHRBgW9mt8vQ+HQ/fZtm1vXvotUjESDdCcE6diHIRGRPi8HobNUBST2VgnljBelOmNS1vH8YTR1EkRBNf5iSfOPbWvjo9rJgwKRxi/5hggsPfICOR/l0C9M+PNdUU47quzXz6e2tdNAnkDTcJ4kEMI3x5fHd2aCIN7gFEQVkcbe+pLAgAzQUor49viGACA+V6vEoRP6hBH9QAamMA9d0gucY9ixkKqIC3MLRuT3oDLrg19js93S8LgCXkQvXEu2RT3+eF0WIQbgDAJ29Qdxj9U1DS6hmK4j58RpIQZgLg1GOD+1xB8I/hGKYQNom1zEBYhXB1v6gBFAM2MIFrbt68IQVCNQe6/Jsb45nS/K5K+bV6boatUm5smE4XUbXAE5o6FMPQBfWwQXAWiolTEFMjZER02B+gK3hTD0LOk6dBZMBoOuCsGkQPNjgGE/0jzM/tbMUf4m4X0OefGL4K2ZFQPyEd5AAAAAElFTkSuQmCC";

  // packages/ui/src/components/PixelEasterEgg.ts
  var RYU_SPRITE_SVG = `
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32" width="64" height="64" shape-rendering="crispEdges">
  <!-- Hair: Dark Charcoal -->
  <rect x="10" y="3" width="12" height="3" fill="#1c1917" />
  <rect x="8" y="5" width="16" height="4" fill="#1c1917" />
  <rect x="7" y="7" width="4" height="5" fill="#1c1917" />
  <rect x="21" y="7" width="4" height="5" fill="#1c1917" />
  
  <!-- Red Headband (The iconic Ryu Bandana) -->
  <rect x="8" y="9" width="16" height="3" fill="#e11d48" />
  <rect x="6" y="10" width="3" height="3" fill="#be123c" />
  <!-- Headband tail waving to the left -->
  <rect x="3" y="11" width="4" height="2" fill="#e11d48" />
  <rect x="1" y="12" width="3" height="3" fill="#9f1239" />
  <rect x="0" y="14" width="2" height="3" fill="#be123c" />

  <!-- Face: Skin tones -->
  <rect x="10" y="12" width="12" height="6" fill="#fcd34d" />
  <rect x="11" y="13" width="10" height="5" fill="#fef3c7" />
  <!-- Intense Eyebrows & Eyes -->
  <rect x="11" y="13" width="4" height="1" fill="#1c1917" />
  <rect x="17" y="13" width="4" height="1" fill="#1c1917" />
  <rect x="12" y="14" width="2" height="2" fill="#000000" />
  <rect x="18" y="14" width="2" height="2" fill="#000000" />
  <rect x="13" y="14" width="1" height="1" fill="#ffffff" />
  <rect x="19" y="14" width="1" height="1" fill="#ffffff" />
  
  <!-- Mouth / Focused expression -->
  <rect x="14" y="17" width="4" height="1" fill="#b45309" />

  <!-- White Karate Gi & Muscular Shoulders -->
  <rect x="7" y="18" width="18" height="14" fill="#f8fafc" />
  <!-- Gi V-Neck Collar & Chest -->
  <rect x="13" y="18" width="6" height="4" fill="#fcd34d" />
  <rect x="14" y="18" width="4" height="5" fill="#e2e8f0" />
  <!-- Gi Black Trim/Folds -->
  <rect x="11" y="19" width="2" height="13" fill="#cbd5e1" />
  <rect x="19" y="19" width="2" height="13" fill="#94a3b8" />

  <!-- Raised Fist / Thumb Up (Peeking gesture) -->
  <rect x="23" y="15" width="6" height="6" fill="#fcd34d" />
  <rect x="24" y="14" width="4" height="2" fill="#f59e0b" />
  <rect x="25" y="16" width="3" height="3" fill="#ffffff" /> <!-- White wrist wrap -->
  <rect x="24" y="19" width="4" height="2" fill="#b45309" />
</svg>
`;
  var SPIDERMAN_SPRITE_SVG = `
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32" width="64" height="64" shape-rendering="crispEdges">
  <!-- Mask Outline / Red Hood -->
  <rect x="10" y="4" width="12" height="2" fill="#dc2626" />
  <rect x="8" y="6" width="16" height="2" fill="#dc2626" />
  <rect x="7" y="8" width="18" height="12" fill="#ef4444" />
  <rect x="8" y="20" width="16" height="3" fill="#dc2626" />
  <rect x="10" y="23" width="12" height="2" fill="#b91c1c" />
  
  <!-- Web Lines (Black grid on mask) -->
  <rect x="15" y="4" width="2" height="21" fill="#18181b" />
  <rect x="7" y="13" width="18" height="1" fill="#18181b" />
  <rect x="8" y="9" width="16" height="1" fill="#18181b" />
  <rect x="8" y="18" width="16" height="1" fill="#18181b" />
  <!-- Diagonal web segments -->
  <rect x="11" y="7" width="1" height="3" fill="#18181b" />
  <rect x="20" y="7" width="1" height="3" fill="#18181b" />
  <rect x="10" y="14" width="1" height="4" fill="#18181b" />
  <rect x="21" y="14" width="1" height="4" fill="#18181b" />

  <!-- Iconic Large Slanted White Eyes with Black Borders -->
  <!-- Left Eye -->
  <polygon points="9,11 15,11 13,16 9,14" fill="#000000" />
  <polygon points="10,12 14,12 12,15 10,13" fill="#ffffff" />
  <!-- Right Eye -->
  <polygon points="17,11 23,11 23,14 19,16" fill="#000000" />
  <polygon points="18,12 22,12 22,13 20,15" fill="#ffffff" />

  <!-- Blue & Red Shoulders / Peeking Hands -->
  <rect x="5" y="24" width="22" height="8" fill="#1d4ed8" />
  <rect x="11" y="24" width="10" height="8" fill="#ef4444" />
  <rect x="14" y="24" width="4" height="8" fill="#18181b" /> <!-- Spider chest logo stem -->

  <!-- Left Peeking Hand clutching bezel -->
  <rect x="4" y="19" width="4" height="5" fill="#ef4444" />
  <rect x="4" y="18" width="3" height="2" fill="#18181b" />
  <!-- Right Peeking Hand clutching bezel -->
  <rect x="24" y="19" width="4" height="5" fill="#ef4444" />
  <rect x="25" y="18" width="3" height="2" fill="#18181b" />
</svg>
`;
  var DOCTOR_SPRITE_SVG = `
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32" width="64" height="64" shape-rendering="crispEdges">
  <!-- Hair: Mad Scientist / Doctor -->
  <rect x="9" y="3" width="14" height="3" fill="#64748b" />
  <rect x="7" y="5" width="18" height="4" fill="#64748b" />
  <rect x="6" y="8" width="4" height="5" fill="#94a3b8" />
  <rect x="22" y="8" width="4" height="5" fill="#94a3b8" />

  <!-- Silver Head Mirror / Reflector -->
  <circle cx="12" cy="7" r="3" fill="#0ea5e9" />
  <circle cx="12" cy="7" r="2" fill="#ffffff" />
  <rect x="12" y="7" width="1" height="1" fill="#0284c7" />

  <!-- Face -->
  <rect x="9" y="8" width="14" height="10" fill="#fed7aa" />
  <!-- Big Friendly Pixel Glasses -->
  <rect x="9" y="10" width="6" height="4" fill="#0284c7" />
  <rect x="10" y="11" width="4" height="2" fill="#e0f2fe" />
  <rect x="17" y="10" width="6" height="4" fill="#0284c7" />
  <rect x="18" y="11" width="4" height="2" fill="#e0f2fe" />
  <rect x="15" y="11" width="2" height="1" fill="#0369a1" /> <!-- Bridge -->
  <!-- Smile -->
  <rect x="13" y="15" width="6" height="2" fill="#be123c" />
  <rect x="14" y="15" width="4" height="1" fill="#ffffff" />

  <!-- White Doctor Coat & Blue Stethoscope -->
  <rect x="6" y="18" width="20" height="14" fill="#ffffff" />
  <!-- Stethoscope around neck -->
  <rect x="10" y="18" width="2" height="7" fill="#0284c7" />
  <rect x="20" y="18" width="2" height="7" fill="#0284c7" />
  <rect x="11" y="24" width="10" height="2" fill="#0284c7" />
  <rect x="15" y="25" width="2" height="3" fill="#0284c7" />
  <circle cx="16" cy="28" r="2" fill="#94a3b8" />

  <!-- Peeking Hands holding Stethoscope chest piece -->
  <rect x="4" y="17" width="4" height="4" fill="#fed7aa" />
  <rect x="24" y="17" width="4" height="4" fill="#fed7aa" />
</svg>
`;
  var PixelEasterEgg = class {
    container;
    element = null;
    onSound;
    customSpriteUrl;
    isPeeking = false;
    idleInterval = null;
    currentTheme = "dr-debug";
    currentCorner = "bottom-right";
    characters = [
      "pikachu",
      "gengar",
      "charizard",
      "bulbasaur",
      "ryu",
      "spiderman",
      "doctor"
    ];
    currentCharacter = "pikachu";
    constructor(options) {
      this.container = options.container;
      this.onSound = options.onSound;
      this.customSpriteUrl = options.customSpriteUrl;
      this.currentTheme = options.theme || "dr-debug";
      this.init();
    }
    init() {
      this.element = document.createElement("div");
      this.element.className = `dr-debug-pixel-peeker corner-${this.currentCorner}`;
      this.element.setAttribute("title", "8-Bit Easter Egg: Click to interact!");
      this.element.innerHTML = `
      <div class="dr-debug-peeker-speech" style="display: none;">1P READY!</div>
      <div class="dr-debug-peeker-art"></div>
    `;
      this.element.addEventListener("click", (e) => {
        e.stopPropagation();
        this.celebrate();
      });
      this.container.appendChild(this.element);
      if (this.currentTheme === "arcade-8bit") {
        this.startIdleTimer();
      }
    }
    /**
     * Set active UI theme. Only 'arcade-8bit' enables Easter egg triggers & peeker timer.
     */
    setTheme(theme) {
      this.currentTheme = theme;
      if (theme !== "arcade-8bit") {
        this.retreat();
        this.stopIdleTimer();
      } else {
        this.startIdleTimer();
      }
    }
    getTheme() {
      return this.currentTheme;
    }
    getCurrentCorner() {
      return this.currentCorner;
    }
    getElement() {
      return this.element;
    }
    setContainer(newContainer) {
      if (this.element && this.element.parentElement) {
        this.element.parentElement.removeChild(this.element);
      }
      this.container = newContainer;
      if (this.element) {
        this.container.appendChild(this.element);
      }
    }
    /**
     * Set custom sprite image URL (e.g. from spriters-resource or local assets)
     */
    setCustomSprite(url) {
      this.customSpriteUrl = url;
    }
    /**
     * Triggers a peek animation for a specific character or random in a random corner inside Dr. Debug.
     */
    peek(character, force = false, corner) {
      var _a;
      if (this.currentTheme !== "arcade-8bit") {
        return;
      }
      if (this.isPeeking && !force && !character || !this.element) return;
      if (!force && ((_a = this.element.parentElement) == null ? void 0 : _a.classList.contains("hidden"))) {
        return;
      }
      this.isPeeking = true;
      this.currentCharacter = character || this.getRandomCharacter();
      this.currentCorner = corner || this.getRandomCorner();
      this.element.classList.remove(
        "corner-bottom-right",
        "corner-bottom-left",
        "corner-top-right",
        "corner-top-left"
      );
      this.element.classList.add(`corner-${this.currentCorner}`);
      const artContainer = this.element.querySelector(".dr-debug-peeker-art");
      const speech = this.element.querySelector(".dr-debug-peeker-speech");
      if (!artContainer) return;
      if (this.customSpriteUrl) {
        artContainer.innerHTML = `<img src="${this.customSpriteUrl}" alt="Custom Sprite" style="width: 56px; height: 56px; image-rendering: pixelated;" />`;
      } else {
        switch (this.currentCharacter) {
          case "pikachu":
            artContainer.innerHTML = `<img src="${PIKACHU_SPRITE_DATA}" alt="Pikachu" class="dr-debug-sprite-img" style="width: 52px; height: 52px; image-rendering: pixelated;" />`;
            if (speech) speech.textContent = "PIKA-PIKA!";
            break;
          case "gengar":
            artContainer.innerHTML = `<img src="${GENGAR_SPRITE_DATA}" alt="Gengar" class="dr-debug-sprite-img" style="width: 56px; height: 60px; image-rendering: pixelated;" />`;
            if (speech) speech.textContent = "GENGAR HEHE!";
            break;
          case "charizard":
            artContainer.innerHTML = `<img src="${CHARIZARD_SPRITE_DATA}" alt="Charizard" class="dr-debug-sprite-img" style="width: 60px; height: 66px; image-rendering: pixelated;" />`;
            if (speech) speech.textContent = "CHARIZARD ROAR!";
            break;
          case "bulbasaur":
            artContainer.innerHTML = `<img src="${BULBASAUR_SPRITE_DATA}" alt="Bulbasaur" class="dr-debug-sprite-img" style="width: 48px; height: 54px; image-rendering: pixelated;" />`;
            if (speech) speech.textContent = "BULBA-SAUR!";
            break;
          case "spiderman":
            artContainer.innerHTML = SPIDERMAN_SPRITE_SVG;
            if (speech) speech.textContent = "SPIDEY-SENSE!";
            break;
          case "doctor":
            artContainer.innerHTML = DOCTOR_SPRITE_SVG;
            if (speech) speech.textContent = "PATCH TIME!";
            break;
          case "ryu":
          default:
            artContainer.innerHTML = RYU_SPRITE_SVG;
            if (speech) speech.textContent = "HADOUKEN!";
            break;
        }
      }
      if (this.onSound) {
        this.onSound("jump");
      }
      this.element.classList.remove("peek-active", "peek-retreat");
      void this.element.offsetWidth;
      this.element.classList.add("peek-active");
      setTimeout(() => {
        if (speech && this.isPeeking) {
          speech.style.display = "block";
        }
      }, 450);
      setTimeout(() => {
        this.retreat();
      }, 2600);
    }
    /**
     * Retreat back behind the Dr. Debug bezel
     */
    retreat() {
      if (!this.element) return;
      const speech = this.element.querySelector(".dr-debug-peeker-speech");
      if (speech) speech.style.display = "none";
      this.element.classList.remove("peek-active");
      this.element.classList.add("peek-retreat");
      this.isPeeking = false;
      setTimeout(() => {
        if (this.element) {
          this.element.classList.remove("peek-retreat");
        }
      }, 380);
    }
    /**
     * Celebrate interaction (plays victory fanfare or coin and shakes)
     */
    celebrate() {
      var _a;
      if (this.currentTheme !== "arcade-8bit") return;
      if (this.onSound) {
        this.onSound("coin");
      }
      const speech = (_a = this.element) == null ? void 0 : _a.querySelector(".dr-debug-peeker-speech");
      if (speech) {
        switch (this.currentCharacter) {
          case "pikachu":
            speech.textContent = "THUNDERBOLT! +100 PTS";
            break;
          case "gengar":
            speech.textContent = "SHADOW BALL! +100 PTS";
            break;
          case "charizard":
            speech.textContent = "FLAMETHROWER! +100 PTS";
            break;
          case "bulbasaur":
            speech.textContent = "SOLAR BEAM! +100 PTS";
            break;
          case "spiderman":
            speech.textContent = "THWIP! +100 PTS";
            break;
          case "doctor":
            speech.textContent = "DEBUGGED! +100 PTS";
            break;
          case "ryu":
          default:
            speech.textContent = "K.O.! +100 PTS";
            break;
        }
        speech.style.display = "block";
        setTimeout(() => {
          speech.style.display = "none";
          this.retreat();
        }, 1e3);
      }
    }
    /**
     * Get random character from roster
     */
    getRandomCharacter() {
      const idx = Math.floor(Math.random() * this.characters.length);
      return this.characters[idx];
    }
    /**
     * Get random corner inside Dr. Debug box
     */
    getRandomCorner() {
      const corners = ["bottom-right", "bottom-left", "top-right", "top-left"];
      return corners[Math.floor(Math.random() * corners.length)];
    }
    /**
     * Periodic ambient timer: peeks inside Dr. Debug on random corners every 7-15s (short period)
     */
    startIdleTimer() {
      this.stopIdleTimer();
      if (this.currentTheme !== "arcade-8bit") return;
      const nextInterval = 7e3 + Math.random() * 8e3;
      this.idleInterval = window.setTimeout(() => {
        if (this.currentTheme === "arcade-8bit") {
          this.peek();
        }
        this.startIdleTimer();
      }, nextInterval);
    }
    stopIdleTimer() {
      if (this.idleInterval !== null) {
        clearTimeout(this.idleInterval);
        this.idleInterval = null;
      }
    }
    destroy() {
      this.stopIdleTimer();
      if (this.element && this.element.parentElement) {
        this.element.parentElement.removeChild(this.element);
      }
      this.element = null;
    }
  };

  // packages/ui/src/styles.ts
  var shadowStyles = `
@import url('https://fonts.googleapis.com/css2?family=Plus+Jakarta+Sans:wght@400;500;600;700;800&family=Inter:wght@400;500;600;700;800&family=Space+Grotesk:wght@400;500;600;700&family=JetBrains+Mono:wght@400;500;600;700&family=IBM+Plex+Mono:wght@400;500;600;700&family=Silkscreen:wght@400;700&family=Space+Mono:ital,wght@0,400;0,700;1,400&display=swap');

:host {
  all: initial;
  font-family: 'Plus Jakarta Sans', -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif;
  font-size: 13px;
  line-height: 1.45;
  color: #f1f5f9;
  z-index: 2147483647;
  position: fixed;
  pointer-events: none;
  -webkit-font-smoothing: antialiased;
  -moz-osx-font-smoothing: grayscale;
}


* {
  box-sizing: border-box;
  margin: 0;
  padding: 0;
}

/* ==========================================================================
   1. FLOATING PILL HUD (Holographic Capsule with Rotating Border Aura)
   ========================================================================== */

.dr-debug-pill {
  font-family: 'Plus Jakarta Sans', -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif;
  -webkit-font-smoothing: antialiased;
  -moz-osx-font-smoothing: grayscale;
  pointer-events: auto;
  position: fixed;
  bottom: 24px;
  right: 24px;
  display: flex;
  align-items: center;
  gap: 10px;
  background: rgba(10, 14, 23, 0.88);
  border: 1px solid rgba(56, 189, 248, 0.28);
  box-shadow: 
    0 12px 32px -4px rgba(0, 0, 0, 0.7),
    0 4px 12px rgba(6, 182, 212, 0.15),
    inset 0 1px 1px rgba(255, 255, 255, 0.15);
  backdrop-filter: blur(20px) saturate(190%);
  -webkit-backdrop-filter: blur(20px) saturate(190%);
  padding: 7px 16px 7px 12px;
  border-radius: 9999px;
  cursor: pointer;
  user-select: none;
  transition: all 0.3s cubic-bezier(0.16, 1, 0.3, 1);
  will-change: transform, box-shadow, width, height;
}

.dr-debug-pill:hover {
  background: rgba(15, 23, 42, 0.95);
  border-color: rgba(56, 189, 248, 0.6);
  box-shadow: 
    0 16px 40px -4px rgba(0, 0, 0, 0.8),
    0 0 20px rgba(6, 182, 212, 0.4),
    inset 0 1px 1px rgba(255, 255, 255, 0.25);
  transform: translateY(-3px) scale(1.03);
}

.dr-debug-pill:active,
.dr-debug-pill.dr-debug-pill-dragging {
  cursor: grabbing !important;
  transition: none !important;
  transform: scale(1.04);
  box-shadow: 
    0 20px 48px -4px rgba(0, 0, 0, 0.9),
    0 0 28px rgba(6, 182, 212, 0.6),
    inset 0 1px 1px rgba(255, 255, 255, 0.3);
}

.dr-debug-pill.dr-debug-pill-recentered {
  animation: dr-debug-recenter-glow 1.2s ease-out;
}

@keyframes dr-debug-recenter-glow {
  0% {
    transform: scale(1.18);
    box-shadow: 0 0 36px rgba(0, 240, 255, 0.9), 0 0 12px rgba(255, 255, 255, 0.8);
    border-color: #00f0ff;
  }
  50% {
    transform: scale(1.05);
    box-shadow: 0 0 24px rgba(0, 240, 255, 0.5);
  }
  100% {
    transform: scale(1);
  }
}

/* Stealth Bezel Collapse: Mini 36px Glowing Orb HUD */
.dr-debug-pill.dr-debug-pill-collapsed {
  padding: 8px !important;
  width: 36px !important;
  height: 36px !important;
  min-width: 36px !important;
  border-radius: 50% !important;
  gap: 0 !important;
  justify-content: center !important;
  box-shadow: 
    0 8px 24px rgba(0, 0, 0, 0.85),
    0 0 14px rgba(6, 182, 212, 0.35),
    inset 0 1px 1px rgba(255, 255, 255, 0.25);
  animation: orb-gentle-breathe 3s infinite ease-in-out;
}

.dr-debug-pill.dr-debug-pill-collapsed .dr-debug-equalizer,
.dr-debug-pill.dr-debug-pill-collapsed .dr-debug-pill-badge {
  display: none !important;
}

.dr-debug-pill.dr-debug-pill-collapsed .dr-debug-pill-icon {
  font-size: 15px;
  margin: 0;
  display: flex;
  align-items: center;
  justify-content: center;
}

.dr-debug-pill.dr-debug-pill-collapsed.has-incident {
  border-color: rgba(244, 63, 94, 0.7) !important;
  box-shadow: 
    0 8px 24px rgba(0, 0, 0, 0.9),
    0 0 18px rgba(244, 63, 94, 0.6),
    inset 0 1px 1px rgba(255, 255, 255, 0.3) !important;
  animation: orb-pulse-red 1.6s infinite ease-in-out !important;
}

@keyframes orb-gentle-breathe {
  0%, 100% { box-shadow: 0 8px 24px rgba(0, 0, 0, 0.85), 0 0 12px rgba(6, 182, 212, 0.3); }
  50% { box-shadow: 0 8px 28px rgba(0, 0, 0, 0.95), 0 0 20px rgba(6, 182, 212, 0.6); }
}

@keyframes orb-pulse-red {
  0%, 100% { box-shadow: 0 8px 24px rgba(0, 0, 0, 0.9), 0 0 12px rgba(244, 63, 94, 0.4); transform: scale(1); }
  50% { box-shadow: 0 10px 30px rgba(0, 0, 0, 0.95), 0 0 22px rgba(244, 63, 94, 0.85); transform: scale(1.06); }
}

/* Live Equalizer Activity Waves */
.dr-debug-equalizer {
  display: flex;
  align-items: flex-end;
  gap: 2.5px;
  height: 14px;
  width: 14px;
}

.dr-debug-eq-bar {
  flex: 1;
  background: #00f0ff;
  border-radius: 2px;
  height: 4px;
  transition: height 0.2s ease;
  animation: eq-pulse 1.4s ease-in-out infinite alternate;
}

.dr-debug-eq-bar:nth-child(1) { animation-delay: 0s; }
.dr-debug-eq-bar:nth-child(2) { animation-delay: 0.25s; }
.dr-debug-eq-bar:nth-child(3) { animation-delay: 0.5s; }

@keyframes eq-pulse {
  0% { height: 3px; opacity: 0.6; }
  50% { height: 13px; opacity: 1; }
  100% { height: 6px; opacity: 0.8; }
}

.dr-debug-logo {
  display: inline-block;
  object-fit: contain;
  vertical-align: middle;
  user-select: none;
  pointer-events: none;
}

.dr-debug-logo.pill-logo {
  width: 20px;
  height: 20px;
  border-radius: 4px;
  filter: drop-shadow(0 0 6px rgba(0, 240, 255, 0.7));
}

.dr-debug-logo.header-logo {
  width: 22px;
  height: 22px;
  border-radius: 5px;
  filter: drop-shadow(0 0 8px rgba(0, 240, 255, 0.7));
}

.dr-debug-logo.radar-logo {
  width: 28px;
  height: 28px;
  border-radius: 6px;
  filter: drop-shadow(0 0 10px rgba(0, 240, 255, 0.8));
}

.dr-debug-pill-icon {
  display: flex;
  align-items: center;
  justify-content: center;
}

.dr-debug-pill-badge {
  font-weight: 600;
  font-size: 12px;
  letter-spacing: 0.3px;
  color: #f8fafc;
  display: flex;
  align-items: center;
  gap: 6px;
  font-family: inherit;
}

/* Match Cockpit Header Bold Brand Typography */
.dr-debug-pill-title {
  font-family: 'Plus Jakarta Sans', -apple-system, BlinkMacSystemFont, 'Segoe UI', Inter, sans-serif;
  font-weight: 800;
  font-size: 12.5px;
  letter-spacing: 0.6px;
  color: #ffffff;
  text-shadow: 0 0 12px rgba(255, 255, 255, 0.4);
  display: inline-flex;
  align-items: center;
}

/* Match Cockpit Monospace Telemetry Badges */
.dr-debug-chip {
  padding: 2px 7px;
  border-radius: 9999px;
  font-family: 'JetBrains Mono', ui-monospace, Menlo, monospace;
  font-variant-numeric: tabular-nums;
  font-feature-settings: 'tnum';
  font-size: 10px;
  font-weight: 700;
  letter-spacing: 0.5px;
  text-transform: uppercase;
  display: inline-flex;
  align-items: center;
  line-height: 1.3;
}

.dr-debug-chip.err {
  background: rgba(244, 63, 94, 0.2);
  color: #fb7185;
  border: 1px solid rgba(244, 63, 94, 0.4);
  box-shadow: 0 0 8px rgba(244, 63, 94, 0.3);
}

.dr-debug-chip.net {
  background: rgba(245, 158, 11, 0.2);
  color: #fbbf24;
  border: 1px solid rgba(245, 158, 11, 0.4);
}

.dr-debug-chip.ok {
  background: rgba(16, 185, 129, 0.15);
  color: #34d399;
  border: 1px solid rgba(16, 185, 129, 0.3);
}

.dr-debug-chip.run {
  background: rgba(168, 85, 247, 0.2);
  color: #c084fc;
  border: 1px solid rgba(168, 85, 247, 0.4);
  animation: chip-glow 1.2s infinite alternate;
}

@keyframes chip-glow {
  from { box-shadow: 0 0 4px rgba(168, 85, 247, 0.3); }
  to { box-shadow: 0 0 12px rgba(168, 85, 247, 0.8); }
}

/* ==========================================================================
   2. MAIN COCKPIT DRAWER (Obsidian Glass Floating Terminal)
   ========================================================================== */

.dr-debug-modal {
  pointer-events: auto;
  position: fixed;
  bottom: 80px;
  right: 20px;
  width: 520px;
  max-width: calc(100vw - 32px);
  max-height: calc(100vh - 100px);
  height: 620px;
  background: rgba(8, 12, 22, 0.82);
  border: 1px solid rgba(255, 255, 255, 0.14);
  border-radius: 16px;
  box-shadow:
    0 24px 60px -8px rgba(0, 0, 0, 0.85),
    0 0 32px rgba(6, 182, 212, 0.18),
    inset 0 1px 0 rgba(255, 255, 255, 0.22);
  backdrop-filter: blur(32px) saturate(220%);
  -webkit-backdrop-filter: blur(32px) saturate(220%);
  display: flex;
  flex-direction: column;
  overflow: hidden;
  animation: modal-spring-in 0.3s cubic-bezier(0.16, 1, 0.3, 1);
  z-index: 2147483647;
  transition: all 0.35s cubic-bezier(0.16, 1, 0.3, 1);
}

.dr-debug-modal.dr-debug-resizing {
  transition: none !important;
  user-select: none !important;
}

/* Dynamic Resize Handles */
.dr-debug-resize-handle {
  position: absolute;
  z-index: 100;
  user-select: none;
  touch-action: none;
}

.dr-debug-resize-t {
  top: 0;
  left: 16px;
  right: 16px;
  height: 8px;
  cursor: ns-resize;
}

.dr-debug-resize-b {
  bottom: 0;
  left: 16px;
  right: 16px;
  height: 8px;
  cursor: ns-resize;
}

.dr-debug-resize-l {
  top: 16px;
  left: 0;
  bottom: 16px;
  width: 8px;
  cursor: ew-resize;
}

.dr-debug-resize-r {
  top: 16px;
  right: 0;
  bottom: 16px;
  width: 8px;
  cursor: ew-resize;
}

.dr-debug-resize-tl {
  top: 0;
  left: 0;
  width: 16px;
  height: 16px;
  cursor: nwse-resize;
  display: flex;
  align-items: flex-start;
  justify-content: flex-start;
}

.dr-debug-resize-tr {
  top: 0;
  right: 0;
  width: 16px;
  height: 16px;
  cursor: nesw-resize;
  display: flex;
  align-items: flex-start;
  justify-content: flex-end;
}

.dr-debug-resize-bl {
  bottom: 0;
  left: 0;
  width: 16px;
  height: 16px;
  cursor: nesw-resize;
  display: flex;
  align-items: flex-end;
  justify-content: flex-start;
}

.dr-debug-resize-br {
  bottom: 0;
  right: 0;
  width: 16px;
  height: 16px;
  cursor: nwse-resize;
  display: flex;
  align-items: flex-end;
  justify-content: flex-end;
}

.dr-debug-resize-corner-grip {
  width: 10px;
  height: 10px;
  margin: 3px;
  border-top: 2px solid rgba(56, 189, 248, 0.4);
  border-left: 2px solid rgba(56, 189, 248, 0.4);
  border-top-left-radius: 4px;
  transition: border-color 0.2s;
}

.dr-debug-resize-corner-grip-br {
  width: 10px;
  height: 10px;
  margin: 3px;
  border-bottom: 2px solid rgba(56, 189, 248, 0.4);
  border-right: 2px solid rgba(56, 189, 248, 0.4);
  border-bottom-right-radius: 4px;
  transition: border-color 0.2s;
}

.dr-debug-resize-handle:hover .dr-debug-resize-corner-grip,
.dr-debug-resizing .dr-debug-resize-corner-grip,
.dr-debug-resize-handle:hover .dr-debug-resize-corner-grip-br,
.dr-debug-resizing .dr-debug-resize-corner-grip-br {
  border-color: #00f0ff;
  box-shadow: 0 0 8px rgba(0, 240, 255, 0.6);
}

.dr-debug-modal.hidden {
  display: none;
}

.dr-debug-modal.maximized {
  inset: 10px;
  width: calc(100vw - 20px) !important;
  height: calc(100vh - 20px) !important;
  max-width: none !important;
  max-height: none !important;
  border-radius: 16px;
  bottom: auto;
  right: auto;
}

@keyframes modal-spring-in {
  from { opacity: 0; transform: translateY(16px) scale(0.96); }
  to { opacity: 1; transform: translateY(0) scale(1); }
}

@keyframes slide-in-card {
  from { opacity: 0; transform: translateY(10px); }
  to   { opacity: 1; transform: translateY(0); }
}

@keyframes thinking-pulse {
  0%, 100% { transform: scale(1);   opacity: 0.5; box-shadow: 0 0 0 0 rgba(192,132,252,0.4); }
  50%       { transform: scale(1.4); opacity: 1;   box-shadow: 0 0 0 8px rgba(192,132,252,0); }
}

@keyframes causal-flow {
  from { stroke-dashoffset: 24; }
  to   { stroke-dashoffset: 0; }
}

/* Header (Draggable Handle) */
.dr-debug-header {
  padding: 10px 14px;
  background: linear-gradient(180deg, rgba(255, 255, 255, 0.07) 0%, rgba(255, 255, 255, 0.01) 100%);
  border-bottom: 1px solid rgba(255, 255, 255, 0.08);
  display: flex;
  align-items: center;
  justify-content: space-between;
  cursor: grab;
  user-select: none;
}

.dr-debug-header:active {
  cursor: grabbing;
}

.dr-debug-brand {
  display: flex;
  align-items: center;
  gap: 8px;
}

.dr-debug-brand-icon {
  font-size: 16px;
  display: flex;
  align-items: center;
  filter: drop-shadow(0 0 8px rgba(0, 240, 255, 0.7));
}

.dr-debug-title-text {
  display: inline-flex;
  align-items: baseline;
  gap: 5px;
  flex-wrap: wrap;
  line-height: 1.15;
  user-select: none;
}

.dr-debug-brand-bold {
  color: #ffffff;
  font-weight: 800;
  font-size: 13.5px;
  letter-spacing: 0.8px;
  font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Inter, Roboto, sans-serif;
  text-shadow: 0 0 16px rgba(255, 255, 255, 0.45), 0 2px 4px rgba(0, 0, 0, 0.85);
  -webkit-font-smoothing: antialiased;
  display: inline-block;
}

.dr-debug-brand-sub {
  color: #38bdf8;
  font-weight: 500;
  font-size: 11px;
  letter-spacing: 0.8px;
  opacity: 0.88;
  white-space: nowrap;
  display: inline-flex;
  align-items: center;
  gap: 3px;
}

.dr-debug-brand-sep {
  color: rgba(56, 189, 248, 0.45);
  font-weight: 400;
}

.dr-debug-header-metrics {
  display: flex;
  align-items: center;
  gap: 6px;
  font-size: 10.5px;
  color: #94a3b8;
  font-family: ui-monospace, 'JetBrains Mono', Menlo, monospace;
}

.dr-debug-metric-badge {
  background: rgba(15, 23, 42, 0.6);
  border: 1px solid rgba(255, 255, 255, 0.08);
  padding: 2px 6px;
  border-radius: 5px;
  display: flex;
  align-items: center;
  gap: 4px;
}

.dr-debug-close-btn {
  background: rgba(255, 255, 255, 0.06);
  border: 1px solid rgba(255, 255, 255, 0.1);
  color: #94a3b8;
  cursor: pointer;
  font-size: 12px;
  width: 22px;
  height: 22px;
  border-radius: 5px;
  display: flex;
  align-items: center;
  justify-content: center;
  transition: all 0.2s;
}

.dr-debug-close-btn:hover {
  color: #fff;
  background: rgba(244, 63, 94, 0.4);
  border-color: rgba(244, 63, 94, 0.7);
  transform: scale(1.05);
}

#dr-debug-settings-btn:hover {
  color: #38bdf8;
  background: rgba(56, 189, 248, 0.2);
  border-color: rgba(56, 189, 248, 0.5);
  transform: rotate(30deg) scale(1.05);
}

/* Tabs */
.dr-debug-tabs {
  display: flex;
  background: rgba(6, 9, 16, 0.4);
  border-bottom: 1px solid rgba(255, 255, 255, 0.06);
  padding: 4px 6px;
  gap: 3px;
  overflow-x: auto;
  scrollbar-width: none;
  -ms-overflow-style: none;
  align-items: center;
  flex-shrink: 0;
}

.dr-debug-tabs::-webkit-scrollbar {
  display: none;
}

.dr-debug-tab {
  flex: 1 1 0;
  min-width: max-content;
  height: 28px;
  padding: 4px 8px;
  background: transparent;
  border: 1px solid transparent;
  color: #94a3b8;
  font-size: 11px;
  font-weight: 600;
  border-radius: 6px;
  cursor: pointer;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 5px;
  white-space: nowrap;
  user-select: none;
  box-sizing: border-box;
  transition: color 0.15s ease, background 0.15s ease, border-color 0.15s ease, box-shadow 0.15s ease;
}

.dr-debug-tab:hover {
  color: #f1f5f9;
  background: rgba(255, 255, 255, 0.05);
}

.dr-debug-tab.active {
  color: #38bdf8;
  background: rgba(56, 189, 248, 0.14);
  border-color: rgba(56, 189, 248, 0.35);
  box-shadow: inset 0 1px 1px rgba(255, 255, 255, 0.15);
}

/* In-Tab Guide Trigger & Header */
.dr-debug-tab-view-header {
  display: flex;
  justify-content: space-between;
  align-items: center;
  padding: 6px 10px;
  background: rgba(15, 23, 42, 0.55);
  border: 1px solid rgba(255, 255, 255, 0.07);
  border-radius: 8px;
  margin-bottom: 6px;
  flex-shrink: 0;
}

.dr-debug-tab-view-title {
  display: flex;
  align-items: center;
  gap: 7px;
  font-size: 11.5px;
  font-weight: 700;
  color: #f8fafc;
}

.dr-debug-tab-guide-trigger {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  background: rgba(56, 189, 248, 0.1);
  border: 1px solid rgba(56, 189, 248, 0.28);
  color: #38bdf8;
  border-radius: 9999px;
  padding: 2px 7px;
  font-size: 10px;
  font-weight: 700;
  cursor: pointer;
  transition: all 0.2s cubic-bezier(0.16, 1, 0.3, 1);
  line-height: 1;
}

.dr-debug-tab-guide-trigger:hover {
  background: rgba(56, 189, 248, 0.25);
  border-color: rgba(56, 189, 248, 0.6);
  color: #ffffff;
  transform: scale(1.04);
  box-shadow: 0 0 10px rgba(56, 189, 248, 0.35);
}

.dr-debug-tab-guide-trigger svg {
  width: 10px;
  height: 10px;
  stroke: currentColor;
  flex-shrink: 0;
}

/* Tab Guide Overlay Card */
.dr-debug-tab-info-backdrop {
  position: absolute;
  top: 76px;
  left: 0;
  right: 0;
  bottom: 0;
  background: rgba(4, 7, 15, 0.55);
  backdrop-filter: blur(4px);
  -webkit-backdrop-filter: blur(4px);
  z-index: 94;
  animation: tab-info-fade-in 0.2s ease;
}

.dr-debug-tab-info-card {
  position: absolute;
  top: 80px;
  left: 12px;
  right: 12px;
  max-height: calc(100% - 136px);
  background: rgba(10, 15, 29, 0.96);
  border: 1px solid rgba(56, 189, 248, 0.38);
  border-radius: 12px;
  box-shadow:
    0 20px 50px -8px rgba(0, 0, 0, 0.88),
    0 0 30px rgba(6, 182, 212, 0.22),
    inset 0 1px 1px rgba(255, 255, 255, 0.2);
  backdrop-filter: blur(28px) saturate(200%);
  -webkit-backdrop-filter: blur(28px) saturate(200%);
  z-index: 95;
  display: flex;
  flex-direction: column;
  overflow: hidden;
  animation: tab-info-spring-in 0.25s cubic-bezier(0.16, 1, 0.3, 1);
}

.dr-debug-tab-info-header {
  display: flex;
  justify-content: space-between;
  align-items: center;
  padding: 12px 14px 10px;
  border-bottom: 1px solid rgba(255, 255, 255, 0.08);
  background: rgba(6, 9, 16, 0.6);
}

.dr-debug-tab-info-title-box {
  display: flex;
  align-items: center;
  gap: 8px;
}

.dr-debug-tab-info-icon {
  font-size: 16px;
  line-height: 1;
  display: flex;
  align-items: center;
  justify-content: center;
}

.dr-debug-tab-info-title {
  font-size: 13px;
  font-weight: 700;
  color: #f8fafc;
  letter-spacing: -0.2px;
}

.dr-debug-tab-info-badge {
  font-size: 9.5px;
  font-weight: 700;
  text-transform: uppercase;
  letter-spacing: 0.5px;
  padding: 2px 7px;
  border-radius: 9999px;
  background: rgba(56, 189, 248, 0.16);
  color: #38bdf8;
  border: 1px solid rgba(56, 189, 248, 0.35);
}

.dr-debug-tab-info-body {
  flex: 1;
  overflow-y: auto;
  padding: 14px;
  display: flex;
  flex-direction: column;
  gap: 12px;
  scrollbar-width: thin;
  scrollbar-color: rgba(56, 189, 248, 0.3) rgba(10, 14, 23, 0.4);
}

.dr-debug-tab-info-body::-webkit-scrollbar {
  width: 5px;
}

.dr-debug-tab-info-body::-webkit-scrollbar-thumb {
  background: rgba(56, 189, 248, 0.35);
  border-radius: 9999px;
}

.dr-debug-tab-info-section {
  display: flex;
  flex-direction: column;
  gap: 5px;
}

.dr-debug-tab-info-sec-title {
  font-size: 10px;
  font-weight: 800;
  text-transform: uppercase;
  letter-spacing: 0.6px;
  color: #94a3b8;
  display: flex;
  align-items: center;
  gap: 5px;
}

.dr-debug-tab-info-desc {
  font-size: 12px;
  line-height: 1.5;
  color: #e2e8f0;
  background: rgba(255, 255, 255, 0.03);
  border: 1px solid rgba(255, 255, 255, 0.06);
  border-radius: 8px;
  padding: 9px 11px;
}

.dr-debug-tab-info-tips {
  list-style: none;
  display: flex;
  flex-direction: column;
  gap: 6px;
  margin: 0;
  padding: 0;
}

.dr-debug-tab-info-tip-item {
  display: flex;
  align-items: flex-start;
  gap: 8px;
  font-size: 11.5px;
  line-height: 1.45;
  color: #cbd5e1;
  background: rgba(15, 23, 42, 0.55);
  border: 1px solid rgba(255, 255, 255, 0.05);
  border-radius: 6px;
  padding: 7px 9px;
}

.dr-debug-tab-info-tip-bullet {
  font-size: 12px;
  line-height: 1;
  margin-top: 1px;
  flex-shrink: 0;
}

.dr-debug-tab-info-tip-text strong {
  color: #38bdf8;
  font-weight: 600;
}

.dr-debug-tab-info-footer {
  display: flex;
  justify-content: space-between;
  align-items: center;
  padding: 10px 14px;
  border-top: 1px solid rgba(255, 255, 255, 0.08);
  background: rgba(6, 9, 16, 0.6);
  gap: 10px;
}

.dr-debug-tab-info-status {
  font-size: 11px;
  color: #64748b;
  display: flex;
  align-items: center;
  gap: 5px;
}

.dr-debug-tab-info-status.active {
  color: #34d399;
}

.dr-debug-tab-info-actions {
  display: flex;
  align-items: center;
  gap: 8px;
}

.dr-debug-tab-info-btn-switch {
  background: linear-gradient(135deg, #0284c7 0%, #06b6d4 100%);
  color: #fff;
  border: none;
  border-radius: 6px;
  padding: 5px 12px;
  font-size: 11px;
  font-weight: 700;
  cursor: pointer;
  display: inline-flex;
  align-items: center;
  gap: 4px;
  box-shadow: 0 2px 8px rgba(2, 132, 199, 0.35);
  transition: all 0.2s cubic-bezier(0.16, 1, 0.3, 1);
}

.dr-debug-tab-info-btn-switch:hover {
  transform: translateY(-1px);
  box-shadow: 0 4px 14px rgba(6, 182, 212, 0.5);
}

.dr-debug-tab-info-btn-gotit {
  background: rgba(255, 255, 255, 0.08);
  border: 1px solid rgba(255, 255, 255, 0.12);
  color: #e2e8f0;
  border-radius: 6px;
  padding: 5px 12px;
  font-size: 11px;
  font-weight: 600;
  cursor: pointer;
  transition: all 0.2s;
}

.dr-debug-tab-info-btn-gotit:hover {
  background: rgba(255, 255, 255, 0.15);
  color: #fff;
  border-color: rgba(255, 255, 255, 0.25);
}

@keyframes tab-info-spring-in {
  from {
    opacity: 0;
    transform: translateY(-8px) scale(0.97);
  }
  to {
    opacity: 1;
    transform: translateY(0) scale(1);
  }
}

@keyframes tab-info-fade-in {
  from { opacity: 0; }
  to { opacity: 1; }
}


/* Body Content */
.dr-debug-body {
  flex: 1;
  overflow-y: auto;
  overscroll-behavior: contain;
  scrollbar-width: thin;
  scrollbar-color: rgba(56, 189, 248, 0.3) rgba(10, 14, 23, 0.4);
  padding: 12px;
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.dr-debug-body::-webkit-scrollbar {
  width: 6px;
}

.dr-debug-body::-webkit-scrollbar-track {
  background: rgba(10, 14, 23, 0.4);
}

.dr-debug-body::-webkit-scrollbar-thumb {
  background: rgba(56, 189, 248, 0.3);
  border-radius: 9999px;
}

.dr-debug-body::-webkit-scrollbar-thumb:hover {
  background: rgba(56, 189, 248, 0.6);
}

/* ==========================================================================
   3. DIAGNOSTIC TIMELINE & RE-ACT STEP CARDS
   ========================================================================== */

.dr-debug-timeline-empty {
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  height: 100%;
  text-align: center;
  padding: 40px 20px;
  color: #64748b;
  gap: 12px;
}

.dr-debug-radar-ring {
  width: 52px;
  height: 52px;
  border-radius: 50%;
  border: 2px dashed rgba(56, 189, 248, 0.4);
  display: flex;
  align-items: center;
  justify-content: center;
  font-size: 22px;
  animation: spin-slow 8s linear infinite;
  background: radial-gradient(circle, rgba(56, 189, 248, 0.1) 0%, transparent 70%);
}

@keyframes spin-slow {
  from { transform: rotate(0deg); }
  to { transform: rotate(360deg); }
}

.dr-debug-step-card {
  position: relative;
  background: rgba(15, 23, 42, 0.7);
  border: 1px solid rgba(255, 255, 255, 0.08);
  border-radius: 10px;
  padding: 12px 14px;
  display: flex;
  flex-direction: column;
  gap: 8px;
  transition: border-color 0.2s, background 0.2s;
  box-shadow: 0 4px 12px rgba(0, 0, 0, 0.3);
  animation: slide-in-card 0.32s cubic-bezier(0.16, 1, 0.3, 1);
}

.dr-debug-step-card:hover {
  border-color: rgba(56, 189, 248, 0.3);
  background: rgba(20, 30, 50, 0.8);
}

.dr-debug-step-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
}

.dr-debug-step-left {
  display: flex;
  align-items: center;
  gap: 6px;
}

.dr-debug-step-pill {
  background: linear-gradient(135deg, #a855f7 0%, #6366f1 100%);
  color: #fff;
  font-weight: 700;
  font-size: 10px;
  padding: 2px 6px;
  border-radius: 4px;
  box-shadow: 0 0 6px rgba(168, 85, 247, 0.4);
}

.dr-debug-step-tool {
  background: rgba(56, 189, 248, 0.12);
  border: 1px solid rgba(56, 189, 248, 0.3);
  color: #38bdf8;
  padding: 2px 6px;
  border-radius: 4px;
  font-family: ui-monospace, 'JetBrains Mono', Menlo, monospace;
  font-size: 10.5px;
  font-weight: 600;
}

.dr-debug-step-reasoning-label {
  font-size: 9.5px;
  font-weight: 700;
  text-transform: uppercase;
  letter-spacing: 0.5px;
  color: #a855f7;
  margin-bottom: 2px;
}

.dr-debug-step-thought {
  color: #e2e8f0;
  font-size: 12px;
  line-height: 1.45;
  padding: 6px 10px;
  background: rgba(168, 85, 247, 0.07);
  border-left: 2px solid rgba(168, 85, 247, 0.6);
  border-radius: 0 5px 5px 0;
}

.dr-debug-step-output-label {
  font-size: 9.5px;
  font-weight: 700;
  text-transform: uppercase;
  letter-spacing: 0.5px;
  color: #38bdf8;
  margin-bottom: 2px;
  margin-top: 2px;
}

.dr-debug-step-output {
  background: rgba(6, 9, 16, 0.85);
  border: 1px solid rgba(255, 255, 255, 0.06);
  border-radius: 5px;
  padding: 6px 8px;
  font-family: ui-monospace, 'JetBrains Mono', Menlo, monospace;
  font-size: 10.5px;
  max-height: 130px;
  overflow-y: auto;
  white-space: pre-wrap;
  color: #94a3b8;
  line-height: 1.4;
}

/* \u2500\u2500 AI Thinking / Reasoning Card \u2500\u2500 */
.dr-debug-thinking-card {
  background: rgba(168, 85, 247, 0.06);
  border: 1px solid rgba(168, 85, 247, 0.25);
  border-radius: 10px;
  padding: 12px 14px;
  display: flex;
  align-items: flex-start;
  gap: 10px;
  animation: slide-in-card 0.28s cubic-bezier(0.16, 1, 0.3, 1);
}

.dr-debug-thinking-pulse {
  width: 9px;
  height: 9px;
  border-radius: 50%;
  background: #c084fc;
  flex-shrink: 0;
  margin-top: 3px;
  animation: thinking-pulse 1.1s ease-in-out infinite;
}

.dr-debug-thinking-body {
  display: flex;
  flex-direction: column;
  gap: 3px;
}

.dr-debug-thinking-label {
  font-size: 9.5px;
  font-weight: 700;
  text-transform: uppercase;
  letter-spacing: 0.5px;
  color: #c084fc;
}

.dr-debug-thinking-text {
  font-size: 12px;
  color: #e2e8f0;
  line-height: 1.4;
}

/* ==========================================================================
   4. PRESCRIPTION CARD & UNIFIED DIFF
   ========================================================================== */

.dr-debug-prescription-card {
  background: linear-gradient(145deg, rgba(16, 35, 28, 0.85) 0%, rgba(8, 20, 16, 0.95) 100%);
  border: 1px solid rgba(16, 185, 129, 0.4);
  box-shadow: 0 6px 18px rgba(16, 185, 129, 0.15);
  border-radius: 10px;
  padding: 12px;
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.dr-debug-presc-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
}

.dr-debug-presc-title {
  display: flex;
  align-items: center;
  gap: 6px;
  font-weight: 700;
  color: #34d399;
  font-size: 12.5px;
}

.dr-debug-confidence-chip {
  background: rgba(16, 185, 129, 0.2);
  border: 1px solid rgba(16, 185, 129, 0.4);
  color: #34d399;
  font-weight: 700;
  font-size: 10px;
  padding: 2px 6px;
  border-radius: 9999px;
}

.dr-debug-presc-badges {
  display: flex;
  align-items: center;
  gap: 6px;
}

.dr-debug-token-badge {
  background: rgba(16, 185, 129, 0.15);
  border: 1px solid rgba(16, 185, 129, 0.35);
  color: #a7f3d0;
  font-size: 9.5px;
  font-weight: 700;
  padding: 2px 7px;
  border-radius: 9999px;
  letter-spacing: 0.3px;
  text-transform: uppercase;
}

.dr-debug-presc-tier {
  background: rgba(4, 10, 8, 0.6);
  border: 1px solid rgba(16, 185, 129, 0.2);
  border-radius: 8px;
  padding: 10px 12px;
  display: flex;
  flex-direction: column;
  gap: 6px;
}

.dr-debug-tier-header {
  display: flex;
  align-items: center;
  gap: 6px;
  margin-bottom: 2px;
}

.dr-debug-tier-num {
  background: linear-gradient(135deg, #10b981 0%, #059669 100%);
  color: #ffffff;
  font-size: 9px;
  font-weight: 800;
  width: 15px;
  height: 15px;
  border-radius: 50%;
  display: flex;
  align-items: center;
  justify-content: center;
}

.dr-debug-finding-text {
  font-weight: 600;
  color: #6ee7b7;
}

.dr-debug-context-list {
  display: flex;
  flex-direction: column;
  gap: 4px;
  margin: 4px 0;
}

.dr-debug-context-item {
  font-size: 11px;
  color: #cbd5e1;
  background: rgba(255, 255, 255, 0.03);
  border-left: 2px solid #10b981;
  padding: 4px 8px;
  border-radius: 0 4px 4px 0;
  display: flex;
  align-items: flex-start;
  gap: 6px;
}

.dr-debug-context-bullet {
  color: #34d399;
  font-weight: bold;
}

.dr-debug-rca-box {
  margin-top: 4px;
  padding-top: 6px;
  border-top: 1px dashed rgba(16, 185, 129, 0.2);
}

.dr-debug-route-flow {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 6px;
  padding: 4px 0;
}

.dr-debug-route-step {
  background: rgba(16, 185, 129, 0.1);
  border: 1px solid rgba(16, 185, 129, 0.3);
  border-radius: 6px;
  padding: 4px 8px;
  font-size: 11px;
  color: #e2e8f0;
  display: flex;
  align-items: center;
  gap: 5px;
}

.dr-debug-step-idx {
  background: rgba(16, 185, 129, 0.25);
  color: #34d399;
  font-size: 9px;
  font-weight: 700;
  padding: 1px 5px;
  border-radius: 4px;
}

.dr-debug-route-arrow {
  color: #34d399;
  font-weight: bold;
  font-size: 12px;
}

.dr-debug-presc-section {
  display: flex;
  flex-direction: column;
  gap: 3px;
}

.dr-debug-presc-label {
  font-size: 10px;
  text-transform: uppercase;
  font-weight: 700;
  letter-spacing: 0.4px;
  color: #6ee7b7;
}

.dr-debug-presc-text {
  font-size: 11.5px;
  color: #f1f5f9;
  line-height: 1.55;
  /* The root-cause text carries its own paragraph and causal-chain line breaks;
     collapsing them turns the whole section into one unreadable block. */
  white-space: pre-wrap;
  overflow-wrap: anywhere;
}

.dr-debug-prescription-diff {
  background: rgba(3, 7, 18, 0.95);
  border: 1px solid rgba(255, 255, 255, 0.08);
  border-radius: 6px;
  padding: 8px;
  font-family: ui-monospace, 'JetBrains Mono', Menlo, monospace;
  font-size: 11px;
  overflow-x: auto;
  white-space: pre;
  color: #e2e8f0;
  line-height: 1.45;
}

.dr-debug-diff-add {
  color: #34d399;
  background: rgba(16, 185, 129, 0.15);
  display: block;
  padding: 0 3px;
  border-radius: 2px;
}

.dr-debug-diff-del {
  color: #fb7185;
  background: rgba(244, 63, 94, 0.15);
  display: block;
  padding: 0 3px;
  border-radius: 2px;
}

.dr-debug-copy-btn {
  align-self: flex-end;
  background: rgba(255, 255, 255, 0.08);
  color: #e2e8f0;
  border: 1px solid rgba(255, 255, 255, 0.15);
  border-radius: 5px;
  padding: 4px 10px;
  font-size: 10.5px;
  font-weight: 600;
  cursor: pointer;
  display: flex;
  align-items: center;
  gap: 5px;
  transition: all 0.2s;
}

.dr-debug-copy-btn:hover {
  background: rgba(16, 185, 129, 0.2);
  border-color: rgba(16, 185, 129, 0.5);
  color: #34d399;
}

.dr-debug-copy-inline {
  background: transparent;
  border: 1px solid rgba(255, 255, 255, 0.1);
  color: #475569;
  border-radius: 3px;
  padding: 1px 5px;
  font-size: 9px;
  cursor: pointer;
  transition: all 0.15s;
  line-height: 1.4;
  flex-shrink: 0;
}

.dr-debug-copy-inline:hover {
  background: rgba(56, 189, 248, 0.15);
  border-color: rgba(56, 189, 248, 0.4);
  color: #38bdf8;
}

.dr-debug-step-right {
  display: flex;
  align-items: center;
  gap: 4px;
  margin-left: auto;
}

/* ==========================================================================
   5. TELEMETRY MATRIX & WATERFALL LATENCY CARDS
   ========================================================================== */

.dr-debug-telemetry-item {
  background: rgba(15, 23, 42, 0.6);
  border: 1px solid rgba(255, 255, 255, 0.08);
  border-radius: 6px;
  padding: 8px 10px;
  display: flex;
  flex-direction: column;
  gap: 4px;
  font-size: 11.5px;
  transition: all 0.2s;
}

.dr-debug-telemetry-item:hover {
  background: rgba(20, 30, 50, 0.8);
  border-color: rgba(56, 189, 248, 0.3);
}

.dr-debug-telemetry-item.error {
  border-left: 3px solid #f43f5e;
  background: rgba(244, 63, 94, 0.06);
}

.dr-debug-telemetry-item.net-fail {
  border-left: 3px solid #f59e0b;
  background: rgba(245, 158, 11, 0.06);
}

.dr-debug-telemetry-item.ok {
  border-left: 3px solid #10b981;
}

.dr-debug-telemetry-item.warn {
  border-left: 3px solid #38bdf8;
  background: rgba(56, 189, 248, 0.06);
}

.dr-debug-telemetry-meta {
  display: flex;
  align-items: center;
  justify-content: space-between;
  font-size: 10px;
  color: #94a3b8;
}

.dr-debug-telemetry-tag.error {
  color: #fb7185;
  font-weight: 700;
}

.dr-debug-telemetry-tag.net-fail {
  color: #fbbf24;
  font-weight: 700;
}

.dr-debug-telemetry-tag.warn {
  color: #38bdf8;
  font-weight: 700;
}

.dr-debug-telemetry-tag.ok {
  color: #34d399;
  font-weight: 700;
}

.dr-debug-telemetry-time {
  color: #64748b;
  font-size: 9.5px;
}

.dr-debug-telemetry-payload {
  font-family: ui-monospace, 'JetBrains Mono', Menlo, monospace;
  font-size: 11.5px;
  color: #f1f5f9;
  word-break: break-word;
  line-height: 1.45;
}

.dr-debug-telemetry-text {
  font-size: 12px;
  color: #cbd5e1;
  line-height: 1.45;
}

.dr-debug-triage-empty {
  color: #34d399;
  text-align: center;
  padding: 40px 10px;
  font-size: 13px;
}

.dr-debug-triage-empty-title {
  color: #34d399;
  font-size: 13px;
}

.dr-debug-triage-empty-desc {
  color: #64748b;
  font-size: 12px;
  margin-top: 4px;
}

.dr-debug-empty-title {
  color: #f1f5f9;
  font-size: 13px;
}

.dr-debug-empty-desc {
  font-size: 12px;
  max-width: 320px;
  line-height: 1.5;
  color: #94a3b8;
}

.dr-debug-presc-files {
  font-family: ui-monospace, Menlo, monospace;
  font-size: 11.5px;
  color: #38bdf8;
}

/* ==========================================================================
   6. QUICK PROMPTS & INTERACTIVE QUERY BAR
   ========================================================================== */

.dr-debug-query-wrapper,
.dr-debug-action-bar {
  background: rgba(8, 12, 22, 0.92);
  border-top: 1px solid rgba(255, 255, 255, 0.08);
  display: flex;
  flex-direction: column;
  gap: 6px;
  padding: 8px 12px;
  backdrop-filter: blur(12px);
}

.dr-debug-action-status {
  display: flex;
  align-items: center;
  gap: 6px;
  font-size: 11px;
  color: #94a3b8;
  padding: 0 2px;
}

.dr-debug-action-controls {
  display: flex;
  gap: 6px;
  align-items: center;
}

.dr-debug-btn-action {
  flex: 1;
  background: linear-gradient(135deg, #0284c7 0%, #0d9488 100%);
  color: #ffffff;
  border: 1px solid rgba(56, 189, 248, 0.4);
  box-shadow: 0 3px 12px rgba(13, 148, 136, 0.3);
  padding: 8px 14px;
  border-radius: 7px;
  font-size: 12px;
  font-weight: 700;
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 7px;
  cursor: pointer;
  transition: all 0.2s cubic-bezier(0.16, 1, 0.3, 1);
}

.dr-debug-btn-action:hover {
  background: linear-gradient(135deg, #0369a1 0%, #0f766e 100%);
  box-shadow: 0 4px 16px rgba(13, 148, 136, 0.5);
  transform: translateY(-1px);
  border-color: #38bdf8;
}

.dr-debug-btn-action.pulse {
  animation: drDebugActionPulse 2s infinite;
}

@keyframes drDebugActionPulse {
  0% { box-shadow: 0 0 0 0 rgba(239, 68, 68, 0.6); border-color: rgba(239, 68, 68, 0.8); }
  70% { box-shadow: 0 0 0 8px rgba(239, 68, 68, 0); border-color: rgba(239, 68, 68, 0.4); }
  100% { box-shadow: 0 0 0 0 rgba(239, 68, 68, 0); }
}

.dr-debug-btn-icon-only {
  background: rgba(255, 255, 255, 0.05);
  border: 1px solid rgba(255, 255, 255, 0.1);
  border-radius: 6px;
  padding: 7px 9px;
  color: #94a3b8;
  cursor: pointer;
  display: flex;
  align-items: center;
  justify-content: center;
  transition: all 0.2s;
}

.dr-debug-btn-icon-only:hover {
  background: rgba(255, 255, 255, 0.1);
  color: #f1f5f9;
  border-color: rgba(255, 255, 255, 0.2);
}

.dr-debug-btn-icon-only.active {
  background: rgba(56, 189, 248, 0.2);
  color: #38bdf8;
  border-color: rgba(56, 189, 248, 0.5);
  box-shadow: 0 0 10px rgba(56, 189, 248, 0.25);
}

.dr-debug-custom-query-drawer {
  padding-top: 4px;
}

.dr-debug-chips-row {
  display: flex;
  gap: 5px;
  overflow-x: auto;
  padding-bottom: 2px;
}

.dr-debug-chips-row::-webkit-scrollbar {
  display: none;
}

.dr-debug-quick-chip {
  background: rgba(255, 255, 255, 0.04);
  border: 1px solid rgba(255, 255, 255, 0.08);
  color: #94a3b8;
  font-size: 10.5px;
  padding: 3px 8px;
  border-radius: 9999px;
  cursor: pointer;
  white-space: nowrap;
  transition: all 0.2s;
}

.dr-debug-quick-chip:hover {
  background: rgba(56, 189, 248, 0.15);
  border-color: rgba(56, 189, 248, 0.4);
  color: #38bdf8;
  transform: translateY(-1px);
}

.dr-debug-query-box {
  display: flex;
  gap: 6px;
}

.dr-debug-input {
  flex: 1;
  background: rgba(6, 9, 16, 0.85);
  border: 1px solid rgba(255, 255, 255, 0.12);
  border-radius: 6px;
  padding: 7px 10px;
  color: #f8fafc;
  font-size: 11.5px;
  outline: none;
  transition: all 0.2s;
}

.dr-debug-input:focus {
  border-color: #38bdf8;
  box-shadow: 0 0 10px rgba(56, 189, 248, 0.25);
  background: rgba(10, 15, 28, 0.95);
}

.dr-debug-btn {
  background: linear-gradient(135deg, #0284c7 0%, #06b6d4 100%);
  color: #ffffff;
  border: none;
  border-radius: 6px;
  padding: 7px 12px;
  font-weight: 700;
  font-size: 11.5px;
  letter-spacing: 0.2px;
  cursor: pointer;
  display: flex;
  align-items: center;
  gap: 4px;
  transition: all 0.2s cubic-bezier(0.16, 1, 0.3, 1);
  box-shadow: 0 3px 10px rgba(6, 182, 212, 0.3);
}

.dr-debug-btn:hover {
  background: linear-gradient(135deg, #0369a1 0%, #0891b2 100%);
  box-shadow: 0 4px 14px rgba(6, 182, 212, 0.45);
  transform: translateY(-1px);
}

.dr-debug-btn:disabled {
  background: rgba(255, 255, 255, 0.08);
  color: #64748b;
  box-shadow: none;
  cursor: not-allowed;
  transform: none;
}

/* ==========================================================================
   7. BRAND LOGO & RESPONSIVE ADAPTATION
   ========================================================================== */

.dr-debug-logo {
  width: 20px;
  height: 20px;
  object-fit: contain;
  filter: drop-shadow(0 0 6px rgba(0, 240, 255, 0.7));
  border-radius: 4px;
  display: block;
}

.dr-debug-logo.pill-logo {
  width: 18px;
  height: 18px;
}

.dr-debug-logo.header-logo {
  width: 22px;
  height: 22px;
}

.dr-debug-logo.radar-logo {
  width: 32px;
  height: 32px;
}

/* ==========================================================================
   8. CAUSAL GRAPH (Holographic Topology & Animated DAG)
   ========================================================================== */

.dr-debug-graph-wrapper {
  display: flex;
  flex-direction: column;
  height: 100%;
  min-height: 280px;
}

.dr-debug-graph-empty {
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  text-align: center;
  padding: 40px 20px;
  background: rgba(6, 9, 16, 0.6);
  border: 1px dashed rgba(56, 189, 248, 0.2);
  border-radius: 12px;
}

.dr-debug-graph-toolbar {
  display: flex;
  justify-content: space-between;
  align-items: center;
  padding: 8px 12px;
  background: rgba(15, 23, 42, 0.6);
  border: 1px solid rgba(56, 189, 248, 0.15);
  border-radius: 8px;
  margin-bottom: 10px;
}

.dr-debug-graph-canvas-container {
  flex: 1;
  overflow: auto;
  background: radial-gradient(circle at center, rgba(15, 23, 42, 0.8) 0%, rgba(6, 9, 16, 0.95) 100%);
  border: 1px solid rgba(56, 189, 248, 0.2);
  border-radius: 10px;
  padding: 10px;
  min-height: 240px;
}

.dr-debug-graph-canvas-container::-webkit-scrollbar {
  width: 6px;
  height: 6px;
}

.dr-debug-graph-canvas-container::-webkit-scrollbar-thumb {
  background: rgba(56, 189, 248, 0.3);
  border-radius: 3px;
}

.dr-debug-graph-svg {
  position: absolute;
  top: 0;
  left: 0;
  pointer-events: none;
}

.dr-debug-causal-link {
  fill: none;
  stroke: rgba(56, 189, 248, 0.5);
  stroke-width: 2;
  stroke-dasharray: 4 3;
}

.dr-debug-causal-pulse {
  fill: none;
  stroke: #00f0ff;
  stroke-width: 2.5;
  stroke-dasharray: 8 20;
  animation: graph-pulse 1.8s linear infinite;
}

@keyframes graph-pulse {
  from { stroke-dashoffset: 28; }
  to { stroke-dashoffset: 0; }
}

.dr-debug-graph-node {
  background: rgba(15, 23, 42, 0.9);
  border: 1px solid rgba(56, 189, 248, 0.3);
  border-radius: 8px;
  padding: 8px 10px;
  cursor: pointer;
  box-shadow: 0 4px 14px rgba(0, 0, 0, 0.5);
  backdrop-filter: blur(10px);
  transition: all 0.2s cubic-bezier(0.16, 1, 0.3, 1);
  display: flex;
  flex-direction: column;
  justify-content: space-between;
  overflow: hidden;
}

.dr-debug-graph-node:hover {
  border-color: #00f0ff;
  transform: translateY(-2px) scale(1.02);
  box-shadow: 0 8px 24px rgba(0, 240, 255, 0.25);
  z-index: 10;
}

.dr-debug-graph-node.selected {
  border-color: #00f0ff;
  box-shadow: 0 0 16px rgba(0, 240, 255, 0.4);
}

.dr-debug-graph-node.node-docker {
  border-left: 3px solid #818cf8;
  background: linear-gradient(135deg, rgba(30, 27, 75, 0.8) 0%, rgba(15, 23, 42, 0.95) 100%);
}

.dr-debug-graph-node.node-network {
  border-left: 3px solid #00f0ff;
  background: linear-gradient(135deg, rgba(8, 47, 73, 0.8) 0%, rgba(15, 23, 42, 0.95) 100%);
}

.dr-debug-graph-node.node-console {
  border-left: 3px solid #f43f5e;
  background: linear-gradient(135deg, rgba(76, 5, 25, 0.8) 0%, rgba(15, 23, 42, 0.95) 100%);
}

.dr-debug-graph-node.node-dom {
  border-left: 3px solid #c084fc;
  background: linear-gradient(135deg, rgba(59, 7, 100, 0.8) 0%, rgba(15, 23, 42, 0.95) 100%);
}

.dr-debug-graph-node.is-root {
  border: 1.5px solid #f43f5e !important;
  box-shadow: 0 0 20px rgba(244, 63, 94, 0.4) !important;
}

.dr-debug-node-root-badge {
  position: absolute;
  top: 4px;
  right: 6px;
  font-size: 9px;
  font-weight: 800;
  padding: 1px 5px;
  border-radius: 4px;
  background: #f43f5e;
  color: #fff;
  letter-spacing: 0.4px;
}

.dr-debug-node-header {
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 6px;
  margin-bottom: 4px;
}

.dr-debug-node-title {
  font-family: 'Fira Code', monospace;
  font-size: 11px;
  font-weight: 700;
  color: #f8fafc;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.dr-debug-node-layer {
  font-size: 9px;
  font-weight: 700;
  color: #94a3b8;
  letter-spacing: 0.5px;
}

.dr-debug-node-summary {
  font-size: 10.5px;
  color: #cbd5e1;
  line-height: 1.35;
  display: -webkit-box;
  -webkit-line-clamp: 2;
  -webkit-box-orient: vertical;
  overflow: hidden;
}

.dr-debug-node-detail-box {
  margin-top: 10px;
  background: rgba(6, 9, 16, 0.95);
  border: 1px solid rgba(56, 189, 248, 0.3);
  border-radius: 8px;
  padding: 10px 12px;
}

.dr-debug-detail-header {
  display: flex;
  justify-content: space-between;
  align-items: center;
  margin-bottom: 6px;
}

.dr-debug-detail-pre {
  font-family: 'Fira Code', monospace;
  font-size: 11px;
  color: #94a3b8;
  background: rgba(0, 0, 0, 0.4);
  padding: 8px;
  border-radius: 6px;
  max-height: 140px;
  overflow-y: auto;
  white-space: pre-wrap;
}

/* ==========================================================================
   8. CAUSAL GRAPH VIEW
   ========================================================================== */

.dr-debug-graph-wrapper {
  display: flex;
  flex-direction: column;
  gap: 10px;
  height: 100%;
}

.dr-debug-graph-empty {
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  height: 100%;
  text-align: center;
  padding: 32px 20px;
  gap: 8px;
  color: #64748b;
}

.dr-debug-graph-toolbar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 6px 4px;
  flex-shrink: 0;
}

.dr-debug-btn-secondary {
  background: rgba(255, 255, 255, 0.06);
  border: 1px solid rgba(255, 255, 255, 0.1);
  color: #94a3b8;
  border-radius: 5px;
  padding: 4px 10px;
  font-size: 10.5px;
  font-weight: 600;
  cursor: pointer;
  display: flex;
  align-items: center;
  gap: 4px;
  transition: all 0.15s;
}

.dr-debug-btn-secondary:hover {
  background: rgba(56, 189, 248, 0.15);
  border-color: rgba(56, 189, 248, 0.4);
  color: #38bdf8;
}

.dr-debug-badge {
  padding: 2px 8px;
  border-radius: 9999px;
  font-size: 10px;
  font-weight: 600;
}

.dr-debug-graph-canvas-container {
  overflow: auto;
  flex: 1;
  border: 1px solid rgba(255, 255, 255, 0.06);
  border-radius: 8px;
  background: rgba(4, 7, 14, 0.6);
  position: relative;
}

.dr-debug-graph-svg {
  position: absolute;
  top: 0;
  left: 0;
  pointer-events: none;
}

.dr-debug-causal-link {
  fill: none;
  stroke: rgba(0, 240, 255, 0.45);
  stroke-width: 1.5;
  stroke-dasharray: 6 3;
  animation: causal-flow 1.5s linear infinite;
}

.dr-debug-causal-pulse {
  fill: none;
  stroke: rgba(0, 240, 255, 0.12);
  stroke-width: 4;
}

.dr-debug-graph-node {
  position: absolute;
  border-radius: 8px;
  padding: 8px 10px;
  cursor: pointer;
  border: 1px solid rgba(255, 255, 255, 0.1);
  background: rgba(15, 23, 42, 0.85);
  transition: all 0.2s;
  box-shadow: 0 2px 8px rgba(0, 0, 0, 0.4);
}

.dr-debug-graph-node:hover {
  transform: scale(1.03);
  z-index: 2;
}

.dr-debug-graph-node.node-docker {
  border-color: rgba(251, 146, 60, 0.4);
  background: rgba(30, 18, 10, 0.9);
}

.dr-debug-graph-node.node-network {
  border-color: rgba(56, 189, 248, 0.4);
  background: rgba(8, 22, 32, 0.9);
}

.dr-debug-graph-node.node-console {
  border-color: rgba(244, 63, 94, 0.4);
  background: rgba(28, 10, 16, 0.9);
}

.dr-debug-graph-node.node-dom {
  border-color: rgba(99, 102, 241, 0.4);
  background: rgba(15, 14, 36, 0.9);
}

.dr-debug-graph-node.is-root {
  box-shadow: 0 0 16px rgba(251, 146, 60, 0.5), 0 2px 8px rgba(0, 0, 0, 0.4);
  border-width: 2px;
}

.dr-debug-graph-node.selected {
  outline: 2px solid #38bdf8;
  outline-offset: 2px;
  z-index: 3;
}

.dr-debug-node-root-badge {
  position: absolute;
  top: -10px;
  left: 50%;
  transform: translateX(-50%);
  background: rgba(251, 146, 60, 0.9);
  color: #fff;
  font-size: 9px;
  font-weight: 700;
  padding: 1px 6px;
  border-radius: 9999px;
  white-space: nowrap;
}

.dr-debug-node-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin-bottom: 4px;
}

.dr-debug-node-title {
  font-size: 11px;
  font-weight: 600;
  color: #f1f5f9;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  max-width: 150px;
}

.dr-debug-node-layer {
  font-size: 8.5px;
  font-weight: 700;
  letter-spacing: 0.4px;
  padding: 1px 5px;
  border-radius: 3px;
  background: rgba(255, 255, 255, 0.08);
  color: #64748b;
  flex-shrink: 0;
}

.dr-debug-node-summary {
  font-size: 10px;
  color: #64748b;
  line-height: 1.3;
  overflow: hidden;
  display: -webkit-box;
  -webkit-line-clamp: 2;
  -webkit-box-orient: vertical;
}

.dr-debug-node-detail-box {
  background: rgba(8, 12, 22, 0.98);
  border: 1px solid rgba(56, 189, 248, 0.3);
  border-radius: 8px;
  padding: 10px 12px;
  flex-shrink: 0;
  max-height: 140px;
  overflow: hidden;
}

.dr-debug-detail-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin-bottom: 8px;
}

.dr-debug-detail-pre {
  font-family: ui-monospace, 'JetBrains Mono', Menlo, monospace;
  font-size: 10px;
  color: #94a3b8;
  white-space: pre-wrap;
}

/* ==========================================================================
   9. ERRORS & ANOMALY MATRIX (2D HEATMAP GRID, STREAM, cURL & WORKBENCH)
   ========================================================================== */

.dr-debug-error-dashboard {
  display: flex;
  flex-direction: column;
  min-height: 0;
  gap: 8px;
}

.dr-debug-err-header {
  display: flex;
  justify-content: space-between;
  align-items: center;
  padding: 4px 2px;
  gap: 8px;
  flex-shrink: 0;
}

.dr-debug-err-title {
  font-size: 12px;
  font-weight: 700;
  color: #f8fafc;
  display: flex;
  align-items: center;
  gap: 6px;
}

.dr-debug-err-stats {
  display: flex;
  gap: 4px;
  flex-wrap: wrap;
}

.dr-debug-stat-chip {
  font-size: 9.5px;
  font-weight: 700;
  padding: 2px 6px;
  border-radius: 4px;
  letter-spacing: 0.2px;
  cursor: pointer;
  transition: all 0.2s;
}

.dr-debug-stat-chip:hover {
  transform: translateY(-1px);
  filter: brightness(1.2);
}

.chip-5xx { background: rgba(244, 63, 94, 0.2); color: #fb7185; border: 1px solid rgba(244, 63, 94, 0.35); }
.chip-4xx { background: rgba(245, 158, 11, 0.2); color: #fbbf24; border: 1px solid rgba(245, 158, 11, 0.35); }
.chip-js { background: rgba(236, 72, 153, 0.2); color: #f472b6; border: 1px solid rgba(236, 72, 153, 0.35); }
.chip-doc { background: rgba(129, 140, 248, 0.2); color: #a5b4fc; border: 1px solid rgba(129, 140, 248, 0.35); }

/* Mode Switcher & Search Bar */
.dr-debug-matrix-toolbar {
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 8px;
  flex-shrink: 0;
  flex-wrap: wrap;
}

.dr-debug-mode-toggle {
  display: flex;
  background: rgba(15, 23, 42, 0.8);
  border: 1px solid rgba(56, 189, 248, 0.25);
  border-radius: 6px;
  padding: 2px;
  gap: 2px;
}

.dr-debug-mode-btn {
  background: transparent;
  border: none;
  color: #94a3b8;
  font-size: 10.5px;
  font-weight: 700;
  padding: 3px 8px;
  border-radius: 4px;
  cursor: pointer;
  display: flex;
  align-items: center;
  gap: 4px;
  transition: all 0.2s;
}

.dr-debug-mode-btn.active {
  background: rgba(56, 189, 248, 0.2);
  color: #38bdf8;
  box-shadow: 0 0 8px rgba(56, 189, 248, 0.2);
}

.dr-debug-search-box {
  flex: 1;
  position: relative;
  max-width: 260px;
}

.dr-debug-search-input {
  width: 100%;
  background: rgba(15, 23, 42, 0.7);
  border: 1px solid rgba(255, 255, 255, 0.1);
  border-radius: 6px;
  padding: 4px 8px 4px 24px;
  font-size: 11px;
  color: #f1f5f9;
  outline: none;
  transition: all 0.2s;
  box-sizing: border-box;
}

.dr-debug-search-input:focus {
  border-color: #38bdf8;
  box-shadow: 0 0 10px rgba(56, 189, 248, 0.25);
}

.dr-debug-search-icon {
  position: absolute;
  left: 7px;
  top: 50%;
  transform: translateY(-50%);
  font-size: 11px;
  color: #64748b;
  pointer-events: none;
}

/* 2D Multi-Dimensional Matrix Grid */
/* Modern Status Dot Indicators */
.dr-debug-status-dot {
  width: 6px;
  height: 6px;
  border-radius: 50%;
  display: inline-block;
  flex-shrink: 0;
}
.dr-debug-status-dot.dot-critical { background: #f43f5e; box-shadow: 0 0 6px rgba(244, 63, 94, 0.6); }
.dr-debug-status-dot.dot-high { background: #f59e0b; box-shadow: 0 0 6px rgba(245, 158, 11, 0.6); }
.dr-debug-status-dot.dot-notice { background: #38bdf8; box-shadow: 0 0 6px rgba(56, 189, 248, 0.6); }
.dr-debug-status-dot.dot-5xx { background: #fb7185; }
.dr-debug-status-dot.dot-4xx { background: #fbbf24; }
.dr-debug-status-dot.dot-js { background: #f472b6; }
.dr-debug-status-dot.dot-docker { background: #818cf8; }
.dr-debug-status-dot.dot-sys { background: #34d399; }

.dr-debug-2d-matrix {
  flex-shrink: 0;
  background: rgba(10, 15, 28, 0.92);
  border: 1px solid rgba(56, 189, 248, 0.22);
  border-radius: 6px;
  padding: 4px 6px;
  display: flex;
  flex-direction: column;
  gap: 3px;
  box-shadow: 0 4px 16px rgba(0, 0, 0, 0.4);
  width: 100%;
  box-sizing: border-box;
}

.dr-debug-matrix-table {
  width: 100%;
  border-collapse: separate;
  border-spacing: 3px 2px;
  table-layout: fixed;
}

.dr-debug-matrix-th {
  font-size: 8px;
  font-weight: 700;
  color: #94a3b8;
  text-align: center;
  padding: 1px 2px;
  letter-spacing: 0.5px;
  text-transform: uppercase;
  font-family: 'Plus Jakarta Sans', sans-serif;
}

.dr-debug-matrix-row-label {
  font-size: 8.5px;
  font-weight: 700;
  color: #cbd5e1;
  padding: 1px 3px;
  display: flex;
  align-items: center;
  gap: 4px;
  white-space: nowrap;
  letter-spacing: 0.2px;
}

.dr-debug-matrix-cell {
  background: rgba(255, 255, 255, 0.02);
  border: 1px solid rgba(255, 255, 255, 0.06);
  border-radius: 3px;
  padding: 3px 2px;
  text-align: center;
  cursor: pointer;
  transition: all 0.18s cubic-bezier(0.16, 1, 0.3, 1);
  position: relative;
  min-width: 44px;
  box-sizing: border-box;
}

.dr-debug-matrix-cell:hover {
  transform: translateY(-1px);
  border-color: rgba(56, 189, 248, 0.4);
  background: rgba(255, 255, 255, 0.05);
}

.dr-debug-matrix-cell.has-errors {
  background: rgba(15, 23, 42, 0.85);
}

.dr-debug-matrix-cell.sev-critical.has-errors {
  border-color: rgba(244, 63, 94, 0.45);
  background: rgba(244, 63, 94, 0.1);
}

.dr-debug-matrix-cell.sev-high.has-errors {
  border-color: rgba(245, 158, 11, 0.45);
  background: rgba(245, 158, 11, 0.1);
}

.dr-debug-matrix-cell.sev-notice.has-errors {
  border-color: rgba(56, 189, 248, 0.35);
  background: rgba(56, 189, 248, 0.08);
}

.dr-debug-matrix-cell.active-filter {
  box-shadow: 0 0 0 2px #00f0ff, 0 0 12px rgba(0, 240, 255, 0.4);
  border-color: #00f0ff !important;
}

.dr-debug-cell-count {
  font-size: 11px;
  line-height: 1.1;
  font-weight: 700;
  font-family: 'JetBrains Mono', monospace;
}

.dr-debug-cell-count.critical { color: #fb7185; }
.dr-debug-cell-count.high { color: #fbbf24; }
.dr-debug-cell-count.notice { color: #38bdf8; }
.dr-debug-cell-count.zero { color: #475569; font-size: 9.5px; font-weight: 400; }

.dr-debug-cell-sub {
  font-size: 6.5px;
  color: #64748b;
  margin-top: 0px;
  text-transform: uppercase;
  letter-spacing: 0.2px;
  line-height: 1;
}

/* Histogram Graph */
.dr-debug-chart-wrapper {
  background: rgba(10, 15, 28, 0.85);
  border: 1px solid rgba(56, 189, 248, 0.2);
  border-radius: 8px;
  padding: 8px 10px;
  display: flex;
  flex-direction: column;
  gap: 6px;
}

.dr-debug-hist-title {
  display: flex;
  justify-content: space-between;
  align-items: center;
  font-size: 10px;
  font-weight: 700;
  text-transform: uppercase;
  color: #38bdf8;
  letter-spacing: 0.4px;
}

.dr-debug-histogram {
  display: flex;
  align-items: flex-end;
  gap: 5px;
  height: 48px;
  padding-top: 4px;
  border-bottom: 1px solid rgba(255, 255, 255, 0.08);
}

.dr-debug-hist-col {
  flex: 1;
  display: flex;
  flex-direction: column;
  align-items: center;
  height: 100%;
  justify-content: flex-end;
  gap: 2px;
  cursor: pointer;
}

.dr-debug-hist-bar {
  width: 100%;
  border-radius: 2px 2px 0 0;
  display: flex;
  flex-direction: column-reverse;
  overflow: hidden;
  transition: all 0.2s ease;
  min-height: 3px;
}

.dr-debug-hist-col:hover .dr-debug-hist-bar {
  filter: brightness(1.25);
  transform: scaleY(1.08);
}

.dr-debug-hist-label {
  font-size: 8px;
  color: #64748b;
  font-family: 'JetBrains Mono', monospace;
}

/* Filter Bar */
.dr-debug-err-filter-bar {
  display: flex;
  gap: 4px;
  overflow-x: auto;
  padding: 2px 0;
  flex-shrink: 0;
}

.dr-debug-err-filter-bar::-webkit-scrollbar { display: none; }

.dr-debug-filter-btn {
  background: rgba(255, 255, 255, 0.03);
  border: 1px solid rgba(255, 255, 255, 0.08);
  color: #94a3b8;
  padding: 3px 9px;
  border-radius: 6px;
  font-size: 10.5px;
  font-weight: 600;
  cursor: pointer;
  white-space: nowrap;
  display: flex;
  align-items: center;
  gap: 5px;
  transition: all 0.18s;
}

.dr-debug-filter-btn:hover {
  background: rgba(56, 189, 248, 0.12);
  color: #f1f5f9;
  border-color: rgba(56, 189, 248, 0.3);
}

.dr-debug-filter-btn.active {
  background: rgba(56, 189, 248, 0.18);
  color: #38bdf8;
  border-color: #38bdf8;
}

/* Main Split View */
.dr-debug-err-main-view {
  display: flex;
  gap: 8px;
  flex: 1 1 0;
  min-height: 0;
}

.dr-debug-err-list {
  flex: 1 1 0;
  min-width: 0;
  min-height: 380px;
  display: flex;
  flex-direction: column;
  gap: 6px;
}

.dr-debug-err-list::-webkit-scrollbar { width: 4px; }
.dr-debug-err-list::-webkit-scrollbar-thumb { background: rgba(56, 189, 248, 0.3); border-radius: 4px; }

.dr-debug-err-empty {
  text-align: center;
  padding: 30px 10px;
  color: #94a3b8;
  font-size: 12px;
}

.dr-debug-err-card {
  background: rgba(15, 23, 42, 0.6);
  border: 1px solid rgba(255, 255, 255, 0.08);
  border-radius: 8px;
  padding: 8px 10px;
  cursor: pointer;
  display: flex;
  flex-direction: column;
  gap: 3px;
  transition: all 0.2s;
}

.dr-debug-err-card:hover {
  background: rgba(20, 30, 50, 0.85);
  border-color: rgba(56, 189, 248, 0.4);
  transform: translateX(2px);
}

.dr-debug-err-card.selected {
  border-color: #00f0ff;
  box-shadow: 0 0 12px rgba(0, 240, 255, 0.25);
  background: rgba(14, 26, 48, 0.95);
}

.dr-debug-err-card.type-5xx { border-left: 3px solid #f43f5e; }
.dr-debug-err-card.type-4xx { border-left: 3px solid #f59e0b; }
.dr-debug-err-card.type-console { border-left: 3px solid #ec4899; }
.dr-debug-err-card.type-docker { border-left: 3px solid #818cf8; }

.dr-debug-err-card-header {
  display: flex;
  justify-content: space-between;
  align-items: center;
}

.dr-debug-err-badge {
  font-size: 9.5px;
  font-weight: 700;
  padding: 1px 5px;
  border-radius: 3px;
}

.badge-5xx { background: rgba(244, 63, 94, 0.2); color: #fb7185; }
.badge-4xx { background: rgba(245, 158, 11, 0.2); color: #fbbf24; }
.badge-console { background: rgba(236, 72, 153, 0.2); color: #f472b6; }
.badge-docker { background: rgba(129, 140, 248, 0.2); color: #a5b4fc; }

.dr-debug-err-time {
  font-size: 9px;
  color: #64748b;
  font-family: 'JetBrains Mono', monospace;
}

.dr-debug-err-card-title {
  font-size: 11.5px;
  font-weight: 600;
  color: #f1f5f9;
  font-family: 'JetBrains Mono', monospace;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.dr-debug-err-card-subtitle {
  font-size: 10px;
  color: #94a3b8;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

/* Inspector Drawer */
.dr-debug-err-inspector {
  flex: 1.2 1 0;
  min-width: 0;
  min-height: 380px;
  box-sizing: border-box;
  background: rgba(6, 10, 20, 0.95);
  border: 1px solid rgba(56, 189, 248, 0.3);
  border-radius: 8px;
  padding: 10px;
  display: flex;
  flex-direction: column;
  gap: 8px;
  overflow-y: auto;
  box-shadow: 0 4px 16px rgba(0, 0, 0, 0.5);
}

.dr-debug-err-inspector::-webkit-scrollbar { width: 4px; }
.dr-debug-err-inspector::-webkit-scrollbar-thumb { background: rgba(56, 189, 248, 0.3); border-radius: 4px; }

.dr-debug-insp-header {
  display: flex;
  justify-content: space-between;
  align-items: flex-start;
  gap: 6px;
  padding-bottom: 6px;
  border-bottom: 1px solid rgba(255, 255, 255, 0.08);
}

.dr-debug-insp-badge {
  font-size: 9.5px;
  font-weight: 700;
  color: #fb7185;
  background: rgba(244, 63, 94, 0.15);
  display: inline-block;
  padding: 1px 5px;
  border-radius: 3px;
  margin-bottom: 3px;
}

.dr-debug-insp-title {
  font-size: 11.5px;
  font-weight: 700;
  color: #f8fafc;
  font-family: 'JetBrains Mono', monospace;
  word-break: break-all;
}

.dr-debug-insp-actions {
  display: flex;
  gap: 6px;
  flex-wrap: wrap;
}

.dr-debug-btn-primary-glow {
  flex: 1;
  background: linear-gradient(135deg, #0284c7 0%, #06b6d4 100%);
  color: #ffffff;
  border: none;
  padding: 6px 10px;
  border-radius: 6px;
  font-size: 10.5px;
  font-weight: 700;
  cursor: pointer;
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 5px;
  box-shadow: 0 3px 12px rgba(6, 182, 212, 0.35);
  transition: all 0.2s;
}

.dr-debug-btn-primary-glow:hover {
  box-shadow: 0 4px 16px rgba(6, 182, 212, 0.6);
  transform: translateY(-1px);
}

.dr-debug-btn-curl {
  background: linear-gradient(135deg, #059669 0%, #10b981 100%);
  color: #ffffff;
  border: none;
  padding: 6px 10px;
  border-radius: 6px;
  font-size: 10.5px;
  font-weight: 700;
  cursor: pointer;
  display: flex;
  align-items: center;
  gap: 4px;
  box-shadow: 0 2px 8px rgba(16, 185, 129, 0.3);
  transition: all 0.2s;
}

.dr-debug-btn-curl:hover {
  filter: brightness(1.15);
  transform: translateY(-1px);
}

.dr-debug-btn-replay {
  background: rgba(56, 189, 248, 0.12);
  border: 1px solid rgba(56, 189, 248, 0.35);
  color: #38bdf8;
  padding: 6px 10px;
  border-radius: 6px;
  font-size: 10.5px;
  font-weight: 700;
  cursor: pointer;
  display: flex;
  align-items: center;
  gap: 4px;
  transition: all 0.2s;
}

.dr-debug-btn-replay:hover {
  background: rgba(56, 189, 248, 0.25);
  border-color: #38bdf8;
  transform: translateY(-1px);
}

.dr-debug-btn-mock {
  background: rgba(245, 158, 11, 0.12);
  border: 1px solid rgba(245, 158, 11, 0.35);
  color: #fbbf24;
  padding: 6px 10px;
  border-radius: 6px;
  font-size: 10.5px;
  font-weight: 700;
  cursor: pointer;
  display: flex;
  align-items: center;
  gap: 4px;
  transition: all 0.2s;
}

.dr-debug-btn-mock:hover {
  background: rgba(245, 158, 11, 0.25);
  border-color: #fbbf24;
  transform: translateY(-1px);
}

.dr-debug-btn-synth {
  background: rgba(168, 85, 247, 0.12);
  border: 1px solid rgba(168, 85, 247, 0.35);
  color: #c084fc;
  padding: 6px 10px;
  border-radius: 6px;
  font-size: 10.5px;
  font-weight: 700;
  cursor: pointer;
  display: flex;
  align-items: center;
  gap: 4px;
  transition: all 0.2s;
}

.dr-debug-btn-synth:hover {
  background: rgba(168, 85, 247, 0.25);
  border-color: #c084fc;
  transform: translateY(-1px);
}

.dr-debug-copy-inline-btn {
  background: rgba(255, 255, 255, 0.06);
  border: 1px solid rgba(255, 255, 255, 0.15);
  color: #cbd5e1;
  padding: 6px 10px;
  border-radius: 6px;
  font-size: 10.5px;
  font-weight: 600;
  cursor: pointer;
  transition: all 0.2s;
}

.dr-debug-copy-inline-btn:hover {
  background: rgba(56, 189, 248, 0.15);
  border-color: rgba(56, 189, 248, 0.4);
  color: #38bdf8;
}

.dr-debug-copy-inline-btn.primary {
  background: linear-gradient(135deg, rgba(56, 189, 248, 0.16), rgba(129, 140, 248, 0.16));
  border-color: rgba(56, 189, 248, 0.4);
  color: #7dd3fc;
  font-weight: 700;
}

.dr-debug-copy-inline-btn.primary:hover {
  background: linear-gradient(135deg, rgba(56, 189, 248, 0.28), rgba(129, 140, 248, 0.28));
  border-color: rgba(56, 189, 248, 0.7);
  color: #e0f2fe;
}

.dr-debug-copy-inline-btn.copied {
  background: rgba(16, 185, 129, 0.22) !important;
  border-color: rgba(16, 185, 129, 0.6) !important;
  color: #6ee7b7 !important;
}

/* RFC Status Explainer Box */
.dr-debug-rfc-box {
  background: rgba(244, 63, 94, 0.08);
  border: 1px solid rgba(244, 63, 94, 0.25);
  border-radius: 6px;
  padding: 8px 10px;
  display: flex;
  flex-direction: column;
  gap: 3px;
}

.dr-debug-rfc-box.type-4xx {
  background: rgba(245, 158, 11, 0.08);
  border-color: rgba(245, 158, 11, 0.25);
}

.dr-debug-rfc-title {
  font-size: 11px;
  font-weight: 700;
  color: #f8fafc;
  display: flex;
  align-items: center;
  gap: 5px;
}

.dr-debug-rfc-desc {
  font-size: 10.5px;
  color: #cbd5e1;
  line-height: 1.4;
}

.dr-debug-rfc-rec {
  font-size: 10px;
  color: #38bdf8;
  font-weight: 600;
  margin-top: 2px;
}

/* cURL Preview Code Box */
.dr-debug-curl-preview {
  background: rgba(3, 7, 18, 0.95);
  border: 1px solid rgba(16, 185, 129, 0.3);
  border-radius: 6px;
  padding: 8px 10px;
  font-family: 'JetBrains Mono', monospace;
  font-size: 10px;
  color: #6ee7b7;
  white-space: pre-wrap;
  word-break: break-all;
  position: relative;
}


/* Demangled Call Frames Visualizer */
.dr-debug-frame-list {
  display: flex;
  flex-direction: column;
  gap: 4px;
}

.dr-debug-frame-item {
  background: rgba(15, 23, 42, 0.8);
  border: 1px solid rgba(255, 255, 255, 0.06);
  border-radius: 5px;
  padding: 5px 8px;
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 6px;
  font-family: ui-monospace, 'Fira Code', Menlo, monospace;
  font-size: 10.5px;
  transition: all 0.15s;
}

.dr-debug-frame-item.user-code {
  border-color: rgba(56, 189, 248, 0.3);
  background: rgba(14, 30, 56, 0.7);
}

.dr-debug-frame-item:hover {
  background: rgba(30, 41, 59, 0.9);
  border-color: #38bdf8;
}

.dr-debug-frame-fn {
  color: #f1f5f9;
  font-weight: 600;
}

.dr-debug-frame-loc {
  color: #94a3b8;
  font-size: 9.5px;
}

.dr-debug-frame-tag {
  font-size: 8.5px;
  padding: 1px 4px;
  border-radius: 3px;
  font-weight: 700;
}

.tag-user { background: rgba(56, 189, 248, 0.2); color: #38bdf8; }
.tag-vendor { background: rgba(100, 116, 139, 0.2); color: #94a3b8; }

.dr-debug-insp-body {
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.dr-debug-insp-section {
  display: flex;
  flex-direction: column;
  gap: 3px;
}

.dr-debug-insp-sec-title {
  font-size: 10px;
  font-weight: 700;

  text-transform: uppercase;
  color: #94a3b8;
  letter-spacing: 0.3px;
  display: flex;
  align-items: center;
  gap: 4px;
}

.dr-debug-code-box {
  background: rgba(3, 7, 18, 0.85);
  border: 1px solid rgba(255, 255, 255, 0.08);
  border-radius: 5px;
  padding: 6px 8px;
  font-family: ui-monospace, 'Fira Code', Menlo, monospace;
  font-size: 10.5px;
  color: #cbd5e1;
  max-height: 120px;
  overflow-y: auto;
  white-space: pre-wrap;
  word-break: break-all;
  line-height: 1.4;
}

.dr-debug-code-box.error-highlight {
  border-color: rgba(244, 63, 94, 0.3);
  color: #fca5a5;
  background: rgba(20, 6, 10, 0.85);
}

/* ==========================================================================
   10. SETTINGS MODAL OVERLAY
   ========================================================================== */

.dr-debug-settings-overlay {
  position: absolute;
  inset: 0;
  background: rgba(6, 9, 16, 0.88);
  backdrop-filter: blur(16px);
  -webkit-backdrop-filter: blur(16px);
  z-index: 100;
  display: flex;
  flex-direction: column;
  padding: 14px;
  animation: modal-spring-in 0.25s ease;
}

.dr-debug-settings-modal {
  display: flex;
  flex-direction: column;
  height: 100%;
}

.dr-debug-settings-header {
  display: flex;
  justify-content: space-between;
  align-items: center;
  padding-bottom: 10px;
  border-bottom: 1px solid rgba(255, 255, 255, 0.08);
  margin-bottom: 12px;
}

.dr-debug-settings-title {
  font-size: 13px;
  font-weight: 700;
  color: #f8fafc;
  display: flex;
  align-items: center;
  gap: 6px;
}

.dr-debug-settings-body {
  flex: 1;
  display: flex;
  flex-direction: column;
  gap: 10px;
  overflow-y: auto;
}

.dr-debug-form-group {
  display: flex;
  flex-direction: column;
  gap: 3px;
}

.dr-debug-form-label {
  font-size: 10.5px;
  font-weight: 600;
  color: #94a3b8;
}

.dr-debug-form-select, .dr-debug-form-input {
  background: rgba(6, 9, 16, 0.9);
  border: 1px solid rgba(56, 189, 248, 0.25);
  border-radius: 6px;
  padding: 7px 10px;
  color: #f8fafc;
  font-size: 11.5px;
  outline: none;
  transition: all 0.2s;
}

.dr-debug-form-select:focus, .dr-debug-form-input:focus {
  border-color: #00f0ff;
  box-shadow: 0 0 10px rgba(0, 240, 255, 0.25);
}

.dr-debug-settings-status {
  font-size: 11px;
  min-height: 16px;
  line-height: 1.4;
  margin-top: 2px;
}

.dr-debug-settings-actions {
  display: flex;
  gap: 8px;
  margin-top: auto;
  padding-top: 10px;
  border-top: 1px solid rgba(255, 255, 255, 0.08);
}

.dr-debug-btn-outline {
  flex: 1;
  background: rgba(255, 255, 255, 0.05);
  border: 1px solid rgba(56, 189, 248, 0.3);
  color: #e2e8f0;
  padding: 8px 12px;
  border-radius: 6px;
  font-weight: 700;
  font-size: 11.5px;
  cursor: pointer;
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 5px;
  transition: all 0.2s;
}

.dr-debug-btn-outline:hover {
  background: rgba(56, 189, 248, 0.15);
  border-color: #00f0ff;
  color: #00f0ff;
}

/* Settings Update Banner & Button */
.dr-debug-settings-update-banner {
  margin-top: 10px;
  padding: 9px 12px;
  background: linear-gradient(135deg, rgba(15, 23, 42, 0.75) 0%, rgba(30, 41, 59, 0.45) 100%);
  border: 1px solid rgba(56, 189, 248, 0.22);
  border-radius: 8px;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  box-shadow: 0 4px 16px rgba(0, 0, 0, 0.35), inset 0 1px 0 rgba(255, 255, 255, 0.05);
}

.dr-debug-update-meta {
  display: flex;
  flex-direction: column;
  gap: 2px;
}

.dr-debug-update-tag {
  font-size: 8.5px;
  font-weight: 700;
  text-transform: uppercase;
  letter-spacing: 0.8px;
  color: #38bdf8;
  opacity: 0.85;
}

.dr-debug-update-version {
  font-size: 11.5px;
  font-weight: 700;
  color: #f8fafc;
  letter-spacing: 0.2px;
}

.dr-debug-downloads-pill {
  display: inline-flex;
  align-items: center;
  font-size: 10px;
  font-weight: 600;
  color: #34d399;
  background: rgba(16, 185, 129, 0.12);
  border: 1px solid rgba(16, 185, 129, 0.3);
  border-radius: 9999px;
  padding: 1px 7px;
  margin-top: 3px;
  letter-spacing: 0.02em;
  width: fit-content;
}

.dr-debug-btn-update {

  background: linear-gradient(135deg, rgba(56, 189, 248, 0.18) 0%, rgba(14, 165, 233, 0.28) 100%);
  border: 1px solid rgba(56, 189, 248, 0.45);
  color: #ffffff;
  padding: 6px 12px;
  border-radius: 6px;
  font-weight: 700;
  font-size: 11.5px;
  letter-spacing: 0.3px;
  cursor: pointer;
  display: inline-flex;
  align-items: center;
  gap: 6px;
  white-space: nowrap;
  transition: all 0.2s cubic-bezier(0.16, 1, 0.3, 1);
  box-shadow: 0 2px 10px rgba(14, 165, 233, 0.25);
}

.dr-debug-btn-update:hover {
  background: linear-gradient(135deg, rgba(56, 189, 248, 0.32) 0%, rgba(14, 165, 233, 0.48) 100%);
  border-color: #38bdf8;
  color: #ffffff;
  box-shadow: 0 4px 18px rgba(56, 189, 248, 0.45);
  transform: translateY(-1px);
}

.dr-debug-btn-update:active {
  transform: translateY(0);
}

.dr-debug-update-arrow {
  font-size: 12px;
  transition: transform 0.2s ease;
}

.dr-debug-btn-update:hover .dr-debug-update-arrow {
  transform: translate(1.5px, -1.5px);
}

.dr-debug-update-assistant {
  margin-top: 14px;
  background: rgba(10, 16, 30, 0.95);
  border: 1px solid rgba(56, 189, 248, 0.35);
  border-radius: 10px;
  padding: 12px 14px;
  box-shadow: 0 8px 24px rgba(0, 0, 0, 0.5), inset 0 1px 0 rgba(255, 255, 255, 0.1);
  display: flex;
  flex-direction: column;
  gap: 10px;
  animation: fadeInAssistant 0.25s ease-out;
}

@keyframes fadeInAssistant {
  from { opacity: 0; transform: translateY(-6px); }
  to { opacity: 1; transform: translateY(0); }
}

.dr-debug-update-assistant-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
}

.dr-debug-update-assistant-title {
  display: flex;
  align-items: center;
  gap: 6px;
  font-size: 12px;
  color: #38bdf8;
  font-weight: 700;
}

.dr-debug-assistant-close {
  background: none;
  border: none;
  color: #94a3b8;
  font-size: 16px;
  cursor: pointer;
  padding: 2px 6px;
  border-radius: 4px;
}

.dr-debug-assistant-close:hover {
  color: #ffffff;
  background: rgba(255, 255, 255, 0.1);
}

.dr-debug-assistant-desc {
  font-size: 11px;
  color: #cbd5e1;
  line-height: 1.4;
  margin: 0;
}

.dr-debug-assistant-desc code {
  color: #38bdf8;
  background: rgba(56, 189, 248, 0.15);
  padding: 1px 4px;
  border-radius: 3px;
}

.dr-debug-update-methods {
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.dr-debug-method-card {
  background: rgba(15, 23, 42, 0.65);
  border: 1px solid rgba(255, 255, 255, 0.08);
  border-radius: 6px;
  padding: 8px 10px;
  display: flex;
  flex-direction: column;
  gap: 4px;
}

.dr-debug-method-head {
  display: flex;
  align-items: center;
  gap: 8px;
  font-size: 11px;
  font-weight: 700;
  color: #f8fafc;
}

.dr-debug-method-badge {
  font-size: 9px;
  font-weight: 800;
  background: rgba(56, 189, 248, 0.15);
  color: #38bdf8;
  border: 1px solid rgba(56, 189, 248, 0.3);
  padding: 1px 5px;
  border-radius: 4px;
  letter-spacing: 0.04em;
}

.dr-debug-method-text {
  font-size: 10.5px;
  color: #94a3b8;
  line-height: 1.35;
  margin: 0;
}

.dr-debug-method-text code {
  color: #34d399;
  background: rgba(16, 185, 129, 0.12);
  padding: 1px 4px;
  border-radius: 3px;
}

.dr-debug-cmd-box {
  display: flex;
  align-items: center;
  gap: 6px;
  background: rgba(0, 0, 0, 0.4);
  border: 1px solid rgba(255, 255, 255, 0.1);
  border-radius: 4px;
  padding: 4px 6px;
  margin-top: 4px;
}

.dr-debug-update-cmd {
  font-family: monospace;
  font-size: 9.5px;
  color: #f1f5f9;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
  flex: 1;
}

.dr-debug-btn-copy-cmd {
  background: rgba(56, 189, 248, 0.2);
  border: 1px solid rgba(56, 189, 248, 0.4);
  color: #ffffff;
  padding: 2px 8px;
  border-radius: 4px;
  font-size: 10px;
  font-weight: 700;
  cursor: pointer;
  white-space: nowrap;
}

.dr-debug-btn-copy-cmd:hover {
  background: rgba(56, 189, 248, 0.35);
}

.dr-debug-btn-open-extensions {
  background: rgba(16, 185, 129, 0.15);
  border: 1px solid rgba(16, 185, 129, 0.35);
  color: #34d399;
  padding: 3px 8px;
  border-radius: 4px;
  font-size: 10.5px;
  font-weight: 700;
  cursor: pointer;
  margin-top: 4px;
  width: fit-content;
}

.dr-debug-btn-open-extensions:hover {
  background: rgba(16, 185, 129, 0.25);
}

.dr-debug-settings-groupbox {

  display: flex;
  flex-direction: column;
  gap: 8px;
  background: rgba(15, 23, 42, 0.4);
  border: 1px solid rgba(255, 255, 255, 0.08);
  border-radius: 8px;
  padding: 10px 12px;
}

.dr-debug-settings-groupbox-title {
  font-size: 10px;
  font-weight: 700;
  color: #38bdf8;
  text-transform: uppercase;
  letter-spacing: 0.6px;
  margin-bottom: 2px;
}

.dr-debug-key-hint {
  font-size: 10px;
  color: #38bdf8;
  cursor: pointer;
}

.dr-debug-settings-footer {
  text-align: center;
  font-size: 11px;
  color: #64748b;
  margin-top: 14px;
  border-top: 1px solid rgba(148, 163, 184, 0.15);
  padding-top: 10px;
}

.dr-debug-link-author {
  color: #38bdf8;
  text-decoration: none;
  font-weight: 700;
}

.dr-debug-link-social {
  color: #818cf8;
  text-decoration: none;
}

.dr-debug-update-status-msg {
  font-size: 10px;
  font-weight: 600;
  margin-top: 2px;
}

.dr-debug-update-status-msg.up-to-date {
  color: #34d399;
}

.dr-debug-update-status-msg.update-available {
  color: #60a5fa;
  font-weight: 700;
}

.dr-debug-dock-connected-text {
  font-size: 11px;
  color: #cbd5e1;
  font-weight: 600;
}

.dr-debug-dock-guide-title {
  font-weight: 700;
  color: #f8fafc;
  font-size: 12px;
}

.dr-debug-dock-offline-title {
  color: #f8fafc;
  font-size: 15px;
  margin-bottom: 6px;
}

.dr-debug-dock-offline-desc {
  color: #94a3b8;
  font-size: 12px;
  max-width: 440px;
  margin-bottom: 14px;
  line-height: 1.5;
}

.dr-debug-log-fatal {
  color: #f43f5e;
  font-weight: 800;
}

.dr-debug-log-error {
  color: #fb7185;
}

.dr-debug-log-warn {
  color: #fbbf24;
}

.dr-debug-footer-author {
  color: #38bdf8;
  text-decoration: none;
  font-weight: 700;
}

.dr-debug-footer-link {
  color: #818cf8;
  text-decoration: none;
}

.dr-debug-footer-sep {
  color: #64748b;
}

.dr-debug-diff-meta {
  color: #94a3b8;
}

.dr-debug-graph-empty-title {
  font-weight: 700;
  font-size: 14px;
  color: #38bdf8;
}

.dr-debug-graph-empty-desc {
  font-size: 12px;
  color: #94a3b8;
  max-width: 360px;
  margin: 6px auto 14px auto;
}

.dr-debug-graph-empty-badge {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  padding: 6px 12px;
  border-radius: 9999px;
  background: rgba(16, 185, 129, 0.1);
  border: 1px solid rgba(16, 185, 129, 0.3);
  color: #34d399;
  font-size: 12px;
  font-weight: 600;
}

.dr-debug-graph-title {
  font-weight: 700;
  font-size: 13px;
  color: #f8fafc;
  display: flex;
  align-items: center;
  gap: 6px;
}

.dr-debug-graph-badge {
  background: rgba(56, 189, 248, 0.15);
  color: #38bdf8;
  border: 1px solid rgba(56, 189, 248, 0.3);
}

.dr-debug-hist-count {
  font-size: 10px;
  color: #94a3b8;
}

.dr-debug-err-empty-sub {
  font-size: 10.5px;
  margin-top: 4px;
  color: #64748b;
}

@media (max-width: 520px) {
  .dr-debug-modal {
    width: calc(100vw - 20px) !important;
    left: 10px !important;
    right: 10px !important;
    bottom: 10px !important;
    height: 75vh !important;
    max-height: 75vh !important;
    border-radius: 12px;
  }

  .dr-debug-header {
    padding: 8px 10px;
  }

  .dr-debug-header-metrics {
    display: none;
  }

  .dr-debug-tabs {
    padding: 2px 4px;
  }

  .dr-debug-tab {
    padding: 5px 6px;
    font-size: 10.5px;
  }

  .dr-debug-body {
    padding: 8px;
  }

  .dr-debug-pill {
    bottom: 16px;
    right: 16px;
    padding: 5px 12px;
    gap: 6px;
  }

  .dr-debug-err-main-view {
    flex-direction: column;
  }

  .dr-debug-docker-header {
    flex-direction: column;
    align-items: flex-start;
    gap: 10px;
    padding: 8px 10px;
  }

  .dr-debug-docker-status-left {
    width: 100%;
  }

  .dr-debug-docker-status-right {
    width: 100%;
    justify-content: flex-start;
    gap: 6px;
  }
}

/* Voice Debugger Component Styles */
.dr-debug-voice-btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 28px;
  height: 28px;
  border-radius: 50%;
  background: rgba(255, 255, 255, 0.08);
  border: 1px solid rgba(255, 255, 255, 0.15);
  color: #94a3b8;
  cursor: pointer;
  transition: all 0.2s ease;
}

.dr-debug-voice-btn:hover {
  background: rgba(56, 189, 248, 0.2);
  border-color: #38bdf8;
  color: #38bdf8;
}

.dr-debug-voice-btn.listening {
  background: rgba(244, 63, 94, 0.25);
  border-color: #f43f5e;
  color: #f43f5e;
  animation: pulse-voice 1.2s infinite ease-in-out;
}

@keyframes pulse-voice {
  0% { transform: scale(1); box-shadow: 0 0 0 0 rgba(244, 63, 94, 0.5); }
  50% { transform: scale(1.12); box-shadow: 0 0 0 8px rgba(244, 63, 94, 0); }
  100% { transform: scale(1); box-shadow: 0 0 0 0 rgba(244, 63, 94, 0); }
}

/* \u2500\u2500 Session hand-off: "Copy for AI" \u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500 */

.dr-debug-export-btn {
  background: linear-gradient(135deg, rgba(56, 189, 248, 0.18), rgba(129, 140, 248, 0.18));
  border: 1px solid rgba(56, 189, 248, 0.45);
  color: #7dd3fc;
  border-radius: 6px;
  padding: 5px 11px;
  font-size: 10.5px;
  font-weight: 700;
  letter-spacing: 0.02em;
  cursor: pointer;
  white-space: nowrap;
  transition: background 0.18s ease, border-color 0.18s ease, color 0.18s ease, transform 0.18s ease;
}

.dr-debug-export-btn:hover {
  background: linear-gradient(135deg, rgba(56, 189, 248, 0.3), rgba(129, 140, 248, 0.3));
  border-color: rgba(56, 189, 248, 0.75);
  color: #e0f2fe;
  transform: translateY(-1px);
}

.dr-debug-export-btn.copied,
.dr-debug-copy-btn.copied {
  background: rgba(16, 185, 129, 0.22);
  border-color: rgba(16, 185, 129, 0.6);
  color: #6ee7b7;
}

.dr-debug-copy-btn.primary {
  align-self: flex-start;
  background: linear-gradient(135deg, rgba(56, 189, 248, 0.2), rgba(129, 140, 248, 0.2));
  border-color: rgba(56, 189, 248, 0.45);
  color: #7dd3fc;
  padding: 7px 14px;
  font-size: 11.5px;
}

.dr-debug-copy-btn.primary:hover {
  background: linear-gradient(135deg, rgba(56, 189, 248, 0.32), rgba(129, 140, 248, 0.32));
  border-color: rgba(56, 189, 248, 0.8);
  color: #e0f2fe;
}

.dr-debug-handoff {
  border-top: 1px solid rgba(148, 163, 184, 0.16);
  margin-top: 4px;
  padding-top: 12px;
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.dr-debug-handoff-desc {
  font-size: 11px;
  line-height: 1.55;
  color: #94a3b8;
}

/* \u2500\u2500 Dedicated Docker Dashboard Page \u2500\u2500 */
.dr-debug-docker-dashboard {
  display: flex;
  flex-direction: column;
  gap: 12px;
  height: 100%;
}

.dr-debug-docker-header {
  display: flex;
  justify-content: space-between;
  align-items: center;
  flex-wrap: wrap;
  gap: 10px;
  padding: 10px 12px;
  background: rgba(15, 23, 42, 0.7);
  border: 1px solid rgba(56, 189, 248, 0.2);
  border-radius: 8px;
  box-sizing: border-box;
}

.dr-debug-docker-status-left {
  display: flex;
  align-items: flex-start;
  gap: 10px;
  min-width: 0;
  flex: 1 1 240px;
}

.dr-debug-docker-status-dot {
  width: 10px;
  height: 10px;
  border-radius: 50%;
  flex-shrink: 0;
  margin-top: 4px;
}

.dr-debug-docker-status-dot.online {
  background: #34d399;
  box-shadow: 0 0 10px rgba(52, 211, 153, 0.6);
}

.dr-debug-docker-status-dot.offline {
  background: #fb7185;
  box-shadow: 0 0 8px rgba(251, 113, 133, 0.5);
}

.dr-debug-docker-status-info {
  display: flex;
  flex-direction: column;
  min-width: 0;
  flex: 1;
}

.dr-debug-docker-title {
  display: flex;
  align-items: center;
  gap: 8px;
  font-size: 13px;
  font-weight: 700;
  color: #f8fafc;
  flex-wrap: wrap;
}

.dr-debug-docker-badge {
  font-size: 9px;
  padding: 1px 6px;
  border-radius: 4px;
  font-weight: 800;
  letter-spacing: 0.4px;
  white-space: nowrap;
  flex-shrink: 0;
}

.badge-running {
  background: rgba(16, 185, 129, 0.15);
  color: #34d399;
  border: 1px solid rgba(52, 211, 153, 0.3);
}

.badge-stopped {
  background: rgba(244, 63, 94, 0.15);
  color: #fb7185;
  border: 1px solid rgba(244, 63, 94, 0.3);
}

.dr-debug-docker-sub {
  font-size: 11px;
  color: #94a3b8;
  margin-top: 3px;
  word-break: break-word;
  line-height: 1.4;
}

.dr-debug-docker-status-right {
  display: flex;
  align-items: center;
  gap: 6px;
  flex-wrap: wrap;
  flex-shrink: 0;
}

.dr-debug-docker-stat-pill {
  padding: 4px 9px;
  background: rgba(30, 41, 59, 0.6);
  border: 1px solid rgba(148, 163, 184, 0.2);
  border-radius: 6px;
  font-size: 10.5px;
  color: #cbd5e1;
  display: flex;
  align-items: center;
  gap: 4px;
  white-space: nowrap;
  flex-shrink: 0;
}

.dr-debug-docker-stat-pill.alert {
  background: rgba(244, 63, 94, 0.15);
  border-color: rgba(244, 63, 94, 0.4);
  color: #fda4af;
}

.dr-debug-dock-btn-refresh {
  background: rgba(56, 189, 248, 0.1);
  border: 1px solid rgba(56, 189, 248, 0.25);
  color: #38bdf8;
  border-radius: 6px;
  padding: 4px 8px;
  cursor: pointer;
  font-size: 12px;
  transition: all 0.2s;
  flex-shrink: 0;
}

.dr-debug-dock-btn-refresh:hover {
  background: rgba(56, 189, 248, 0.25);
  transform: rotate(180deg);
}

.dr-debug-docker-section {
  display: flex;
  flex-direction: column;
  gap: 6px;
}

.dr-debug-docker-section-title {
  display: flex;
  justify-content: space-between;
  align-items: center;
  font-size: 11.5px;
  font-weight: 700;
  color: #94a3b8;
  text-transform: uppercase;
  letter-spacing: 0.5px;
}

.dr-debug-docker-hint {
  font-size: 10px;
  color: #64748b;
  text-transform: none;
  font-weight: normal;
}

.dr-debug-docker-grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(200px, 1fr));
  gap: 8px;
}

.dr-debug-docker-card {
  background: rgba(15, 23, 42, 0.65);
  border: 1px solid rgba(148, 163, 184, 0.15);
  border-radius: 7px;
  padding: 9px 11px;
  cursor: pointer;
  transition: all 0.2s cubic-bezier(0.16, 1, 0.3, 1);
  display: flex;
  flex-direction: column;
  gap: 4px;
}

.dr-debug-docker-card:hover {
  background: rgba(30, 41, 59, 0.75);
  border-color: rgba(56, 189, 248, 0.4);
  transform: translateY(-1px);
}

.dr-debug-docker-card.selected {
  border-color: #38bdf8;
  background: rgba(14, 165, 233, 0.1);
  box-shadow: 0 0 12px rgba(14, 165, 233, 0.15);
}

.dr-debug-card-top {
  display: flex;
  justify-content: space-between;
  align-items: center;
}

.dr-debug-card-name {
  font-size: 12px;
  font-weight: 700;
  color: #f1f5f9;
  font-family: ui-monospace, Menlo, monospace;
}

.dr-debug-card-state {
  font-size: 9px;
  padding: 1px 5px;
  border-radius: 4px;
  text-transform: uppercase;
  font-weight: 700;
}

.state-running {
  background: rgba(52, 211, 153, 0.15);
  color: #34d399;
}

.state-exited {
  background: rgba(244, 63, 94, 0.15);
  color: #fb7185;
}

.dr-debug-card-image {
  font-size: 10.5px;
  color: #94a3b8;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.dr-debug-card-ports {
  font-size: 10px;
  color: #64748b;
  font-family: ui-monospace, Menlo, monospace;
}

.dr-debug-card-errors {
  font-size: 10px;
  color: #fb7185;
  font-weight: 700;
  margin-top: 2px;
}

.dr-debug-card-desc {
  font-size: 10px;
  color: #94a3b8;
}

.dr-debug-err-badge {
  background: rgba(244, 63, 94, 0.2);
  color: #fda4af;
  border: 1px solid rgba(244, 63, 94, 0.4);
  padding: 0 5px;
  border-radius: 9999px;
  font-size: 9px;
  font-weight: 700;
}

.dr-debug-dock-empty-containers {
  grid-column: 1 / -1;
  padding: 18px;
  text-align: center;
  background: rgba(15, 23, 42, 0.4);
  border: 1px dashed rgba(148, 163, 184, 0.2);
  border-radius: 7px;
  font-size: 12px;
  color: #94a3b8;
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 12px;
}

.dr-debug-docker-toolbar {
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
}

.dr-debug-docker-filters {
  display: flex;
  gap: 6px;
}

.dr-debug-dock-btn {
  background: rgba(255, 255, 255, 0.05);
  border: 1px solid rgba(148, 163, 184, 0.2);
  color: #94a3b8;
  padding: 4px 9px;
  border-radius: 5px;
  font-size: 11px;
  cursor: pointer;
  transition: all 0.2s;
}

.dr-debug-dock-btn:hover {
  background: rgba(56, 189, 248, 0.15);
  color: #e2e8f0;
}

.dr-debug-dock-btn.active {
  background: rgba(56, 189, 248, 0.2);
  border-color: #38bdf8;
  color: #38bdf8;
  font-weight: 700;
}

.dr-debug-docker-search-box {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-grow: 1;
  justify-content: flex-end;
}

.dr-debug-dock-search {
  background: rgba(15, 23, 42, 0.8);
  border: 1px solid rgba(148, 163, 184, 0.25);
  color: #f8fafc;
  padding: 4px 10px;
  border-radius: 5px;
  font-size: 11px;
  width: 220px;
  font-family: ui-monospace, Menlo, monospace;
}

.dr-debug-dock-search:focus {
  outline: none;
  border-color: #38bdf8;
}

.dr-debug-dock-autoscroll {
  display: flex;
  align-items: center;
  gap: 4px;
  font-size: 10.5px;
  color: #94a3b8;
  cursor: pointer;
}

.dr-debug-dock-action-btn {
  background: rgba(255, 255, 255, 0.05);
  border: 1px solid rgba(148, 163, 184, 0.2);
  color: #cbd5e1;
  padding: 4px 8px;
  border-radius: 5px;
  font-size: 11px;
  cursor: pointer;
  transition: all 0.2s;
}

.dr-debug-dock-action-btn:hover {
  background: rgba(255, 255, 255, 0.12);
  color: #fff;
}

.dr-debug-dock-action-btn.primary {
  background: rgba(56, 189, 248, 0.15);
  border-color: rgba(56, 189, 248, 0.4);
  color: #38bdf8;
}

.dr-debug-dock-action-btn.primary:hover {
  background: rgba(56, 189, 248, 0.25);
}

.dr-debug-docker-terminal-wrapper {
  background: #030712;
  border: 1px solid rgba(56, 189, 248, 0.2);
  border-radius: 8px;
  flex-grow: 1;
  min-height: 220px;
  max-height: 380px;
  overflow: hidden;
  display: flex;
  flex-direction: column;
}

.dr-debug-docker-terminal {
  padding: 10px 12px;
  font-family: 'JetBrains Mono', ui-monospace, Menlo, monospace;
  font-size: 11px;
  line-height: 1.6;
  overflow-y: auto;
  flex-grow: 1;
  display: flex;
  flex-direction: column;
  gap: 2px;
}

.dr-debug-dock-log-row {
  display: flex;
  align-items: flex-start;
  gap: 8px;
  padding: 2px 4px;
  border-radius: 3px;
  word-break: break-all;
}

.dr-debug-dock-log-row:hover {
  background: rgba(255, 255, 255, 0.04);
}

.dr-debug-dock-log-row.log-error {
  background: rgba(244, 63, 94, 0.08);
  border-left: 2px solid #f43f5e;
}

.dr-debug-dock-log-row.log-warn {
  background: rgba(245, 158, 11, 0.06);
  border-left: 2px solid #f59e0b;
}

.dr-debug-dock-time {
  color: #64748b;
  font-size: 10px;
  flex-shrink: 0;
}

.dr-debug-dock-container-tag {
  color: #818cf8;
  font-weight: 700;
  font-size: 10.5px;
  flex-shrink: 0;
}

.dr-debug-dock-stream-tag {
  color: #64748b;
  font-size: 9.5px;
  flex-shrink: 0;
}

.stream-stderr .dr-debug-dock-stream-tag {
  color: #fb923c;
}

.dr-debug-dock-msg {
  color: #e2e8f0;
  flex-grow: 1;
}

.dr-debug-dock-inline-diag {
  background: linear-gradient(135deg, rgba(244, 63, 94, 0.25), rgba(225, 29, 72, 0.25));
  border: 1px solid rgba(244, 63, 94, 0.5);
  color: #fda4af;
  padding: 1px 7px;
  border-radius: 4px;
  font-size: 9.5px;
  font-weight: 700;
  cursor: pointer;
  flex-shrink: 0;
  transition: all 0.2s;
  margin-left: 8px;
}

.dr-debug-dock-inline-diag:hover {
  background: linear-gradient(135deg, #f43f5e, #e11d48);
  color: #fff;
  transform: scale(1.05);
}

.dr-debug-dock-term-empty {
  text-align: center;
  padding: 40px 10px;
  color: #64748b;
}

.dr-debug-dock-offline-box {
  background: rgba(15, 23, 42, 0.7);
  border: 1px dashed rgba(56, 189, 248, 0.3);
  border-radius: 8px;
  padding: 30px 20px;
  text-align: center;
  display: flex;
  flex-direction: column;
  align-items: center;
}

.dr-debug-dock-cmd-box {
  display: flex;
  align-items: center;
  gap: 8px;
  background: #030712;
  border: 1px solid rgba(56, 189, 248, 0.3);
  border-radius: 6px;
  padding: 6px 12px;
}

.dr-debug-dock-cmd-box code {
  color: #38bdf8;
  font-family: 'JetBrains Mono', monospace;
  font-size: 12px;
}

.dr-debug-dock-cmd-box button {
  background: rgba(56, 189, 248, 0.15);
  border: none;
  color: #fff;
  padding: 3px 8px;
  border-radius: 4px;
  font-size: 11px;
  cursor: pointer;
}

.dr-debug-cockpit-footer {
  display: flex;
  justify-content: center;
  align-items: center;
  gap: 8px;
  font-size: 10.5px;
  color: #64748b;
  padding: 8px 12px;
  border-top: 1px solid rgba(148, 163, 184, 0.1);
  background: rgba(3, 7, 18, 0.5);
  backdrop-filter: blur(8px);
}

/* \u2500\u2500 Docker Instructions Panel \u2500\u2500 */
.dr-debug-docker-instructions-wrapper {
  display: flex;
  flex-direction: column;
}

.dr-debug-dock-instructions-card {
  background: linear-gradient(135deg, rgba(15, 23, 42, 0.85), rgba(30, 41, 59, 0.7));
  border: 1px solid rgba(56, 189, 248, 0.35);
  border-radius: 8px;
  padding: 12px 14px;
  display: flex;
  flex-direction: column;
  gap: 10px;
  box-shadow: 0 4px 16px rgba(0, 0, 0, 0.25);
}

.dr-debug-dock-connected-bar {
  display: flex;
  justify-content: space-between;
  align-items: center;
  background: rgba(16, 185, 129, 0.08);
  border: 1px solid rgba(52, 211, 153, 0.25);
  border-radius: 6px;
  padding: 6px 12px;
}

.dr-debug-dock-dot-live {
  width: 8px;
  height: 8px;
  border-radius: 50%;
  background: #34d399;
  box-shadow: 0 0 8px rgba(52, 211, 153, 0.7);
  display: inline-block;
}

.dr-debug-dock-toggle-help {
  background: transparent;
  border: none;
  color: #38bdf8;
  font-size: 11px;
  font-weight: 600;
  cursor: pointer;
}

.dr-debug-dock-help-content {
  margin-top: 8px;
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.dr-debug-dock-guide-top {
  display: flex;
  justify-content: space-between;
  align-items: center;
}

.dr-debug-dock-guide-badge {
  font-size: 9.5px;
  font-weight: 800;
  padding: 2px 7px;
  border-radius: 4px;
  background: rgba(56, 189, 248, 0.15);
  color: #38bdf8;
  border: 1px solid rgba(56, 189, 248, 0.35);
  letter-spacing: 0.4px;
}

.dr-debug-dock-guide-desc {
  font-size: 11px;
  color: #94a3b8;
  line-height: 1.5;
}

.dr-debug-dock-steps-grid {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(240px, 1fr));
  gap: 10px;
}

.dr-debug-dock-step-box {
  background: rgba(3, 7, 18, 0.65);
  border: 1px solid rgba(148, 163, 184, 0.18);
  border-radius: 6px;
  padding: 9px 11px;
  display: flex;
  flex-direction: column;
  gap: 5px;
}

.dr-debug-dock-step-head {
  display: flex;
  align-items: center;
  gap: 6px;
}

.dr-debug-dock-step-badge {
  background: rgba(56, 189, 248, 0.2);
  color: #7dd3fc;
  font-size: 8.5px;
  font-weight: 800;
  padding: 1px 5px;
  border-radius: 3px;
  letter-spacing: 0.5px;
}

.dr-debug-dock-step-label {
  font-size: 11px;
  font-weight: 700;
  color: #f1f5f9;
}

.dr-debug-dock-step-text {
  font-size: 10.5px;
  color: #94a3b8;
}

.dr-debug-dock-cmd-line {
  display: flex;
  align-items: center;
  justify-content: space-between;
  background: #020617;
  border: 1px solid rgba(56, 189, 248, 0.35);
  border-radius: 5px;
  padding: 4px 8px;
  margin-top: 3px;
}

.dr-debug-dock-cmd-line code {
  color: #38bdf8;
  font-family: 'JetBrains Mono', monospace;
  font-size: 11.5px;
  font-weight: 600;
}

.dr-debug-copy-cmd-btn {
  background: rgba(56, 189, 248, 0.2);
  border: 1px solid rgba(56, 189, 248, 0.4);
  color: #bae6fd;
  border-radius: 4px;
  padding: 2px 7px;
  font-size: 10px;
  font-weight: 700;
  cursor: pointer;
  transition: all 0.15s;
}

.dr-debug-copy-cmd-btn:hover {
  background: rgba(56, 189, 248, 0.35);
  color: #fff;
}

.dr-debug-copy-cmd-btn.copied {
  background: rgba(16, 185, 129, 0.3);
  border-color: rgba(52, 211, 153, 0.6);
  color: #6ee7b7;
}

.dr-debug-dock-launcher-box {
  display: flex;
  flex-direction: column;
  gap: 3px;
  background: #020617;
  border: 1px solid rgba(148, 163, 184, 0.2);
  border-radius: 5px;
  padding: 5px 8px;
  font-size: 10.5px;
  color: #cbd5e1;
  font-family: ui-monospace, monospace;
}

.dr-debug-dock-launcher-box code {
  color: #a78bfa;
}

.dr-debug-dock-step-footer {
  font-size: 10.5px;
  color: #34d399;
  display: flex;
  align-items: center;
  gap: 6px;
  margin-top: 4px;
  font-style: italic;
}

/* ==========================================================================
   THEME 1: Dr.Debug (Original Cyan Dark Glassmorphism)
   ========================================================================== */
.dr-debug-modal:not(.theme-minimal-glass):not(.theme-monotone-skeuomorphic):not(.theme-arcade-8bit) {
  font-family: 'Plus Jakarta Sans', -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif;
}

.dr-debug-modal:not(.theme-minimal-glass):not(.theme-monotone-skeuomorphic):not(.theme-arcade-8bit) button,
.dr-debug-modal:not(.theme-minimal-glass):not(.theme-monotone-skeuomorphic):not(.theme-arcade-8bit) input,
.dr-debug-modal:not(.theme-minimal-glass):not(.theme-monotone-skeuomorphic):not(.theme-arcade-8bit) select,
.dr-debug-modal:not(.theme-minimal-glass):not(.theme-monotone-skeuomorphic):not(.theme-arcade-8bit) .dr-debug-tab,
.dr-debug-modal:not(.theme-minimal-glass):not(.theme-monotone-skeuomorphic):not(.theme-arcade-8bit) .dr-debug-btn {
  font-family: 'Plus Jakarta Sans', -apple-system, BlinkMacSystemFont, sans-serif;
}

.dr-debug-modal:not(.theme-minimal-glass):not(.theme-monotone-skeuomorphic):not(.theme-arcade-8bit) code,
.dr-debug-modal:not(.theme-minimal-glass):not(.theme-monotone-skeuomorphic):not(.theme-arcade-8bit) pre,
.dr-debug-modal:not(.theme-minimal-glass):not(.theme-monotone-skeuomorphic):not(.theme-arcade-8bit) .dr-debug-telemetry-payload,
.dr-debug-modal:not(.theme-minimal-glass):not(.theme-monotone-skeuomorphic):not(.theme-arcade-8bit) .dr-debug-step-output,
.dr-debug-modal:not(.theme-minimal-glass):not(.theme-monotone-skeuomorphic):not(.theme-arcade-8bit) .dr-debug-docker-terminal,
.dr-debug-modal:not(.theme-minimal-glass):not(.theme-monotone-skeuomorphic):not(.theme-arcade-8bit) .dr-debug-metric-badge {
  font-family: 'JetBrains Mono', ui-monospace, Menlo, monospace;
}

/* ==========================================================================
   THEME 2: Windows XP (Luna Blue)
   ========================================================================== */

/* Floating Pill HUD: The Iconic Windows XP Start Button */
.dr-debug-pill.theme-minimal-glass {
  background: linear-gradient(180deg, #38823b 0%, #4cb848 10%, #44ab42 45%, #2a7e2b 50%, #359837 88%, #2c842e 100%);
  border: 1px solid #185c1a;
  border-top-color: #60d25c;
  border-radius: 0 18px 18px 0;
  box-shadow: 0 3px 6px rgba(0, 0, 0, 0.45), inset 0 1px 1px rgba(255, 255, 255, 0.7);
  color: #ffffff;
  padding: 5px 16px 5px 10px;
  transition: all 0.12s ease;
  font-family: 'Trebuchet MS', Tahoma, sans-serif;
}

.dr-debug-pill.theme-minimal-glass:hover {
  background: linear-gradient(180deg, #429945 0%, #5ad856 10%, #4ec04c 45%, #329433 50%, #3eb440 88%, #359d37 100%);
  box-shadow: 0 4px 10px rgba(0, 0, 0, 0.55), inset 0 1px 1px rgba(255, 255, 255, 0.85);
  transform: translateY(-2px);
}

.dr-debug-pill.theme-minimal-glass .dr-debug-equalizer {
  background: #ffffff;
  border: 1px solid #7f9db9;
  border-radius: 2px;
  padding: 2px;
  box-shadow: inset 1px 1px 1px rgba(0, 0, 0, 0.2);
  gap: 2px;
}

.dr-debug-pill.theme-minimal-glass .dr-debug-equalizer .dr-debug-eq-bar {
  background: linear-gradient(180deg, #9ae286 0%, #54cb37 40%, #33a817 50%, #46bd28 100%);
  border-radius: 1px;
}

.dr-debug-pill.theme-minimal-glass .dr-debug-pill-badge span {
  color: #ffffff;
  font-family: 'Trebuchet MS', Tahoma, sans-serif;
  font-size: 13px;
  font-style: italic;
  font-weight: 800;
  letter-spacing: 0.02em;
  text-shadow: 1px 1px 2px rgba(0, 0, 0, 0.85);
}

.dr-debug-pill.theme-minimal-glass .dr-debug-chip {
  border-radius: 3px;
  font-family: Tahoma, sans-serif;
  font-size: 9px;
  font-weight: 700;
  font-style: normal;
  padding: 2px 6px;
  border: 1px solid #003c74;
  box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.7), 0 1px 1px rgba(0, 0, 0, 0.2);
}

.dr-debug-pill.theme-minimal-glass .dr-debug-chip.ok {
  background: linear-gradient(180deg, #ffffff 0%, #e1e0d6 100%);
  color: #000000;
  text-shadow: none;
}

.dr-debug-pill.theme-minimal-glass .dr-debug-chip.err,
.dr-debug-pill.theme-minimal-glass .dr-debug-chip.run {
  background: linear-gradient(180deg, #ff8c70 0%, #cc1b06 100%);
  color: #ffffff;
  border-color: #800000;
  text-shadow: 0 -1px 0 rgba(0, 0, 0, 0.4);
}

/* Modal Frame: Windows XP Luna Blue Dialog Frame */
.dr-debug-modal.theme-minimal-glass {
  font-family: Tahoma, 'Segoe UI', Arial, sans-serif;
  letter-spacing: 0;
  background: #ece9d8;
  border: 3px solid #0055ea;
  border-radius: 8px 8px 0 0;
  box-shadow:
    2px 6px 20px rgba(0, 0, 0, 0.5),
    0 0 0 1px #002e8a;
  color: #000000;
}

/* Typography Hierarchy */
.dr-debug-modal.theme-minimal-glass button,
.dr-debug-modal.theme-minimal-glass input,
.dr-debug-modal.theme-minimal-glass select,
.dr-debug-modal.theme-minimal-glass .dr-debug-tab,
.dr-debug-modal.theme-minimal-glass .dr-debug-btn,
.dr-debug-modal.theme-minimal-glass .dr-debug-brand-bold,
.dr-debug-modal.theme-minimal-glass .dr-debug-err-title,
.dr-debug-modal.theme-minimal-glass .dr-debug-presc-title,
.dr-debug-modal.theme-minimal-glass .dr-debug-step-reasoning-label,
.dr-debug-modal.theme-minimal-glass .dr-debug-settings-title,
.dr-debug-modal.theme-minimal-glass .dr-debug-tab-info-title,
.dr-debug-modal.theme-minimal-glass .dr-debug-tab-view-title,
.dr-debug-modal.theme-minimal-glass .dr-debug-insp-title,
.dr-debug-modal.theme-minimal-glass .dr-debug-insp-sec-title,
.dr-debug-modal.theme-minimal-glass .dr-debug-rfc-title,
.dr-debug-modal.theme-minimal-glass .dr-debug-card-name,
.dr-debug-modal.theme-minimal-glass .dr-debug-docker-title,
.dr-debug-modal.theme-minimal-glass .dr-debug-matrix-th,
.dr-debug-modal.theme-minimal-glass .dr-debug-metric-badge {
  font-family: Tahoma, 'Segoe UI', Arial, sans-serif;
  letter-spacing: 0;
}

.dr-debug-modal.theme-minimal-glass code,
.dr-debug-modal.theme-minimal-glass pre,
.dr-debug-modal.theme-minimal-glass .dr-debug-telemetry-payload,
.dr-debug-modal.theme-minimal-glass .dr-debug-step-output,
.dr-debug-modal.theme-minimal-glass .dr-debug-docker-terminal,
.dr-debug-modal.theme-minimal-glass .dr-debug-code-box,
.dr-debug-modal.theme-minimal-glass .dr-debug-curl-preview {
  font-family: 'Lucida Console', 'Courier New', Monaco, monospace;
}

/* Luna Blue Window Header */
.dr-debug-modal.theme-minimal-glass .dr-debug-header {
  background: linear-gradient(180deg, #0058ee 0%, #3593ff 4%, #288eff 6%, #127dff 8%, #036ffc 10%, #0262ee 14%, #0057e5 20%, #0054e3 40%, #0055e7 60%, #0054e3 80%, #0041c2 100%);
  border-bottom: 1px solid #002266;
  padding: 5px 8px 6px 10px;
  border-radius: 5px 5px 0 0;
  color: #ffffff;
}

.dr-debug-modal.theme-minimal-glass .dr-debug-brand-bold {
  color: #ffffff;
  font-family: 'Trebuchet MS', Tahoma, sans-serif;
  font-size: 13px;
  font-weight: 700;
  letter-spacing: 0.02em;
  text-shadow: 1px 1px 2px #0f2a7a;
  display: inline-flex;
  align-items: center;
  gap: 6px;
}

/* Iconic 4-Color Windows XP Flag Tile */
.dr-debug-modal.theme-minimal-glass .dr-debug-brand-bold::before {
  content: '';
  display: inline-block;
  width: 14px;
  height: 14px;
  background:
    linear-gradient(135deg, #f34336 0%, #d32f2f 100%) 0 0 / 6px 6px no-repeat,
    linear-gradient(135deg, #4caf50 0%, #2e7d32 100%) 8px 0 / 6px 6px no-repeat,
    linear-gradient(135deg, #2196f3 0%, #1565c0 100%) 0 8px / 6px 6px no-repeat,
    linear-gradient(135deg, #ffeb3b 0%, #fbc02d 100%) 8px 8px / 6px 6px no-repeat;
  border-radius: 1px;
  box-shadow: 0 1px 2px rgba(0, 0, 0, 0.3);
}

.dr-debug-modal.theme-minimal-glass .dr-debug-brand-sub {
  color: #dbeafe;
  font-family: Tahoma, sans-serif;
  font-size: 11px;
  font-weight: 400;
  text-shadow: 1px 1px 1px #0f2a7a;
}

.dr-debug-modal.theme-minimal-glass .dr-debug-metric-badge {
  background: rgba(0, 34, 102, 0.4);
  border: 1px solid rgba(255, 255, 255, 0.35);
  border-radius: 3px;
  color: #ffffff;
  font-family: Tahoma, sans-serif;
  font-size: 10px;
  padding: 2px 7px;
  text-shadow: 1px 1px 1px #0f2a7a;
  font-weight: 600;
}

/* Iconic Windows XP Red Jelly Close Button */
.dr-debug-modal.theme-minimal-glass .dr-debug-close-btn {
  background: radial-gradient(circle at 35% 30%, #ff8c70 0%, #f27254 30%, #e6431e 65%, #cc1b06 85%, #900a00 100%);
  border: 1px solid #ffffff;
  box-shadow: 0 0 1px 1px #002266, inset 0 1px 2px rgba(255, 255, 255, 0.8);
  border-radius: 3px;
  width: 21px;
  height: 21px;
  display: flex;
  align-items: center;
  justify-content: center;
  color: #ffffff;
  font-family: Tahoma, sans-serif;
  font-size: 11px;
  font-weight: 900;
  text-shadow: 0 -1px 0 rgba(0, 0, 0, 0.5);
  cursor: pointer;
  transition: all 0.1s ease;
}

.dr-debug-modal.theme-minimal-glass .dr-debug-close-btn:hover {
  filter: brightness(1.2) contrast(1.1);
  box-shadow: 0 0 4px #ff3b30, inset 0 1px 3px #ffffff;
  transform: none;
}

.dr-debug-modal.theme-minimal-glass .dr-debug-close-btn:active {
  background: radial-gradient(circle at 45% 40%, #cc1b06 0%, #a81504 70%, #750d02 100%);
  box-shadow: inset 1px 1px 2px rgba(0, 0, 0, 0.7);
}

/* Windows XP Luna Tabs */
.dr-debug-modal.theme-minimal-glass .dr-debug-tabs {
  background: #ece9d8;
  border-bottom: 1px solid #919b9c;
  padding: 6px 8px 0 8px;
  gap: 3px;
}

.dr-debug-modal.theme-minimal-glass .dr-debug-tab {
  background: linear-gradient(180deg, #fbfaf6 0%, #ece9d8 100%);
  border: 1px solid #919b9c;
  border-bottom: 1px solid #919b9c;
  border-radius: 4px 4px 0 0;
  color: #333333;
  font-family: Tahoma, sans-serif;
  font-size: 11px;
  font-weight: 400;
  padding: 5px 12px;
  margin-bottom: 0;
  transition: all 0.1s ease;
}

.dr-debug-modal.theme-minimal-glass .dr-debug-tab:hover {
  background: linear-gradient(180deg, #fffcf0 0%, #fae6a0 100%);
  color: #000000;
  border-color: #e5a000;
}

.dr-debug-modal.theme-minimal-glass .dr-debug-tab.active {
  background: #ffffff;
  border: 1px solid #919b9c;
  border-bottom: 1px solid #ffffff;
  border-top: 3px solid #ff8000; /* Signature XP Orange Strip */
  border-radius: 4px 4px 0 0;
  color: #000000;
  font-weight: 700;
  margin-bottom: -1px;
  padding-top: 3px;
  box-shadow: none;
}

/* Body & Tab Views */
.dr-debug-modal.theme-minimal-glass .dr-debug-body {
  background: #ece9d8;
  color: #000000;
}

.dr-debug-modal.theme-minimal-glass .dr-debug-tab-view-header {
  background: #ece9d8;
  border: 2px solid;
  border-color: #ffffff #919b9c #919b9c #ffffff;
  border-radius: 3px;
  color: #000000;
  padding: 6px 10px;
  box-shadow: none;
}

.dr-debug-modal.theme-minimal-glass .dr-debug-tab-view-title {
  color: #003c74;
  font-family: Tahoma, sans-serif;
  font-size: 12px;
  font-weight: 700;
}

.dr-debug-modal.theme-minimal-glass .dr-debug-tab-guide-trigger {
  background: linear-gradient(180deg, #ffffff 0%, #f0f0ea 45%, #e1e0d6 50%, #e4e3da 100%);
  border: 1px solid #003c74;
  box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.8), 0 1px 2px rgba(0, 0, 0, 0.15);
  border-radius: 3px;
  color: #000000;
  font-family: Tahoma, sans-serif;
  font-size: 11px;
  font-weight: 400;
  padding: 3px 10px;
  transition: all 0.1s ease;
}

.dr-debug-modal.theme-minimal-glass .dr-debug-tab-guide-trigger:hover {
  background: linear-gradient(180deg, #fffef5 0%, #fffae8 45%, #fedc77 50%, #fde08f 100%);
  border-color: #e5a000;
  box-shadow: 0 0 5px #ffc000, inset 0 1px 0 #ffffff;
  color: #000000;
}

/* Toolbars & Section Headers */
.dr-debug-modal.theme-minimal-glass .dr-debug-err-header,
.dr-debug-modal.theme-minimal-glass .dr-debug-matrix-toolbar,
.dr-debug-modal.theme-minimal-glass .dr-debug-docker-header,
.dr-debug-modal.theme-minimal-glass .dr-debug-docker-section,
.dr-debug-modal.theme-minimal-glass .dr-debug-docker-toolbar {
  background: #ece9d8;
  border: 2px solid;
  border-color: #ffffff #919b9c #919b9c #ffffff;
  border-radius: 3px;
  box-shadow: none;
  color: #000000;
}

.dr-debug-modal.theme-minimal-glass .dr-debug-err-title {
  color: #003c74;
  font-weight: 700;
  font-size: 12px;
}

.dr-debug-modal.theme-minimal-glass .dr-debug-stat-chip {
  color: #000000;
  font-family: Tahoma, sans-serif;
  font-size: 11px;
  font-weight: 600;
}

.dr-debug-modal.theme-minimal-glass .dr-debug-mode-btn,
.dr-debug-modal.theme-minimal-glass .dr-debug-filter-btn {
  background: linear-gradient(180deg, #ffffff 0%, #f0f0ea 45%, #e1e0d6 50%, #e4e3da 100%);
  border: 1px solid #003c74;
  box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.8), 0 1px 2px rgba(0, 0, 0, 0.15);
  border-radius: 3px;
  color: #000000;
  font-size: 11px;
  font-family: Tahoma, sans-serif;
  font-weight: 400;
  padding: 3px 10px;
  transition: all 0.1s ease;
}

.dr-debug-modal.theme-minimal-glass .dr-debug-mode-btn:hover,
.dr-debug-modal.theme-minimal-glass .dr-debug-filter-btn:hover {
  background: linear-gradient(180deg, #fffef5 0%, #fffae8 45%, #fedc77 50%, #fde08f 100%);
  border-color: #e5a000;
  box-shadow: 0 0 5px #ffc000, inset 0 1px 0 #ffffff;
  transform: none;
}

.dr-debug-modal.theme-minimal-glass .dr-debug-mode-btn.active,
.dr-debug-modal.theme-minimal-glass .dr-debug-filter-btn.active {
  background: linear-gradient(180deg, #fffcf0 0%, #fedc77 50%, #fde08f 100%);
  border-color: #e5a000;
  box-shadow: 0 0 5px #ffc000, inset 0 1px 0 #ffffff;
  color: #000000;
  font-weight: 700;
}

/* 2D Matrix Sunken Groupbox */
.dr-debug-modal.theme-minimal-glass .dr-debug-2d-matrix {
  background: #ffffff;
  border: 2px solid;
  border-color: #7f9db9;
  box-shadow: inset 1px 1px 2px rgba(0, 0, 0, 0.12);
  border-radius: 2px;
  color: #000000;
}

.dr-debug-modal.theme-minimal-glass .dr-debug-matrix-th {
  color: #003c74;
  font-weight: 700;
  font-family: Tahoma, sans-serif;
  font-size: 11px;
  background: #ece9d8;
  border-bottom: 1px solid #919b9c;
}

.dr-debug-modal.theme-minimal-glass .dr-debug-matrix-sub-label {
  color: #555555;
  font-family: Tahoma, sans-serif;
  font-size: 10px;
}

.dr-debug-modal.theme-minimal-glass .dr-debug-matrix-cell {
  background: #ffffff;
  border: 1px solid #d4d0c8;
  color: #000000;
  font-family: Tahoma, sans-serif;
  transition: background 0.1s ease;
}

.dr-debug-modal.theme-minimal-glass .dr-debug-matrix-cell:hover {
  background: #e5f1fb;
  border-color: #316ac5;
}

/* XP Sunken Inputs & Form Elements */
.dr-debug-modal.theme-minimal-glass .dr-debug-search-input,
.dr-debug-modal.theme-minimal-glass .dr-debug-dock-search,
.dr-debug-modal.theme-minimal-glass .dr-debug-input,
.dr-debug-modal.theme-minimal-glass .dr-debug-form-input,
.dr-debug-modal.theme-minimal-glass .dr-debug-form-select {
  background: #ffffff;
  border: 2px solid;
  border-color: #7f9db9;
  box-shadow: inset 1px 1px 1px rgba(0, 0, 0, 0.15);
  border-radius: 0px;
  color: #000000;
  font-family: Tahoma, sans-serif;
  font-size: 11px;
  padding: 4px 8px;
}

.dr-debug-modal.theme-minimal-glass .dr-debug-search-input:focus,
.dr-debug-modal.theme-minimal-glass .dr-debug-dock-search:focus,
.dr-debug-modal.theme-minimal-glass .dr-debug-input:focus,
.dr-debug-modal.theme-minimal-glass .dr-debug-form-input:focus,
.dr-debug-modal.theme-minimal-glass .dr-debug-form-select:focus {
  border-color: #316ac5;
  outline: 1px solid #316ac5;
  box-shadow: 0 0 3px rgba(49, 106, 197, 0.5);
}

.dr-debug-modal.theme-minimal-glass .dr-debug-search-input::placeholder,
.dr-debug-modal.theme-minimal-glass .dr-debug-dock-search::placeholder,
.dr-debug-modal.theme-minimal-glass .dr-debug-input::placeholder {
  color: #737373;
  font-family: Tahoma, sans-serif;
}

/* Diagnostic Cards & Panels */
.dr-debug-modal.theme-minimal-glass .dr-debug-err-item,
.dr-debug-modal.theme-minimal-glass .dr-debug-step-card,
.dr-debug-modal.theme-minimal-glass .dr-debug-prescription-card,
.dr-debug-modal.theme-minimal-glass .dr-debug-docker-card {
  background: #ffffff;
  border: 2px solid;
  border-color: #7f9db9;
  border-radius: 2px;
  box-shadow: inset 1px 1px 1px rgba(0, 0, 0, 0.08);
  color: #000000;
  transition: border-color 0.12s ease;
}

.dr-debug-modal.theme-minimal-glass .dr-debug-err-item:hover,
.dr-debug-modal.theme-minimal-glass .dr-debug-step-card:hover,
.dr-debug-modal.theme-minimal-glass .dr-debug-prescription-card:hover,
.dr-debug-modal.theme-minimal-glass .dr-debug-docker-card:hover {
  border-color: #316ac5;
  box-shadow: 0 0 4px rgba(49, 106, 197, 0.35);
  transform: none;
}

.dr-debug-modal.theme-minimal-glass .dr-debug-err-card {
  background: #ffffff;
  border: 2px solid #7f9db9;
  border-left: 5px solid #d32f2f;
  border-radius: 2px;
  box-shadow: inset 1px 1px 1px rgba(0, 0, 0, 0.08);
  color: #000000;
}

.dr-debug-modal.theme-minimal-glass .dr-debug-err-card-title {
  color: #d32f2f;
  font-weight: 700;
  font-size: 12px;
  font-family: Tahoma, sans-serif;
}

.dr-debug-modal.theme-minimal-glass .dr-debug-err-card-subtitle {
  color: #333333;
  font-family: Tahoma, sans-serif;
  font-size: 11px;
}

.dr-debug-modal.theme-minimal-glass .dr-debug-err-time {
  color: #666666;
  font-family: Tahoma, sans-serif;
  font-size: 10px;
}

.dr-debug-modal.theme-minimal-glass .dr-debug-insp-title,
.dr-debug-modal.theme-minimal-glass .dr-debug-insp-sec-title,
.dr-debug-modal.theme-minimal-glass .dr-debug-rfc-title {
  color: #003c74;
  font-weight: 700;
  font-family: Tahoma, sans-serif;
}

.dr-debug-modal.theme-minimal-glass .dr-debug-code-box,
.dr-debug-modal.theme-minimal-glass .dr-debug-curl-preview {
  background: #ffffff;
  border: 2px solid #7f9db9;
  border-radius: 0px;
  box-shadow: inset 1px 1px 2px rgba(0, 0, 0, 0.15);
  color: #000000;
}

.dr-debug-modal.theme-minimal-glass .dr-debug-rfc-desc {
  color: #333333;
}

.dr-debug-modal.theme-minimal-glass .dr-debug-rfc-rec {
  color: #003c74;
  font-weight: 700;
}

.dr-debug-modal.theme-minimal-glass .dr-debug-frame-fn {
  color: #003c74;
  font-weight: 700;
  font-family: 'Lucida Console', Monaco, monospace;
}

.dr-debug-modal.theme-minimal-glass .dr-debug-frame-loc {
  color: #666666;
  font-family: Tahoma, sans-serif;
}

.dr-debug-modal.theme-minimal-glass .dr-debug-err-empty {
  color: #666666;
  font-family: Tahoma, sans-serif;
}

/* Telemetry Stream High-Contrast XP Styling */
.dr-debug-modal.theme-minimal-glass .dr-debug-telemetry-item {
  background: #ffffff;
  border: 1px solid #7f9db9;
  border-radius: 2px;
  box-shadow: 0 1px 2px rgba(0, 0, 0, 0.05);
  color: #000000;
  transition: background 0.1s ease;
}

.dr-debug-modal.theme-minimal-glass .dr-debug-telemetry-item:hover {
  background: #e5f1fb;
  border-color: #316ac5;
  transform: none;
}

.dr-debug-modal.theme-minimal-glass .dr-debug-telemetry-payload {
  background: #fbfbf8;
  border: 1px solid #d4d0c8;
  border-radius: 2px;
  color: #000000 !important;
  font-family: 'Lucida Console', Monaco, monospace;
  font-size: 11px;
}

.dr-debug-modal.theme-minimal-glass .dr-debug-telemetry-text {
  color: #000000 !important;
  font-family: Tahoma, sans-serif;
}

.dr-debug-modal.theme-minimal-glass .dr-debug-telemetry-time {
  color: #666666;
  font-family: Tahoma, sans-serif;
  font-size: 10px;
}

.dr-debug-modal.theme-minimal-glass .dr-debug-step-card-header {
  background: #ece9d8;
  border-bottom: 1px solid #919b9c;
  color: #000000;
}

.dr-debug-modal.theme-minimal-glass .dr-debug-step-num {
  background: #003c74;
  color: #ffffff;
  border-radius: 3px;
  font-family: Tahoma, sans-serif;
  font-size: 10px;
  font-weight: 700;
}

.dr-debug-modal.theme-minimal-glass .dr-debug-step-badge {
  background: #ffffff;
  border: 1px solid #7f9db9;
  border-radius: 3px;
  color: #000000;
  font-family: Tahoma, sans-serif;
  font-size: 10px;
}

.dr-debug-modal.theme-minimal-glass .dr-debug-step-tool-name {
  color: #003c74;
  font-weight: 700;
  font-family: Tahoma, sans-serif;
}

.dr-debug-modal.theme-minimal-glass .dr-debug-step-copy-btn {
  background: linear-gradient(180deg, #ffffff 0%, #f0f0ea 45%, #e1e0d6 50%, #e4e3da 100%);
  border: 1px solid #003c74;
  box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.8), 0 1px 2px rgba(0, 0, 0, 0.15);
  border-radius: 3px;
  color: #000000;
  transition: all 0.1s ease;
}

.dr-debug-modal.theme-minimal-glass .dr-debug-step-copy-btn:hover {
  background: linear-gradient(180deg, #fffef5 0%, #fffae8 45%, #fedc77 50%, #fde08f 100%);
  border-color: #e5a000;
  box-shadow: 0 0 4px #ffc000;
  transform: none;
}

.dr-debug-modal.theme-minimal-glass .dr-debug-step-card-body {
  background: #ffffff;
  color: #000000;
}

.dr-debug-modal.theme-minimal-glass .dr-debug-step-reasoning {
  background: #fbfbf8;
  border: 1px solid #d4d0c8;
  border-left: 4px solid #316ac5;
  border-radius: 2px;
  color: #000000;
}

.dr-debug-modal.theme-minimal-glass .dr-debug-step-thought {
  color: #333333;
  font-family: Tahoma, sans-serif;
  font-size: 11px;
}

.dr-debug-modal.theme-minimal-glass .dr-debug-step-output {
  background: #ffffff;
  border: 2px solid #7f9db9;
  border-radius: 0px;
  box-shadow: inset 1px 1px 2px rgba(0, 0, 0, 0.12);
  color: #000000;
}

.dr-debug-modal.theme-minimal-glass .dr-debug-step-output-label {
  color: #003c74;
  font-weight: 700;
}

.dr-debug-modal.theme-minimal-glass .dr-debug-thinking-card {
  background: #fffae8;
  border: 1px solid #fedc77;
  border-radius: 3px;
  box-shadow: 0 1px 3px rgba(0, 0, 0, 0.08);
}

.dr-debug-modal.theme-minimal-glass .dr-debug-thinking-text {
  color: #000000;
  font-family: Tahoma, sans-serif;
}

/* Causal Graph */
.dr-debug-modal.theme-minimal-glass .dr-debug-graph-toolbar {
  background: #ece9d8;
  border: 2px solid;
  border-color: #ffffff #919b9c #919b9c #ffffff;
  border-radius: 3px;
  color: #000000;
}

.dr-debug-modal.theme-minimal-glass .dr-debug-graph-node {
  background: #ffffff;
  border: 2px solid #7f9db9;
  border-radius: 3px;
  box-shadow: 1px 2px 4px rgba(0, 0, 0, 0.12);
  color: #000000;
  transition: all 0.1s ease;
}

.dr-debug-modal.theme-minimal-glass .dr-debug-graph-node:hover {
  border-color: #316ac5;
  box-shadow: 0 0 6px rgba(49, 106, 197, 0.6);
}

.dr-debug-modal.theme-minimal-glass .dr-debug-node-title {
  color: #003c74;
  font-weight: 700;
}

.dr-debug-modal.theme-minimal-glass .dr-debug-node-summary {
  color: #333333;
}

.dr-debug-modal.theme-minimal-glass .dr-debug-node-layer {
  color: #003c74;
  font-weight: 700;
}

.dr-debug-modal.theme-minimal-glass .dr-debug-detail-header {
  color: #003c74;
  font-weight: 700;
}

.dr-debug-modal.theme-minimal-glass .dr-debug-detail-title {
  color: #000000;
  font-weight: 700;
}

.dr-debug-modal.theme-minimal-glass .dr-debug-detail-pre {
  background: #ffffff;
  border: 2px solid #7f9db9;
  border-radius: 2px;
  box-shadow: inset 1px 1px 2px rgba(0, 0, 0, 0.12);
  color: #000000;
}

.dr-debug-modal.theme-minimal-glass .dr-debug-graph-empty {
  color: #555555;
  font-family: Tahoma, sans-serif;
}

.dr-debug-modal.theme-minimal-glass .dr-debug-graph-empty-title {
  color: #003c74 !important;
  font-weight: 700;
  font-family: Tahoma, sans-serif;
}

.dr-debug-modal.theme-minimal-glass .dr-debug-graph-empty-desc {
  color: #333333 !important;
  font-family: Tahoma, sans-serif;
}

.dr-debug-modal.theme-minimal-glass .dr-debug-graph-empty-badge {
  background: #e8f5e9 !important;
  border: 1px solid #2e7d32 !important;
  color: #1b5e20 !important;
  font-family: Tahoma, sans-serif;
}

.dr-debug-modal.theme-minimal-glass .dr-debug-graph-title {
  color: #003c74 !important;
  font-weight: 700;
  font-family: Tahoma, sans-serif;
}

.dr-debug-modal.theme-minimal-glass .dr-debug-graph-badge {
  background: #eff6ff !important;
  border: 1px solid #316ac5 !important;
  color: #003c74 !important;
  font-family: Tahoma, sans-serif;
}

/* Docker Subsystem - High Contrast Windows XP Luna Styles */
.dr-debug-modal.theme-minimal-glass .dr-debug-docker-terminal-wrapper {
  background: #ffffff;
  border: 2px solid #7f9db9;
  box-shadow: inset 1px 1px 2px rgba(0, 0, 0, 0.15);
  border-radius: 2px;
}

.dr-debug-modal.theme-minimal-glass .dr-debug-dock-msg {
  color: #000000 !important;
  font-family: 'Lucida Console', Monaco, monospace;
  font-size: 11px;
}

.dr-debug-modal.theme-minimal-glass .dr-debug-dock-time {
  color: #555555 !important;
  font-family: Tahoma, sans-serif;
}

.dr-debug-modal.theme-minimal-glass .dr-debug-dock-container-tag {
  background: #003c74 !important;
  color: #ffffff !important;
  border-radius: 2px;
  font-family: Tahoma, sans-serif;
  font-size: 9px;
  padding: 1px 5px;
}

.dr-debug-modal.theme-minimal-glass .dr-debug-dock-stream-tag {
  color: #555555 !important;
}

.dr-debug-modal.theme-minimal-glass .dr-debug-log-fatal {
  color: #b91c1c !important;
  font-weight: 800;
}

.dr-debug-modal.theme-minimal-glass .dr-debug-log-error {
  color: #dc2626 !important;
  font-weight: 700;
}

.dr-debug-modal.theme-minimal-glass .dr-debug-log-warn {
  color: #b45309 !important;
  font-weight: 700;
}

.dr-debug-modal.theme-minimal-glass .dr-debug-docker-title {
  color: #003c74 !important;
  font-weight: 700;
  font-family: 'Trebuchet MS', Tahoma, sans-serif;
}

.dr-debug-modal.theme-minimal-glass .dr-debug-docker-sub {
  color: #444444 !important;
  font-family: Tahoma, sans-serif;
}

.dr-debug-modal.theme-minimal-glass .dr-debug-docker-hint {
  color: #555555 !important;
  font-family: Tahoma, sans-serif;
}

.dr-debug-modal.theme-minimal-glass .dr-debug-docker-stat-pill {
  background: #ffffff;
  border: 1px solid #7f9db9;
  border-radius: 3px;
  color: #000000;
  font-family: Tahoma, sans-serif;
  font-size: 10px;
}

.dr-debug-modal.theme-minimal-glass .dr-debug-docker-stat-pill strong {
  color: #003c74 !important;
  font-weight: 700;
}

.dr-debug-modal.theme-minimal-glass .dr-debug-docker-stat-pill span {
  color: #333333 !important;
}

.dr-debug-modal.theme-minimal-glass .dr-debug-docker-stat-pill.pill-errors.alert strong {
  color: #d32f2f !important;
}

.dr-debug-modal.theme-minimal-glass .dr-debug-docker-badge {
  font-family: Tahoma, sans-serif;
  font-size: 10px;
  font-weight: 700;
  padding: 2px 8px;
  border-radius: 3px;
}

.dr-debug-modal.theme-minimal-glass .dr-debug-docker-badge.badge-running {
  background: #e8f5e9 !important;
  border: 1px solid #2e7d32 !important;
  color: #1b5e20 !important;
}

.dr-debug-modal.theme-minimal-glass .dr-debug-docker-badge.badge-stopped {
  background: #ffebee !important;
  border: 1px solid #c62828 !important;
  color: #b71c1c !important;
}

.dr-debug-modal.theme-minimal-glass .dr-debug-dock-connected-bar {
  background: #eef7ee;
  border: 1px solid #a3d3a7;
  border-radius: 2px;
}

.dr-debug-modal.theme-minimal-glass .dr-debug-dock-connected-text {
  color: #1b5e20 !important;
  font-weight: 700;
  font-family: Tahoma, sans-serif;
}

.dr-debug-modal.theme-minimal-glass .dr-debug-dock-toggle-help {
  background: linear-gradient(180deg, #ffffff 0%, #f0f0ea 45%, #e1e0d6 50%, #e4e3da 100%);
  border: 1px solid #003c74;
  box-shadow: inset 0 1px 0 #ffffff;
  border-radius: 3px;
  color: #000000;
  font-family: Tahoma, sans-serif;
  font-size: 10px;
}

.dr-debug-modal.theme-minimal-glass .dr-debug-dock-instructions-card {
  background: #ffffff;
  border: 2px solid #7f9db9;
  border-radius: 2px;
  box-shadow: inset 1px 1px 2px rgba(0, 0, 0, 0.08);
}

.dr-debug-modal.theme-minimal-glass .dr-debug-dock-guide-top {
  border-bottom: 1px solid #d4d0c8;
}

.dr-debug-modal.theme-minimal-glass .dr-debug-dock-guide-title {
  color: #003c74 !important;
  font-weight: 700;
  font-family: 'Trebuchet MS', Tahoma, sans-serif;
}

.dr-debug-modal.theme-minimal-glass .dr-debug-dock-guide-badge {
  background: #003c74 !important;
  color: #ffffff !important;
  font-family: Tahoma, sans-serif;
}

.dr-debug-modal.theme-minimal-glass .dr-debug-dock-guide-desc {
  color: #222222 !important;
  font-family: Tahoma, sans-serif;
}

.dr-debug-modal.theme-minimal-glass .dr-debug-dock-step-box {
  background: #fdfdfd;
  border: 1px solid #7f9db9;
  border-radius: 2px;
  color: #000000;
}

.dr-debug-modal.theme-minimal-glass .dr-debug-dock-step-badge {
  background: #003c74 !important;
  color: #ffffff !important;
}

.dr-debug-modal.theme-minimal-glass .dr-debug-dock-step-label {
  color: #003c74 !important;
  font-weight: 700;
}

.dr-debug-modal.theme-minimal-glass .dr-debug-dock-step-text {
  color: #333333 !important;
  font-family: Tahoma, sans-serif;
}

.dr-debug-modal.theme-minimal-glass .dr-debug-dock-launcher-box {
  background: #f7f7f4;
  border: 1px solid #d4d0c8;
  color: #333333;
}

.dr-debug-modal.theme-minimal-glass .dr-debug-dock-launcher-box code,
.dr-debug-modal.theme-minimal-glass .dr-debug-dock-cmd-line code {
  color: #003c74 !important;
  font-weight: 700;
}

.dr-debug-modal.theme-minimal-glass .dr-debug-dock-cmd-line {
  background: #ffffff;
  border: 1px solid #7f9db9;
  color: #000000;
}

.dr-debug-modal.theme-minimal-glass .dr-debug-copy-cmd-btn,
.dr-debug-modal.theme-minimal-glass .dr-debug-dock-action-btn {
  background: linear-gradient(180deg, #ffffff 0%, #f0f0ea 45%, #e1e0d6 50%, #e4e3da 100%);
  border: 1px solid #003c74;
  box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.8), 0 1px 2px rgba(0, 0, 0, 0.15);
  border-radius: 3px;
  color: #000000;
  font-family: Tahoma, sans-serif;
  font-size: 11px;
}

.dr-debug-modal.theme-minimal-glass .dr-debug-copy-cmd-btn:hover,
.dr-debug-modal.theme-minimal-glass .dr-debug-dock-action-btn:hover {
  background: linear-gradient(180deg, #fffef5 0%, #fffae8 45%, #fedc77 50%, #fde08f 100%);
  border-color: #e5a000;
  box-shadow: 0 0 5px #ffc000;
}

.dr-debug-modal.theme-minimal-glass .dr-debug-dock-action-btn.primary {
  border-color: #316ac5;
  color: #003c74;
  font-weight: 700;
}

.dr-debug-modal.theme-minimal-glass .dr-debug-dock-step-footer {
  color: #555555 !important;
  font-family: Tahoma, sans-serif;
}

.dr-debug-modal.theme-minimal-glass .dr-debug-dock-btn {
  background: linear-gradient(180deg, #ffffff 0%, #f0f0ea 45%, #e1e0d6 50%, #e4e3da 100%);
  border: 1px solid #003c74;
  box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.8), 0 1px 2px rgba(0, 0, 0, 0.15);
  border-radius: 3px;
  color: #000000;
  font-size: 11px;
  font-weight: 400;
  transition: all 0.1s ease;
}

.dr-debug-modal.theme-minimal-glass .dr-debug-dock-btn:hover {
  background: linear-gradient(180deg, #fffef5 0%, #fffae8 45%, #fedc77 50%, #fde08f 100%);
  border-color: #e5a000;
  box-shadow: 0 0 5px #ffc000;
}

.dr-debug-modal.theme-minimal-glass .dr-debug-dock-btn.active {
  background: linear-gradient(180deg, #fffcf0 0%, #fedc77 50%, #fde08f 100%);
  border-color: #e5a000;
  box-shadow: 0 0 5px #ffc000, inset 0 1px 0 #ffffff;
  font-weight: 700;
}

.dr-debug-modal.theme-minimal-glass .dr-debug-docker-card {
  background: #ffffff;
  border: 2px solid #7f9db9;
  border-radius: 2px;
  box-shadow: 1px 1px 2px rgba(0, 0, 0, 0.08);
}

.dr-debug-modal.theme-minimal-glass .dr-debug-docker-card.selected {
  background: #eff6ff !important;
  border-color: #316ac5 !important;
  box-shadow: 0 0 6px rgba(49, 106, 197, 0.5) !important;
}

.dr-debug-modal.theme-minimal-glass .dr-debug-card-name {
  color: #003c74 !important;
  font-weight: 700;
}

.dr-debug-modal.theme-minimal-glass .dr-debug-card-desc {
  color: #333333 !important;
}

.dr-debug-modal.theme-minimal-glass .dr-debug-card-image {
  color: #555555 !important;
  font-family: 'Lucida Console', Monaco, monospace;
}

.dr-debug-modal.theme-minimal-glass .dr-debug-card-ports {
  color: #003c74 !important;
  font-family: 'Lucida Console', Monaco, monospace;
}

.dr-debug-modal.theme-minimal-glass .dr-debug-card-errors {
  color: #d32f2f !important;
  font-weight: 700;
}

.dr-debug-modal.theme-minimal-glass .dr-debug-card-state.state-running {
  background: #e8f5e9;
  border: 1px solid #2e7d32;
  color: #1b5e20 !important;
}

.dr-debug-modal.theme-minimal-glass .dr-debug-card-state.state-exited,
.dr-debug-modal.theme-minimal-glass .dr-debug-card-state.state-stopped {
  background: #ffebee;
  border: 1px solid #c62828;
  color: #b71c1c !important;
}

.dr-debug-modal.theme-minimal-glass .dr-debug-err-badge {
  background: #d32f2f;
  color: #ffffff !important;
}

.dr-debug-modal.theme-minimal-glass .dr-debug-dock-empty-containers {
  color: #555555;
  font-family: Tahoma, sans-serif;
}

.dr-debug-modal.theme-minimal-glass .dr-debug-dock-autoscroll {
  color: #000000 !important;
  font-family: Tahoma, sans-serif;
}

.dr-debug-modal.theme-minimal-glass .dr-debug-dock-inline-diag {
  background: linear-gradient(180deg, #ffffff 0%, #f0f0ea 45%, #e1e0d6 50%, #e4e3da 100%);
  border: 1px solid #003c74;
  color: #003c74;
  border-radius: 3px;
  box-shadow: inset 0 1px 0 #ffffff;
}

.dr-debug-modal.theme-minimal-glass .dr-debug-dock-offline-box {
  background: #ece9d8;
  border: 2px solid;
  border-color: #ffffff #919b9c #919b9c #ffffff;
  box-shadow: inset 1px 1px 0 #ffffff;
}

.dr-debug-modal.theme-minimal-glass .dr-debug-dock-offline-icon {
  color: #003c74 !important;
}

.dr-debug-modal.theme-minimal-glass .dr-debug-dock-offline-title {
  color: #003c74 !important;
  font-family: 'Trebuchet MS', Tahoma, sans-serif;
  font-weight: 700;
}

.dr-debug-modal.theme-minimal-glass .dr-debug-dock-offline-desc {
  color: #333333 !important;
  font-family: Tahoma, sans-serif;
}

.dr-debug-modal.theme-minimal-glass .dr-debug-dock-cmd-box {
  background: #ffffff;
  border: 2px solid #7f9db9;
  box-shadow: inset 1px 1px 2px rgba(0, 0, 0, 0.12);
}

.dr-debug-modal.theme-minimal-glass .dr-debug-dock-cmd-box code {
  color: #003c74 !important;
  font-weight: 700;
}

.dr-debug-modal.theme-minimal-glass #dr-debug-dock-copy-cmd {
  background: linear-gradient(180deg, #ffffff 0%, #f0f0ea 45%, #e1e0d6 50%, #e4e3da 100%);
  border: 1px solid #003c74;
  box-shadow: inset 0 1px 0 #ffffff;
  color: #000000;
}

.dr-debug-modal.theme-minimal-glass .dr-debug-dock-term-empty {
  color: #555555 !important;
  font-family: Tahoma, sans-serif;
}

.dr-debug-modal.theme-minimal-glass .dr-debug-dock-log-row.log-error {
  background: #fff0f0;
  border-left: 4px solid #d32f2f;
}

.dr-debug-modal.theme-minimal-glass .dr-debug-dock-log-row.log-error .dr-debug-dock-msg {
  color: #d32f2f !important;
  font-weight: 700;
}

.dr-debug-modal.theme-minimal-glass .dr-debug-dock-log-row.log-warn {
  background: #fffbe8;
  border-left: 4px solid #e5a000;
}

.dr-debug-modal.theme-minimal-glass .dr-debug-dock-log-row.log-warn .dr-debug-dock-msg {
  color: #b45309 !important;
  font-weight: 700;
}

.dr-debug-modal.theme-minimal-glass .dr-debug-err-name,
.dr-debug-modal.theme-minimal-glass .dr-debug-presc-title,
.dr-debug-modal.theme-minimal-glass .dr-debug-step-reasoning-label {
  color: #003c74;
  font-weight: 700;
}

.dr-debug-modal.theme-minimal-glass .dr-debug-err-msg {
  color: #000000;
}

.dr-debug-modal.theme-minimal-glass .dr-debug-hist-count,
.dr-debug-modal.theme-minimal-glass .dr-debug-err-empty-sub {
  color: #555555 !important;
}

.dr-debug-modal.theme-minimal-glass .dr-debug-diff-meta {
  color: #003c74 !important;
  font-weight: 700;
}

/* Query Bar & Footer */
.dr-debug-modal.theme-minimal-glass .dr-debug-query-wrapper {
  background: #ece9d8;
  border-top: 1px solid #919b9c;
}

.dr-debug-modal.theme-minimal-glass .dr-debug-query-box {
  background: #ffffff;
  border: 2px solid #7f9db9;
  box-shadow: inset 1px 1px 2px rgba(0, 0, 0, 0.15);
  border-radius: 0px;
}

/* Luna Push Buttons */
.dr-debug-modal.theme-minimal-glass .dr-debug-btn {
  background: linear-gradient(180deg, #ffffff 0%, #f0f0ea 45%, #e1e0d6 50%, #e4e3da 100%);
  border: 1px solid #316ac5;
  box-shadow: 0 0 4px rgba(49, 106, 197, 0.7), inset 0 1px 0 rgba(255, 255, 255, 0.85);
  border-radius: 3px;
  color: #000000;
  font-family: Tahoma, sans-serif;
  font-size: 11px;
  font-weight: 700;
  padding: 4px 14px;
  transition: all 0.1s ease;
}

.dr-debug-modal.theme-minimal-glass .dr-debug-btn:hover {
  background: linear-gradient(180deg, #fffef5 0%, #fffae8 45%, #fedc77 50%, #fde08f 100%);
  border-color: #e5a000;
  box-shadow: 0 0 6px #ffc000, inset 0 1px 0 #ffffff;
  color: #000000;
  transform: none;
}

.dr-debug-modal.theme-minimal-glass .dr-debug-btn:active {
  background: linear-gradient(180deg, #d8d4c4 0%, #e5e2d6 50%, #f4f2ea 100%);
  box-shadow: inset 1px 1px 2px rgba(0, 0, 0, 0.35);
}

.dr-debug-modal.theme-minimal-glass .dr-debug-btn-outline {
  background: linear-gradient(180deg, #ffffff 0%, #f0f0ea 45%, #e1e0d6 50%, #e4e3da 100%);
  border: 1px solid #003c74;
  box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.8), 0 1px 2px rgba(0, 0, 0, 0.15);
  border-radius: 3px;
  color: #000000;
  font-family: Tahoma, sans-serif;
  font-size: 11px;
  font-weight: 400;
  padding: 4px 14px;
  transition: all 0.1s ease;
}

.dr-debug-modal.theme-minimal-glass .dr-debug-btn-outline:hover {
  background: linear-gradient(180deg, #fffef5 0%, #fffae8 45%, #fedc77 50%, #fde08f 100%);
  border-color: #e5a000;
  box-shadow: 0 0 5px #ffc000, inset 0 1px 0 #ffffff;
  color: #000000;
  transform: none;
}

.dr-debug-modal.theme-minimal-glass .dr-debug-cockpit-footer {
  background: #ece9d8;
  border-top: 1px solid #ffffff;
  box-shadow: inset 0 1px 0 #919b9c;
  color: #333333;
  font-family: Tahoma, sans-serif;
  font-size: 11px;
}

.dr-debug-modal.theme-minimal-glass .dr-debug-cockpit-footer span {
  color: #333333;
}

.dr-debug-modal.theme-minimal-glass .dr-debug-footer-author,
.dr-debug-modal.theme-minimal-glass .dr-debug-link-author {
  color: #003c74 !important;
  text-decoration: underline;
  font-weight: 700;
}

.dr-debug-modal.theme-minimal-glass .dr-debug-footer-link,
.dr-debug-modal.theme-minimal-glass .dr-debug-link-social {
  color: #003c74 !important;
  text-decoration: underline;
}

.dr-debug-modal.theme-minimal-glass .dr-debug-footer-sep {
  color: #888888 !important;
}

/* ==========================================================================
   AUTHENTIC WINDOWS XP LUNA SETTINGS DIALOG
   ========================================================================== */
.dr-debug-modal.theme-minimal-glass .dr-debug-settings-overlay {
  background: rgba(0, 0, 0, 0.45);
  backdrop-filter: blur(2px);
  -webkit-backdrop-filter: blur(2px);
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 16px;
  z-index: 100;
}

.dr-debug-modal.theme-minimal-glass .dr-debug-settings-modal {
  background: #ece9d8;
  border: 3px solid #0055ea;
  border-radius: 8px 8px 0 0;
  box-shadow: 2px 8px 24px rgba(0, 0, 0, 0.55), 0 0 0 1px #002266;
  color: #000000;
  max-width: 480px;
  width: 100%;
  max-height: 92vh;
  height: auto;
  overflow: hidden;
  display: flex;
  flex-direction: column;
}

.dr-debug-modal.theme-minimal-glass .dr-debug-settings-header {
  background: linear-gradient(180deg, #0058ee 0%, #3593ff 4%, #288eff 6%, #127dff 8%, #036ffc 10%, #0262ee 14%, #0057e5 20%, #0054e3 40%, #0055e7 60%, #0054e3 80%, #0041c2 100%);
  border-bottom: 1px solid #002266;
  border-radius: 5px 5px 0 0;
  padding: 6px 8px 6px 10px;
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin-bottom: 0;
}

.dr-debug-modal.theme-minimal-glass .dr-debug-settings-title {
  color: #ffffff;
  font-family: 'Trebuchet MS', Tahoma, sans-serif;
  font-size: 12px;
  font-weight: 700;
  text-shadow: 1px 1px 1px #0f2a7a;
  display: flex;
  align-items: center;
  gap: 6px;
}

.dr-debug-modal.theme-minimal-glass .dr-debug-settings-header .dr-debug-close-btn {
  background: linear-gradient(180deg, #e76142 0%, #dd4425 45%, #ca2f0e 50%, #d83d1c 100%) !important;
  border: 1px solid #ffffff !important;
  box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.6), 0 1px 2px rgba(0, 0, 0, 0.4) !important;
  border-radius: 3px !important;
  width: 21px;
  height: 21px;
  min-width: 21px;
  color: #ffffff !important;
  font-weight: 900;
  font-size: 11px;
  text-shadow: 0 -1px 0 #7b1200;
  display: flex;
  align-items: center;
  justify-content: center;
  cursor: pointer;
  padding: 0;
  line-height: 1;
  transition: none;
}

.dr-debug-modal.theme-minimal-glass .dr-debug-settings-header .dr-debug-close-btn:hover {
  background: linear-gradient(180deg, #f27b5e 0%, #e85536 45%, #d93d1b 50%, #eb5837 100%) !important;
  box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.8), 0 0 4px #ff6644 !important;
  transform: none;
}

.dr-debug-modal.theme-minimal-glass .dr-debug-settings-header .dr-debug-close-btn:active {
  background: linear-gradient(180deg, #b9270b 0%, #ce3817 50%, #e24925 100%) !important;
  box-shadow: inset 1px 1px 2px rgba(0, 0, 0, 0.6) !important;
}

.dr-debug-modal.theme-minimal-glass .dr-debug-settings-body {
  background: #ece9d8;
  padding: 8px 12px;
  gap: 5px;
  overflow-y: auto;
}

.dr-debug-modal.theme-minimal-glass .dr-debug-settings-groupbox {
  background: #ece9d8;
  border: 1px solid #d4d0c8;
  box-shadow: 1px 1px 0 #ffffff, inset 1px 1px 0 #ffffff;
  border-radius: 3px;
  padding: 6px 10px;
  margin-top: 0;
  display: flex;
  flex-direction: column;
  gap: 4px;
}

.dr-debug-modal.theme-minimal-glass .dr-debug-settings-groupbox-title {
  color: #003c74;
  font-family: Tahoma, sans-serif;
  font-size: 11px;
  font-weight: 700;
  text-transform: none;
  letter-spacing: 0;
  margin-bottom: 2px;
}

.dr-debug-modal.theme-minimal-glass .dr-debug-form-group {
  gap: 2px;
}

.dr-debug-modal.theme-minimal-glass .dr-debug-form-label {
  color: #000000;
  font-family: Tahoma, sans-serif;
  font-size: 10.5px;
  font-weight: 400;
  margin-bottom: 0;
}

.dr-debug-modal.theme-minimal-glass .dr-debug-key-hint {
  color: #003c74 !important;
  font-family: Tahoma, sans-serif;
  font-size: 10.5px;
  font-weight: 700;
  text-decoration: underline;
  cursor: pointer;
}

.dr-debug-modal.theme-minimal-glass .dr-debug-settings-actions {
  border-top: 1px solid #d4d0c8;
  box-shadow: 0 -1px 0 #ffffff;
  padding-top: 6px;
  margin-top: 2px;
  display: flex;
  gap: 8px;
  justify-content: flex-end;
}

.dr-debug-modal.theme-minimal-glass .dr-debug-settings-actions .dr-debug-btn {
  min-width: 90px;
  height: 24px;
}

.dr-debug-modal.theme-minimal-glass .dr-debug-settings-actions .dr-debug-btn-outline {
  min-width: 90px;
  height: 24px;
}

.dr-debug-modal.theme-minimal-glass .dr-debug-settings-update-banner {
  background: #ffffff;
  border: 1px solid #7f9db9;
  box-shadow: inset 1px 1px 1px rgba(0, 0, 0, 0.08);
  border-radius: 2px;
  padding: 5px 8px;
  margin-top: 2px;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
}

.dr-debug-modal.theme-minimal-glass .dr-debug-update-tag {
  background: linear-gradient(180deg, #38823b 0%, #2c842e 100%);
  color: #ffffff !important;
  border-radius: 2px;
  font-family: Tahoma, sans-serif;
  font-size: 9px;
  font-weight: 700;
  padding: 2px 6px;
}

.dr-debug-modal.theme-minimal-glass .dr-debug-update-version {
  color: #003c74;
  font-family: Tahoma, sans-serif;
  font-weight: 700;
  font-size: 11px;
}

.dr-debug-modal.theme-minimal-glass .dr-debug-btn-update {
  background: linear-gradient(180deg, #ffffff 0%, #f0f0ea 45%, #e1e0d6 50%, #e4e3da 100%);
  border: 1px solid #316ac5;
  box-shadow: 0 0 3px rgba(49, 106, 197, 0.6), inset 0 1px 0 #ffffff;
  border-radius: 3px;
  font-family: Tahoma, sans-serif;
  font-size: 11px;
  font-weight: 700;
  color: #000000;
  padding: 4px 10px;
  transition: all 0.1s ease;
}

.dr-debug-modal.theme-minimal-glass .dr-debug-btn-update:hover {
  background: linear-gradient(180deg, #fffef5 0%, #fffae8 45%, #fedc77 50%, #fde08f 100%);
  border-color: #e5a000;
  box-shadow: 0 0 6px #ffc000;
  transform: none;
}

.dr-debug-modal.theme-minimal-glass .dr-debug-settings-status {
  font-family: Tahoma, sans-serif;
  font-size: 11px;
  min-height: 16px;
  margin-top: 2px;
  color: #000000;
}

.dr-debug-modal.theme-minimal-glass .dr-debug-update-status-msg {
  font-family: Tahoma, sans-serif;
  font-size: 11px;
  font-weight: 700;
}

.dr-debug-modal.theme-minimal-glass .dr-debug-update-status-msg.up-to-date {
  color: #1b5e20 !important;
}

.dr-debug-modal.theme-minimal-glass .dr-debug-update-status-msg.update-available {
  color: #003c74 !important;
}

.dr-debug-modal.theme-minimal-glass .dr-debug-settings-footer {
  text-align: center;
  font-size: 10.5px;
  font-family: Tahoma, sans-serif;
  color: #555555;
  margin-top: 4px;
  border-top: 1px solid #d4d0c8;
  box-shadow: 0 -1px 0 #ffffff;
  padding-top: 4px;
}

/* Info Panels */
.dr-debug-modal.theme-minimal-glass .dr-debug-tab-info-card {
  background: rgba(0, 0, 0, 0.45);
  backdrop-filter: blur(2px);
  -webkit-backdrop-filter: blur(2px);
  color: #000000;
}

.dr-debug-modal.theme-minimal-glass .dr-debug-tab-info-header,
.dr-debug-modal.theme-minimal-glass .dr-debug-tab-info-footer {
  background: #ece9d8;
  border-color: #919b9c;
  color: #000000;
}

.dr-debug-modal.theme-minimal-glass .dr-debug-tab-info-title {
  color: #003c74;
  font-family: 'Trebuchet MS', Tahoma, sans-serif;
  font-size: 12px;
  font-weight: 700;
}

.dr-debug-modal.theme-minimal-glass .dr-debug-tab-info-sec-title {
  color: #003c74;
  font-weight: 700;
}

.dr-debug-modal.theme-minimal-glass .dr-debug-tab-info-desc,
.dr-debug-modal.theme-minimal-glass .dr-debug-tab-info-tip-item {
  background: #ffffff;
  border: 2px solid;
  border-color: #7f9db9;
  border-radius: 2px;
  box-shadow: inset 1px 1px 1px rgba(0, 0, 0, 0.08);
  color: #000000;
}

.dr-debug-modal.theme-minimal-glass .dr-debug-tab-info-tip-bullet {
  color: #316ac5;
  font-weight: 700;
}

.dr-debug-modal.theme-minimal-glass .dr-debug-tab-info-tip-text {
  color: #000000;
}

/* ==========================================================================
   THEME 3: Monotone Skeuomorphism (Darker Theme)
   ========================================================================== */
.dr-debug-modal.theme-monotone-skeuomorphic {
  font-family: 'Space Grotesk', -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif;
  letter-spacing: 0.015em;
  background: #0d0f12;
  border: 1px solid #23272f;
  box-shadow:
    0 28px 70px rgba(0, 0, 0, 0.95),
    inset 0 1px 0 rgba(255, 255, 255, 0.1),
    inset 0 -1px 0 rgba(0, 0, 0, 0.9);
  color: #f1f5f9;
}

.dr-debug-modal.theme-monotone-skeuomorphic button,
.dr-debug-modal.theme-monotone-skeuomorphic input,
.dr-debug-modal.theme-monotone-skeuomorphic select,
.dr-debug-modal.theme-monotone-skeuomorphic .dr-debug-tab,
.dr-debug-modal.theme-monotone-skeuomorphic .dr-debug-btn,
.dr-debug-modal.theme-monotone-skeuomorphic .dr-debug-brand-bold,
.dr-debug-modal.theme-monotone-skeuomorphic .dr-debug-err-title,
.dr-debug-modal.theme-monotone-skeuomorphic .dr-debug-presc-title,
.dr-debug-modal.theme-monotone-skeuomorphic .dr-debug-step-reasoning-label,
.dr-debug-modal.theme-monotone-skeuomorphic .dr-debug-settings-title,
.dr-debug-modal.theme-monotone-skeuomorphic .dr-debug-tab-info-title,
.dr-debug-modal.theme-monotone-skeuomorphic .dr-debug-tab-view-title {
  font-family: 'Space Grotesk', -apple-system, BlinkMacSystemFont, sans-serif;
}

.dr-debug-modal.theme-monotone-skeuomorphic code,
.dr-debug-modal.theme-monotone-skeuomorphic pre,
.dr-debug-modal.theme-monotone-skeuomorphic .dr-debug-telemetry-payload,
.dr-debug-modal.theme-monotone-skeuomorphic .dr-debug-step-output,
.dr-debug-modal.theme-monotone-skeuomorphic .dr-debug-docker-terminal,
.dr-debug-modal.theme-monotone-skeuomorphic .dr-debug-metric-badge {
  font-family: 'IBM Plex Mono', 'JetBrains Mono', ui-monospace, monospace;
}

.dr-debug-modal.theme-monotone-skeuomorphic .dr-debug-header {
  background: linear-gradient(180deg, #181c22 0%, #111419 100%);
  border-bottom: 1px solid #000000;
  box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.08);
}

.dr-debug-modal.theme-monotone-skeuomorphic .dr-debug-brand-bold {
  color: #f8fafc;
  text-shadow: 0 1px 2px rgba(0, 0, 0, 0.8);
}

.dr-debug-modal.theme-monotone-skeuomorphic .dr-debug-brand-sub {
  color: #64748b;
}

.dr-debug-modal.theme-monotone-skeuomorphic .dr-debug-metric-badge {
  background: #090a0d;
  border: 1px solid #1e2229;
  box-shadow: inset 0 2px 4px rgba(0, 0, 0, 0.85);
  color: #cbd5e1;
}

.dr-debug-modal.theme-monotone-skeuomorphic .dr-debug-close-btn {
  background: linear-gradient(180deg, #2a2e36 0%, #191c22 100%);
  border: 1px solid #363c47;
  box-shadow: 0 2px 4px rgba(0, 0, 0, 0.6), inset 0 1px 0 rgba(255, 255, 255, 0.12);
  color: #94a3b8;
}

.dr-debug-modal.theme-monotone-skeuomorphic .dr-debug-close-btn:hover {
  background: linear-gradient(180deg, #373c47 0%, #20242b 100%);
  color: #ffffff;
}

.dr-debug-modal.theme-monotone-skeuomorphic .dr-debug-tabs {
  background: #090b0e;
  border-bottom: 1px solid #1f232b;
  box-shadow: inset 0 2px 5px rgba(0, 0, 0, 0.7);
}

.dr-debug-modal.theme-monotone-skeuomorphic .dr-debug-tab {
  color: #64748b;
  border-radius: 4px;
}

.dr-debug-modal.theme-monotone-skeuomorphic .dr-debug-tab:hover {
  color: #e2e8f0;
  background: rgba(255, 255, 255, 0.04);
}

.dr-debug-modal.theme-monotone-skeuomorphic .dr-debug-tab.active {
  color: #ffffff;
  background: linear-gradient(180deg, #2b303a 0%, #1c2026 100%);
  border: 1px solid #3c4350;
  box-shadow:
    0 2px 4px rgba(0, 0, 0, 0.7),
    inset 0 1px 0 rgba(255, 255, 255, 0.18);
}

.dr-debug-modal.theme-monotone-skeuomorphic .dr-debug-body {
  background: #0b0d10;
}

.dr-debug-modal.theme-monotone-skeuomorphic .dr-debug-tab-view-header {
  background: linear-gradient(180deg, #181c22 0%, #121419 100%);
  border: 1px solid #232832;
  box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.06);
}

.dr-debug-modal.theme-monotone-skeuomorphic .dr-debug-err-header,
.dr-debug-modal.theme-monotone-skeuomorphic .dr-debug-matrix-toolbar,
.dr-debug-modal.theme-monotone-skeuomorphic .dr-debug-docker-header,
.dr-debug-modal.theme-monotone-skeuomorphic .dr-debug-docker-section,
.dr-debug-modal.theme-monotone-skeuomorphic .dr-debug-docker-toolbar {
  background: #111419;
  border: 1px solid #1f242e;
  box-shadow: 0 3px 6px rgba(0, 0, 0, 0.5), inset 0 1px 0 rgba(255, 255, 255, 0.05);
}

.dr-debug-modal.theme-monotone-skeuomorphic .dr-debug-2d-matrix {
  background: #0d0f13;
  border: 1px solid #1e222a;
}

.dr-debug-modal.theme-monotone-skeuomorphic .dr-debug-matrix-cell {
  background: #090a0d;
  border: 1px solid #1c2028;
  box-shadow: inset 0 1px 3px rgba(0, 0, 0, 0.8);
}

.dr-debug-modal.theme-monotone-skeuomorphic .dr-debug-search-input,
.dr-debug-modal.theme-monotone-skeuomorphic .dr-debug-dock-search,
.dr-debug-modal.theme-monotone-skeuomorphic .dr-debug-input,
.dr-debug-modal.theme-monotone-skeuomorphic .dr-debug-form-input,
.dr-debug-modal.theme-monotone-skeuomorphic .dr-debug-form-select {
  background: #08090b;
  border: 1px solid #222630;
  box-shadow: inset 0 2px 4px rgba(0, 0, 0, 0.9);
  color: #f1f5f9;
}

.dr-debug-modal.theme-monotone-skeuomorphic .dr-debug-err-item,
.dr-debug-modal.theme-monotone-skeuomorphic .dr-debug-step-card,
.dr-debug-modal.theme-monotone-skeuomorphic .dr-debug-prescription-card,
.dr-debug-modal.theme-monotone-skeuomorphic .dr-debug-docker-card {
  background: linear-gradient(180deg, #15181f 0%, #101217 100%);
  border: 1px solid #222732;
  box-shadow: 0 3px 6px rgba(0, 0, 0, 0.6), inset 0 1px 0 rgba(255, 255, 255, 0.05);
}

.dr-debug-modal.theme-monotone-skeuomorphic .dr-debug-telemetry-item {
  background: linear-gradient(180deg, #161920 0%, #111318 100%);
  border: 1px solid #242935;
  box-shadow: 0 2px 4px rgba(0, 0, 0, 0.7), inset 0 1px 0 rgba(255, 255, 255, 0.04);
}

.dr-debug-modal.theme-monotone-skeuomorphic .dr-debug-telemetry-payload {
  color: #f1f5f9;
}

.dr-debug-modal.theme-monotone-skeuomorphic .dr-debug-telemetry-text {
  color: #cbd5e1;
}

.dr-debug-modal.theme-monotone-skeuomorphic .dr-debug-telemetry-time {
  color: #64748b;
}

.dr-debug-modal.theme-monotone-skeuomorphic .dr-debug-query-wrapper {
  background: #111419;
  border-top: 1px solid #202530;
  box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.05);
}

.dr-debug-modal.theme-monotone-skeuomorphic .dr-debug-query-box {
  background: #08090c;
  border: 1px solid #232833;
  box-shadow: inset 0 2px 5px rgba(0, 0, 0, 0.9);
}

.dr-debug-modal.theme-monotone-skeuomorphic .dr-debug-btn {
  background: linear-gradient(180deg, #373e4b 0%, #242932 100%);
  border: 1px solid #4a5464;
  box-shadow: 0 3px 6px rgba(0, 0, 0, 0.8), inset 0 1px 0 rgba(255, 255, 255, 0.22);
  color: #f8fafc;
}

.dr-debug-modal.theme-monotone-skeuomorphic .dr-debug-btn:hover {
  background: linear-gradient(180deg, #424a59 0%, #2b313c 100%);
  box-shadow: 0 4px 8px rgba(0, 0, 0, 0.8), inset 0 1px 0 rgba(255, 255, 255, 0.3);
}

.dr-debug-modal.theme-monotone-skeuomorphic .dr-debug-cockpit-footer {
  background: #0c0e12;
  border-top: 1px solid #1e222a;
  color: #64748b;
}

.dr-debug-modal.theme-monotone-skeuomorphic .dr-debug-settings-overlay,
.dr-debug-modal.theme-monotone-skeuomorphic .dr-debug-tab-info-card {
  background: #101217;
  border: 1px solid #282d38;
  box-shadow: 0 24px 60px rgba(0, 0, 0, 0.9), inset 0 1px 0 rgba(255, 255, 255, 0.08);
}

/* Floating Pill HUD: Theme 3 Monotone Skeuomorphic */
.dr-debug-pill.theme-monotone-skeuomorphic {
  background: #0d0f13;
  border: 1px solid #282d38;
  box-shadow: 0 12px 30px rgba(0, 0, 0, 0.9), inset 0 1px 0 rgba(255, 255, 255, 0.1);
  font-family: 'Space Grotesk', -apple-system, BlinkMacSystemFont, sans-serif;
}

.dr-debug-pill.theme-monotone-skeuomorphic .dr-debug-pill-title {
  font-family: 'Space Grotesk', -apple-system, BlinkMacSystemFont, sans-serif;
  font-weight: 700;
  color: #f1f5f9;
  text-shadow: none;
}

.dr-debug-pill.theme-monotone-skeuomorphic .dr-debug-chip {
  font-family: 'IBM Plex Mono', 'JetBrains Mono', monospace;
  background: #181b22;
  border: 1px solid #323846;
  color: #cbd5e1;
}


/* \u2500\u2500 Minimalist Action & Tool Buttons \u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500 */
.dr-debug-btn-action-icon {
  background: rgba(255, 255, 255, 0.06);
  border: 1px solid rgba(255, 255, 255, 0.1);
  color: #94a3b8;
  cursor: pointer;
  font-size: 11.5px;
  height: 22px;
  padding: 0 6px;
  border-radius: 5px;
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 4px;
  font-family: inherit;
  transition: all 0.2s ease;
  user-select: none;
}

.dr-debug-btn-action-icon:hover {
  color: #fff;
  background: rgba(56, 189, 248, 0.18);
  border-color: rgba(56, 189, 248, 0.45);
}

.dr-debug-btn-action-icon.active {
  color: #00f0ff;
  background: rgba(0, 240, 255, 0.22);
  border-color: rgba(0, 240, 255, 0.6);
  box-shadow: 0 0 12px rgba(0, 240, 255, 0.35);
}

.dr-debug-mock-chip {
  background: rgba(168, 85, 247, 0.15);
  border: 1px solid rgba(168, 85, 247, 0.35);
  color: #c084fc;
  font-size: 9.5px;
  padding: 1px 5px;
  border-radius: 4px;
  cursor: pointer;
  font-family: 'JetBrains Mono', monospace;
  font-weight: 600;
  transition: all 0.18s ease;
}

.dr-debug-mock-chip:hover {
  background: rgba(168, 85, 247, 0.35);
  color: #ffffff;
  box-shadow: 0 0 8px rgba(168, 85, 247, 0.4);
}

/* \u2500\u2500 In-Page Stethoscope & Error Boundary Overlays \u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500 */
body.dr-debug-stethoscope-active,
body.dr-debug-stethoscope-active * {
  cursor: crosshair !important;
}

.dr-debug-stethoscope-overlay {
  position: absolute;
  pointer-events: none;
  border: 1.5px dashed #00f0ff;
  background: rgba(0, 240, 255, 0.08);
  box-shadow: 0 0 16px rgba(0, 240, 255, 0.3);
  border-radius: 4px;
  z-index: 2147483640;
  transition: all 0.05s ease;
}

.dr-debug-stethoscope-badge {
  position: absolute;
  pointer-events: none;
  background: rgba(8, 12, 22, 0.94);
  border: 1px solid rgba(56, 189, 248, 0.4);
  box-shadow: 0 8px 24px rgba(0, 0, 0, 0.85);
  backdrop-filter: blur(14px);
  -webkit-backdrop-filter: blur(14px);
  border-radius: 5px;
  padding: 3px 8px;
  font-family: 'JetBrains Mono', monospace;
  font-size: 11px;
  display: flex;
  align-items: center;
  gap: 6px;
  z-index: 2147483641;
  color: #fff;
  white-space: nowrap;
}

.dr-debug-stethoscope-badge .badge-tag { color: #00f0ff; font-weight: 700; }
.dr-debug-stethoscope-badge .badge-comp { color: #c084fc; font-weight: 600; }
.dr-debug-stethoscope-badge .badge-dims { color: #94a3b8; font-size: 10px; }

.dr-debug-error-boundary-outline {
  outline: 2px dashed #f43f5e !important;
  outline-offset: 2px !important;
  box-shadow: 0 0 16px rgba(244, 63, 94, 0.4) !important;
  position: relative;
}

/* ==========================================================================
   ARCADE 8-BIT RETRO QUEST THEME (Stepped Pixel Art & Peeking Characters)
   ========================================================================== */

/* \u2500\u2500 8-Bit Floating Pill HUD ("Arcade 1P Insert Coin") \u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500 */
.dr-debug-pill.theme-arcade-8bit {
  background: #0d0a22;
  border: none;
  border-radius: 0;
  /* Stepped 3px pixel borders */
  box-shadow:
    0 -3px 0 #000000,
    0 3px 0 #000000,
    -3px 0 0 #000000,
    3px 0 0 #000000,
    -3px -3px 0 #ffe600,
    3px -3px 0 #ffe600,
    -3px 3px 0 #ff0055,
    3px 3px 0 #ff0055,
    0 8px 16px rgba(0, 0, 0, 0.75);
  padding: 6px 14px 6px 10px;
  font-family: 'Silkscreen', 'Press Start 2P', monospace;
  color: #ffe600;
  image-rendering: pixelated;
  image-rendering: crisp-edges;
  transition: transform 0.1s steps(2);
}

.dr-debug-pill.theme-arcade-8bit:hover {
  background: #19143d;
  box-shadow:
    0 -3px 0 #000000,
    0 3px 0 #000000,
    -3px 0 0 #000000,
    3px 0 0 #000000,
    -3px -3px 0 #00f0ff,
    3px -3px 0 #00f0ff,
    -3px 3px 0 #ffe600,
    3px 3px 0 #ffe600,
    0 10px 24px rgba(0, 240, 255, 0.4);
  transform: translateY(-2px);
}

.dr-debug-pill.theme-arcade-8bit .dr-debug-equalizer {
  background: #000000;
  border-radius: 0;
  padding: 2px 3px;
  gap: 2px;
  box-shadow:
    0 -1px 0 #ffe600,
    0 1px 0 #ffe600,
    -1px 0 0 #ffe600,
    1px 0 0 #ffe600;
}

.dr-debug-pill.theme-arcade-8bit .dr-debug-equalizer .dr-debug-eq-bar {
  background: #00ff66;
  border-radius: 0;
  box-shadow: 0 0 4px #00ff66;
}

.dr-debug-pill.theme-arcade-8bit .dr-debug-pill-badge span {
  font-family: 'Silkscreen', monospace;
  font-size: 11px;
  font-weight: 700;
  letter-spacing: 0.05em;
  color: #ffe600;
  text-shadow: 2px 2px 0 #000000;
}

.dr-debug-pill.theme-arcade-8bit .dr-debug-chip {
  border-radius: 0;
  font-family: 'Silkscreen', monospace;
  font-size: 9px;
  font-weight: 700;
  padding: 2px 6px;
  border: none;
  box-shadow:
    0 -1px 0 #000,
    0 1px 0 #000,
    -1px 0 0 #000,
    1px 0 0 #000;
}

.dr-debug-pill.theme-arcade-8bit .dr-debug-chip.ok {
  background: #00ff66;
  color: #000000;
  box-shadow: 0 0 6px rgba(0, 255, 102, 0.6);
}

.dr-debug-pill.theme-arcade-8bit .dr-debug-chip.err,
.dr-debug-pill.theme-arcade-8bit .dr-debug-chip.run {
  background: #ff0055;
  color: #ffffff;
  box-shadow: 0 0 8px rgba(255, 0, 85, 0.7);
  animation: dr-debug-pixel-alert-blink 0.6s infinite steps(2);
}

@keyframes dr-debug-pixel-alert-blink {
  0% { opacity: 1; }
  50% { opacity: 0.5; }
  100% { opacity: 1; }
}

/* \u2500\u2500 8-Bit Arcade Cabinet Cockpit Modal \u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500 */
.dr-debug-modal.theme-arcade-8bit {
  font-family: 'Silkscreen', monospace;
  background: #0b091f;
  border-radius: 0;
  border: none;
  /* Stepped 4px pixel border frame */
  box-shadow:
    0 -4px 0 #000000,
    0 4px 0 #000000,
    -4px 0 0 #000000,
    4px 0 0 #000000,
    -4px -4px 0 #ffe600,
    4px -4px 0 #ffe600,
    -4px 4px 0 #ff0055,
    4px 4px 0 #ff0055,
    0 16px 40px rgba(0, 0, 0, 0.95);
  color: #f1f5f9;
  image-rendering: pixelated;
}

/* Arcade Cabinet Marquee Header */
.dr-debug-modal.theme-arcade-8bit .dr-debug-header {
  background: linear-gradient(90deg, #180a33 0%, #290e4f 35%, #180a33 100%);
  border-bottom: 3px solid #ff0055;
  border-radius: 0;
  padding: 8px 12px;
}

.dr-debug-modal.theme-arcade-8bit .dr-debug-brand-bold {
  font-family: 'Silkscreen', monospace;
  font-size: 13px;
  font-weight: 700;
  color: #ffe600;
  text-shadow: 2px 2px 0 #ff0055, 4px 4px 0 #000000;
  letter-spacing: 0.08em;
}

.dr-debug-modal.theme-arcade-8bit .dr-debug-brand-sub {
  font-family: 'Silkscreen', monospace;
  font-size: 10px;
  color: #00f0ff;
  text-shadow: 1px 1px 0 #000;
}

.dr-debug-modal.theme-arcade-8bit .dr-debug-metric-badge {
  background: #000000;
  border-radius: 0;
  border: 1px solid #ffe600;
  font-family: 'Silkscreen', monospace;
  font-size: 9.5px;
  color: #00ff66;
  padding: 2px 6px;
  box-shadow: 2px 2px 0 #000000;
}

/* 8-Bit Arcade Tab Push Buttons */
.dr-debug-modal.theme-arcade-8bit .dr-debug-tabs {
  background: #070514;
  border-bottom: 2px solid #23194a;
  gap: 4px;
  padding: 4px 8px;
}

.dr-debug-modal.theme-arcade-8bit .dr-debug-tab {
  border-radius: 0;
  font-family: 'Silkscreen', monospace;
  font-size: 10.5px;
  padding: 5px 10px;
  color: #94a3b8;
  background: #110e2e;
  border: 1px solid #281d59;
  box-shadow: 2px 2px 0 #000000;
  transition: all 0.05s steps(2);
}

.dr-debug-modal.theme-arcade-8bit .dr-debug-tab:hover {
  background: #23194a;
  color: #ffe600;
  border-color: #ffe600;
}

.dr-debug-modal.theme-arcade-8bit .dr-debug-tab.active {
  background: #ff0055;
  color: #ffffff;
  border-color: #ffe600;
  box-shadow: 3px 3px 0 #000000;
  transform: translateY(-1px);
}

/* 8-Bit Action Button */
.dr-debug-modal.theme-arcade-8bit .dr-debug-btn,
.dr-debug-modal.theme-arcade-8bit .dr-debug-btn-action {
  border-radius: 0;
  font-family: 'Silkscreen', monospace;
  font-size: 11px;
  background: #ffe600;
  color: #000000;
  border: none;
  box-shadow:
    0 -2px 0 #000,
    0 2px 0 #000,
    -2px 0 0 #000,
    2px 0 0 #000,
    3px 3px 0 #9f1239;
  font-weight: 700;
  transition: all 0.05s steps(2);
}

.dr-debug-modal.theme-arcade-8bit .dr-debug-btn:hover,
.dr-debug-modal.theme-arcade-8bit .dr-debug-btn-action:hover {
  background: #00ff66;
  color: #000000;
  transform: translateY(-1px);
  box-shadow:
    0 -2px 0 #000,
    0 2px 0 #000,
    -2px 0 0 #000,
    2px 0 0 #000,
    4px 4px 0 #000;
}

.dr-debug-modal.theme-arcade-8bit .dr-debug-btn:active,
.dr-debug-modal.theme-arcade-8bit .dr-debug-btn-action:active {
  transform: translateY(2px);
  box-shadow: 1px 1px 0 #000;
}

/* 8-Bit Card & Log Terminals */
.dr-debug-modal.theme-arcade-8bit .dr-debug-step-card,
.dr-debug-modal.theme-arcade-8bit .dr-debug-card,
.dr-debug-modal.theme-arcade-8bit .dr-debug-presc-tier,
.dr-debug-modal.theme-arcade-8bit .dr-debug-docker-terminal,
.dr-debug-modal.theme-arcade-8bit .dr-debug-code-box {
  border-radius: 0;
  background: #070514;
  border: 1px solid #30246b;
  box-shadow: 3px 3px 0 #000000;
}

.dr-debug-modal.theme-arcade-8bit code,
.dr-debug-modal.theme-arcade-8bit pre {
  font-family: 'Silkscreen', 'JetBrains Mono', monospace;
  color: #00ff66;
}

/* \u2500\u2500 8-Bit Peeking Characters Easter Egg (Inside Dr. Debug Box Corners) \u2500\u2500 */
.dr-debug-pixel-peeker {
  position: absolute;
  z-index: 2147483640;
  pointer-events: none;
  display: flex;
  flex-direction: column;
  align-items: center;
  cursor: pointer;
  filter: drop-shadow(0 4px 10px rgba(0, 0, 0, 0.9));
  user-select: none;
  opacity: 0;
  transition: transform 0.35s cubic-bezier(0.18, 0.89, 0.32, 1.28), opacity 0.2s ease;
}

/* Corner 1: Bottom-Right */
.dr-debug-pixel-peeker.corner-bottom-right {
  bottom: 28px;
  right: 18px;
  transform: translateY(75px);
}
.dr-debug-pixel-peeker.corner-bottom-right.peek-active {
  transform: translateY(0);
  opacity: 1;
  pointer-events: auto;
}
.dr-debug-pixel-peeker.corner-bottom-right.peek-retreat {
  transform: translateY(75px);
  opacity: 0;
  pointer-events: none;
  transition: transform 0.28s cubic-bezier(0.6, -0.28, 0.74, 0.05), opacity 0.2s ease;
}

/* Corner 2: Bottom-Left */
.dr-debug-pixel-peeker.corner-bottom-left {
  bottom: 28px;
  left: 18px;
  transform: translateY(75px);
}
.dr-debug-pixel-peeker.corner-bottom-left.peek-active {
  transform: translateY(0);
  opacity: 1;
  pointer-events: auto;
}
.dr-debug-pixel-peeker.corner-bottom-left.peek-retreat {
  transform: translateY(75px);
  opacity: 0;
  pointer-events: none;
  transition: transform 0.28s cubic-bezier(0.6, -0.28, 0.74, 0.05), opacity 0.2s ease;
}

/* Corner 3: Top-Right */
.dr-debug-pixel-peeker.corner-top-right {
  top: 10px;
  right: 68px;
  transform: translateY(-75px);
}
.dr-debug-pixel-peeker.corner-top-right .dr-debug-peeker-speech {
  order: 2;
  margin-bottom: 0;
  margin-top: 4px;
}
.dr-debug-pixel-peeker.corner-top-right .dr-debug-peeker-speech::after {
  bottom: auto;
  top: -5px;
  border-width: 0 5px 5px;
  border-color: transparent transparent #000 transparent;
}
.dr-debug-pixel-peeker.corner-top-right.peek-active {
  transform: translateY(0);
  opacity: 1;
  pointer-events: auto;
}
.dr-debug-pixel-peeker.corner-top-right.peek-retreat {
  transform: translateY(-75px);
  opacity: 0;
  pointer-events: none;
  transition: transform 0.28s cubic-bezier(0.6, -0.28, 0.74, 0.05), opacity 0.2s ease;
}

/* Corner 4: Top-Left */
.dr-debug-pixel-peeker.corner-top-left {
  top: 10px;
  left: 18px;
  transform: translateY(-75px);
}
.dr-debug-pixel-peeker.corner-top-left .dr-debug-peeker-speech {
  order: 2;
  margin-bottom: 0;
  margin-top: 4px;
}
.dr-debug-pixel-peeker.corner-top-left .dr-debug-peeker-speech::after {
  bottom: auto;
  top: -5px;
  border-width: 0 5px 5px;
  border-color: transparent transparent #000 transparent;
}
.dr-debug-pixel-peeker.corner-top-left.peek-active {
  transform: translateY(0);
  opacity: 1;
  pointer-events: auto;
}
.dr-debug-pixel-peeker.corner-top-left.peek-retreat {
  transform: translateY(-75px);
  opacity: 0;
  pointer-events: none;
  transition: transform 0.28s cubic-bezier(0.6, -0.28, 0.74, 0.05), opacity 0.2s ease;
}

.dr-debug-peeker-speech {
  background: #ffffff;
  border: 2px solid #000000;
  box-shadow: 2px 2px 0 #000000;
  color: #000000;
  font-family: 'Silkscreen', monospace;
  font-size: 9.5px;
  font-weight: 700;
  padding: 3px 7px;
  margin-bottom: 4px;
  white-space: nowrap;
  position: relative;
  letter-spacing: 0.04em;
  animation: dr-debug-pixel-speech-bob 0.8s infinite alternate ease-in-out;
}

.dr-debug-peeker-speech::after {
  content: '';
  position: absolute;
  bottom: -5px;
  left: 50%;
  transform: translateX(-50%);
  border-width: 5px 5px 0;
  border-style: solid;
  border-color: #000 transparent;
  display: block;
  width: 0;
}

.dr-debug-peeker-art svg,
.dr-debug-peeker-art img {
  image-rendering: pixelated;
  image-rendering: crisp-edges;
  display: block;
  animation: dr-debug-pixel-idle-bob 0.6s infinite alternate ease-in-out;
}

@keyframes dr-debug-pixel-idle-bob {
  0% { transform: translateY(0); }
  100% { transform: translateY(-3px); }
}

@keyframes dr-debug-pixel-speech-bob {
  0% { transform: translateY(0); }
  100% { transform: translateY(-2px); }
}
`;

  // packages/ui/src/DrDebugUI.ts
  var DrDebugUI = class {
    host;
    shadowRoot;
    pill;
    cockpit;
    audioChimes;
    incidentExporter;
    stethoscope;
    pixelEasterEgg;
    getController;
    engine = new LocalDiagnosticEngine();
    container;
    observer;
    rootObserver;
    observedTarget;
    observedBody;
    navigationListeners = [];
    watchdogTimer;
    originalPushState;
    originalReplaceState;
    isDestroyed = false;
    constructor(options = {}) {
      this.getController = options.getController;
      this.audioChimes = new AudioChimes();
      this.incidentExporter = new IncidentExporter();
      this.stethoscope = new StethoscopeInspector({
        onElementInspected: (info) => {
          this.cockpit.openCustomQuery(`Inspect component: <${info.tagName}${info.id ? "#" + info.id : ""}>`);
          this.openCockpit();
        }
      });
      let host = document.getElementById("dr-debug-root");
      if (!host) {
        host = document.createElement("div");
        host.id = "dr-debug-root";
      }
      this.host = host;
      this.applyHostStyles();
      this.attachHostToDOM(options.container);
      this.shadowRoot = host.shadowRoot || host.attachShadow({ mode: "open" });
      while (this.shadowRoot.firstChild) {
        this.shadowRoot.removeChild(this.shadowRoot.firstChild);
      }
      let stylesInjected = false;
      if (typeof CSSStyleSheet !== "undefined" && "adoptedStyleSheets" in Document.prototype) {
        try {
          const sheet = new CSSStyleSheet();
          sheet.replaceSync(shadowStyles);
          this.shadowRoot.adoptedStyleSheets = [sheet];
          stylesInjected = true;
        } catch {
        }
      }
      if (!stylesInjected) {
        const styleEl = document.createElement("style");
        styleEl.textContent = shadowStyles;
        this.shadowRoot.appendChild(styleEl);
      }
      this.cockpit = new CockpitPanel({
        onClose: () => this.cockpit.hide(),
        onInvestigate: async (query) => {
          if (options.onInvestigate) {
            try {
              await options.onInvestigate(query);
            } finally {
              this.cockpit.setBusy(false);
            }
          } else {
            await this.runLocalInvestigation();
          }
        },
        getController: options.getController,
        getSessionPrompt: options.getSessionPrompt || (() => this.buildSessionPrompt()),
        onSaveSettings: options.onSaveSettings,
        onTestConnection: options.onTestConnection,
        onThemeChange: (theme) => {
          var _a, _b;
          (_a = this.pill) == null ? void 0 : _a.setTheme(theme);
          (_b = this.pixelEasterEgg) == null ? void 0 : _b.setTheme(theme);
        },
        audioChimes: this.audioChimes,
        stethoscopeInspector: this.stethoscope,
        incidentExporter: this.incidentExporter,
        onRecenterPill: () => {
          var _a;
          return (_a = this.pill) == null ? void 0 : _a.recenter();
        },
        onPeekEasterEgg: (char) => {
          var _a;
          if (this.cockpit.getTheme() === "arcade-8bit") {
            (_a = this.pixelEasterEgg) == null ? void 0 : _a.peek(char, true);
          }
        }
      });
      this.pill = new FloatingPill(() => {
        this.cockpit.toggle();
      }, this.audioChimes, () => {
        var _a;
        if (this.cockpit.getTheme() === "arcade-8bit") {
          if (this.cockpit.getElement().classList.contains("hidden")) {
            this.cockpit.show();
          }
          (_a = this.pixelEasterEgg) == null ? void 0 : _a.peek(void 0, true);
        }
      });
      this.pill.setTheme(this.cockpit.getTheme());
      this.pixelEasterEgg = new PixelEasterEgg({
        container: this.cockpit.getElement(),
        theme: this.cockpit.getTheme(),
        onSound: (sound) => {
          if (this.cockpit.getTheme() === "arcade-8bit") {
            if (sound === "coin") this.audioChimes.playCoinSound();
            else if (sound === "jump") this.audioChimes.playJumpSound();
            else if (sound === "hit") this.audioChimes.playHitSound();
            else if (sound === "fanfare") this.audioChimes.playFanfareSound();
          }
        }
      });
      if (typeof window !== "undefined") {
        ;
        window.__DR_DEBUG_PEEK__ = (char) => {
          var _a;
          if (this.getTheme() === "arcade-8bit") {
            (_a = this.pixelEasterEgg) == null ? void 0 : _a.peek(char, true);
          }
        };
        const onKeyDown = (e) => {
          var _a;
          if (e.altKey && (e.key === "p" || e.key === "P")) {
            if (this.getTheme() === "arcade-8bit") {
              e.preventDefault();
              (_a = this.pixelEasterEgg) == null ? void 0 : _a.peek(void 0, true);
            }
          }
        };
        window.addEventListener("keydown", onKeyDown);
        this.navigationListeners.push({ target: window, type: "keydown", handler: onKeyDown });
      }
      this.shadowRoot.appendChild(this.pill.getElement());
      this.shadowRoot.appendChild(this.cockpit.getElement());
    }
    getShadowRoot() {
      return this.shadowRoot;
    }
    getHost() {
      return this.host;
    }
    updatePillStatus(errorCount, failedNetCount = 0, slowNetCount = 0, isRunning = false) {
      this.pill.updateStatus(errorCount, failedNetCount, slowNetCount, isRunning);
    }
    addTimelineStep(step) {
      this.cockpit.addStep(step);
    }
    showPrescription(prescription) {
      this.cockpit.showPrescription(prescription);
      this.cockpit.setBusy(false);
    }
    updateTriage(telemetry) {
      this.cockpit.updateTriage(telemetry);
    }
    updateErrors() {
      this.cockpit.updateErrors();
    }
    clearTimeline() {
      this.cockpit.clearTimeline();
    }
    showThinking(message) {
      this.cockpit.showThinking(message);
    }
    updateCausalGraph(graph) {
      this.cockpit.updateCausalGraph(graph);
    }
    updateDocker() {
      this.cockpit.updateDocker();
    }
    switchTab(tab) {
      this.cockpit.switchTab(tab);
    }
    showTabInfo(tab) {
      this.cockpit.showTabInfo(tab);
    }
    hideTabInfo() {
      this.cockpit.hideTabInfo();
    }
    toggleTabInfo(tab) {
      this.cockpit.toggleTabInfo(tab);
    }
    isTabInfoVisible() {
      return this.cockpit.isTabInfoVisible();
    }
    getActiveTabInfo() {
      return this.cockpit.getActiveTabInfo();
    }
    setTheme(theme) {
      var _a;
      this.cockpit.setTheme(theme);
      this.pill.setTheme(theme);
      (_a = this.pixelEasterEgg) == null ? void 0 : _a.setTheme(theme);
      if (theme === "arcade-8bit") {
        setTimeout(() => {
          var _a2;
          return (_a2 = this.pixelEasterEgg) == null ? void 0 : _a2.peek();
        }, 250);
      }
    }
    getPixelEasterEgg() {
      return this.pixelEasterEgg;
    }
    getTheme() {
      return this.cockpit.getTheme();
    }
    toggleCockpit() {
      this.cockpit.toggle();
    }
    openCockpit() {
      this.cockpit.show();
    }
    closeCockpit() {
      this.cockpit.hide();
    }
    updateSettings(settings) {
      if (settings == null ? void 0 : settings.theme) {
        this.setTheme(settings.theme);
      }
      this.cockpit.updateSettings(settings);
      if (settings == null ? void 0 : settings.errorChime) {
        this.audioChimes.setErrorChimeProfile(settings.errorChime);
      }
    }
    toggleStethoscope() {
      return this.stethoscope.toggle();
    }
    exportIncidentBundle() {
      this.cockpit.exportIncidentBundle();
    }
    async copyGitHubIssue() {
      return this.cockpit.copyGitHubIssue();
    }
    toggleSound() {
      return this.audioChimes.toggleSound();
    }
    getAudioChimes() {
      return this.audioChimes;
    }
    getStethoscopeInspector() {
      return this.stethoscope;
    }
    getIncidentExporter() {
      return this.incidentExporter;
    }
    getPill() {
      return this.pill;
    }
    getCockpit() {
      return this.cockpit;
    }
    /**
     * Smoothly recenters the floating pill to the default bottom-right position,
     * uncollapses it, and clears saved coordinate overrides.
     */
    recenterPill() {
      this.pill.recenter();
    }
    /**
     * Resets the Cockpit panel dimensions to defaults and clears saved dimensions.
     */
    resetCockpitSize() {
      this.cockpit.resetSize();
    }
    buildSessionPrompt() {
      var _a;
      const controller = (_a = this.getController) == null ? void 0 : _a.call(this);
      if (!controller) {
        return "No debug controller is attached to this UI, so there is no telemetry to export.";
      }
      return generatePonytailDebugPrompt(controller.getSnapshot());
    }
    /**
     * Fallback path when no LLM-backed investigator is wired in: runs the local
     * deterministic engine over live telemetry and renders its real findings.
     * Nothing here is scripted — with empty buffers it reports an empty session.
     */
    async runLocalInvestigation() {
      var _a, _b, _c, _d, _e;
      const controller = (_a = this.getController) == null ? void 0 : _a.call(this);
      this.cockpit.clearTimeline();
      this.cockpit.switchTab("timeline");
      if (!controller) {
        this.cockpit.addStep({
          stepNumber: 1,
          hypothesis: "No DebugController is attached to this UI instance, so there is no telemetry to read. Attach one via the getController option.",
          toolName: "triage",
          toolOutput: "No telemetry source available."
        });
        this.cockpit.setBusy(false);
        return;
      }
      this.updatePillStatus(0, 0, 0, true);
      this.cockpit.showThinking("Reading the console, network, backend, memory and performance buffers\u2026");
      const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
      await wait(420);
      const state = controller.getSnapshot();
      const analysis = this.engine.analyze(state);
      this.cockpit.addStep({
        stepNumber: 1,
        hypothesis: `Triaging the raw buffers before forming a theory: ${state.console.errorCount} console error(s), ${state.network.failedCount} failed and ${state.network.slowCount} slow request(s), ${((_b = state.docker) == null ? void 0 : _b.errorCount) ?? 0} backend error(s).`,
        toolName: "triage_telemetry",
        toolOutput: [
          `Page:      ${state.pageContext.url || "unknown"}`,
          `Uptime:    ${state.pageContext.uptimeSeconds.toFixed(1)}s`,
          `Console:   ${state.console.errorCount} error(s), ${state.console.warnCount} warning(s) of ${state.console.total} entries`,
          `Network:   ${state.network.failedCount} failed, ${state.network.slowCount} slow of ${state.network.total} requests`,
          `Backend:   ${((_c = state.docker) == null ? void 0 : _c.errorCount) ?? 0} container error(s)`,
          ((_d = state.memory) == null ? void 0 : _d.heapUsagePercent) !== void 0 ? `Heap:      ${Math.round((state.memory.usedJSHeapSize || 0) / 1048576)}MB (${Math.round(state.memory.heapUsagePercent)}% of limit)` : "Heap:      not exposed by this browser",
          `Findings:  ${analysis.findings.length} derived`
        ].join("\n")
      });
      if (!analysis.hasEvidence) {
        await wait(360);
        this.cockpit.showThinking("");
        this.showPrescription({
          diagnosis: analysis.diagnosis,
          rootCause: analysis.rootCause,
          fix: "",
          confidence: 0,
          filesToModify: []
        });
        this.updatePillStatus(0, 0, 0, false);
        return;
      }
      const shown = analysis.findings.slice(0, 5);
      for (let i = 0; i < shown.length; i++) {
        const finding = shown[i];
        this.cockpit.showThinking(
          `Examining the ${finding.layer} layer \u2014 ${finding.title} (${finding.severity}, ${Math.round(finding.confidence * 100)}% confidence).`
        );
        await wait(560);
        this.cockpit.addStep({
          stepNumber: i + 2,
          hypothesis: `${finding.title}. ${finding.detail}`,
          toolName: `inspect_${finding.layer}`,
          toolOutput: [
            ...finding.evidence.map((line) => `\u2022 ${line}`),
            finding.files.length > 0 ? `
Source: ${finding.files.join(", ")}` : "",
            `
Direction: ${finding.remediation}`
          ].filter(Boolean).join("\n")
        });
      }
      if (analysis.causalChain.length > 0) {
        this.cockpit.showThinking(
          `Correlating ${((_e = state.causalGraph) == null ? void 0 : _e.nodes.length) ?? 0} error nodes across layers to separate causes from symptoms\u2026`
        );
        await wait(560);
        this.cockpit.addStep({
          stepNumber: shown.length + 2,
          hypothesis: `The correlation engine linked these faults by timestamp. If the chain holds, only the root needs fixing \u2014 the rest are downstream effects.`,
          toolName: "graphify_errors",
          toolOutput: analysis.causalChain.join("\n")
        });
      }
      this.cockpit.showThinking("Composing the remediation plan from the gathered evidence\u2026");
      await wait(420);
      this.cockpit.showThinking("");
      this.showPrescription({
        diagnosis: analysis.diagnosis,
        rootCause: analysis.rootCause,
        fix: analysis.suggestedFix,
        confidence: analysis.confidence,
        filesToModify: analysis.filesToModify
      });
      this.updatePillStatus(
        state.console.errorCount,
        state.network.failedCount,
        state.network.slowCount,
        false
      );
    }
    applyHostStyles() {
      if (!this.host) return;
      this.host.style.setProperty("position", "fixed", "important");
      this.host.style.setProperty("inset", "auto", "important");
      this.host.style.setProperty("height", "0", "important");
      this.host.style.setProperty("width", "0", "important");
      this.host.style.setProperty("z-index", "2147483647", "important");
      this.host.style.setProperty("pointer-events", "none", "important");
      this.host.style.setProperty("display", "block", "important");
      this.host.style.setProperty("visibility", "visible", "important");
      this.host.style.setProperty("opacity", "1", "important");
      this.host.style.setProperty("border", "none", "important");
      this.host.style.setProperty("margin", "0", "important");
      this.host.style.setProperty("padding", "0", "important");
      this.host.style.setProperty("transform", "none", "important");
      this.host.style.setProperty("filter", "none", "important");
      this.host.style.setProperty("clip", "auto", "important");
    }
    attachHostToDOM(customContainer) {
      if (typeof document === "undefined") return;
      this.container = customContainer;
      this.ensureHostAttached();
      this.setupMountListeners();
      this.setupObserver();
    }
    ensureHostAttached() {
      if (typeof document === "undefined" || this.isDestroyed) return;
      let target = null;
      if (this.container && document.contains(this.container)) {
        target = this.container;
      } else if (document.body) {
        target = document.body;
      } else if (document.documentElement) {
        target = document.documentElement;
      }
      if (!target) return;
      this.applyHostStyles();
      if (!document.contains(this.host)) {
        try {
          target.appendChild(this.host);
        } catch {
        }
      } else if (document.body && this.host.parentElement === document.documentElement && (!this.container || !document.contains(this.container))) {
        try {
          document.body.appendChild(this.host);
        } catch {
        }
      }
      if (document.body !== this.observedBody) {
        this.setupObserver();
      }
    }
    setupMountListeners() {
      if (typeof document === "undefined") return;
      const onReady = () => {
        this.ensureHostAttached();
        this.setupObserver();
      };
      if (document.readyState === "loading") {
        document.addEventListener("DOMContentLoaded", onReady, { once: true });
        document.addEventListener("readystatechange", () => {
          if (document.readyState === "interactive" || document.readyState === "complete") {
            onReady();
          }
        });
        if (typeof window !== "undefined") {
          window.addEventListener("load", onReady, { once: true });
        }
      }
      if (typeof window !== "undefined") {
        const scheduleAttach = () => {
          this.ensureHostAttached();
          if (typeof requestAnimationFrame !== "undefined") {
            requestAnimationFrame(() => this.ensureHostAttached());
          }
          setTimeout(() => this.ensureHostAttached(), 50);
        };
        const addNavListener = (target, type) => {
          const handler = () => scheduleAttach();
          try {
            target.addEventListener(type, handler, { passive: true });
            this.navigationListeners.push({ target, type, handler });
          } catch {
          }
        };
        addNavListener(window, "popstate");
        addNavListener(window, "hashchange");
        addNavListener(window, "pageshow");
        const spaEvents = [
          "turbo:load",
          "turbo:render",
          "turbo:frame-load",
          "astro:page-load",
          "next:route-change-complete",
          "page:load"
        ];
        spaEvents.forEach((evt) => {
          if (typeof document !== "undefined") addNavListener(document, evt);
          addNavListener(window, evt);
        });
        this.patchHistoryMethods(scheduleAttach);
        this.watchdogTimer = setInterval(() => {
          if (this.isDestroyed) return;
          if (!document.contains(this.host) || document.body && this.host.parentElement === document.documentElement && (!this.container || !document.contains(this.container))) {
            this.ensureHostAttached();
          }
        }, 800);
      }
    }
    patchHistoryMethods(onNavigate) {
      if (typeof window === "undefined" || typeof history === "undefined") return;
      try {
        const origPush = history.pushState;
        const origReplace = history.replaceState;
        this.originalPushState = origPush;
        this.originalReplaceState = origReplace;
        const self = this;
        history.pushState = function(data, unused, url) {
          const res = origPush.call(this, data, unused, url);
          try {
            onNavigate();
          } catch {
          }
          return res;
        };
        history.replaceState = function(data, unused, url) {
          const res = origReplace.call(this, data, unused, url);
          try {
            onNavigate();
          } catch {
          }
          return res;
        };
      } catch {
      }
    }
    setupObserver() {
      if (typeof MutationObserver === "undefined" || typeof document === "undefined") return;
      const target = this.container && document.contains(this.container) ? this.container : document.body || document.documentElement;
      if (!target) return;
      this.observedBody = document.body || null;
      if (this.observer) {
        this.observer.disconnect();
        this.observer = void 0;
      }
      if (this.rootObserver) {
        this.rootObserver.disconnect();
        this.rootObserver = void 0;
      }
      const onMutation = () => {
        if (this.isDestroyed) return;
        if (!document.contains(this.host) || document.body && this.host.parentElement === document.documentElement && (!this.container || !document.contains(this.container))) {
          this.ensureHostAttached();
        }
      };
      try {
        this.observer = new MutationObserver(onMutation);
        this.observer.observe(target, { childList: true, subtree: true });
        this.observedTarget = target;
        if (document.documentElement && target !== document.documentElement) {
          this.rootObserver = new MutationObserver(() => {
            if (document.body !== this.observedBody) {
              this.ensureHostAttached();
              this.setupObserver();
            } else {
              onMutation();
            }
          });
          this.rootObserver.observe(document.documentElement, { childList: true });
        }
      } catch {
      }
    }
    destroy() {
      var _a;
      this.isDestroyed = true;
      (_a = this.pixelEasterEgg) == null ? void 0 : _a.destroy();
      this.stethoscope.destroy();
      this.audioChimes.destroy();
      if (this.watchdogTimer) {
        clearInterval(this.watchdogTimer);
        this.watchdogTimer = void 0;
      }
      if (this.observer) {
        this.observer.disconnect();
        this.observer = void 0;
      }
      if (this.rootObserver) {
        this.rootObserver.disconnect();
        this.rootObserver = void 0;
      }
      this.observedTarget = void 0;
      this.observedBody = void 0;
      for (const { target, type, handler } of this.navigationListeners) {
        try {
          target.removeEventListener(type, handler);
        } catch {
        }
      }
      this.navigationListeners = [];
      if (typeof history !== "undefined") {
        if (this.originalPushState) {
          try {
            history.pushState = this.originalPushState;
          } catch {
          }
        }
        if (this.originalReplaceState) {
          try {
            history.replaceState = this.originalReplaceState;
          } catch {
          }
        }
      }
      if (this.host && this.host.parentNode) {
        this.host.parentNode.removeChild(this.host);
      }
    }
  };

  // packages/dr-debug/src/DrDebug.ts
  var _DrDebug = class _DrDebug {
    controller;
    core;
    llmClient;
    ui;
    options;
    isAutoInvestigating = false;
    mcpSocket;
    mcpTabId;
    mcpSyncInterval;
    mcpPollActive = false;
    mcpPollAbort;
    syncInterval;
    lastInvestigation = null;
    /**
     * Initializes or retrieves the singleton Dr. Debug instance across layout re-renders and page transitions.
     * Safe to call repeatedly inside React layout useEffects or layout templates.
     */
    static init(options = {}) {
      var _a, _b;
      if (typeof window !== "undefined") {
        const win = window;
        if (win.__DR_DEBUG__ && win.__DR_DEBUG__ instanceof _DrDebug) {
          if (Object.keys(options).length > 0) {
            win.__DR_DEBUG__.updateLLMConfig(options);
          }
          (_a = win.__DR_DEBUG__.getUI()) == null ? void 0 : _a.ensureHostAttached();
          return win.__DR_DEBUG__;
        }
      }
      if (_DrDebug.globalInstance) {
        if (Object.keys(options).length > 0) {
          _DrDebug.globalInstance.updateLLMConfig(options);
        }
        (_b = _DrDebug.globalInstance.getUI()) == null ? void 0 : _b.ensureHostAttached();
        return _DrDebug.globalInstance;
      }
      const instance = new _DrDebug(options);
      _DrDebug.globalInstance = instance;
      if (typeof window !== "undefined") {
        ;
        window.__DR_DEBUG__ = instance;
      }
      return instance;
    }
    static getInstance() {
      if (typeof window !== "undefined") {
        const win = window;
        if (win.__DR_DEBUG__ && win.__DR_DEBUG__ instanceof _DrDebug) {
          return win.__DR_DEBUG__;
        }
      }
      return _DrDebug.globalInstance;
    }
    constructor(options = {}) {
      var _a, _b;
      this.options = options;
      _DrDebug.globalInstance = this;
      if (typeof window !== "undefined") {
        ;
        window.__DR_DEBUG__ = this;
      }
      this.controller = new DebugController();
      this.controller.init();
      if (options.llmClient) {
        this.llmClient = options.llmClient;
      } else if (options.liteRT || options.model && options.model.toLowerCase().includes("litert")) {
        this.llmClient = new LiteRTClient(options.liteRT || { modelName: options.model });
      } else if (options.apiKey || options.baseURL || options.model) {
        const isGroq = ((_a = options.apiKey) == null ? void 0 : _a.startsWith("gsk_")) || ((_b = options.baseURL) == null ? void 0 : _b.includes("groq.com"));
        this.llmClient = new OpenAIClient({
          apiKey: options.apiKey || "",
          baseURL: options.baseURL,
          model: options.model || (isGroq ? "openai/gpt-oss-120b" : "gpt-4o")
        });
      } else {
        this.llmClient = new HeuristicLLMClient(this.controller);
      }
      this.core = new DrDebugCore(this.controller, this.llmClient);
      const shouldEnableUI = options.enableUI !== false && typeof document !== "undefined";
      if (shouldEnableUI) {
        this.ui = new DrDebugUI({
          onInvestigate: async (goal) => {
            await this.investigate(goal);
          },
          getController: () => this.controller,
          getSessionPrompt: () => this.getSessionDebugPrompt(),
          onSaveSettings: (settings) => {
            var _a2;
            this.updateLLMConfig(settings);
            (_a2 = options.onSaveSettings) == null ? void 0 : _a2.call(options, settings);
          },
          onTestConnection: async (settings) => {
            if (options.onTestConnection) {
              return await options.onTestConnection(settings);
            }
            return await this.testLLMConnection(settings);
          }
        });
        this.syncUIStatus();
        if (typeof window !== "undefined") {
          this.syncInterval = setInterval(() => {
            this.syncUIStatus();
          }, 800);
        }
      }
      if (options.autoInvestigate && typeof window !== "undefined") {
        window.addEventListener("error", () => this.handleAutoTrigger());
        window.addEventListener("unhandledrejection", () => this.handleAutoTrigger());
      }
      if (options.enableMCP !== false && typeof window !== "undefined") {
        this.connectToMCPBridge(options.mcpPort || 9229);
      }
      if (options.enableDocker !== false && typeof window !== "undefined") {
        this.controller.connectDockerBridge(options.mcpPort || 9229);
      }
    }
    updateLLMConfig(config) {
      var _a, _b, _c, _d, _e;
      this.options = { ...this.options, ...config };
      if (config.llmClient) {
        this.llmClient = config.llmClient;
      } else if (this.llmClient && typeof this.llmClient.saveSettings === "function") {
        void this.llmClient.saveSettings(config);
      } else if (config.liteRT || config.model && config.model.toLowerCase().includes("litert")) {
        this.llmClient = new LiteRTClient(config.liteRT || { modelName: config.model });
      } else if (config.apiKey || config.baseURL || config.model || config.provider) {
        const isGroq = ((_a = config.apiKey) == null ? void 0 : _a.startsWith("gsk_")) || ((_b = config.baseURL) == null ? void 0 : _b.includes("groq.com")) || this.options.provider === "groq";
        const isGemini = config.provider === "gemini" || ((_c = config.apiKey) == null ? void 0 : _c.startsWith("AQ.")) || ((_d = config.apiKey) == null ? void 0 : _d.startsWith("AIza")) || ((_e = config.baseURL) == null ? void 0 : _e.includes("generativelanguage.googleapis.com"));
        const defaultBaseURL = isGroq ? "https://api.groq.com/openai/v1" : isGemini ? "https://generativelanguage.googleapis.com/v1beta/openai/" : void 0;
        let model = config.model;
        if (model === "llama-3.3-70b-versatile" || !model && isGroq) {
          model = "openai/gpt-oss-120b";
        } else if (!model && isGemini) {
          model = "gemini-flash-latest";
        }
        this.llmClient = new OpenAIClient({
          apiKey: config.apiKey || "",
          baseURL: config.baseURL || defaultBaseURL,
          model: model || "openai/gpt-oss-120b"
        });
      }
      this.core = new DrDebugCore(this.controller, this.llmClient);
    }
    async testLLMConnection(config) {
      var _a, _b, _c, _d, _e;
      if (this.options.onTestConnection) {
        return await this.options.onTestConnection(config);
      }
      const targetConfig = config ? { ...this.options, ...config } : this.options;
      if (this.llmClient && typeof this.llmClient.testConnection === "function") {
        return await this.llmClient.testConnection(targetConfig);
      }
      let client;
      if (targetConfig.liteRT || targetConfig.model && targetConfig.model.toLowerCase().includes("litert")) {
        client = new LiteRTClient(targetConfig.liteRT || { modelName: targetConfig.model });
      } else {
        const isGroq = ((_a = targetConfig.apiKey) == null ? void 0 : _a.startsWith("gsk_")) || ((_b = targetConfig.baseURL) == null ? void 0 : _b.includes("groq.com")) || targetConfig.provider === "groq";
        const isGemini = targetConfig.provider === "gemini" || ((_c = targetConfig.apiKey) == null ? void 0 : _c.startsWith("AQ.")) || ((_d = targetConfig.apiKey) == null ? void 0 : _d.startsWith("AIza")) || ((_e = targetConfig.baseURL) == null ? void 0 : _e.includes("generativelanguage.googleapis.com"));
        const defaultBaseURL = isGroq ? "https://api.groq.com/openai/v1" : isGemini ? "https://generativelanguage.googleapis.com/v1beta/openai/" : void 0;
        let model = targetConfig.model;
        if (model === "llama-3.3-70b-versatile" || !model && isGroq) {
          model = "openai/gpt-oss-120b";
        } else if (!model && isGemini) {
          model = "gemini-flash-latest";
        }
        client = new OpenAIClient({
          apiKey: targetConfig.apiKey || "",
          baseURL: targetConfig.baseURL || defaultBaseURL,
          model: model || "openai/gpt-oss-120b"
        });
      }
      if (client instanceof OpenAIClient) {
        return await client.testConnection();
      }
      return { success: true, message: "On-device engine ready" };
    }
    getController() {
      return this.controller;
    }
    /**
     * The incident brief for an external coding agent (Claude Code / Antigravity / Cursor).
     * Supports options.mode ('ponytail' or 'standard').
     */
    getSessionDebugPrompt(options) {
      return generateSessionDebugPrompt(this.controller.getSnapshot(), {
        investigation: this.lastInvestigation,
        ...options
      });
    }
    /**
     * Specifically generates the surgical Ponytail incident brief (80% token reduction).
     */
    getPonytailDebugPrompt(options) {
      return generatePonytailDebugPrompt(this.controller.getSnapshot(), {
        investigation: this.lastInvestigation,
        ...options
      });
    }
    getLastInvestigation() {
      return this.lastInvestigation;
    }
    getCore() {
      return this.core;
    }
    getUI() {
      return this.ui;
    }
    /**
     * Smoothly brings the floating pill HUD back to its home position in the bottom-right corner.
     */
    recenter() {
      var _a;
      (_a = this.ui) == null ? void 0 : _a.recenterPill();
    }
    async investigate(goal, options = {}) {
      var _a, _b, _c, _d, _e, _f, _g, _h;
      const activeGoal = goal || "Diagnose all active browser errors, network failures, and performance bottlenecks.";
      (_a = this.ui) == null ? void 0 : _a.clearTimeline();
      (_b = this.ui) == null ? void 0 : _b.switchTab("timeline");
      (_c = this.ui) == null ? void 0 : _c.openCockpit();
      (_d = this.ui) == null ? void 0 : _d.updatePillStatus(
        this.controller.getConsoleEntries().filter((e) => e.level === "error").length,
        this.controller.getNetworkRecords().filter((r) => r.isFailed).length,
        this.controller.getNetworkRecords().filter((r) => r.isSlow && !r.isFailed).length,
        true
      );
      let currentHypothesis = "Reading telemetry buffers and forming initial hypothesis...";
      let currentStepNumber = 1;
      (_e = this.ui) == null ? void 0 : _e.showThinking(currentHypothesis);
      try {
        const result = await this.core.investigate(activeGoal, {
          maxSteps: options.maxSteps ?? this.options.maxSteps ?? 8,
          signal: options.signal,
          onStepStart: (stepNumber) => {
            var _a2;
            currentStepNumber = stepNumber;
            (_a2 = options.onStepStart) == null ? void 0 : _a2.call(options, stepNumber);
          },
          onReflection: (reflection) => {
            var _a2, _b2;
            currentHypothesis = reflection.working_hypothesis;
            (_a2 = this.ui) == null ? void 0 : _a2.showThinking(reflection.working_hypothesis);
            (_b2 = options.onReflection) == null ? void 0 : _b2.call(options, reflection);
          },
          onToolResult: (toolName, toolResult) => {
            var _a2, _b2;
            (_a2 = this.ui) == null ? void 0 : _a2.addTimelineStep({
              stepNumber: currentStepNumber,
              hypothesis: currentHypothesis,
              toolName,
              toolOutput: toolResult
            });
            (_b2 = options.onToolResult) == null ? void 0 : _b2.call(options, toolName, toolResult);
          },
          onDone: (res) => {
            var _a2;
            (_a2 = options.onDone) == null ? void 0 : _a2.call(options, res);
          }
        });
        this.lastInvestigation = result;
        if (this.ui) {
          this.ui.showPrescription({
            diagnosis: result.diagnosis,
            rootCause: result.rootCause,
            fix: result.fix || "",
            confidence: result.confidence,
            filesToModify: result.filesToModify,
            debugContext: result.debugContext,
            debugRoute: result.debugRoute
          });
        }
        return result;
      } catch (err) {
        if (this.ui) {
          this.ui.showPrescription({
            diagnosis: `AI Investigation failed: ${err.message || "Unknown error"}`,
            rootCause: ((_f = err.message) == null ? void 0 : _f.includes("API key")) || ((_g = err.message) == null ? void 0 : _g.includes("401")) || ((_h = err.message) == null ? void 0 : _h.includes("404")) ? `LLM Authentication/Configuration error: ${err.message}. Check your API key or chosen model in the config bar.` : err.message || "Execution error during Re-Act investigation",
            confidence: 0,
            fix: ""
          });
        }
        throw err;
      } finally {
        this.syncUIStatus();
      }
    }
    syncUIStatus() {
      var _a, _b;
      if (!this.ui) return;
      (_b = (_a = this.ui).ensureHostAttached) == null ? void 0 : _b.call(_a);
      const errors = this.controller.getConsoleEntries().filter((e) => e.level === "error");
      const failedNet = this.controller.getNetworkRecords().filter((r) => r.isFailed);
      const slowNet = this.controller.getNetworkRecords().filter((r) => r.isSlow && !r.isFailed);
      const allProblemNet = this.controller.getNetworkRecords().filter((r) => r.isFailed || r.isSlow);
      const memory = this.controller.getMemorySnapshot();
      this.ui.updatePillStatus(errors.length, failedNet.length, slowNet.length, false);
      this.ui.updateTriage({
        errors,
        slowRequests: allProblemNet,
        memory: memory ? {
          usedMB: Math.round((memory.usedJSHeapSize || 0) / (1024 * 1024)),
          totalMB: Math.round((memory.totalJSHeapSize || 0) / (1024 * 1024))
        } : void 0
      });
      const graph = this.controller.getCausalGraph();
      this.ui.updateCausalGraph(graph);
      this.ui.updateErrors();
      this.ui.updateDocker();
    }
    async handleAutoTrigger() {
      if (this.isAutoInvestigating) return;
      this.isAutoInvestigating = true;
      try {
        await this.investigate("Autonomous diagnosis triggered by uncaught runtime exception.");
      } finally {
        this.isAutoInvestigating = false;
      }
    }
    getMcpTabId() {
      return this.mcpTabId;
    }
    async mcpFetch(port, path, init = {}) {
      if (this.options.mcpProxyFetch) {
        return await this.options.mcpProxyFetch(path, init);
      }
      const controller = new AbortController();
      const timeoutMs = init.timeoutMs ?? 3e3;
      const timer = setTimeout(() => controller.abort(), timeoutMs);
      if (path.startsWith("/commands")) {
        this.mcpPollAbort = controller;
      }
      try {
        const res = await fetch(`http://127.0.0.1:${port}${path}`, {
          method: init.method || "GET",
          headers: init.body !== void 0 ? { "Content-Type": "application/json" } : void 0,
          body: init.body !== void 0 ? JSON.stringify(init.body) : void 0,
          signal: controller.signal
        });
        if (!res.ok) return null;
        return await res.json().catch(() => null);
      } finally {
        clearTimeout(timer);
      }
    }
    connectToMCPBridge(port = 9229) {
      if (typeof window === "undefined") return;
      const tabId = this.mcpTabId || `tab_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
      this.mcpTabId = tabId;
      const syncTelemetry = async () => {
        try {
          const state = this.controller.getSnapshot();
          const sessionDebugPrompt = this.getSessionDebugPrompt();
          const payload = {
            tabId,
            type: "TELEMETRY_SYNC",
            state: {
              ...state,
              sessionDebugPrompt,
              unifiedPrompt: sessionDebugPrompt,
              serializedXml: this.controller.serialize(),
              diagnosticMatrix: this.controller.getDiagnosticMatrix(),
              interactionsHuman: this.controller.getInteractionReplayHuman()
            }
          };
          await this.mcpFetch(port, "/telemetry", { method: "POST", body: payload, timeoutMs: 2500 }).catch(() => null);
        } catch {
        }
      };
      void syncTelemetry();
      if (!this.mcpSyncInterval) {
        this.mcpSyncInterval = setInterval(() => {
          void syncTelemetry();
        }, 3e3);
      }
      if (!this.mcpPollActive) {
        this.mcpPollActive = true;
        void this.runMCPCommandLoop(port, tabId);
      }
      try {
        window.addEventListener("error", () => setTimeout(() => void syncTelemetry(), 100));
        window.addEventListener("unhandledrejection", () => setTimeout(() => void syncTelemetry(), 100));
      } catch {
      }
    }
    async runMCPCommandLoop(port, tabId) {
      let backoffMs = 0;
      while (this.mcpPollActive) {
        if (backoffMs > 0) {
          await new Promise((r) => setTimeout(r, backoffMs));
          if (!this.mcpPollActive) break;
        }
        try {
          const data = await this.mcpFetch(
            port,
            `/commands?tabId=${encodeURIComponent(tabId)}&wait=15000`,
            { method: "GET", timeoutMs: 2e4 }
          );
          if (!this.mcpPollActive) break;
          if (!data) {
            backoffMs = backoffMs ? Math.min(backoffMs * 2, 8e3) : 1500;
            continue;
          }
          backoffMs = 0;
          const commands = Array.isArray(data.commands) ? data.commands : [];
          for (const cmd of commands) {
            const startedAt = Date.now();
            let resultPayload;
            try {
              const execRes = this.options.onExecuteMCPCommand ? await this.options.onExecuteMCPCommand(cmd) : await this.executeLocalCommand(cmd);
              resultPayload = {
                commandId: cmd.commandId,
                tabId,
                ok: (execRes == null ? void 0 : execRes.ok) !== false,
                result: (execRes == null ? void 0 : execRes.ok) === false ? void 0 : execRes == null ? void 0 : execRes.result,
                error: (execRes == null ? void 0 : execRes.ok) === false ? execRes == null ? void 0 : execRes.error : void 0,
                executionMode: (execRes == null ? void 0 : execRes.executionMode) || "page-eval",
                durationMs: Date.now() - startedAt
              };
            } catch (err) {
              resultPayload = {
                commandId: cmd.commandId,
                tabId,
                ok: false,
                error: (err == null ? void 0 : err.message) || String(err),
                durationMs: Date.now() - startedAt
              };
            }
            await this.mcpFetch(port, "/command-result", {
              method: "POST",
              body: resultPayload,
              timeoutMs: 4e3
            }).catch(() => null);
          }
        } catch {
          if (!this.mcpPollActive) break;
          backoffMs = backoffMs ? Math.min(backoffMs * 2, 8e3) : 1500;
        }
      }
    }
    async executeLocalCommand(cmd) {
      const safeSerialize = (val, depth = 0, seen = /* @__PURE__ */ new WeakSet()) => {
        if (val === null || val === void 0) return val;
        const t = typeof val;
        if (t === "string" || t === "number" || t === "boolean") return val;
        if (t === "bigint") return `${val.toString()}n`;
        if (t === "symbol" || t === "function") return `[${t}: ${val.name || "anonymous"}]`;
        if (val instanceof Error) return { name: val.name, message: val.message, stack: val.stack };
        if (typeof Element !== "undefined" && val instanceof Element) {
          return {
            tag: val.tagName.toLowerCase(),
            id: val.id || void 0,
            className: typeof val.className === "string" ? val.className : void 0,
            text: (val.textContent || "").trim().slice(0, 200)
          };
        }
        if (depth >= 4) return `[MaxDepth ${Object.prototype.toString.call(val)}]`;
        if (typeof val === "object") {
          if (seen.has(val)) return "[Circular]";
          seen.add(val);
          if (Array.isArray(val)) return val.slice(0, 50).map((item) => safeSerialize(item, depth + 1, seen));
          const out = {};
          for (const key of Object.keys(val).slice(0, 50)) {
            try {
              out[key] = safeSerialize(val[key], depth + 1, seen);
            } catch (e) {
              out[key] = `[Unreadable: ${(e == null ? void 0 : e.message) || "error"}]`;
            }
          }
          return out;
        }
        return String(val);
      };
      const runCspSafeInspector = (rawExpr) => {
        const expr = rawExpr.trim();
        const qsMatch = expr.match(/^document\.(querySelector|querySelectorAll)\(\s*(['"`])(.+?)\2\s*\)$/);
        if (qsMatch) {
          const [, method, , selector] = qsMatch;
          const found = method === "querySelector" ? document.querySelector(selector) : Array.from(document.querySelectorAll(selector)).slice(0, 30);
          return { matched: true, value: safeSerialize(found) };
        }
        if (/^[a-zA-Z_$][\w$]*(\.[a-zA-Z_$][\w$]*|\[\d+\])*$/.test(expr)) {
          const tokens = expr.replace(/^(window|globalThis)\./, "").split(/\.|\[(\d+)\]/).filter(Boolean);
          let cur = window;
          for (const tok of tokens) {
            if (cur == null) break;
            cur = cur[tok];
          }
          return { matched: true, value: safeSerialize(cur) };
        }
        return { matched: false };
      };
      if (cmd.type === "GET_STATE") {
        return { ok: true, result: this.controller.getSnapshot(), executionMode: "csp-safe-inspector" };
      }
      if (cmd.type === "QUERY_DOM" && cmd.selector) {
        const nodes = Array.from(document.querySelectorAll(cmd.selector)).slice(0, 30);
        return { ok: true, result: safeSerialize(nodes), executionMode: "csp-safe-inspector" };
      }
      const code = String(cmd.code || cmd.expression || "").trim();
      if (cmd.type === "INSPECT" || /^[a-zA-Z_$][\w$]*(\.[a-zA-Z_$][\w$]*|\[\d+\])*$/.test(code)) {
        const inspected = runCspSafeInspector(code);
        if (inspected.matched) {
          return { ok: true, result: inspected.value, executionMode: "csp-safe-inspector" };
        }
      }
      try {
        const AsyncFunction = Object.getPrototypeOf(async function() {
        }).constructor;
        let fn;
        try {
          fn = new AsyncFunction(`return (${code})`);
        } catch {
          fn = new AsyncFunction(code);
        }
        const raw = await fn();
        return { ok: true, result: safeSerialize(raw), executionMode: "page-eval" };
      } catch (err) {
        const msg = (err == null ? void 0 : err.message) || String(err);
        if (/EvalError|Content Security Policy|unsafe-eval/i.test(msg)) {
          const fallback = runCspSafeInspector(code);
          if (fallback.matched) {
            return { ok: true, result: fallback.value, executionMode: "csp-safe-inspector" };
          }
          return {
            ok: false,
            error: `Page CSP blocks arbitrary eval (${msg}). Use type: "QUERY_DOM", "GET_STATE", or a dot-path expression with type: "INSPECT".`,
            executionMode: "csp-safe-inspector"
          };
        }
        return {
          ok: false,
          error: msg,
          executionMode: "page-eval"
        };
      }
    }
    peekEasterEgg(character) {
      var _a, _b;
      (_b = (_a = this.ui) == null ? void 0 : _a.getPixelEasterEgg()) == null ? void 0 : _b.peek(character, true);
    }
    destroy() {
      var _a, _b;
      if (_DrDebug.globalInstance === this) {
        _DrDebug.globalInstance = void 0;
      }
      if (typeof window !== "undefined" && window.__DR_DEBUG__ === this) {
        delete window.__DR_DEBUG__;
      }
      if (this.syncInterval) {
        clearInterval(this.syncInterval);
        this.syncInterval = void 0;
      }
      if (this.mcpSyncInterval) {
        clearInterval(this.mcpSyncInterval);
        this.mcpSyncInterval = void 0;
      }
      this.mcpPollActive = false;
      (_a = this.mcpPollAbort) == null ? void 0 : _a.abort();
      this.mcpPollAbort = void 0;
      if (this.mcpSocket) {
        this.mcpSocket.close();
        this.mcpSocket = void 0;
      }
      this.controller.destroy();
      (_b = this.ui) == null ? void 0 : _b.destroy();
    }
  };
  __publicField(_DrDebug, "globalInstance");
  var DrDebug = _DrDebug;
  if (typeof document !== "undefined" && typeof window !== "undefined") {
    const currentScript = document.currentScript;
    if (currentScript && currentScript.dataset) {
      const dataset = currentScript.dataset;
      if (dataset.autoInit === "true" || dataset.drDebug !== void 0 || dataset.model && dataset.autoInit !== "false") {
        const instance = new DrDebug({
          model: dataset.model,
          apiKey: dataset.apiKey,
          baseURL: dataset.baseUrl,
          autoInvestigate: dataset.autoInvestigate === "true",
          language: dataset.lang || "en-US"
        });
        window.drDebug = instance;
      }
    }
  }

  // packages/dr-debug/src/standalone.ts
  if (typeof window !== "undefined") {
    window.DrDebug = DrDebug;
    const currentScript = document.currentScript;
    const autoInit = !currentScript || currentScript.getAttribute("data-auto") !== "false";
    if (autoInit && !window.__DR_DEBUG__) {
      const apiKey = (currentScript == null ? void 0 : currentScript.getAttribute("data-api-key")) || void 0;
      const model = (currentScript == null ? void 0 : currentScript.getAttribute("data-model")) || void 0;
      window.__DR_DEBUG__ = new DrDebug({
        apiKey,
        model,
        enableUI: true,
        enableMCP: true,
        enableDocker: true
      });
      console.log(
        "%c\u{1FA7A} Dr. Debug Initialized %cby Saswat Mohanty (@SazWhatician) \xB7 https://github.com/SazWhatician",
        "background: #0284c7; color: #fff; font-weight: bold; padding: 3px 8px; border-radius: 4px; font-size: 11px;",
        "color: #38bdf8; font-size: 11px; font-weight: 500;"
      );
    }
  }
  var standalone_default = DrDebug;
  return __toCommonJS(standalone_exports);
})();
