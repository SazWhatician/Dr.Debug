import { MockLLMClient } from '@dr-debug/llms'
import { beforeEach, describe, expect, it } from 'vitest'
import { DrDebug } from '../src/index.js'

describe('DrDebug (Master Integration Suite)', () => {
  beforeEach(() => {
    document.body.innerHTML = ''
  })

  it('runs an end-to-end investigation and renders the timeline + prescription in Shadow DOM HUD', async () => {
    const mockResponses = [
      // Step 1: LLM decides to inspect error #0
      {
        content: null,
        toolCalls: [
          {
            id: 'call_1',
            type: 'function' as const,
            function: {
              name: 'inspect_error',
              arguments: JSON.stringify({
                evaluation_previous_goal: 'Starting investigation.',
                working_hypothesis: 'Uncaught TypeError in UserProfile component due to missing props.',
                memory: 'Observed 1 uncaught error.',
                next_goal: 'Inspect error #0 stack trace.',
                action: {
                  name: 'inspect_error',
                  arguments: { errorIndex: 0 }
                }
              })
            }
          }
        ]
      },
      // Step 2: LLM concludes with done
      {
        content: null,
        toolCalls: [
          {
            id: 'call_2',
            type: 'function' as const,
            function: {
              name: 'done',
              arguments: JSON.stringify({
                evaluation_previous_goal: 'Error inspection confirmed TypeError on line 42.',
                working_hypothesis: 'User data array is undefined on initial mount.',
                memory: 'Verified stack trace in UserProfile.tsx:42',
                next_goal: 'Provide defensive null check patch.',
                action: {
                  name: 'done',
                  arguments: {
                    diagnosis: 'UserProfile crashes when user list is undefined.',
                    rootCause: 'Component attempts to .map() over uninitialized state.',
                    fix: '--- a/UserProfile.tsx\n+++ b/UserProfile.tsx\n- users.map(u => u.name)\n+ (users || []).map(u => u.name)',
                    confidence: 0.99,
                    filesToModify: ['src/UserProfile.tsx']
                  }
                }
              })
            }
          }
        ]
      }
    ]

    const mockLLM = new MockLLMClient(mockResponses)
    const doctor = new DrDebug({
      llmClient: mockLLM,
      enableUI: true
    })

    // Simulate an uncaught error in page
    console.error('TypeError: Cannot read properties of undefined (reading "map") at UserProfile.tsx:42:15')

    // Run investigation
    const diagnosis = await doctor.investigate('Why is UserProfile crashing?')

    // Verify Diagnosis Result
    expect(diagnosis.status).toBe('resolved')
    expect(diagnosis.diagnosis).toContain('UserProfile crashes')
    expect(diagnosis.rootCause).toContain('uninitialized state')
    expect(diagnosis.fix).toContain('(users || []).map')

    // Verify Shadow DOM HUD updates
    const ui = doctor.getUI()
    expect(ui).toBeDefined()

    const shadow = ui?.getShadowRoot()
    const stepCards = shadow?.querySelectorAll('.dr-debug-step-card')
    expect(stepCards?.length).toBe(2)

    const prescriptionCard = shadow?.querySelector('.dr-debug-prescription-card')
    expect(prescriptionCard).toBeDefined()
    expect(prescriptionCard?.textContent).toContain('UserProfile crashes')
    expect(prescriptionCard?.textContent).toContain('src/UserProfile.tsx')

    doctor.destroy()
    expect(document.getElementById('dr-debug-root')).toBeNull()
  })

  it('supports on-device LiteRTClient instantiation by default', () => {
    const doctor = new DrDebug({
      liteRT: {
        modelName: 'gemma-2b-it',
        device: 'webgpu'
      },
      enableUI: false
    })

    expect(doctor.getController()).toBeDefined()
    expect(doctor.getCore()).toBeDefined()

    doctor.destroy()
  })

  it('executes MCP browser commands via runMCPCommandLoop with async, circular, DOM, BigInt, and CSP-safe handling', async () => {
    document.body.innerHTML = '<header id="hero-header">Dr Debug Header</header>'
    const postedResults: any[] = []
    let commandQueue: any[] = [
      {
        commandId: 'cmd_async_circ',
        type: 'EVAL',
        expression: '(() => { const o = { big: 42n, el: document.getElementById("hero-header") }; o.self = o; return o })()'
      },
      {
        commandId: 'cmd_promise',
        type: 'EVAL',
        expression: 'Promise.resolve({ ok: true, count: 3n })'
      },
      {
        commandId: 'cmd_inspect',
        type: 'INSPECT',
        expression: 'document.title'
      },
      {
        commandId: 'cmd_dom',
        type: 'QUERY_DOM',
        selector: '#hero-header'
      }
    ]

    let deliveredBatch = false
    const doctor = new DrDebug({
      enableUI: false,
      enableDocker: false,
      mcpProxyFetch: async (path, init) => {
        if (path.startsWith('/commands')) {
          if (!deliveredBatch) {
            deliveredBatch = true
            const batch = commandQueue
            commandQueue = []
            return { commands: batch }
          }
          await new Promise((r) => setTimeout(r, 20))
          return { commands: [] }
        }
        if (path === '/command-result' && init?.body) {
          postedResults.push(init.body)
        }
        return { status: 'ok' }
      }
    })

    // Replace first expression with valid JS (not TS type annotation)
    // Wait until all 4 command results are posted
    const deadline = Date.now() + 2000
    while (postedResults.length < 4 && Date.now() < deadline) {
      await new Promise((r) => setTimeout(r, 15))
    }
    doctor.destroy()

    expect(postedResults).toHaveLength(4)
    expect(postedResults[0]).toMatchObject({
      commandId: 'cmd_async_circ',
      ok: true,
      result: {
        big: '42n',
        self: '[Circular]',
        el: { tag: 'header', id: 'hero-header', text: 'Dr Debug Header' }
      }
    })
    expect(postedResults[1]).toMatchObject({
      commandId: 'cmd_promise',
      ok: true,
      result: { ok: true, count: '3n' }
    })
    expect(postedResults[2]).toMatchObject({
      commandId: 'cmd_inspect',
      ok: true,
      executionMode: 'csp-safe-inspector'
    })
    expect(postedResults[3]).toMatchObject({
      commandId: 'cmd_dom',
      ok: true,
      executionMode: 'csp-safe-inspector'
    })
    expect(postedResults[3].result[0]).toMatchObject({
      tag: 'header',
      id: 'hero-header',
      text: 'Dr Debug Header'
    })
  })
})
