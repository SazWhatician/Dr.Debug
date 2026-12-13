import { execSync } from 'node:child_process'
import * as fs from 'node:fs'
import * as http from 'node:http'
import * as path from 'node:path'
import type { BrowserCommand, BrowserCommandResult, BrowserTabTelemetry, MCPRequest, MCPResponse } from './types.js'
import type { DockerBridge } from './DockerBridge.js'

export class MCPTransport {
  private server: http.Server | null = null
  private port: number
  private sessions: Map<string, BrowserTabTelemetry> = new Map()
  private dockerBridge?: DockerBridge
  private isSharedClient = false
  private syncTimer: NodeJS.Timeout | null = null
  private commandQueues: Map<string, BrowserCommand[]> = new Map()
  private commandWaiters: Map<
    string,
    { resolve: (cmds: BrowserCommand[]) => void; timer: NodeJS.Timeout }
  > = new Map()
  private pendingResults: Map<
    string,
    {
      resolve: (res: BrowserCommandResult) => void
      reject: (err: Error) => void
      timer: NodeJS.Timeout
      tabId: string
    }
  > = new Map()
  private activePollers: Map<string, number> = new Map()

  constructor(port = 9229, dockerBridge?: DockerBridge) {
    this.port = port
    this.dockerBridge = dockerBridge
  }

  public setDockerBridge(dockerBridge: DockerBridge): void {
    this.dockerBridge = dockerBridge
  }

  private readJsonBody(req: http.IncomingMessage, maxBytes = 2 * 1024 * 1024): Promise<any> {
    return new Promise((resolve, reject) => {
      let size = 0
      const chunks: Buffer[] = []
      req.on('data', (chunk: Buffer | string) => {
        const buf = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk)
        size += buf.length
        if (size > maxBytes) {
          req.destroy()
          reject(new Error('Payload too large'))
          return
        }
        chunks.push(buf)
      })
      req.on('end', () => {
        try {
          resolve(JSON.parse(Buffer.concat(chunks).toString('utf8') || '{}'))
        } catch (err: any) {
          reject(new Error(err?.message || 'Invalid JSON'))
        }
      })
      req.on('error', reject)
    })
  }

  public start(
    onRequest: (req: MCPRequest) => Promise<MCPResponse>,
    onStateUpdate?: (tabId: string, state: any) => void
  ): Promise<void> {
    return new Promise((resolve, reject) => {
      try {
        this.server = http.createServer(async (req, res) => {
          // CORS headers for browser and IDE access
          res.setHeader('Access-Control-Allow-Origin', '*')
          res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS')
          res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization')

          if (req.method === 'OPTIONS') {
            res.writeHead(204)
            res.end()
            return
          }

          const url = req.url || '/'

          // 1. Browser Telemetry Ingestion (POST /telemetry or POST /browser)
          if (req.method === 'POST' && (url.startsWith('/telemetry') || url.startsWith('/browser'))) {
            let body = ''
            req.on('data', (chunk) => {
              body += chunk
            })
            req.on('end', () => {
              try {
                const msg = JSON.parse(body)
                const tabId = msg.tabId || `tab_${Date.now()}`
                if (msg.state) {
                  this.sessions.set(tabId, {
                    tabId,
                    url: msg.state?.pageContext?.url || 'Unknown',
                    title: msg.state?.pageContext?.title || 'Unknown Page',
                    lastSeen: Date.now(),
                    stateSnapshot: msg.state
                  })
                  onStateUpdate?.(tabId, msg.state)
                }
                const hasPendingCommands = (this.commandQueues.get(tabId)?.length || 0) > 0
                res.writeHead(200, { 'Content-Type': 'application/json' })
                res.end(JSON.stringify({ status: 'ok', tabId, hasPendingCommands }))
              } catch (err: any) {
                res.writeHead(400, { 'Content-Type': 'application/json' })
                res.end(JSON.stringify({ error: err.message }))
              }
            })
            return
          }

          // 1b. In-Place Extension Auto-Updater (POST /update-extension)
          if (req.method === 'POST' && url.startsWith('/update-extension')) {
            try {
              const result = await this.handleLocalExtensionUpdate()
              res.writeHead(200, { 'Content-Type': 'application/json' })
              res.end(JSON.stringify(result))
            } catch (err: any) {
              res.writeHead(500, { 'Content-Type': 'application/json' })
              res.end(JSON.stringify({ status: 'error', message: err?.message || 'Update failed' }))
            }
            return
          }

          // 1c. Telemetry Sessions Sharing (GET /sessions)
          if (req.method === 'GET' && (url === '/sessions' || url === '/sessions/')) {
            res.writeHead(200, { 'Content-Type': 'application/json' })
            res.end(JSON.stringify(Array.from(this.sessions.values())))
            return
          }

          // 1d. Browser Command Long-Poll (GET /commands?tabId=...&wait=15000)
          if (req.method === 'GET' && url.startsWith('/commands')) {
            const parsedUrl = new URL(url, `http://127.0.0.1:${this.port}`)
            const tabId = parsedUrl.searchParams.get('tabId')
            if (!tabId) {
              res.writeHead(400, { 'Content-Type': 'application/json' })
              res.end(JSON.stringify({ error: 'Missing tabId query param' }))
              return
            }

            const waitMs = Math.max(0, Math.min(25000, parseInt(parsedUrl.searchParams.get('wait') || '15000', 10) || 0))
            this.activePollers.set(tabId, Date.now())
            const existingSession = this.sessions.get(tabId)
            if (existingSession) existingSession.lastSeen = Date.now()

            const queued = this.commandQueues.get(tabId)
            if (queued && queued.length > 0) {
              this.commandQueues.delete(tabId)
              res.writeHead(200, { 'Content-Type': 'application/json' })
              res.end(JSON.stringify({ commands: queued }))
              return
            }

            if (waitMs === 0) {
              res.writeHead(200, { 'Content-Type': 'application/json' })
              res.end(JSON.stringify({ commands: [] }))
              return
            }

            // Supersede any stale open poll for the same tab
            const prevWaiter = this.commandWaiters.get(tabId)
            if (prevWaiter) {
              clearTimeout(prevWaiter.timer)
              this.commandWaiters.delete(tabId)
              prevWaiter.resolve([])
            }

            let settled = false
            const finish = (commands: BrowserCommand[]) => {
              if (settled) return
              settled = true
              const current = this.commandWaiters.get(tabId)
              if (current?.resolve === finish) {
                clearTimeout(current.timer)
                this.commandWaiters.delete(tabId)
              }
              if (!res.writableEnded) {
                res.writeHead(200, { 'Content-Type': 'application/json' })
                res.end(JSON.stringify({ commands }))
              }
            }

            const timer = setTimeout(() => finish([]), waitMs)
            this.commandWaiters.set(tabId, { resolve: finish, timer })
            req.on('close', () => finish([]))
            return
          }

          // 1e. Browser Command Result Callback (POST /command-result)
          if (req.method === 'POST' && url.startsWith('/command-result')) {
            try {
              const result = (await this.readJsonBody(req)) as BrowserCommandResult
              if (!result?.commandId) {
                res.writeHead(400, { 'Content-Type': 'application/json' })
                res.end(JSON.stringify({ error: 'Missing commandId' }))
                return
              }
              const pending = this.pendingResults.get(result.commandId)
              if (pending) {
                clearTimeout(pending.timer)
                this.pendingResults.delete(result.commandId)
                pending.resolve(result)
              }
              res.writeHead(200, { 'Content-Type': 'application/json' })
              res.end(JSON.stringify({ status: 'ok', matched: Boolean(pending) }))
            } catch (err: any) {
              res.writeHead(400, { 'Content-Type': 'application/json' })
              res.end(JSON.stringify({ error: err?.message || 'Invalid result payload' }))
            }
            return
          }

          // 1f. Internal Shared-Client Command Relay (POST /command-dispatch)
          if (req.method === 'POST' && url.startsWith('/command-dispatch')) {
            // Block browser-originated requests; only local MCP clients without Origin may dispatch
            if (req.headers.origin) {
              res.writeHead(403, { 'Content-Type': 'application/json' })
              res.end(JSON.stringify({ error: 'Browser-origin command dispatch is forbidden' }))
              return
            }
            try {
              const body = await this.readJsonBody(req)
              const result = await this.sendCommandToBrowser(body.command, body.targetTabId)
              res.writeHead(200, { 'Content-Type': 'application/json' })
              res.end(JSON.stringify(result))
            } catch (err: any) {
              res.writeHead(500, { 'Content-Type': 'application/json' })
              res.end(JSON.stringify({ ok: false, error: err?.message || 'Dispatch failed' }))
            }
            return
          }

          // 2. MCP JSON-RPC Endpoint (POST / or POST /mcp)
          if (req.method === 'POST') {
            let body = ''
            req.on('data', (chunk) => {
              body += chunk
            })
            req.on('end', async () => {
              try {
                const mcpReq = JSON.parse(body) as MCPRequest
                const mcpRes = await onRequest(mcpReq)
                res.writeHead(200, { 'Content-Type': 'application/json' })
                res.end(JSON.stringify(mcpRes))
              } catch (err: any) {
                res.writeHead(200, { 'Content-Type': 'application/json' })
                res.end(
                  JSON.stringify({
                    jsonrpc: '2.0',
                    id: null,
                    error: { code: -32700, message: err.message || 'Parse error' }
                  })
                )
              }
            })
            return
          }

          // 3. Docker Endpoints
          if (url.startsWith('/docker/')) {
            if (!this.dockerBridge) {
              res.writeHead(503, { 'Content-Type': 'application/json' })
              res.end(JSON.stringify({ error: 'Docker bridge not initialized on MCP daemon' }))
              return
            }

            // A. Docker Status
            if (url === '/docker/status') {
              res.writeHead(200, { 'Content-Type': 'application/json' })
              res.end(JSON.stringify(this.dockerBridge.getStatus()))
              return
            }

            // B. Docker Containers
            if (url === '/docker/containers') {
              await this.dockerBridge.refreshContainers()
              res.writeHead(200, { 'Content-Type': 'application/json' })
              res.end(JSON.stringify(this.dockerBridge.getContainers()))
              return
            }

            // C. Docker Logs Query
            if (url.startsWith('/docker/logs')) {
              try {
                const parsedUrl = new URL(url, `http://localhost:${this.port}`)
                const container = parsedUrl.searchParams.get('container') || undefined
                const level = (parsedUrl.searchParams.get('level') as any) || undefined
                const grep = parsedUrl.searchParams.get('grep') || undefined
                const tailStr = parsedUrl.searchParams.get('tail')
                const tail = tailStr ? parseInt(tailStr, 10) : 50

                const logs = this.dockerBridge.getLogs({ container, level, grep, tail })
                res.writeHead(200, { 'Content-Type': 'application/json' })
                res.end(JSON.stringify(logs))
              } catch (err: any) {
                res.writeHead(400, { 'Content-Type': 'application/json' })
                res.end(JSON.stringify({ error: err.message }))
              }
              return
            }

            // D. Real-Time Docker Event & Log SSE Stream
            if (url === '/docker/stream') {
              req.socket?.setKeepAlive(true, 10000)
              req.socket?.setNoDelay(true)
              req.socket?.setTimeout(0)

              res.writeHead(200, {
                'Content-Type': 'text/event-stream; charset=utf-8',
                'Cache-Control': 'no-cache, no-transform',
                Connection: 'keep-alive',
                'X-Accel-Buffering': 'no',
                'Access-Control-Allow-Origin': '*',
                'Access-Control-Allow-Headers': 'Content-Type, Authorization'
              })
              res.flushHeaders?.()

              // Send initial state immediately
              const initPayload = {
                type: 'INIT',
                status: this.dockerBridge.getStatus(),
                containers: this.dockerBridge.getContainers(),
                recentLogs: this.dockerBridge.getLogs({ tail: 30 })
              }
              res.write(`data: ${JSON.stringify(initPayload)}\n\n`)

              const onLog = (entry: any) => {
                res.write(`data: ${JSON.stringify({ type: 'LOG', entry })}\n\n`)
              }

              const onContainers = (containers: any) => {
                res.write(`data: ${JSON.stringify({ type: 'CONTAINERS', containers })}\n\n`)
              }

              this.dockerBridge.on('log', onLog)
              this.dockerBridge.on('containers', onContainers)

              // Heartbeat keep-alive every 10s
              const heartbeat = setInterval(() => {
                res.write(`: ping\n\n`)
              }, 10000)

              req.on('close', () => {
                clearInterval(heartbeat)
                this.dockerBridge?.off('log', onLog)
                this.dockerBridge?.off('containers', onContainers)
              })
              return
            }
          }

          // 4. Health & Discovery (GET /)
          if (req.method === 'GET') {
            res.writeHead(200, { 'Content-Type': 'application/json' })
            res.end(
              JSON.stringify({
                name: 'Dr. Debug MCP Server',
                status: 'running',
                sessions: Array.from(this.sessions.keys()),
                docker: this.dockerBridge ? this.dockerBridge.getStatus() : { isAvailable: false },
                timestamp: Date.now()
              })
            )
            return
          }

          res.writeHead(404)
          res.end('Not Found')
        })

        this.server.on('error', async (err: any) => {
          if (err.code === 'EADDRINUSE') {
            this.isSharedClient = true
            // Check if existing listener is Dr. Debug daemon
            try {
              const res = await fetch(`http://127.0.0.1:${this.port}/`).catch(() => null)
              if (res && res.ok) {
                const info: any = await res.json().catch(() => null)
                if (info && info.name?.includes('Dr. Debug')) {
                  process.stderr.write(`ℹ️ Port ${this.port} is already hosted by Dr. Debug. Connecting to shared telemetry bridge (multi-session mode).\n`)
                  this.startSharedSync()
                  resolve()
                  return
                }
              }
            } catch {
              // ignore
            }
            process.stderr.write(`⚠️ Port ${this.port} is already in use by another process. Operating in dedicated MCP STDIO mode.\n`)
            resolve()
            return
          }
          reject(err)
        })

        this.server.listen(this.port, '127.0.0.1', () => {
          resolve()
        })
      } catch (err) {
        reject(err)
      }
    })
  }

  private resolveTargetSession(targetTabId?: string): BrowserTabTelemetry | undefined {
    const now = Date.now()
    if (targetTabId) {
      return this.sessions.get(targetTabId)
    }
    const candidates = Array.from(this.sessions.values()).filter((s) => now - s.lastSeen < 60_000)
    if (candidates.length === 0) return undefined

    candidates.sort((a, b) => {
      const aPolling = now - (this.activePollers.get(a.tabId) || 0) < 35_000 ? 1 : 0
      const bPolling = now - (this.activePollers.get(b.tabId) || 0) < 35_000 ? 1 : 0
      if (aPolling !== bPolling) return bPolling - aPolling
      return b.lastSeen - a.lastSeen
    })
    return candidates[0]
  }

  public async sendCommandToBrowser(command: any, targetTabId?: string): Promise<BrowserCommandResult> {
    const timeoutMs = Math.max(1000, Math.min(60_000, Number(command?.timeoutMs) || 15_000))

    // Multi-session shared client: forward execution to the primary daemon owning this.port
    if (this.isSharedClient) {
      const controller = new AbortController()
      const timer = setTimeout(() => controller.abort(), timeoutMs + 3000)
      try {
        const res = await fetch(`http://127.0.0.1:${this.port}/command-dispatch`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ command, targetTabId }),
          signal: controller.signal
        })
        const data: any = await res.json().catch(() => ({}))
        if (!res.ok) {
          throw new Error(data?.error || `Shared daemon dispatch failed (HTTP ${res.status})`)
        }
        return data as BrowserCommandResult
      } finally {
        clearTimeout(timer)
      }
    }

    const session = this.resolveTargetSession(targetTabId)
    if (!session) {
      throw new Error(
        targetTabId
          ? `Dr. Debug tab "${targetTabId}" is not connected.`
          : 'No active Dr. Debug browser tab connected to execute script. Open your application with Dr. Debug active.'
      )
    }

    const commandId = `cmd_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`
    const normalized: BrowserCommand = {
      commandId,
      tabId: session.tabId,
      type: command?.type || 'EVAL',
      code: typeof command === 'string' ? command : command?.code ?? command?.script ?? command?.expression,
      expression: command?.expression,
      selector: command?.selector,
      timeoutMs,
      createdAt: Date.now()
    }

    return new Promise<BrowserCommandResult>((resolve, reject) => {
      const timer = setTimeout(() => {
        this.pendingResults.delete(commandId)
        const q = this.commandQueues.get(session.tabId)
        if (q) {
          const remaining = q.filter((item) => item.commandId !== commandId)
          if (remaining.length > 0) this.commandQueues.set(session.tabId, remaining)
          else this.commandQueues.delete(session.tabId)
        }
        const lastPoll = this.activePollers.get(session.tabId)
        const pollHint = lastPoll
          ? `Last command poll was ${Math.round((Date.now() - lastPoll) / 1000)}s ago.`
          : 'Tab has not opened the /commands channel (update extension/SDK or check CSP).'
        reject(new Error(`Browser command timed out after ${timeoutMs}ms on tab ${session.tabId}. ${pollHint}`))
      }, timeoutMs)

      this.pendingResults.set(commandId, { resolve, reject, timer, tabId: session.tabId })

      const waiter = this.commandWaiters.get(session.tabId)
      if (waiter) {
        clearTimeout(waiter.timer)
        this.commandWaiters.delete(session.tabId)
        waiter.resolve([normalized])
      } else {
        const queue = this.commandQueues.get(session.tabId) || []
        if (queue.length >= 25) queue.shift()
        queue.push(normalized)
        this.commandQueues.set(session.tabId, queue)
      }
    })
  }

  public async handleLocalExtensionUpdate(): Promise<{ status: string; message: string }> {
    const url = 'https://dr-debug.vercel.app/dr-debug-extension.zip'
    let targetDir = process.cwd()
    if (fs.existsSync(path.resolve(targetDir, 'release/chrome-extension'))) {
      targetDir = path.resolve(targetDir, 'release/chrome-extension')
    } else if (fs.existsSync(path.resolve(targetDir, 'packages/extension/dist'))) {
      targetDir = path.resolve(targetDir, 'packages/extension/dist')
    }
    const tempZip = path.resolve(targetDir, `dr-debug-update-${Date.now()}.zip`)

    const res = await fetch(url)
    if (!res.ok) {
      throw new Error(`Failed to download update package: HTTP ${res.status}`)
    }
    const arrayBuffer = await res.arrayBuffer()
    await fs.promises.writeFile(tempZip, Buffer.from(arrayBuffer))

    try {
      if (process.platform === 'win32') {
        execSync(`powershell -Command "Expand-Archive -Path '${tempZip}' -DestinationPath '${targetDir}' -Force"`, {
          stdio: 'ignore'
        })
      } else {
        execSync(`unzip -o -q "${tempZip}" -d "${targetDir}"`, { stdio: 'ignore' })
      }
    } finally {
      if (fs.existsSync(tempZip)) {
        try {
          fs.unlinkSync(tempZip)
        } catch {
          // ignore
        }
      }
    }

    return { status: 'ok', message: 'Dr. Debug Extension updated successfully to latest release.' }
  }

  public getSessions(): Map<string, BrowserTabTelemetry> {
    return this.sessions
  }

  private startSharedSync(): void {
    const sync = async () => {
      try {
        const res = await fetch(`http://127.0.0.1:${this.port}/sessions`).catch(() => null)
        if (res && res.ok) {
          const sessions: BrowserTabTelemetry[] = await res.json().catch(() => [])
          for (const s of sessions) {
            this.sessions.set(s.tabId, s)
          }
        }
      } catch {
        // ignore
      }
    }
    sync()
    this.syncTimer = setInterval(sync, 2500)
  }

  public stop(): Promise<void> {
    for (const waiter of this.commandWaiters.values()) {
      clearTimeout(waiter.timer)
      waiter.resolve([])
    }
    this.commandWaiters.clear()
    for (const pending of this.pendingResults.values()) {
      clearTimeout(pending.timer)
      pending.reject(new Error('MCP transport stopped'))
    }
    this.pendingResults.clear()
    this.commandQueues.clear()
    if (this.syncTimer) {
      clearInterval(this.syncTimer)
      this.syncTimer = null
    }
    return new Promise((resolve) => {
      if (this.server) {
        this.server.close(() => {
          this.server = null
          resolve()
        })
      } else {
        resolve()
      }
    })
  }
}
