import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { NetworkInterceptor } from '../src/interceptors/network.js'

describe('NetworkInterceptor', () => {
  let interceptor: NetworkInterceptor
  let originalGlobalFetch: typeof globalThis.fetch

  beforeEach(() => {
    originalGlobalFetch = globalThis.fetch
  })

  afterEach(() => {
    if (interceptor) interceptor.destroy()
    globalThis.fetch = originalGlobalFetch
  })

  it('captures successful fetch requests with status and timing', async () => {
    const mockResponse = new Response(JSON.stringify({ user: 'DrDebug', status: 'active' }), {
      status: 200,
      headers: { 'Content-Type': 'application/json' }
    })
    globalThis.fetch = async () => mockResponse

    interceptor = new NetworkInterceptor(5)
    interceptor.init()

    const res = await window.fetch('https://api.acme.io/v1/user', {
      method: 'GET',
      headers: { Authorization: 'Bearer token123' }
    })

    expect(res.status).toBe(200)

    const records = interceptor.getRecords()
    expect(records.length).toBe(1)
    expect(records[0].url).toBe('https://api.acme.io/v1/user')
    expect(records[0].method).toBe('GET')
    expect(records[0].status).toBe(200)
    expect(records[0].isFailed).toBe(false)
    expect(records[0].requestHeaders?.['Authorization']).toBe('Bearer token123')
    expect(records[0].responseBodyPreview).toContain('"user":"DrDebug"')
  })

  it('captures failed 500 HTTP responses', async () => {
    const errorResponse = new Response('Internal Server Error', {
      status: 500,
      headers: { 'Content-Type': 'text/plain' }
    })
    globalThis.fetch = async () => errorResponse

    interceptor = new NetworkInterceptor(5)
    interceptor.init()

    await window.fetch('https://api.acme.io/v1/checkout', { method: 'POST' })

    const failed = interceptor.getFailed()
    expect(failed.length).toBe(1)
    expect(failed[0].status).toBe(500)
    expect(failed[0].isFailed).toBe(true)
    expect(failed[0].responseBodyPreview).toContain('Internal Server Error')
  })

  it('tags network/CORS failures with status 0', async () => {
    globalThis.fetch = async () => {
      throw new TypeError('Failed to fetch (CORS block)')
    }

    interceptor = new NetworkInterceptor(5)
    interceptor.init()

    await expect(
      window.fetch('https://api.external.com/metrics', { method: 'POST' })
    ).rejects.toThrow('Failed to fetch')

    const failed = interceptor.getFailed()
    expect(failed.length).toBe(1)
    expect(failed[0].status).toBe(0)
    expect(failed[0].isCORS).toBe(true)
    expect(failed[0].isFailed).toBe(true)
  })

  it('evicts oldest network calls when exceeding max capacity', async () => {
    globalThis.fetch = async () => new Response('OK', { status: 200 })

    interceptor = new NetworkInterceptor(5)
    interceptor.init()

    for (let i = 1; i <= 7; i++) {
      await window.fetch(`https://api.acme.io/items/${i}`)
    }

    const records = interceptor.getRecords()
    expect(records.length).toBe(5)
    expect(records[0].url).toBe('https://api.acme.io/items/3')
    expect(records[4].url).toBe('https://api.acme.io/items/7')
  })

  it('safely skips response cloning for Server-Sent Events (SSE) and stream responses', async () => {
    const sseResponse = new Response('data: hello\n\n', {
      status: 200,
      headers: { 'Content-Type': 'text/event-stream' }
    })
    globalThis.fetch = async () => sseResponse

    interceptor = new NetworkInterceptor(5)
    interceptor.init()

    const res = await window.fetch('https://api.openai.com/v1/chat/completions')
    expect(res.status).toBe(200)

    const records = interceptor.getRecords()
    expect(records.length).toBe(1)
    // Response body preview should remain undefined for streaming to avoid stream locking
    expect(records[0].responseBodyPreview).toBeUndefined()
  })

  it('supports third-party library re-wrapping of fetch without recursion or errors', async () => {
    globalThis.fetch = async () => new Response('OK', { status: 200 })

    interceptor = new NetworkInterceptor(5)
    interceptor.init()

    // Simulate Sentry / APM tool wrapping window.fetch
    const prevFetch = window.fetch
    let wrappedCallCount = 0
    window.fetch = async function (...args: any[]) {
      wrappedCallCount++
      return prevFetch.apply(this, args as any)
    }

    const res = await window.fetch('https://api.acme.io/data')
    expect(res.status).toBe(200)
    expect(wrappedCallCount).toBe(1)

    const records = interceptor.getRecords()
    expect(records.length).toBe(1)
    expect(records[0].url).toBe('https://api.acme.io/data')
  })

  it('bypasses Dr. Debug internal daemon and self-metrics endpoints', async () => {
    globalThis.fetch = async () => new Response('Gone', { status: 410 })

    interceptor = new NetworkInterceptor(10)
    interceptor.init()

    await window.fetch('http://localhost:9229/telemetry', { method: 'POST' })
    await window.fetch('http://127.0.0.1:9229/')
    await window.fetch('https://api.github.com/repos/SazWhatician/Dr.Debug/releases')
    await window.fetch('https://api.npmjs.org/downloads/point/last-year/@dr-debug/mcp')
    await window.fetch('https://api.counterapi.dev/v1/dr-debug/downloads')

    expect(interceptor.getRecords()).toHaveLength(0)
  })
})
