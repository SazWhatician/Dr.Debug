import { beforeEach, describe, expect, it, vi } from 'vitest'
import {
  DownloadMetricsService,
  formatDownloadCount
} from '../src/services/DownloadMetricsService.js'

describe('DownloadMetricsService', () => {
  beforeEach(() => {
    localStorage.clear()
    vi.restoreAllMocks()
  })

  it('formats download counts correctly across thresholds', () => {
    expect(formatDownloadCount(4)).toBe('4')
    expect(formatDownloadCount(450)).toBe('450')
    expect(formatDownloadCount(1250)).toBe('1,250+')
    expect(formatDownloadCount(9999)).toBe('9,999+')
    expect(formatDownloadCount(12500)).toBe('12.5k+')
  })

  it('returns baseline fallback when cache is empty and network is unavailable', async () => {
    vi.spyOn(global, 'fetch').mockRejectedValue(new Error('Network offline'))
    const service = new DownloadMetricsService()
    const metrics = await service.fetchMetrics()

    expect(metrics.total).toBeGreaterThanOrEqual(4)
    expect(metrics.github).toBe(0)
  })

  it('correctly aggregates GitHub Releases and baseline counts without calling CounterAPI', async () => {
    const fetchSpy = vi.spyOn(global, 'fetch').mockImplementation((url: any) => {
      const urlStr = String(url)
      if (urlStr.includes('api.github.com')) {
        return Promise.resolve({
          ok: true,
          json: async () => [
            {
              assets: [
                { name: 'dr-debug-extension.zip', download_count: 500 },
                { name: 'dr-debug.standalone.min.js', download_count: 300 }
              ]
            }
          ]
        } as any)
      }
      return Promise.reject(new Error('Unknown url'))
    })

    const service = new DownloadMetricsService()
    const metrics = await service.fetchMetrics()

    // 500 (gh) + 300 (gh) + 4 (baseline) = 804
    expect(metrics.github).toBe(800)
    expect(metrics.web).toBe(0)
    expect(metrics.total).toBe(804)
    expect(fetchSpy.mock.calls.some(([u]) => String(u).includes('api.counterapi.dev'))).toBe(false)
  })

  it('optimistically increments count on download click without calling CounterAPI', async () => {
    const service = new DownloadMetricsService()
    localStorage.setItem(
      'dr_debug_metrics_cache_v2',
      JSON.stringify({ total: 4, github: 0, npm: 0, web: 0, timestamp: Date.now() })
    )

    const fetchSpy = vi.spyOn(global, 'fetch')

    const newTotal = await service.recordDownloadClick()
    expect(newTotal).toBe(5)
    expect(service.getCachedMetrics()?.total).toBe(5)
    expect(fetchSpy).not.toHaveBeenCalled()
  })
})
