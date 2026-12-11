declare const chrome: any
import { type ErrorChimeProfile, ERROR_CHIME_OPTIONS } from './AudioChimes.js'
import { type EasterEggCharacter } from './PixelEasterEgg.js'
import { DownloadMetricsService, formatDownloadCount } from '../services/DownloadMetricsService.js'


export type DrDebugTheme = 'dr-debug' | 'minimal-glass' | 'monotone-skeuomorphic' | 'windows-xp' | 'arcade-8bit'

export const VALID_DR_DEBUG_THEMES: DrDebugTheme[] = [
  'dr-debug',
  'minimal-glass',
  'monotone-skeuomorphic',
  'windows-xp',
  'arcade-8bit'
]

export function normalizeDrDebugTheme(theme?: string | null): DrDebugTheme {
  if (!theme) return 'dr-debug'
  const clean = theme.toLowerCase().trim()
  if (VALID_DR_DEBUG_THEMES.includes(clean as DrDebugTheme)) {
    return clean as DrDebugTheme
  }
  return 'dr-debug'
}

export interface SettingsData {
  provider: 'groq' | 'openai' | 'gemini' | 'litert'
  apiKey?: string
  hasApiKey?: boolean
  apiKeyMasked?: string
  baseURL?: string
  model?: string
  theme?: DrDebugTheme
  soundEnabled?: boolean
  errorChime?: ErrorChimeProfile
  enableUI?: boolean
  autoInvestigate?: boolean
}

export interface SettingsModalOptions {
  onSave: (settings: SettingsData) => void
  onTestConnection: (settings: SettingsData) => Promise<{ success: boolean; message: string }>
  onThemeChange?: (theme: DrDebugTheme) => void
  onSoundChange?: (enabled: boolean) => void
  onErrorChimeChange?: (chime: ErrorChimeProfile) => void
  onTestChime?: (chime: ErrorChimeProfile) => void
  onPeekEasterEgg?: (character?: EasterEggCharacter) => void
  getCurrentTheme?: () => DrDebugTheme
  initialSettings?: SettingsData
}

export class SettingsModal {
  private element: HTMLElement
  private themeSelect!: HTMLSelectElement
  private soundSelect!: HTMLSelectElement
  private soundToggleBtn!: HTMLButtonElement
  private errorChimeSelect!: HTMLSelectElement
  private testChimeBtn!: HTMLButtonElement
  private isSoundEnabled = true
  private providerSelect!: HTMLSelectElement
  private apiKeyInput!: HTMLInputElement
  private apiKeyGroup!: HTMLElement
  private baseURLInput!: HTMLInputElement
  private modelInput!: HTMLInputElement
  private statusMessage!: HTMLElement
  private testBtn!: HTMLButtonElement
  private saveBtn!: HTMLButtonElement
  private isVisible = false
  private hasSavedApiKey = false

  constructor(private options: SettingsModalOptions) {
    this.element = document.createElement('div')
    this.element.className = 'dr-debug-settings-overlay'
    this.element.style.display = 'none'

    this.render()
    this.loadInitialSettings(options.initialSettings)
  }

  public getElement(): HTMLElement {
    return this.element
  }

  public show(): void {
    if (this.options.getCurrentTheme) {
      this.setTheme(this.options.getCurrentTheme())
    } else {
      try {
        const saved = localStorage.getItem('dr_debug_theme')
        if (saved) this.setTheme(normalizeDrDebugTheme(saved))
      } catch {
        // ignore
      }
    }
    this.isVisible = true
    this.element.style.display = 'flex'
    this.refreshDownloadMetrics(true)
  }

  public hide(): void {
    this.isVisible = false
    this.element.style.display = 'none'
  }

  public toggle(): void {
    if (this.isVisible) this.hide()
    else this.show()
  }

  public setTheme(theme: DrDebugTheme): void {
    const valid = normalizeDrDebugTheme(theme)
    if (this.themeSelect) {
      this.themeSelect.value = valid
    }
    const peekerGroup = this.element.querySelector('#dr-debug-peeker-preview-group') as HTMLElement
    if (peekerGroup) {
      peekerGroup.style.display = valid === 'arcade-8bit' ? 'block' : 'none'
    }
  }

  public getTheme(): DrDebugTheme {
    return normalizeDrDebugTheme(this.themeSelect?.value)
  }

  public setSoundEnabled(enabled: boolean): void {
    this.isSoundEnabled = enabled
    if (this.soundSelect) this.soundSelect.value = enabled ? 'enabled' : 'muted'
    if (this.soundToggleBtn) {
      this.soundToggleBtn.innerHTML = enabled ? '🔔 Sound: Enabled' : '🔕 Sound: Muted'
      this.soundToggleBtn.style.color = enabled ? '#34d399' : '#94a3b8'
    }
  }

  public getSoundEnabled(): boolean {
    return this.isSoundEnabled
  }

  public setErrorChime(chime: ErrorChimeProfile): void {
    if (this.errorChimeSelect) {
      this.errorChimeSelect.value = chime
    }
  }

  public getErrorChime(): ErrorChimeProfile {
    return (this.errorChimeSelect?.value as ErrorChimeProfile) || 'warp-drop'
  }

  public updateSettings(settings: Partial<SettingsData> & { hasApiKey?: boolean; apiKeyMasked?: string }): void {
    if (!settings) return
    if (settings.theme) this.setTheme(normalizeDrDebugTheme(settings.theme))
    if (settings.soundEnabled !== undefined) {
      this.setSoundEnabled(settings.soundEnabled)
    }
    if (settings.errorChime && this.errorChimeSelect) {
      this.errorChimeSelect.value = settings.errorChime
    }
    if (settings.provider && this.providerSelect) {
      this.providerSelect.value = settings.provider
      this.handleProviderChange()
    }
    if (settings.hasApiKey !== undefined) {
      this.hasSavedApiKey = Boolean(settings.hasApiKey)
    }
    if (settings.apiKey) {
      this.apiKeyInput.value = settings.apiKey
      this.hasSavedApiKey = true
    } else if (this.hasSavedApiKey) {
      this.apiKeyInput.placeholder = settings.apiKeyMasked || '•••••••• (Configured via Extension)'
    }
    if (settings.model && this.modelInput) {
      this.modelInput.value = settings.model
    }
    if (settings.baseURL !== undefined && this.baseURLInput) {
      this.baseURLInput.value = settings.baseURL
    }
  }

  private render(): void {
    this.element.innerHTML = `
      <div class="dr-debug-settings-modal">
        <div class="dr-debug-settings-header">
          <div class="dr-debug-settings-title">
            <span>Dr. Debug · AI Engine Settings</span>
          </div>
          <button class="dr-debug-close-btn" id="dr-debug-settings-close">✕</button>
        </div>

        <div class="dr-debug-settings-body">
          <div class="dr-debug-settings-groupbox">
            <div class="dr-debug-settings-groupbox-title">Display &amp; Audio</div>
            <div class="dr-debug-form-group">
              <label class="dr-debug-form-label">Cockpit Theme</label>
              <select class="dr-debug-form-select" id="dr-debug-theme">
                <option value="dr-debug" selected>Dr.Debug (Original Obsidian Cyan)</option>
                <option value="arcade-8bit">🕹️ Arcade 8-Bit (Retro Quest &amp; Peeking Fighters)</option>
                <option value="minimal-glass">Windows XP (Luna Blue Retro)</option>
                <option value="monotone-skeuomorphic">Monotone Skeuomorphism (Dark Studio)</option>
              </select>
            </div>
            <div class="dr-debug-form-group" id="dr-debug-peeker-preview-group" style="display: none; margin-top: -4px; margin-bottom: 12px;">
              <label class="dr-debug-form-label" style="font-size: 10px; color: #ffe600; margin-bottom: 4px;">🎮 Pop Out 8-Bit Easter Egg (Arcade Theme):</label>
              <div style="display: flex; flex-wrap: wrap; gap: 4px;">
                <button type="button" class="dr-debug-btn-outline dr-debug-btn-peeker-test" data-char="pikachu" style="padding: 2px 6px; font-size: 10px; cursor: pointer; border-radius: 4px;">⚡ Pikachu</button>
                <button type="button" class="dr-debug-btn-outline dr-debug-btn-peeker-test" data-char="gengar" style="padding: 2px 6px; font-size: 10px; cursor: pointer; border-radius: 4px;">👻 Gengar</button>
                <button type="button" class="dr-debug-btn-outline dr-debug-btn-peeker-test" data-char="charizard" style="padding: 2px 6px; font-size: 10px; cursor: pointer; border-radius: 4px;">🔥 Charizard</button>
                <button type="button" class="dr-debug-btn-outline dr-debug-btn-peeker-test" data-char="bulbasaur" style="padding: 2px 6px; font-size: 10px; cursor: pointer; border-radius: 4px;">🍃 Bulbasaur</button>
                <button type="button" class="dr-debug-btn-outline dr-debug-btn-peeker-test" data-char="ryu" style="padding: 2px 6px; font-size: 10px; cursor: pointer; border-radius: 4px;">🥋 Ryu</button>
                <button type="button" class="dr-debug-btn-outline dr-debug-btn-peeker-test" data-char="spiderman" style="padding: 2px 6px; font-size: 10px; cursor: pointer; border-radius: 4px;">🕷️ Spidey</button>
              </div>
            </div>
            <div class="dr-debug-form-group">
              <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:4px;">
                <label class="dr-debug-form-label" style="margin-bottom:0;">Tactile Audio HUD</label>
                <button type="button" id="dr-debug-btn-sound-toggle" class="dr-debug-btn-outline" style="flex: 0 0 auto; padding: 1px 6px; font-size: 9.5px; height: 18px; line-height: 1; border-radius: 4px; cursor: pointer;">
                  🔔 Sound: Enabled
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
                  ▶ Preview Chime
                </button>
              </div>
              <select class="dr-debug-form-select" id="dr-debug-error-chime">
                <option value="warp-drop" selected>1. Warp Drop (Default · 880Hz Slide)</option>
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
                <option value="groq" selected>Groq LPU (Ultra-Fast · openai/gpt-oss-120b)</option>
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
              <span class="dr-debug-downloads-pill" id="dr-debug-hud-downloads">📥 4 Downloads</span>
            </div>
            <button type="button" id="dr-debug-btn-check-update" class="dr-debug-btn-update">
              <span>Check for Updates</span>
              <span class="dr-debug-update-arrow">↗</span>
            </button>
          </div>


          <div class="dr-debug-settings-footer">
            Created by <a href="https://github.com/SazWhatician" target="_blank" rel="noopener noreferrer" class="dr-debug-link-author">Saswat Mohanty (@SazWhatician)</a> · <a href="https://www.linkedin.com/in/saswat-mohanty-0a4549331/" target="_blank" rel="noopener noreferrer" class="dr-debug-link-social">LinkedIn</a>
          </div>
        </div>
      </div>
    `

    this.themeSelect = this.element.querySelector('#dr-debug-theme')!
    const handleThemeApply = () => {
      const theme = normalizeDrDebugTheme(this.themeSelect.value)
      const peekerGroup = this.element.querySelector('#dr-debug-peeker-preview-group') as HTMLElement
      if (peekerGroup) {
        peekerGroup.style.display = theme === 'arcade-8bit' ? 'block' : 'none'
      }
      this.options.onThemeChange?.(theme)
    }
    this.themeSelect.addEventListener('change', handleThemeApply)
    this.themeSelect.addEventListener('input', handleThemeApply)
    this.themeSelect.addEventListener('click', handleThemeApply)

    const peekerButtons = this.element.querySelectorAll<HTMLButtonElement>('.dr-debug-btn-peeker-test')
    peekerButtons.forEach((btn) => {
      btn.addEventListener('click', (e) => {
        e.stopPropagation()
        const char = btn.getAttribute('data-char') as EasterEggCharacter
        this.options.onPeekEasterEgg?.(char)
      })
    })

    this.soundSelect = this.element.querySelector('#dr-debug-sound')!
    this.soundToggleBtn = this.element.querySelector('#dr-debug-btn-sound-toggle')!

    const syncSoundUI = (enabled: boolean) => {
      this.isSoundEnabled = enabled
      if (this.soundSelect) this.soundSelect.value = enabled ? 'enabled' : 'muted'
      if (this.soundToggleBtn) {
        this.soundToggleBtn.innerHTML = enabled ? '🔔 Sound: Enabled' : '🔕 Sound: Muted'
        this.soundToggleBtn.style.color = enabled ? '#34d399' : '#94a3b8'
      }
      try {
        localStorage.setItem('dr_debug_sound_fx', enabled ? 'true' : 'false')
      } catch {
        // ignore
      }
      this.options.onSoundChange?.(enabled)
    }

    this.soundSelect?.addEventListener('change', () => {
      syncSoundUI(this.soundSelect.value === 'enabled')
    })

    this.soundToggleBtn?.addEventListener('click', () => {
      syncSoundUI(!this.isSoundEnabled)
    })

    this.errorChimeSelect = this.element.querySelector('#dr-debug-error-chime')!
    this.testChimeBtn = this.element.querySelector('#dr-debug-btn-test-chime')!

    this.errorChimeSelect?.addEventListener('change', () => {
      const chime = (this.errorChimeSelect.value as ErrorChimeProfile) || 'warp-drop'
      try {
        localStorage.setItem('dr_debug_error_chime', chime)
      } catch {
        // ignore
      }
      this.options.onErrorChimeChange?.(chime)
      this.options.onTestChime?.(chime)
    })

    this.testChimeBtn?.addEventListener('click', () => {
      const chime = (this.errorChimeSelect?.value as ErrorChimeProfile) || 'warp-drop'
      this.options.onTestChime?.(chime)
    })

    this.providerSelect = this.element.querySelector('#dr-debug-provider')!
    this.apiKeyInput = this.element.querySelector('#dr-debug-api-key')!
    this.apiKeyGroup = this.element.querySelector('#dr-debug-api-key-group')!
    this.modelInput = this.element.querySelector('#dr-debug-model')!
    this.baseURLInput = this.element.querySelector('#dr-debug-base-url')!
    this.statusMessage = this.element.querySelector('#dr-debug-settings-status')!
    this.testBtn = this.element.querySelector('#dr-debug-btn-test-conn')!
    this.saveBtn = this.element.querySelector('#dr-debug-btn-save-settings')!

    const closeBtn = this.element.querySelector('#dr-debug-settings-close')!
    closeBtn.addEventListener('click', () => this.hide())

    const keyHint = this.element.querySelector('#dr-debug-key-hint')!
    keyHint.addEventListener('click', () => {
      if (this.apiKeyInput.type === 'password') {
        this.apiKeyInput.type = 'text'
        keyHint.textContent = 'Hide'
      } else {
        this.apiKeyInput.type = 'password'
        keyHint.textContent = 'Show'
      }
    })

    this.providerSelect.addEventListener('change', () => this.handleProviderChange())
    this.testBtn.addEventListener('click', () => this.handleTestConnection())
    this.saveBtn.addEventListener('click', () => this.handleSave())

    const checkUpdateBtn = this.element.querySelector('#dr-debug-btn-check-update') as HTMLButtonElement | null
    checkUpdateBtn?.addEventListener('click', () => {
      if (checkUpdateBtn) this.handleCheckUpdate(checkUpdateBtn)
    })

    this.refreshDownloadMetrics(false)
  }

  private refreshDownloadMetrics(fetchRemote: boolean): void {
    const metricsService = new DownloadMetricsService()
    const cachedMetrics = metricsService.getCachedMetrics()
    const hudDownloads = this.element.querySelector('#dr-debug-hud-downloads') as HTMLElement | null
    if (hudDownloads && cachedMetrics?.total) {
      hudDownloads.textContent = `📥 ${formatDownloadCount(cachedMetrics.total)} Downloads`
    }
    if (!fetchRemote) return
    metricsService.fetchMetrics().then((metrics) => {
      if (hudDownloads && metrics?.total) {
        hudDownloads.textContent = `📥 ${formatDownloadCount(metrics.total)} Downloads`
      }
    }).catch(() => null)
  }


  private handleProviderChange(): void {
    const provider = this.providerSelect.value
    if (provider === 'groq') {
      this.apiKeyGroup.style.display = 'block'
      this.modelInput.value = 'openai/gpt-oss-120b'
      this.baseURLInput.value = 'https://api.groq.com/openai/v1'
    } else if (provider === 'openai') {
      this.apiKeyGroup.style.display = 'block'
      this.modelInput.value = 'gpt-4o'
      this.baseURLInput.value = ''
    } else if (provider === 'gemini') {
      this.apiKeyGroup.style.display = 'block'
      this.modelInput.value = 'gemini-flash-latest'
      this.baseURLInput.value = 'https://generativelanguage.googleapis.com/v1beta/openai/'
    } else if (provider === 'litert') {
      this.apiKeyGroup.style.display = 'none'
      this.modelInput.value = 'litert'
      this.baseURLInput.value = ''
    }
  }

  private async handleTestConnection(): Promise<void> {
    this.testBtn.disabled = true
    this.testBtn.textContent = 'Testing...'
    this.statusMessage.textContent = 'Testing connection with LLM endpoint...'
    this.statusMessage.style.color = '#38bdf8'

    const settings = this.getFormValues()
    if (!settings.apiKey && this.hasSavedApiKey) {
      settings.hasApiKey = true
    }
    try {
      const result = await this.options.onTestConnection(settings)
      if (result.success) {
        this.statusMessage.textContent = result.message
        this.statusMessage.style.color = '#34d399'
      } else {
        this.statusMessage.textContent = result.message
        this.statusMessage.style.color = '#fb7185'
      }
    } catch (err: any) {
      this.statusMessage.textContent = `Error: ${err.message}`
      this.statusMessage.style.color = '#fb7185'
    } finally {
      this.testBtn.disabled = false
      this.testBtn.textContent = 'Test Connection'
    }
  }

  private handleSave(): void {
    const settings = this.getFormValues()

    // Persist to page localStorage as the resilient backup.
    // This survives extension reloads/rebuilds, unlike chrome.storage.local
    // which gets wiped when an unpacked extension is reloaded.
    // The actual chrome.storage.local write happens via the bridge callback
    // (onSave → onSaveSettings → BridgeLLMClient.saveSettings).
    try {
      localStorage.setItem('dr_debug_settings', JSON.stringify(settings))
    } catch {
      // ignore (incognito, storage full, etc.)
    }

    this.options.onSave(settings)
    this.statusMessage.textContent = 'Settings saved & active!'
    this.statusMessage.style.color = '#34d399'

    setTimeout(() => {
      this.hide()
      this.statusMessage.textContent = ''
    }, 1200)
  }

  public getFormValues(): SettingsData {
    const provider = this.providerSelect.value as any
    const apiKey = this.apiKeyInput.value.trim()
    let model = this.modelInput.value.trim()
    if (!model || model === 'llama-3.3-70b-versatile') {
      model = provider === 'groq' ? 'openai/gpt-oss-120b' : provider === 'gemini' ? 'gemini-flash-latest' : 'gpt-4o'
    }
    const baseURL = this.baseURLInput.value.trim() || undefined
    const theme = normalizeDrDebugTheme(this.themeSelect?.value)
    const soundEnabled = this.soundSelect ? this.soundSelect.value === 'enabled' : this.isSoundEnabled
    const errorChime = (this.errorChimeSelect?.value as ErrorChimeProfile) || 'warp-drop'

    return {
      provider,
      apiKey: apiKey || undefined,
      hasApiKey: this.hasSavedApiKey || Boolean(apiKey),
      model,
      baseURL,
      theme,
      soundEnabled,
      errorChime,
      enableUI: true
    }
  }

  private loadInitialSettings(settings?: SettingsData): void {
    let loaded = settings

    if (!loaded) {
      try {
        const raw = localStorage.getItem('dr_debug_settings')
        if (raw) loaded = JSON.parse(raw)
      } catch {
        // ignore
      }
    }

    try {
      const savedSound = localStorage.getItem('dr_debug_sound_fx')
      if (savedSound !== null) {
        this.setSoundEnabled(savedSound !== 'false')
      }
    } catch {
      // ignore
    }

    try {
      const savedChime = localStorage.getItem('dr_debug_error_chime') as ErrorChimeProfile
      if (savedChime && this.errorChimeSelect) {
        this.errorChimeSelect.value = savedChime
      }
    } catch {
      // ignore
    }

    let themeToApply: DrDebugTheme = 'dr-debug'
    if (loaded?.theme) {
      themeToApply = normalizeDrDebugTheme(loaded.theme)
    } else {
      try {
        const savedTheme = localStorage.getItem('dr_debug_theme')
        if (savedTheme) {
          themeToApply = normalizeDrDebugTheme(savedTheme)
        }
      } catch {
        // ignore
      }
    }

    if (this.themeSelect) {
      this.themeSelect.value = themeToApply
    }
    this.options.onThemeChange?.(themeToApply)

    if (loaded) {
      if (loaded.errorChime && this.errorChimeSelect) {
        this.errorChimeSelect.value = loaded.errorChime
      }
      if (loaded.model === 'llama-3.3-70b-versatile') {
        loaded.model = 'openai/gpt-oss-120b'
      }
      if (loaded.hasApiKey) {
        this.hasSavedApiKey = true
        this.apiKeyInput.placeholder = loaded.apiKeyMasked || '•••••••• (Configured via Extension)'
      }
      if (loaded.soundEnabled !== undefined) {
        this.setSoundEnabled(Boolean(loaded.soundEnabled))
      }
      if (loaded.provider) this.providerSelect.value = loaded.provider
      if (loaded.apiKey) this.apiKeyInput.value = loaded.apiKey
      if (loaded.baseURL) this.baseURLInput.value = loaded.baseURL
      this.handleProviderChange()
      if (loaded.model) this.modelInput.value = loaded.model
      if (loaded.apiKey) this.apiKeyInput.value = loaded.apiKey
    }
  }

  private async handleCheckUpdate(btn: HTMLButtonElement): Promise<void> {
    const originalText = btn.innerHTML
    const currentVersion = '0.1.21'

    btn.disabled = true
    btn.innerHTML = `<span>Checking...</span>`
    btn.style.opacity = '0.85'

    const bannerMeta = this.element.querySelector('.dr-debug-update-meta') as HTMLElement | null

    try {
      let latestVersion = currentVersion
      try {
        const controller = new AbortController()
        const timeout = setTimeout(() => controller.abort(), 4000)
        const res = await fetch('https://api.github.com/repos/SazWhatician/Dr.Debug/releases/latest', {
          signal: controller.signal
        })
        clearTimeout(timeout)
        if (res.ok) {
          const data = await res.json()
          latestVersion = (data.tag_name || '').replace(/^v/, '').trim() || currentVersion
        }
      } catch {
        // Offline / rate limit fallback: check local daemon
        try {
          const daemonRes = await fetch('http://127.0.0.1:9229/')
          if (daemonRes.ok) {
            const daemonData = await daemonRes.json()
            if (daemonData.version) latestVersion = daemonData.version
          }
        } catch {
          // Keep currentVersion
        }
      }

      const isUpToDate = this.isVersionGreaterOrEqual(currentVersion, latestVersion)

      if (isUpToDate) {
        btn.innerHTML = `<span>✅ Up to Date</span>`
        btn.style.background = 'linear-gradient(135deg, rgba(16, 185, 129, 0.25) 0%, rgba(5, 150, 105, 0.35) 100%)'
        btn.style.borderColor = 'rgba(16, 185, 129, 0.6)'
        btn.style.color = '#34d399'

        if (bannerMeta) {
          this.element.querySelector('#dr-debug-update-status-msg')?.remove()
          const statusSpan = document.createElement('span')
          statusSpan.id = 'dr-debug-update-status-msg'
          statusSpan.className = 'dr-debug-update-status-msg up-to-date'
          statusSpan.textContent = `You're on the latest release (v${currentVersion})`
          bannerMeta.appendChild(statusSpan)
        }

        setTimeout(() => {
          btn.disabled = false
          btn.innerHTML = originalText
          btn.style.background = ''
          btn.style.borderColor = ''
          btn.style.color = ''
          btn.style.opacity = '1'
        }, 5000)
        return
      }

      // Newer version available! Transform button to 1-Click Update
      btn.disabled = false
      btn.style.opacity = '1'
      btn.style.background = 'linear-gradient(135deg, #2563eb 0%, #1d4ed8 100%)'
      btn.style.borderColor = '#60a5fa'
      btn.style.color = '#ffffff'
      btn.innerHTML = `<span>⚡ 1-Click Update</span>`

      if (bannerMeta) {
        this.element.querySelector('#dr-debug-update-status-msg')?.remove()
        const statusSpan = document.createElement('span')
        statusSpan.id = 'dr-debug-update-status-msg'
        statusSpan.className = 'dr-debug-update-status-msg update-available'
        statusSpan.textContent = `v${latestVersion} available! Click to update.`
        bannerMeta.appendChild(statusSpan)
      }

      btn.onclick = async (e) => {
        e.preventDefault()
        e.stopPropagation()
        btn.disabled = true
        btn.innerHTML = `<span>Updating...</span>`

        // Check if local daemon bridge is active
        try {
          const updateReq = await fetch('http://127.0.0.1:9229/update-extension', { method: 'POST' })
          if (updateReq.ok) {
            btn.innerHTML = `<span>✅ Updated! Reloading...</span>`
            setTimeout(() => {
              if (typeof chrome !== 'undefined' && chrome.runtime && chrome.runtime.reload) {
                chrome.runtime.reload()
              } else {
                window.location.reload()
              }
            }, 1200)
            return
          }
        } catch {
          // Daemon is offline
        }

        // Fallback: If daemon is offline, open Update Assistant drawer & trigger direct download
        btn.innerHTML = `<span>⚡ Updating Assistant Active</span>`
        const zipUrl = 'https://dr-debug.vercel.app/dr-debug-extension.zip'
        if (typeof chrome !== 'undefined' && chrome.tabs && chrome.tabs.create) {
          chrome.tabs.create({ url: zipUrl })
        } else if (typeof window !== 'undefined') {
          const dlAnchor = document.createElement('a')
          dlAnchor.href = zipUrl
          dlAnchor.download = 'dr-debug-extension.zip'
          dlAnchor.target = '_blank'
          document.body.appendChild(dlAnchor)
          dlAnchor.click()
          setTimeout(() => dlAnchor.remove(), 1200)
        }

        this.showUpdateAssistant(latestVersion)
      }
    } catch {
      btn.disabled = false
      btn.innerHTML = originalText
      btn.style.opacity = '1'
    }
  }

  private showUpdateAssistant(latestVersion: string): void {
    const existing = this.element.querySelector('#dr-debug-update-assistant')
    if (existing) {
      existing.remove()
    }

    const drawer = document.createElement('div')
    drawer.className = 'dr-debug-update-assistant'
    drawer.id = 'dr-debug-update-assistant'
    drawer.innerHTML = `
      <div class="dr-debug-update-assistant-header">
        <div class="dr-debug-update-assistant-title">
          <span class="dr-debug-assistant-icon">🚀</span>
          <strong>Dr. Debug Update Assistant (v${latestVersion})</strong>
        </div>
        <button type="button" class="dr-debug-assistant-close" id="dr-debug-close-assistant">×</button>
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
            Go to <code>chrome://extensions</code> in Chrome and click the 🔄 reload icon on Dr. Debug.
          </p>
          <button type="button" class="dr-debug-btn-open-extensions" id="dr-debug-btn-open-extensions">
            <span>Open chrome://extensions ↗</span>
          </button>
        </div>
      </div>
    `

    const contentArea = this.element.querySelector('.dr-debug-settings-content') || this.element
    contentArea.appendChild(drawer)

    drawer.querySelector('#dr-debug-close-assistant')?.addEventListener('click', () => {
      drawer.remove()
    })

    const copyBtn = drawer.querySelector('#dr-debug-btn-copy-cmd') as HTMLButtonElement | null
    const cmdText = drawer.querySelector('#dr-debug-cmd-text')
    copyBtn?.addEventListener('click', async () => {
      if (cmdText?.textContent) {
        try {
          if (navigator.clipboard) {
            await navigator.clipboard.writeText(cmdText.textContent)
          }
        } catch {
          // fallback
        }
        copyBtn.textContent = 'Copied! ✓'
        setTimeout(() => {
          copyBtn.textContent = 'Copy'
        }, 2000)
      }
    })

    const extBtn = drawer.querySelector('#dr-debug-btn-open-extensions') as HTMLButtonElement | null
    extBtn?.addEventListener('click', () => {
      const url = 'chrome://extensions'
      if (typeof chrome !== 'undefined' && chrome.tabs && chrome.tabs.create) {
        chrome.tabs.create({ url })
      } else {
        window.open(url, '_blank')
      }
    })
  }


  private isVersionGreaterOrEqual(v1: string, v2: string): boolean {
    const parts1 = v1.split('.').map(Number)
    const parts2 = v2.split('.').map(Number)
    for (let i = 0; i < Math.max(parts1.length, parts2.length); i++) {
      const p1 = parts1[i] || 0
      const p2 = parts2[i] || 0
      if (p1 > p2) return true
      if (p1 < p2) return false
    }
    return true
  }
}
