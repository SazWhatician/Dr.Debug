import { DrDebug } from 'dr-debug'
import { BridgeLLMClient } from './BridgeLLMClient.js'
import { type BridgePush, newRequestId, PUSH, REQ, RES } from './bridgeProtocol.js'

/**
 * MAIN-world content script: the interceptors need to patch the page's own
 * `console` and `fetch`, which is only possible from here. MAIN world has no
 * `chrome.*`, so settings and LLM calls go through the ISOLATED bridge.
 */
export class ContentScriptBridge {
  private instance?: DrDebug
  private llmClient = new BridgeLLMClient()
  private pendingBridgeCleanups: Set<() => void> = new Set()

  public init(): void {
    if (typeof window === 'undefined' || this.instance) return

    this.listenForPushes()

    // Boot immediately so telemetry capture starts at document_start; the LLM
    // client works regardless of whether a key is saved yet, because the worker
    // resolves credentials per request.
    this.bootInstance()

    void this.applySettings()
    void this.syncDockerState()
  }

  private async requestSettings(): Promise<Record<string, any>> {
    return new Promise((resolve) => {
      const id = newRequestId()
      const timer = setTimeout(() => {
        window.removeEventListener('message', onMessage)
        resolve({})
      }, 1200)

      const onMessage = (event: MessageEvent) => {
        if (event.source !== window) return
        const data = event.data
        if (!data || data.source !== RES || data.id !== id) return
        clearTimeout(timer)
        window.removeEventListener('message', onMessage)
        resolve(data.ok ? data.result || {} : {})
      }

      window.addEventListener('message', onMessage)
      window.postMessage({ source: REQ, id, op: 'GET_SETTINGS' }, '*')
    })
  }

  private async requestDockerState(): Promise<any> {
    return new Promise((resolve) => {
      const id = newRequestId()
      const timer = setTimeout(() => {
        window.removeEventListener('message', onMessage)
        resolve(null)
      }, 1500)

      const onMessage = (event: MessageEvent) => {
        if (event.source !== window) return
        const data = event.data
        if (!data || data.source !== RES || data.id !== id) return
        clearTimeout(timer)
        window.removeEventListener('message', onMessage)
        resolve(data.ok ? data.result : null)
      }

      window.addEventListener('message', onMessage)
      window.postMessage({ source: REQ, id, op: 'GET_DOCKER_STATE' }, '*')
    })
  }

  private async proxyDockerFetch(endpoint: string, params?: any): Promise<any> {
    return new Promise((resolve) => {
      const id = newRequestId()
      const timer = setTimeout(() => {
        window.removeEventListener('message', onMessage)
        resolve(null)
      }, 3000)

      const onMessage = (event: MessageEvent) => {
        if (event.source !== window) return
        const data = event.data
        if (!data || data.source !== RES || data.id !== id) return
        clearTimeout(timer)
        window.removeEventListener('message', onMessage)
        resolve(data.ok ? data.result : null)
      }

      window.addEventListener('message', onMessage)
      window.postMessage({ source: REQ, id, op: 'DOCKER_FETCH', payload: { endpoint, params } }, '*')
    })
  }

  private async proxyMcpFetch(
    path: string,
    init?: { method?: string; body?: any; timeoutMs?: number }
  ): Promise<any> {
    return new Promise((resolve) => {
      const id = newRequestId()
      const bridgeTimeout = (init?.timeoutMs ?? 15000) + 5000
      const cleanup = () => {
        clearTimeout(timer)
        window.removeEventListener('message', onMessage)
        this.pendingBridgeCleanups.delete(cleanup)
      }
      const timer = setTimeout(() => {
        cleanup()
        resolve(null)
      }, bridgeTimeout)

      const onMessage = (event: MessageEvent) => {
        if (event.source !== window) return
        const data = event.data
        if (!data || data.source !== RES || data.id !== id) return
        cleanup()
        resolve(data.ok ? data.result : null)
      }

      this.pendingBridgeCleanups.add(cleanup)
      window.addEventListener('message', onMessage)
      window.postMessage({ source: REQ, id, op: 'MCP_FETCH', payload: { path, init } }, '*')
    })
  }

  private async requestExecuteCommand(command: any): Promise<any> {
    return new Promise((resolve) => {
      const id = newRequestId()
      const bridgeTimeout = Math.max(5000, (Number(command?.timeoutMs) || 15000) + 2000)
      const cleanup = () => {
        clearTimeout(timer)
        window.removeEventListener('message', onMessage)
        this.pendingBridgeCleanups.delete(cleanup)
      }
      const timer = setTimeout(() => {
        cleanup()
        resolve({ ok: false, error: 'Extension bridge timed out executing command' })
      }, bridgeTimeout)

      const onMessage = (event: MessageEvent) => {
        if (event.source !== window) return
        const data = event.data
        if (!data || data.source !== RES || data.id !== id) return
        cleanup()
        resolve(data.ok ? data.result : { ok: false, error: data.error || 'Command bridge failed' })
      }

      this.pendingBridgeCleanups.add(cleanup)
      window.addEventListener('message', onMessage)
      window.postMessage({ source: REQ, id, op: 'EXECUTE_MCP_COMMAND', payload: { command } }, '*')
    })
  }

  private async syncDockerState(attempt = 0): Promise<void> {
    const state = await this.requestDockerState()
    if (state) {
      this.handleDockerEvent(state)
      return
    }

    if (attempt < 4) {
      setTimeout(() => void this.syncDockerState(attempt + 1), 500 * (attempt + 1))
    }
  }

  private handleDockerEvent(data: any): void {
    if (!data) return
    const controller = this.instance?.getController()
    if (!controller) return

    const dockerClient = controller.getDockerBridgeClient()
    if (dockerClient) {
      dockerClient.handleEvent(data)
    }

    if (data.type === 'INIT') {
      if (data.containers) controller.setDockerContainers(data.containers)
      if (Array.isArray(data.recentLogs)) {
        data.recentLogs.forEach((l: any) => {
          controller.pushDockerLog(l.containerName, l.message, l.stream, l.timestamp, l.level)
        })
      }
    } else if (data.type === 'CONTAINERS') {
      if (data.containers) controller.setDockerContainers(data.containers)
    } else if (data.type === 'LOG' && data.entry) {
      controller.pushDockerLog(
        data.entry.containerName,
        data.entry.message,
        data.entry.stream,
        data.entry.timestamp,
        data.entry.level
      )
    }

    this.instance?.getUI()?.updateDocker()
  }

  /**
   * Decides whether to route through the worker-backed LLM or stay on the
   * offline engine, based on whether a key is actually saved.
   */
  private async applySettings(attempt = 0): Promise<void> {
    const settings = await this.requestSettings()
    if (!this.instance) return

    if (settings.hasApiKey) {
      this.instance.updateLLMConfig({ llmClient: this.llmClient, ...settings })
      this.instance.getUI()?.updateSettings(settings)
      return
    }

    // chrome.storage.local gets wiped when the unpacked extension is reloaded.
    // Recover saved settings from page localStorage and re-push them to the
    // background worker so the key survives extension rebuilds.
    if (!settings.hasApiKey) {
      try {
        const raw = localStorage.getItem('dr_debug_settings')
        if (raw) {
          const local = JSON.parse(raw)
          if (local.apiKey) {
            // Re-push the full settings to chrome.storage.local via the bridge
            await this.llmClient.saveSettings(local)
            this.instance.updateLLMConfig({ llmClient: this.llmClient, ...local })
            this.instance.getUI()?.updateSettings({
              ...local,
              hasApiKey: true,
              apiKeyMasked: '••••••••' + local.apiKey.slice(-4),
              apiKey: undefined  // Don't leak key into the UI state
            })
            return
          }
        }
      } catch {
        // localStorage may be unavailable (incognito, etc.)
      }
    }

    if (settings.provider || settings.theme) {
      this.instance.getUI()?.updateSettings(settings)
    }

    // This script and the ISOLATED bridge both load at document_start with no
    // guaranteed order, and the service worker may still be waking, so the first
    // ask can go unanswered. Retry briefly rather than silently staying offline.
    if (attempt < 4) {
      setTimeout(() => void this.applySettings(attempt + 1), 400 * (attempt + 1))
    }
  }

  private listenForPushes(): void {
    window.addEventListener('message', (event: MessageEvent) => {
      if (event.source !== window) return
      const data = event.data as BridgePush | undefined
      if (!data || data.source !== PUSH) return

      switch (data.event) {
        case 'TOGGLE_UI':
          this.instance?.getUI()?.toggleCockpit()
          break
        case 'INVESTIGATE':
          this.instance?.getUI()?.openCockpit()
          void this.instance?.investigate(data.payload?.goal)
          break
        case 'SETTINGS_CHANGED':
          void this.applySettings()
          break
        case 'DOCKER_EVENT':
          this.handleDockerEvent(data.payload)
          break
        case 'RECENTER_PILL':
          this.instance?.getUI()?.recenterPill()
          break
      }
    })
  }

  private bootInstance(): void {
    if (this.instance) return
    // Always attach this.llmClient (BridgeLLMClient) so that all LLM queries,
    // credential handling, and connection tests route through the background
    // worker where CSP connect-src and CORS do not apply.
    this.instance = new DrDebug({
      enableUI: true,
      enableMCP: true,
      llmClient: this.llmClient,
      mcpProxyFetch: (path, init) => this.proxyMcpFetch(path, init),
      onExecuteMCPCommand: (command) => this.requestExecuteCommand(command),
      onSaveSettings: (settings) => {
        void this.llmClient.saveSettings(settings)
      },
      onTestConnection: async (settings) => {
        return await this.llmClient.testConnection(settings)
      }
    })
    ;(window as any).__DR_DEBUG__ = this.instance

    // Connect controller's proxy fetch to the extension background bridge
    const controller = this.instance.getController()
    controller.setDockerProxyFetch((endpoint, params) => this.proxyDockerFetch(endpoint, params))
  }

  public getInstance(): DrDebug | undefined {
    return this.instance
  }

  public destroy(): void {
    for (const cleanup of Array.from(this.pendingBridgeCleanups)) {
      cleanup()
    }
    this.instance?.destroy()
    this.instance = undefined
  }
}

if (typeof window !== 'undefined' && typeof document !== 'undefined') {
  if (!(window as any).__DR_DEBUG_BRIDGE__) {
    const bridge = new ContentScriptBridge()
    bridge.init()
    ;(window as any).__DR_DEBUG_BRIDGE__ = bridge
  }
}
