# Dr. Debug — Engineering & Intelligence Upgrade Roadmap

> Target: Elevate **Dr. Debug** from a `6.5/10` prototype with stubbed edges to an `8.5+/10` production-grade autonomous browser debugging & observability system.  
> Progress: **1 / 12** items completed (`Tier 1 #1` shipped & verified across `34` test suites / `180` passing tests).

---

## Tier 1: Finish or Remove Stubbed Features (Credibility Fixes)

- [x] **1. Real Two-Way Browser Command Execution (`drdebug_execute_script`)** — **Completed (2026-12-13)**
  - **Files:** `packages/mcp/src/types.ts`, `packages/mcp/src/transport.ts`, `packages/mcp/src/tools.ts`, `packages/mcp/src/server.ts`, `packages/dr-debug/src/DrDebug.ts`, `packages/extension/src/bridgeProtocol.ts`, `packages/extension/src/content.ts`, `packages/extension/src/bridge.ts`, `packages/extension/src/background.ts`
  - **Previous gap:** `sendCommandToBrowser()` in `transport.ts` returned a hardcoded `{ status: 'acknowledged' }` stub without executing anything in the browser tab.
  - **Implemented upgrade:**
    - Added `BrowserCommand` / `BrowserCommandResult` and HTTP long-polling (`GET /commands?tabId=...&wait=15000`) + callback (`POST /command-result`) with `hasPendingCommands` hint on `POST /telemetry`.
    - Added shared-client relay (`POST /command-dispatch`) so secondary MCP instances forward commands to the daemon owning port `9229`, bound HTTP strictly to `127.0.0.1`, capped JSON bodies at 2 MB, and blocked browser `Origin` headers with `HTTP 403`.
    - Replaced blind `sessions[0]` lookup with active-tab freshness sorting (`resolveTargetSession`: prefers tabs polling `/commands` within 35s, ignores tabs stale `> 60s`).
    - Wired `DrDebug.ts` → `content.ts` → `bridge.ts` → `background.ts` using `sender.tab.id` and `chrome.scripting.executeScript({ world: 'MAIN' })`, plus CSP-safe inspector (`INSPECT`, `QUERY_DOM`, `GET_STATE`, `document.querySelector` fallback) and `safeSerialize()` for `BigInt`, DOM `Element`, circular objects, and Promises.

- [ ] **2. Wire Production SourceMap Resolution into Runtime Errors**
  - **Files:** `packages/extension/src/sourcemaps/SourceMapResolver.ts`, `packages/controller/src/interceptors/console.ts`, `packages/extension/src/background.ts`, `packages/ui/src/components/ErrorDashboardView.ts`
  - **Current gap:** `SourceMapResolver` is tested in isolation (`sourcemap.test.ts`) and never imported anywhere in runtime telemetry.
  - **Upgrade:** Fetch `.map` files via `background.ts` (avoiding page CORS restrictions), resolve minified top `parsedStack` frames back to original TypeScript/TSX file paths and line/column numbers, and attach demangled frames to `ConsoleEntry`.

- [ ] **3. Make `LiteRTClient` Honest or Actually Run WebGPU Locally**
  - **Files:** `packages/llms/src/LiteRTClient.ts`, `packages/ui/src/components/SettingsModal.ts`, `README.md`
  - **Current gap:** Without an injected `engine`, `fallbackInference()` returns a mock `<tool_call>` for `tools[0]` with `{}` while UI/README advertise built-in local WebGPU inference.
  - **Upgrade:** Either integrate a real in-browser runtime (`@mediapipe/tasks-genai` or `@mlc-ai/web-llm`) behind `LiteRTClient`, or fail/warn explicitly when no local WebGPU engine is loaded instead of emitting synthetic tool calls.

- [ ] **4. Generate Valid, Applicable Unified Diffs in `PatchEngine`**
  - **Files:** `packages/core/src/patch/PatchEngine.ts`
  - **Current gap:** `toUnifiedDiff()` wraps raw code with an invalid `@@ -1,0 +1,0 @@` header, and `validatePatch()` only checks for `--- `, `+++ `, and `@@` substrings.
  - **Upgrade:** Require real hunk line ranges or structured search/replace blocks and validate actual `-`/`+`/context line counts so generated diffs cleanly pass `git apply --check`.

- [ ] **5. Harden `execute_javascript` Core Tool**
  - **Files:** `packages/core/src/tools/execute_javascript.ts`
  - **Current gap:** Tool description claims *"timeout protection"* but runs synchronous `new Function(...)` with no timeout and breaks under strict `unsafe-eval` CSP.
  - **Upgrade:** Add `Promise.race` timeout handling for async expressions, reuse safe circular/DOM serialization, and surface explicit CSP fallback guidance (routing through the extension/bridge when available).

---

## Tier 2: Raise Diagnostic Intelligence Level (IQ Upgrades)

- [ ] **6. Upgrade Temporal Correlation to Semantic + Trace-Aware Causal Graphs**
  - **Files:** `packages/controller/src/serializer.ts` (`computeCorrelations`, `buildCausalErrorGraph`), `packages/core/src/tools/find_correlations.ts`
  - **Current gap:** Correlation relies solely on timestamp proximity (`-1s` to `+3.5s` Docker→HTTP, `0–4s` HTTP→console), and `findCorrelationsTool` ignores its `timeframeMs` argument.
  - **Upgrade:**
    - Add semantic matching alongside timestamps: correlate URL path/route tokens, HTTP statuses, `X-Request-Id` / `traceparent` headers, JSON error keys, and Docker traceback endpoint mentions.
    - Link pre-error user gestures (`InteractionEvent` within 2s before a failed fetch) into `CausalErrorGraph` to identify which UI action triggered the cascade.
    - Honor `args.timeframeMs` in `findCorrelationsTool`.

- [ ] **7. Upgrade Re-Act Orchestration, Parallel Tool Calls & Evidence Calibration**
  - **Files:** `packages/core/src/DrDebugCore.ts`, `packages/core/src/prompts/system_prompt.ts`, `packages/core/src/types.ts`
  - **Current gap:** `DrDebugCore` processes only `response.toolCalls[0]` (ignoring parallel tool calls), hardcodes generic fallback conclusions (`confidence: 0.9`) when models stop early, and `system_prompt.ts` pushes premature `done` calls after 1–2 steps.
  - **Upgrade:**
    - Execute all emitted `response.toolCalls` concurrently (`Promise.all`) per reasoning turn.
    - Replace hardcoded `0.9`/`0.92` fallback confidence with evidence-weighted scoring across corroborated layers, returning `status: 'unresolved'` when no verifiable root cause was confirmed.
    - Add token-budgeted memory compaction across steps (deduplicate repeated tool results, preserve full failed payloads and app stack frames while pruning `200 OK` chatter).

- [ ] **8. Deepen `LocalDiagnosticEngine` Cross-Substrate Inference**
  - **Files:** `packages/core/src/analysis/LocalDiagnosticEngine.ts`
  - **Current gap:** Deterministic offline triage mostly inspects individual regex patterns per stream without cross-checking JSON payloads or SQL/layout/memory signals.
  - **Upgrade:** Match missing response JSON keys in `responseBodyPreview` against `TypeError: Cannot read properties of undefined (reading '...')` frames, and surface `SQLQueryCorrelator` (N+1 patterns), `MemoryInterceptor` (`trendMBPerMin`), and `LayoutInspector` findings in `analyze()`.

- [ ] **9. Fix React Hook Lifecycle & Expose Real Framework Snapshots to Tools**
  - **Files:** `packages/controller/src/interceptors/framework.ts`, `packages/core/src/tools/query_framework_state.ts`
  - **Current gap:** `hookReact()` monkey-patches `window.__REACT_DEVTOOLS_GLOBAL_HOOK__.onCommitFiberRoot` without restoring it in `destroy()`, and `queryFrameworkStateTool` ignores `controller.getSnapshot().framework`.
  - **Upgrade:** Restore original `onCommitFiberRoot` in `destroy()`, capture component tree/prop snapshots around uncaught exceptions, and wire `queryFrameworkStateTool` to inspect `DebugController` component snapshots and store diffs.

---

## Tier 3: Production Hygiene & DevTools Quietness

- [ ] **10. Scope Extension Injection & Eliminate Idle `:9229` Polling Noise**
  - **Files:** `packages/extension/manifest.json`, `packages/extension/public/manifest.json`, `packages/extension/src/content.ts`, `packages/dr-debug/src/DrDebug.ts`
  - **Current gap:** Injecting on `<all_urls>` at `document_start` and hitting `http://127.0.0.1:9229` on every page generates DevTools `ERR_CONNECTION_REFUSED` noise when no MCP daemon is active.
  - **Upgrade:** Default to origin allowlist / explicit tab opt-in (`localhost` / `127.0.0.1` active by default, public sites enabled via popup toggle), and back off or probe `:9229` through `background.ts` rather than noisy page-level console failures.

---

## Tier 4: Real Proof & Bloat Cleanup

- [ ] **11. Add Reproducible Token Benchmarks & Real Chrome Extension E2E Tests**
  - **Files:** `scripts/benchmark-tokens.ts` *(new)*, `test/e2e/extension.spec.ts` *(new)*
  - **Current gap:** Token reduction claims lack an automated benchmark script, and most tests rely on `happy-dom` + mocked `fetch`.
  - **Upgrade:** Benchmark actual token/byte sizes across raw telemetry dumps vs. `<debug_state>` XML vs. Ponytail briefs on real failure fixtures, and add a Playwright E2E test loading the built MV3 extension against a real failing Node server.

- [ ] **12. Trim Credibility-Hurting Bloat & Align `README.md` Claims**
  - **Files:** `packages/ui/src/components/PixelEasterEgg.ts`, `packages/ui/src/components/pokemonSprites.ts`, `packages/ui/src/components/VoiceDebugger.ts`, `packages/ui/src/components/AudioChimes.ts`, `README.md`
  - **Current gap:** Novelty UI extras inflate bundle size and distract from core systems engineering, while `README.md` uses unverified marketing numbers (`zero overhead`, `40x reduction`).
  - **Upgrade:** Remove or optionalize novelty HUD features from core bundles and update `README.md` to cite verified benchmarks and implemented capabilities.
