import { DebugController } from '@dr-debug/controller'
import {
  DrDebugCore,
  generatePonytailDebugPrompt,
  generateSessionDebugPrompt,
  HeuristicLLMClient,
  type InvestigationOptions,
  type InvestigationResult,
  type SessionReportOptions
} from '@dr-debug/core'
import {
  type ILLMClient,
  LiteRTClient,
  type LiteRTConfig,
  OpenAIClient
} from '@dr-debug/llms'
import { DrDebugUI } from '@dr-debug/ui'

export interface DrDebugOptions {
  provider?: 'groq' | 'openai' | 'gemini' | 'litert' | string
  modelProvider?: string
  model?: string
  apiKey?: string
  baseURL?: string
  liteRT?: LiteRTConfig
  llmClient?: ILLMClient
  maxSteps?: number
  language?: string
  enableUI?: boolean
  autoInvestigate?: boolean
  enableMCP?: boolean
  enableDocker?: boolean
  mcpPort?: number
  mcpProxyFetch?: (
    path: string,
    init?: { method?: string; body?: any; timeoutMs?: number }
  ) => Promise<any>
  onExecuteMCPCommand?: (command: any) => Promise<any>
  onSaveSettings?: (settings: any) => void
  onTestConnection?: (settings: any) => Promise<{ success: boolean; message: string }>
}

export class DrDebug {
  private static globalInstance?: DrDebug
  private controller: DebugController
  private core: DrDebugCore
  private llmClient: ILLMClient
  private ui?: DrDebugUI
  private options: DrDebugOptions
  private isAutoInvestigating = false
  private mcpSocket?: WebSocket
  private mcpTabId?: string
  private mcpSyncInterval?: any
  private mcpPollActive = false
  private mcpPollAbort?: AbortController
  private syncInterval?: any
  private lastInvestigation: InvestigationResult | null = null

  /**
   * Initializes or retrieves the singleton Dr. Debug instance across layout re-renders and page transitions.
   * Safe to call repeatedly inside React layout useEffects or layout templates.
   */
  public static init(options: DrDebugOptions = {}): DrDebug {
    if (typeof window !== 'undefined') {
      const win = window as any
      if (win.__DR_DEBUG__ && win.__DR_DEBUG__ instanceof DrDebug) {
        if (Object.keys(options).length > 0) {
          win.__DR_DEBUG__.updateLLMConfig(options)
        }
        win.__DR_DEBUG__.getUI()?.ensureHostAttached()
        return win.__DR_DEBUG__
      }
    }

    if (DrDebug.globalInstance) {
      if (Object.keys(options).length > 0) {
        DrDebug.globalInstance.updateLLMConfig(options)
      }
      DrDebug.globalInstance.getUI()?.ensureHostAttached()
      return DrDebug.globalInstance
    }

    const instance = new DrDebug(options)
    DrDebug.globalInstance = instance
    if (typeof window !== 'undefined') {
      ;(window as any).__DR_DEBUG__ = instance
    }
    return instance
  }

  public static getInstance(): DrDebug | undefined {
    if (typeof window !== 'undefined') {
      const win = window as any
      if (win.__DR_DEBUG__ && win.__DR_DEBUG__ instanceof DrDebug) {
        return win.__DR_DEBUG__
      }
    }
    return DrDebug.globalInstance
  }

  constructor(options: DrDebugOptions = {}) {
    this.options = options
    DrDebug.globalInstance = this
    if (typeof window !== 'undefined') {
      ;(window as any).__DR_DEBUG__ = this
    }

    // 1. Substrate Controller
    this.controller = new DebugController()
    this.controller.init()

    // 2. LLM Client Resolution
    if (options.llmClient) {
      this.llmClient = options.llmClient
    } else if (options.liteRT || (options.model && options.model.toLowerCase().includes('litert'))) {
      this.llmClient = new LiteRTClient(options.liteRT || { modelName: options.model })
    } else if (options.apiKey || options.baseURL || options.model) {
      const isGroq = options.apiKey?.startsWith('gsk_') || options.baseURL?.includes('groq.com')
      this.llmClient = new OpenAIClient({
        apiKey: options.apiKey || '',
        baseURL: options.baseURL,
        model: options.model || (isGroq ? 'openai/gpt-oss-120b' : 'gpt-4o')
      })
    } else {
      // No model configured: use the deterministic local engine rather than a
      // simulated one, so an unconfigured install still gives real answers.
      this.llmClient = new HeuristicLLMClient(this.controller)
    }

    // 3. Core Diagnostic Loop
    this.core = new DrDebugCore(this.controller, this.llmClient)

    // 4. Shadow DOM UI Cockpit
    const shouldEnableUI = options.enableUI !== false && typeof document !== 'undefined'
    if (shouldEnableUI) {
      this.ui = new DrDebugUI({
        onInvestigate: async (goal) => {
          await this.investigate(goal)
        },
        getController: () => this.controller,
        getSessionPrompt: () => this.getSessionDebugPrompt(),
        onSaveSettings: (settings) => {
          this.updateLLMConfig(settings)
          options.onSaveSettings?.(settings)
        },
        onTestConnection: async (settings) => {
          if (options.onTestConnection) {
            return await options.onTestConnection(settings)
          }
          return await this.testLLMConnection(settings)
        }
      })
      this.syncUIStatus()

      // Real-time telemetry sync for badge and triage drawer
      if (typeof window !== 'undefined') {
        this.syncInterval = setInterval(() => {
          this.syncUIStatus()
        }, 800)
      }
    }

    // 5. Auto-investigate on uncaught errors if configured
    if (options.autoInvestigate && typeof window !== 'undefined') {
      window.addEventListener('error', () => this.handleAutoTrigger())
      window.addEventListener('unhandledrejection', () => this.handleAutoTrigger())
    }

    // 6. Connect to local Dr. Debug MCP Daemon if enabled (enabled by default)
    if (options.enableMCP !== false && typeof window !== 'undefined') {
      this.connectToMCPBridge(options.mcpPort || 9229)
    }

    // 7. Connect to host Docker Bridge if enabled
    if (options.enableDocker !== false && typeof window !== 'undefined') {
      this.controller.connectDockerBridge(options.mcpPort || 9229)
    }
  }

  public updateLLMConfig(config: Partial<DrDebugOptions>): void {
    this.options = { ...this.options, ...config }

    if (config.llmClient) {
      this.llmClient = config.llmClient
    } else if (this.llmClient && typeof (this.llmClient as any).saveSettings === 'function') {
      // Retain the extension bridge client so calls stay routed through the background service worker.
      // Do NOT replace with direct in-page OpenAIClient which would fail page CSP/CORS.
      void (this.llmClient as any).saveSettings(config)
    } else if (config.liteRT || (config.model && config.model.toLowerCase().includes('litert'))) {
      this.llmClient = new LiteRTClient(config.liteRT || { modelName: config.model })
    } else if (config.apiKey || config.baseURL || config.model || config.provider) {
      const isGroq = config.apiKey?.startsWith('gsk_') || config.baseURL?.includes('groq.com') || this.options.provider === 'groq'
      const isGemini = config.provider === 'gemini' || config.apiKey?.startsWith('AQ.') || config.apiKey?.startsWith('AIza') || config.baseURL?.includes('generativelanguage.googleapis.com')
      const defaultBaseURL = isGroq
        ? 'https://api.groq.com/openai/v1'
        : isGemini
        ? 'https://generativelanguage.googleapis.com/v1beta/openai/'
        : undefined
      let model = config.model
      if (model === 'llama-3.3-70b-versatile' || (!model && isGroq)) {
        model = 'openai/gpt-oss-120b'
      } else if (!model && isGemini) {
        model = 'gemini-flash-latest'
      }
      this.llmClient = new OpenAIClient({
        apiKey: config.apiKey || '',
        baseURL: config.baseURL || defaultBaseURL,
        model: model || 'openai/gpt-oss-120b'
      })
    }
    this.core = new DrDebugCore(this.controller, this.llmClient)
  }

  public async testLLMConnection(config?: Partial<DrDebugOptions>): Promise<{ success: boolean; message: string }> {
    if (this.options.onTestConnection) {
      return await this.options.onTestConnection(config)
    }
    const targetConfig = config ? { ...this.options, ...config } : this.options

    if (this.llmClient && typeof (this.llmClient as any).testConnection === 'function') {
      return await (this.llmClient as any).testConnection(targetConfig)
    }

    let client: ILLMClient

    if (targetConfig.liteRT || (targetConfig.model && targetConfig.model.toLowerCase().includes('litert'))) {
      client = new LiteRTClient(targetConfig.liteRT || { modelName: targetConfig.model })
    } else {
      const isGroq = targetConfig.apiKey?.startsWith('gsk_') || targetConfig.baseURL?.includes('groq.com') || targetConfig.provider === 'groq'
      const isGemini = targetConfig.provider === 'gemini' || targetConfig.apiKey?.startsWith('AQ.') || targetConfig.apiKey?.startsWith('AIza') || targetConfig.baseURL?.includes('generativelanguage.googleapis.com')
      const defaultBaseURL = isGroq
        ? 'https://api.groq.com/openai/v1'
        : isGemini
        ? 'https://generativelanguage.googleapis.com/v1beta/openai/'
        : undefined
      let model = targetConfig.model
      if (model === 'llama-3.3-70b-versatile' || (!model && isGroq)) {
        model = 'openai/gpt-oss-120b'
      } else if (!model && isGemini) {
        model = 'gemini-flash-latest'
      }
      client = new OpenAIClient({
        apiKey: targetConfig.apiKey || '',
        baseURL: targetConfig.baseURL || defaultBaseURL,
        model: model || 'openai/gpt-oss-120b'
      })
    }

    if (client instanceof OpenAIClient) {
      return await client.testConnection()
    }
    return { success: true, message: 'On-device engine ready' }
  }


  public getController(): DebugController {
    return this.controller
  }

  /**
   * The incident brief for an external coding agent (Claude Code / Antigravity / Cursor).
   * Supports options.mode ('ponytail' or 'standard').
   */
  public getSessionDebugPrompt(options?: SessionReportOptions): string {
    return generateSessionDebugPrompt(this.controller.getSnapshot(), {
      investigation: this.lastInvestigation,
      ...options
    })
  }

  /**
   * Specifically generates the surgical Ponytail incident brief (80% token reduction).
   */
  public getPonytailDebugPrompt(options?: SessionReportOptions): string {
    return generatePonytailDebugPrompt(this.controller.getSnapshot(), {
      investigation: this.lastInvestigation,
      ...options
    })
  }

  public getLastInvestigation(): InvestigationResult | null {
    return this.lastInvestigation
  }

  public getCore(): DrDebugCore {
    return this.core
  }

  public getUI(): DrDebugUI | undefined {
    return this.ui
  }

  /**
   * Smoothly brings the floating pill HUD back to its home position in the bottom-right corner.
   */
  public recenter(): void {
    this.ui?.recenterPill()
  }

  public async investigate(goal?: string, options: InvestigationOptions = {}): Promise<InvestigationResult> {
    const activeGoal = goal || 'Diagnose all active browser errors, network failures, and performance bottlenecks.'
    
    // Automatically prepare and show HUD cockpit
    this.ui?.clearTimeline()
    this.ui?.switchTab('timeline')
    this.ui?.openCockpit()

    this.ui?.updatePillStatus(
      this.controller.getConsoleEntries().filter((e) => e.level === 'error').length,
      this.controller.getNetworkRecords().filter((r) => r.isFailed).length,
      this.controller.getNetworkRecords().filter((r) => r.isSlow && !r.isFailed).length,
      true
    )

    let currentHypothesis = 'Reading telemetry buffers and forming initial hypothesis...'
    let currentStepNumber = 1

    this.ui?.showThinking(currentHypothesis)

    try {
      const result = await this.core.investigate(activeGoal, {
        maxSteps: options.maxSteps ?? this.options.maxSteps ?? 8,
        signal: options.signal,
        onStepStart: (stepNumber) => {
          currentStepNumber = stepNumber
          options.onStepStart?.(stepNumber)
        },
        onReflection: (reflection) => {
          currentHypothesis = reflection.working_hypothesis
          this.ui?.showThinking(reflection.working_hypothesis)
          options.onReflection?.(reflection)
        },
        onToolResult: (toolName, toolResult) => {
          this.ui?.addTimelineStep({
            stepNumber: currentStepNumber,
            hypothesis: currentHypothesis,
            toolName,
            toolOutput: toolResult
          })
          options.onToolResult?.(toolName, toolResult)
        },
        onDone: (res) => {
          options.onDone?.(res)
        }
      })

      // Retained so the "Copy for AI" brief can include the agent's conclusion.
      this.lastInvestigation = result

      if (this.ui) {
        this.ui.showPrescription({
          diagnosis: result.diagnosis,
          rootCause: result.rootCause,
          fix: result.fix || '',
          confidence: result.confidence,
          filesToModify: result.filesToModify,
          debugContext: result.debugContext,
          debugRoute: result.debugRoute
        })
      }
      return result
    } catch (err: any) {
      if (this.ui) {
        this.ui.showPrescription({
          diagnosis: `AI Investigation failed: ${err.message || 'Unknown error'}`,
          rootCause: err.message?.includes('API key') || err.message?.includes('401') || err.message?.includes('404')
            ? `LLM Authentication/Configuration error: ${err.message}. Check your API key or chosen model in the config bar.`
            : (err.message || 'Execution error during Re-Act investigation'),
          confidence: 0,
          fix: ''
        })
      }
      throw err
    } finally {
      this.syncUIStatus()
    }
  }

  public syncUIStatus(): void {
    if (!this.ui) return

    this.ui.ensureHostAttached?.()

    const errors = this.controller.getConsoleEntries().filter((e) => e.level === 'error')
    const failedNet = this.controller.getNetworkRecords().filter((r) => r.isFailed)
    const slowNet = this.controller.getNetworkRecords().filter((r) => r.isSlow && !r.isFailed)
    const allProblemNet = this.controller.getNetworkRecords().filter((r) => r.isFailed || r.isSlow)
    const memory = this.controller.getMemorySnapshot()

    this.ui.updatePillStatus(errors.length, failedNet.length, slowNet.length, false)
    this.ui.updateTriage({
      errors: errors,
      slowRequests: allProblemNet,
      memory: memory
        ? {
            usedMB: Math.round((memory.usedJSHeapSize || 0) / (1024 * 1024)),
            totalMB: Math.round((memory.totalJSHeapSize || 0) / (1024 * 1024))
          }
        : undefined
    })

    // Sync full-stack causal topology graph
    const graph = this.controller.getCausalGraph()
    this.ui.updateCausalGraph(graph)

    // Sync Errors Matrix & Histogram
    this.ui.updateErrors()

    // Sync Docker telemetry & live container logs
    this.ui.updateDocker()
  }

  private async handleAutoTrigger(): Promise<void> {
    if (this.isAutoInvestigating) return
    this.isAutoInvestigating = true

    try {
      await this.investigate('Autonomous diagnosis triggered by uncaught runtime exception.')
    } finally {
      this.isAutoInvestigating = false
    }
  }

  public getMcpTabId(): string | undefined {
    return this.mcpTabId
  }

  private async mcpFetch(
    port: number,
    path: string,
    init: { method?: string; body?: any; timeoutMs?: number } = {}
  ): Promise<any> {
    if (this.options.mcpProxyFetch) {
      return await this.options.mcpProxyFetch(path, init)
    }

    const controller = new AbortController()
    const timeoutMs = init.timeoutMs ?? 3000
    const timer = setTimeout(() => controller.abort(), timeoutMs)
    if (path.startsWith('/commands')) {
      this.mcpPollAbort = controller
    }

    try {
      const res = await fetch(`http://127.0.0.1:${port}${path}`, {
        method: init.method || 'GET',
        headers: init.body !== undefined ? { 'Content-Type': 'application/json' } : undefined,
        body: init.body !== undefined ? JSON.stringify(init.body) : undefined,
        signal: controller.signal
      })
      if (!res.ok) return null
      return await res.json().catch(() => null)
    } finally {
      clearTimeout(timer)
    }
  }

  private connectToMCPBridge(port = 9229): void {
    if (typeof window === 'undefined') return
    const tabId = this.mcpTabId || `tab_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`
    this.mcpTabId = tabId

    const syncTelemetry = async () => {
      try {
        const state = this.controller.getSnapshot()
        const sessionDebugPrompt = this.getSessionDebugPrompt()
        const payload = {
          tabId,
          type: 'TELEMETRY_SYNC',
          state: {
            ...state,
            sessionDebugPrompt,
            unifiedPrompt: sessionDebugPrompt,
            serializedXml: this.controller.serialize(),
            diagnosticMatrix: this.controller.getDiagnosticMatrix(),
            interactionsHuman: this.controller.getInteractionReplayHuman()
          }
        }
        await this.mcpFetch(port, '/telemetry', { method: 'POST', body: payload, timeoutMs: 2500 }).catch(() => null)
      } catch {
        // MCP bridge is optional
      }
    }

    void syncTelemetry()

    if (!this.mcpSyncInterval) {
      this.mcpSyncInterval = setInterval(() => {
        void syncTelemetry()
      }, 3000)
    }

    if (!this.mcpPollActive) {
      this.mcpPollActive = true
      void this.runMCPCommandLoop(port, tabId)
    }

    try {
      window.addEventListener('error', () => setTimeout(() => void syncTelemetry(), 100))
      window.addEventListener('unhandledrejection', () => setTimeout(() => void syncTelemetry(), 100))
    } catch {
      // Ignore in non-browser environments
    }
  }

  private async runMCPCommandLoop(port: number, tabId: string): Promise<void> {
    let backoffMs = 0
    while (this.mcpPollActive) {
      if (backoffMs > 0) {
        await new Promise((r) => setTimeout(r, backoffMs))
        if (!this.mcpPollActive) break
      }

      try {
        const data = await this.mcpFetch(
          port,
          `/commands?tabId=${encodeURIComponent(tabId)}&wait=15000`,
          { method: 'GET', timeoutMs: 20000 }
        )

        if (!this.mcpPollActive) break

        if (!data) {
          backoffMs = backoffMs ? Math.min(backoffMs * 2, 8000) : 1500
          continue
        }

        backoffMs = 0
        const commands: any[] = Array.isArray(data.commands) ? data.commands : []
        for (const cmd of commands) {
          const startedAt = Date.now()
          let resultPayload: any
          try {
            const execRes = this.options.onExecuteMCPCommand
              ? await this.options.onExecuteMCPCommand(cmd)
              : await this.executeLocalCommand(cmd)

            resultPayload = {
              commandId: cmd.commandId,
              tabId,
              ok: execRes?.ok !== false,
              result: execRes?.ok === false ? undefined : execRes?.result,
              error: execRes?.ok === false ? execRes?.error : undefined,
              executionMode: execRes?.executionMode || 'page-eval',
              durationMs: Date.now() - startedAt
            }
          } catch (err: any) {
            resultPayload = {
              commandId: cmd.commandId,
              tabId,
              ok: false,
              error: err?.message || String(err),
              durationMs: Date.now() - startedAt
            }
          }

          await this.mcpFetch(port, '/command-result', {
            method: 'POST',
            body: resultPayload,
            timeoutMs: 4000
          }).catch(() => null)
        }
      } catch {
        if (!this.mcpPollActive) break
        backoffMs = backoffMs ? Math.min(backoffMs * 2, 8000) : 1500
      }
    }
  }

  private async executeLocalCommand(cmd: any): Promise<{ ok: boolean; result?: any; error?: string; executionMode: string }> {
    const safeSerialize = (val: any, depth = 0, seen = new WeakSet()): any => {
      if (val === null || val === undefined) return val
      const t = typeof val
      if (t === 'string' || t === 'number' || t === 'boolean') return val
      if (t === 'bigint') return `${val.toString()}n`
      if (t === 'symbol' || t === 'function') return `[${t}: ${val.name || 'anonymous'}]`
      if (val instanceof Error) return { name: val.name, message: val.message, stack: val.stack }
      if (typeof Element !== 'undefined' && val instanceof Element) {
        return {
          tag: val.tagName.toLowerCase(),
          id: val.id || undefined,
          className: typeof val.className === 'string' ? val.className : undefined,
          text: (val.textContent || '').trim().slice(0, 200)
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
      return { ok: true, result: this.controller.getSnapshot(), executionMode: 'csp-safe-inspector' }
    }

    if (cmd.type === 'QUERY_DOM' && cmd.selector) {
      const nodes = Array.from(document.querySelectorAll(cmd.selector)).slice(0, 30)
      return { ok: true, result: safeSerialize(nodes), executionMode: 'csp-safe-inspector' }
    }

    const code = String(cmd.code || cmd.expression || '').trim()
    if (cmd.type === 'INSPECT' || /^[a-zA-Z_$][\w$]*(\.[a-zA-Z_$][\w$]*|\[\d+\])*$/.test(code)) {
      const inspected = runCspSafeInspector(code)
      if (inspected.matched) {
        return { ok: true, result: inspected.value, executionMode: 'csp-safe-inspector' }
      }
    }

    try {
      const AsyncFunction = Object.getPrototypeOf(async function () {}).constructor
      let fn: Function
      try {
        fn = new AsyncFunction(`return (${code})`)
      } catch {
        fn = new AsyncFunction(code)
      }
      const raw = await fn()
      return { ok: true, result: safeSerialize(raw), executionMode: 'page-eval' }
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
      return {
        ok: false,
        error: msg,
        executionMode: 'page-eval'
      }
    }
  }

  public peekEasterEgg(character?: 'pikachu' | 'gengar' | 'charizard' | 'bulbasaur' | 'ryu' | 'spiderman' | 'doctor'): void {
    this.ui?.getPixelEasterEgg()?.peek(character as any, true)
  }

  public destroy(): void {
    if (DrDebug.globalInstance === this) {
      DrDebug.globalInstance = undefined
    }
    if (typeof window !== 'undefined' && (window as any).__DR_DEBUG__ === this) {
      delete (window as any).__DR_DEBUG__
    }
    if (this.syncInterval) {
      clearInterval(this.syncInterval)
      this.syncInterval = undefined
    }
    if (this.mcpSyncInterval) {
      clearInterval(this.mcpSyncInterval)
      this.mcpSyncInterval = undefined
    }
    this.mcpPollActive = false
    this.mcpPollAbort?.abort()
    this.mcpPollAbort = undefined
    if (this.mcpSocket) {
      this.mcpSocket.close()
      this.mcpSocket = undefined
    }
    this.controller.destroy()
    this.ui?.destroy()
  }
}

// Auto-bootstrap via <script> tag attributes (when explicitly configured)
if (typeof document !== 'undefined' && typeof window !== 'undefined') {
  const currentScript = document.currentScript as HTMLScriptElement | null
  if (currentScript && currentScript.dataset) {
    const dataset = currentScript.dataset
    if (dataset.autoInit === 'true' || dataset.drDebug !== undefined || (dataset.model && dataset.autoInit !== 'false')) {
      const instance = new DrDebug({
        model: dataset.model,
        apiKey: dataset.apiKey,
        baseURL: dataset.baseUrl,
        autoInvestigate: dataset.autoInvestigate === 'true',
        language: dataset.lang || 'en-US'
      })
      ;(window as any).drDebug = instance
    }
  }
}
