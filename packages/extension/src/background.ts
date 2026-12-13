declare const chrome: any

import { OpenAIClient } from '@dr-debug/llms'

export interface ExtensionMessage {
  type: string
  payload?: any
  tabId?: number
}

interface StoredSettings {
  provider?: string
  apiKey?: string
  baseURL?: string
  model?: string
}

/** Base URL + default model per provider, so the popup only stores a choice. */
const PROVIDERS: Record<string, { baseURL: string; model: string }> = {
  groq: { baseURL: 'https://api.groq.com/openai/v1', model: 'openai/gpt-oss-120b' },
  openai: { baseURL: 'https://api.openai.com/v1', model: 'gpt-4o' },
  gemini: { baseURL: 'https://generativelanguage.googleapis.com/v1beta/openai/', model: 'gemini-flash-latest' }
}

export class DockerStreamManager {
  private active = false
  private abortController: AbortController | null = null
  private retryTimer: any = null
  private port = 9229
  private containers: any[] = []
  private recentLogs: any[] = []
  private failCount = 0
  private lastStatus: { connected: boolean; daemonRunning: boolean; error?: string } = {
    connected: false,
    daemonRunning: false
  }

  public start(): void {
    if (this.active) return
    this.active = true
    this.connect()
  }

  public stop(): void {
    this.active = false
    if (this.abortController) {
      this.abortController.abort()
      this.abortController = null
    }
    if (this.retryTimer) {
      clearTimeout(this.retryTimer)
      this.retryTimer = null
    }
  }

  public getState() {
    return {
      type: 'INIT',
      status: this.lastStatus,
      containers: this.containers,
      recentLogs: this.recentLogs
    }
  }

  public async proxyFetch(endpoint: string, params?: any): Promise<any> {
    try {
      let url = `http://localhost:${this.port}${endpoint}`
      if (params && typeof params === 'object') {
        const sp = new URLSearchParams()
        for (const [k, v] of Object.entries(params)) {
          if (v !== undefined && v !== null) sp.set(k, String(v))
        }
        const qs = sp.toString()
        if (qs) url += `?${qs}`
      }

      const res = await fetch(url)
      if (res.ok) {
        return await res.json()
      }
    } catch (err: any) {
      return { error: err?.message || 'Proxy fetch failed' }
    }
    return null
  }

  private async connect(): Promise<void> {
    if (!this.active) return
    if (this.retryTimer) {
      clearTimeout(this.retryTimer)
      this.retryTimer = null
    }

    this.abortController = new AbortController()

    try {
      // 1. Probe daemon status
      const statusRes = await fetch(`http://localhost:${this.port}/docker/status`, {
        signal: AbortSignal.timeout(3000)
      }).catch(() => null)

      if (!statusRes || !statusRes.ok) {
        this.failCount++
        if (this.failCount >= 2 || !this.lastStatus.connected) {
          this.lastStatus = {
            connected: false,
            daemonRunning: false,
            error: 'Docker bridge service offline on port ' + this.port
          }
          this.broadcast({
            type: 'STATUS',
            connected: false,
            daemonRunning: false,
            error: this.lastStatus.error
          })
          this.scheduleRetry(4000)
        } else {
          // Grace period: retry quickly before declaring offline
          this.scheduleRetry(1500)
        }
        return
      }

      const statusData = await statusRes.json().catch(() => ({}))
      this.failCount = 0
      this.lastStatus = {
        connected: true,
        daemonRunning: statusData.daemonRunning ?? true
      }

      // 2. Open SSE stream
      const res = await fetch(`http://localhost:${this.port}/docker/stream`, {
        headers: { Accept: 'text/event-stream' },
        signal: this.abortController.signal
      })

      if (!res.ok || !res.body) {
        this.scheduleRetry(3000)
        return
      }

      this.broadcast({
        type: 'STATUS',
        connected: true,
        daemonRunning: this.lastStatus.daemonRunning
      })

      const reader = res.body.getReader()
      const decoder = new TextDecoder()
      let buffer = ''

      while (this.active) {
        const { done, value } = await reader.read()
        if (done) break

        buffer += decoder.decode(value, { stream: true })
        const lines = buffer.split('\n')
        buffer = lines.pop() || ''

        for (const line of lines) {
          const trimmed = line.trim()
          if (trimmed.startsWith('data:')) {
            const jsonStr = trimmed.slice(5).trim()
            try {
              const data = JSON.parse(jsonStr)
              this.failCount = 0
              if (data.type === 'INIT') {
                this.lastStatus = {
                  connected: true,
                  daemonRunning: data.status?.daemonRunning ?? true
                }
                this.containers = data.containers || []
                this.recentLogs = data.recentLogs || []
              } else if (data.type === 'CONTAINERS') {
                this.containers = data.containers || []
              } else if (data.type === 'LOG' && data.entry) {
                if (this.recentLogs.length >= 100) this.recentLogs.shift()
                this.recentLogs.push(data.entry)
              }
              this.broadcast(data)
            } catch {
              // keep-alive ping or parse ignore
            }
          }
        }
      }

      // Clean stream disconnect: reconnect gracefully without instant error flash
      this.scheduleRetry(1500)
    } catch (err: any) {
      if (err?.name === 'AbortError') return
      this.failCount++
      if (this.failCount >= 2 || !this.lastStatus.connected) {
        this.lastStatus = {
          connected: false,
          daemonRunning: false,
          error: err?.message || 'Disconnected from Docker daemon'
        }
        this.broadcast({
          type: 'STATUS',
          connected: false,
          daemonRunning: false,
          error: this.lastStatus.error
        })
        this.scheduleRetry(4000)
      } else {
        this.scheduleRetry(1500)
      }
    }
  }

  private scheduleRetry(delayMs: number): void {
    if (!this.active || this.retryTimer) return
    this.retryTimer = setTimeout(() => {
      this.retryTimer = null
      this.connect()
    }, delayMs)
  }

  private broadcast(data: any): void {
    if (typeof chrome === 'undefined' || !chrome.tabs?.query) return
    chrome.tabs.query({}, (tabs: any[]) => {
      if (chrome.runtime.lastError || !tabs) return
      for (const tab of tabs) {
        if (tab.id) {
          chrome.tabs.sendMessage(tab.id, { type: 'DR_DEBUG_DOCKER_EVENT', data }, () => {
            void chrome.runtime.lastError
          })
        }
      }
    })
  }
}

export class BackgroundWorker {
  private tabPorts: Map<number, any> = new Map()
  private dockerManager: DockerStreamManager

  constructor() {
    this.dockerManager = new DockerStreamManager()
    this.dockerManager.start()
    this.checkForUpdates().catch(() => null)
  }

  public async checkForUpdates(): Promise<{ updateAvailable: boolean; latestVersion: string; currentVersion: string }> {
    const currentVersion = '0.1.21'
    try {
      const res = await fetch('https://api.github.com/repos/SazWhatician/Dr.Debug/releases/latest', {
        signal: AbortSignal.timeout(4000)
      })
      if (res.ok) {
        const data = await res.json()
        const latestVersion = (data.tag_name || '').replace(/^v/, '').trim()
        if (latestVersion && this.isNewerVersion(latestVersion, currentVersion)) {
          if (typeof chrome !== 'undefined' && chrome.action?.setBadgeText) {
            chrome.action.setBadgeText({ text: 'NEW' })
            chrome.action.setBadgeBackgroundColor({ color: '#2563eb' })
          }
          if (typeof chrome !== 'undefined' && chrome.storage?.local) {
            chrome.storage.local.set({ dr_debug_update: { available: true, version: latestVersion } })
          }
          return { updateAvailable: true, latestVersion, currentVersion }
        }
      }
    } catch {
      // offline / rate limit fallback
    }
    return { updateAvailable: false, latestVersion: currentVersion, currentVersion }
  }

  private isNewerVersion(latest: string, current: string): boolean {
    const p1 = latest.split('.').map(Number)
    const p2 = current.split('.').map(Number)
    for (let i = 0; i < Math.max(p1.length, p2.length); i++) {
      const v1 = p1[i] || 0
      const v2 = p2[i] || 0
      if (v1 > v2) return true
      if (v1 < v2) return false
    }
    return false
  }


  private readSettings(): Promise<StoredSettings> {
    return new Promise((resolve) => {
      if (typeof chrome === 'undefined' || !chrome.storage?.local) return resolve({})
      chrome.storage.local.get(['provider', 'apiKey', 'baseURL', 'model'], (items: any) =>
        resolve(items || {})
      )
    })
  }

  /**
   * Builds the client here in the worker so the API key never crosses into page
   * context, and so the request is not subject to the page's CSP.
   */
  private async resolveClient(override?: StoredSettings): Promise<OpenAIClient> {
    const stored = await this.readSettings()
    // Filter out undefined and empty string values so override never accidentally wipes stored fields
    const cleanOverride: Record<string, any> = {}
    if (override) {
      for (const [k, v] of Object.entries(override)) {
        if (v !== undefined && v !== '') {
          cleanOverride[k] = v
        }
      }
    }
    const settings = { ...stored, ...cleanOverride }
    const isGroqKey = Boolean(settings.apiKey?.startsWith('gsk_'))
    const isGeminiKey = Boolean(settings.apiKey?.startsWith('AQ.') || settings.apiKey?.startsWith('AIza'))
    let provider = settings.provider
    if (!provider) {
      if (isGroqKey) provider = 'groq'
      else if (isGeminiKey) provider = 'gemini'
      else provider = 'groq'
    }
    const preset = PROVIDERS[provider] || PROVIDERS.groq

    if (!settings.apiKey) {
      throw new Error('No API key saved. Open the Dr. Debug popup, paste your key and press Save.')
    }

    let model = settings.model || preset.model
    if (model === 'llama-3.3-70b-versatile') {
      model = 'openai/gpt-oss-120b'
    }

    return new OpenAIClient({
      apiKey: settings.apiKey,
      baseURL: settings.baseURL || preset.baseURL,
      model
    })
  }

  public handleMessage(
    message: ExtensionMessage,
    sender: { tab?: { id?: number } },
    sendResponse: (response?: any) => void
  ): boolean {
    const tabId = sender.tab?.id || message.tabId

    switch (message.type) {
      case 'DR_DEBUG_CONNECT_TAB':
        if (tabId) {
          this.tabPorts.set(tabId, sender)
          sendResponse({ status: 'connected', tabId })
        }
        break

      case 'DR_DEBUG_SAVE_SETTINGS':
        if (typeof chrome !== 'undefined' && chrome.storage?.local) {
          const toSave = { ...(message.payload || {}) }
          // If no new apiKey was typed in (e.g. saving other options), don't wipe existing key
          if (!toSave.apiKey) {
            delete toSave.apiKey
          }
          chrome.storage.local.set(toSave, () => {
            sendResponse({ status: 'saved' })
          })
          return true
        }
        sendResponse({ status: 'saved_mock' })
        break

      case 'DR_DEBUG_GET_SETTINGS':
        if (typeof chrome !== 'undefined' && chrome.storage?.local) {
          chrome.storage.local.get(null, (items: any) => {
            sendResponse(items)
          })
          return true
        }
        sendResponse({})
        break

      case 'DR_DEBUG_LLM_CHAT': {
        const { messages, tools } = message.payload || {}
        if (!Array.isArray(messages)) {
          sendResponse({ error: 'LLM_CHAT requires a messages array' })
          return false
        }
        this.resolveClient()
          .then((client) => client.chat(messages, tools))
          .then((result) => sendResponse({ result }))
          .catch((err: any) => sendResponse({ error: err?.message || 'LLM request failed' }))
        return true
      }

      case 'DR_DEBUG_TEST_CONNECTION': {
        const raw = message.payload?.settings || message.payload
        const override = raw && typeof raw === 'object' && Object.keys(raw).length > 0 ? raw : undefined
        this.resolveClient(override)
          .then((client) => client.testConnection())
          .then((result) => sendResponse({ result }))
          .catch((err: any) =>
            sendResponse({ result: { success: false, message: err?.message || 'Connection test failed' } })
          )
        return true
      }

      case 'DR_DEBUG_GET_DOCKER_STATE':
        sendResponse(this.dockerManager.getState())
        return false

      case 'DR_DEBUG_DOCKER_FETCH': {
        const { endpoint, params } = message.payload || {}
        this.dockerManager
          .proxyFetch(endpoint || '/docker/status', params)
          .then((result) => sendResponse({ result }))
          .catch((err: any) => sendResponse({ error: err?.message || 'Docker fetch failed' }))
        return true
      }

      case 'DR_DEBUG_CHECK_UPDATE': {
        this.checkForUpdates()
          .then((info) => sendResponse(info))
          .catch(() => sendResponse({ updateAvailable: false, currentVersion: '0.1.21', latestVersion: '0.1.21' }))
        return true
      }

      case 'DR_DEBUG_MCP_FETCH': {
        ;(async () => {
          const { path, init } = message.payload || {}
          // Allowlist only MCP daemon telemetry/command paths to prevent SSRF from hostile pages
          const allowed =
            typeof path === 'string' &&
            (path.startsWith('/telemetry') || path.startsWith('/commands') || path.startsWith('/command-result'))
          if (!allowed) {
            sendResponse({ ok: false, error: 'Blocked MCP proxy path' })
            return
          }

          let port = 9229
          if (typeof chrome !== 'undefined' && chrome.storage?.local) {
            const stored = await new Promise<any>((resolve) =>
              chrome.storage.local.get(['mcpPort'], (items: any) => resolve(items || {}))
            )
            if (stored?.mcpPort) port = Number(stored.mcpPort) || 9229
          }

          const controller = new AbortController()
          const timer = setTimeout(() => controller.abort(), init?.timeoutMs ?? 20000)
          try {
            const res = await fetch(`http://127.0.0.1:${port}${path}`, {
              method: init?.method || 'GET',
              headers: init?.body !== undefined ? { 'Content-Type': 'application/json' } : undefined,
              body: init?.body !== undefined ? JSON.stringify(init.body) : undefined,
              signal: controller.signal
            })
            const json = res.ok ? await res.json().catch(() => null) : null
            sendResponse({ ok: res.ok, result: json })
          } catch (err: any) {
            sendResponse({ ok: false, error: err?.message || 'MCP daemon unreachable' })
          } finally {
            clearTimeout(timer)
          }
        })()
        return true
      }

      case 'DR_DEBUG_EXECUTE_MCP_COMMAND': {
        ;(async () => {
          const chromeTabId = sender.tab?.id || message.tabId
          const command = message.payload?.command
          if (!chromeTabId || !command) {
            sendResponse({ ok: false, error: 'Missing active tab ID or command' })
            return
          }
          if (typeof chrome === 'undefined' || !chrome.scripting?.executeScript) {
            sendResponse({ ok: false, error: 'chrome.scripting API unavailable' })
            return
          }

          try {
            const results = await chrome.scripting.executeScript({
              target: { tabId: chromeTabId },
              world: 'MAIN',
              args: [command],
              // Self-contained function (no outer closures) because Chrome serializes func.toString()
              func: async (cmd: any) => {
                const safeSerialize = (val: any, depth = 0, seen = new WeakSet()): any => {
                  if (val === null || val === undefined) return val
                  const t = typeof val
                  if (t === 'string' || t === 'number' || t === 'boolean') return val
                  if (t === 'bigint') return `${val.toString()}n`
                  if (t === 'symbol' || t === 'function') return `[${t}: ${val.name || 'anonymous'}]`
                  if (val instanceof Error) return { name: val.name, message: val.message, stack: val.stack }
                  if (val instanceof Element) {
                    return {
                      tag: val.tagName.toLowerCase(),
                      id: val.id || undefined,
                      className: typeof val.className === 'string' ? val.className : undefined,
                      text: (val.textContent || '').trim().slice(0, 200),
                      rect: (() => {
                        const r = val.getBoundingClientRect()
                        return { x: Math.round(r.x), y: Math.round(r.y), w: Math.round(r.width), h: Math.round(r.height) }
                      })()
                    }
                  }
                  if (depth >= 4) return `[MaxDepth ${Object.prototype.toString.call(val)}]`
                  if (typeof val === 'object') {
                    if (seen.has(val)) return '[Circular]'
                    seen.add(val)
                    if (Array.isArray(val)) return val.slice(0, 50).map((item) => safeSerialize(item, depth + 1, seen))
                    const out: Record<string, any> = {}
                    for (const key of Object.keys(val).slice(0, 50)) {
                      try {
                        out[key] = safeSerialize(val[key], depth + 1, seen)
                      } catch (e: any) {
                        out[key] = `[Unreadable: ${e?.message || 'error'}]`
                      }
                    }
                    return out
                  }
                  return String(val)
                }

                // CSP-safe structured inspector (works on strict CSP sites without 'unsafe-eval')
                const runCspSafeInspector = (rawExpr: string): { matched: boolean; value?: any } => {
                  const expr = rawExpr.trim()
                  const qsMatch = expr.match(/^document\.(querySelector|querySelectorAll)\(\s*(['"`])(.+?)\2\s*\)$/)
                  if (qsMatch) {
                    const [, method, , selector] = qsMatch
                    const found =
                      method === 'querySelector'
                        ? document.querySelector(selector)
                        : Array.from(document.querySelectorAll(selector)).slice(0, 30)
                    return { matched: true, value: safeSerialize(found) }
                  }
                  if (/^[a-zA-Z_$][\w$]*(\.[a-zA-Z_$][\w$]*|\[\d+\])*$/.test(expr)) {
                    const tokens = expr.replace(/^(window|globalThis)\./, '').split(/\.|\[(\d+)\]/).filter(Boolean)
                    let cur: any = window
                    for (const tok of tokens) {
                      if (cur == null) break
                      cur = cur[tok]
                    }
                    return { matched: true, value: safeSerialize(cur) }
                  }
                  return { matched: false }
                }

                if (cmd.type === 'GET_STATE') {
                  const dbg = (window as any).__DR_DEBUG__
                  return {
                    ok: true,
                    result: dbg ? dbg.getController().getSnapshot() : null,
                    executionMode: 'csp-safe-inspector'
                  }
                }

                if (cmd.type === 'QUERY_DOM' && cmd.selector) {
                  const nodes = Array.from(document.querySelectorAll(cmd.selector)).slice(0, 30)
                  return { ok: true, result: safeSerialize(nodes), executionMode: 'csp-safe-inspector' }
                }

                const code = String(cmd.code || cmd.expression || '').trim()
                if (cmd.type === 'INSPECT') {
                  const inspected = runCspSafeInspector(code)
                  if (inspected.matched) {
                    return { ok: true, result: inspected.value, executionMode: 'csp-safe-inspector' }
                  }
                }

                // Primary path: full JS evaluation in MAIN world
                try {
                  const AsyncFunction = Object.getPrototypeOf(async function () {}).constructor
                  let fn: Function
                  try {
                    fn = new AsyncFunction(`return (${code})`)
                  } catch {
                    fn = new AsyncFunction(code)
                  }
                  const raw = await fn()
                  return { ok: true, result: safeSerialize(raw), executionMode: 'scripting-main' }
                } catch (err: any) {
                  const msg = err?.message || String(err)
                  if (/EvalError|Content Security Policy|unsafe-eval/i.test(msg)) {
                    const fallback = runCspSafeInspector(code)
                    if (fallback.matched) {
                      return { ok: true, result: fallback.value, executionMode: 'csp-safe-inspector' }
                    }
                    return {
                      ok: false,
                      error: `Page CSP blocks arbitrary eval (${msg}). Use type: "QUERY_DOM", "GET_STATE", or a dot-path expression with type: "INSPECT".`,
                      executionMode: 'csp-safe-inspector'
                    }
                  }
                  return { ok: false, error: msg, executionMode: 'scripting-main' }
                }
              }
            })

            const outcome = results?.[0]?.result
            sendResponse({ ok: true, result: outcome || { ok: false, error: 'Empty executeScript result' } })
          } catch (err: any) {
            sendResponse({ ok: false, error: err?.message || 'chrome.scripting.executeScript failed' })
          }
        })()
        return true
      }

      default:

        sendResponse({ status: 'unhandled_type', type: message.type })
        break
    }

    return false
  }
}

// Global bootstrap for Chromium service worker
if (typeof chrome !== 'undefined' && chrome.runtime?.onMessage) {
  const worker = new BackgroundWorker()
  chrome.runtime.onMessage.addListener((message: any, sender: any, sendResponse: any) => {
    return worker.handleMessage(message, sender, sendResponse)
  })
}
