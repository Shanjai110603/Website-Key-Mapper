import { ElementPickedPayload } from '@/types/messages';
import { Mapping, Profile, DEFAULT_UNIVERSAL_PROFILE, ShortcutDefinition } from '@/types/storage';
import { storageRepo } from '@/core/storage/storageRepo';
import { createShortcutFromKeyboardEvent } from '@/core/shortcuts/keyNormalizer';
import { testLocatorInDom } from '@/core/locator/validator';
import { logger } from '@/core/diagnostics/logger';

function escapeHtml(str: string): string {
  if (!str) return '';
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#039;');
}

export class AssignModal {
  private hostEl: HTMLElement | null = null;
  private shadowRoot: ShadowRoot | null = null;
  private payload: ElementPickedPayload | null = null;
  private recordedShortcut: ShortcutDefinition | null = null;
  private isRecording = false;
  private onSaveCallback: (() => void) | null = null;
  private escapeHandler: ((e: KeyboardEvent) => void) | null = null;

  public show(payload: ElementPickedPayload, onSave?: () => void): void {
    this.payload = payload;
    this.onSaveCallback = onSave || null;
    this.recordedShortcut = null;
    this.isRecording = false;

    this.destroy();
    this.render();
  }

  public destroy(): void {
    if (this.escapeHandler) {
      window.removeEventListener('keydown', this.escapeHandler, true);
      this.escapeHandler = null;
    }
    if (this.hostEl && this.hostEl.parentNode) {
      this.hostEl.parentNode.removeChild(this.hostEl);
    }
    this.hostEl = null;
    this.shadowRoot = null;
    this.isRecording = false;
  }

  private render(): void {
    if (!this.payload) return;

    this.hostEl = document.createElement('div');
    this.hostEl.id = 'assign-key-modal-host';
    this.hostEl.style.position = 'fixed';
    this.hostEl.style.top = '0';
    this.hostEl.style.left = '0';
    this.hostEl.style.width = '100vw';
    this.hostEl.style.height = '100vh';
    this.hostEl.style.zIndex = '2147483647';
    this.hostEl.style.display = 'flex';
    this.hostEl.style.alignItems = 'center';
    this.hostEl.style.justifyContent = 'center';
    this.hostEl.style.backgroundColor = 'rgba(15, 23, 42, 0.7)';
    this.hostEl.style.backdropFilter = 'blur(6px)';
    this.hostEl.style.pointerEvents = 'auto';
    this.hostEl.style.userSelect = 'auto';
    this.hostEl.style.fontFamily = '-apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif';

    this.shadowRoot = this.hostEl.attachShadow({ mode: 'open' });

    const details = this.payload.elementDetails;
    const isMedia = details.tagName === 'audio' || details.tagName === 'video';
    const defaultName = isMedia
      ? `Play / Pause ${details.tagName === 'audio' ? 'Audio' : 'Video'}`
      : details.accessibleName
      ? `Click ${details.accessibleName}`
      : details.textSnippet
      ? `Click "${details.textSnippet.slice(0, 24)}"`
      : `Click <${details.tagName}>`;

    const primarySelector = this.payload.locator.primarySelector;
    const domain = window.location.hostname;

    const styles = `
      * {
        box-sizing: border-box;
        margin: 0;
        padding: 0;
      }
      .modal-card {
        background: #0f172a;
        color: #f8fafc;
        border: 1px solid rgba(255, 255, 255, 0.16);
        border-radius: 16px;
        padding: 24px;
        width: 460px;
        max-width: 92vw;
        max-height: 90vh;
        overflow-y: auto;
        box-shadow: 0 25px 50px -12px rgba(0, 0, 0, 0.8), 0 0 30px rgba(99, 102, 241, 0.25);
        display: flex;
        flex-direction: column;
        gap: 14px;
        user-select: auto !important;
        animation: modalIn 0.2s cubic-bezier(0.16, 1, 0.3, 1);
      }
      @keyframes modalIn {
        from { opacity: 0; transform: scale(0.96) translateY(8px); }
        to { opacity: 1; transform: scale(1) translateY(0); }
      }
      .header {
        display: flex;
        align-items: center;
        justify-content: space-between;
      }
      .title-group {
        display: flex;
        align-items: center;
        gap: 10px;
      }
      .badge-icon {
        width: 32px;
        height: 32px;
        border-radius: 8px;
        background: linear-gradient(135deg, #6366f1, #818cf8);
        display: flex;
        align-items: center;
        justify-content: center;
        font-weight: 700;
        font-size: 16px;
        color: #fff;
      }
      .close-btn {
        background: none;
        border: none;
        color: #94a3b8;
        font-size: 20px;
        cursor: pointer;
        padding: 4px 8px;
        border-radius: 6px;
        transition: color 0.15s, background 0.15s;
      }
      .close-btn:hover {
        color: #fff;
        background: rgba(255, 255, 255, 0.1);
      }
      .element-preview {
        background: rgba(30, 41, 59, 0.8);
        border: 1px solid #334155;
        border-radius: 8px;
        padding: 8px 12px;
        font-size: 12px;
        color: #94a3b8;
        display: flex;
        align-items: center;
        gap: 6px;
        overflow: hidden;
        text-overflow: ellipsis;
        white-space: nowrap;
      }
      .element-preview strong {
        color: #818cf8;
      }
      .form-group {
        display: flex;
        flex-direction: column;
        gap: 6px;
      }
      label {
        font-size: 12px;
        font-weight: 600;
        text-transform: uppercase;
        color: #94a3b8;
        letter-spacing: 0.05em;
      }
      input[type="text"], select {
        background: #1e293b;
        border: 1px solid #334155;
        border-radius: 8px;
        color: #f8fafc;
        font-size: 14px;
        padding: 10px 12px;
        outline: none;
        transition: border-color 0.15s, box-shadow 0.15s;
        user-select: text !important;
        -webkit-user-select: text !important;
        pointer-events: auto !important;
        cursor: text;
      }
      select {
        cursor: pointer;
      }
      input[type="text"]:focus, select:focus {
        border-color: #6366f1;
        box-shadow: 0 0 0 2px rgba(99, 102, 241, 0.25);
      }
      .recorder-wrapper {
        display: flex;
        gap: 8px;
        align-items: stretch;
      }
      .recorder-box {
        flex: 1;
        background: #1e293b;
        border: 2px dashed #475569;
        border-radius: 8px;
        padding: 10px 12px;
        text-align: center;
        font-size: 13px;
        font-weight: 600;
        cursor: pointer;
        transition: all 0.15s;
        color: #94a3b8;
        outline: none;
        user-select: none;
      }
      .recorder-box:hover {
        border-color: #6366f1;
      }
      .recorder-box.recording {
        border-color: #6366f1;
        background: rgba(99, 102, 241, 0.15);
        color: #818cf8;
        animation: pulse 1s infinite alternate;
      }
      @keyframes pulse {
        from { box-shadow: 0 0 0 0 rgba(99, 102, 241, 0.4); }
        to { box-shadow: 0 0 0 4px rgba(99, 102, 241, 0); }
      }
      .recorder-box.has-key {
        border-style: solid;
        border-color: #38bdf8;
        color: #38bdf8;
        background: rgba(56, 189, 248, 0.1);
      }
      .clear-btn {
        background: #334155;
        border: 1px solid #475569;
        color: #cbd5e1;
        border-radius: 8px;
        padding: 0 12px;
        font-size: 12px;
        font-weight: 600;
        cursor: pointer;
        display: flex;
        align-items: center;
        justify-content: center;
        transition: background 0.15s, color 0.15s;
      }
      .clear-btn:hover {
        background: #475569;
        color: #fff;
      }
      .advanced-details {
        border: 1px solid #334155;
        border-radius: 8px;
        padding: 8px 12px;
        background: rgba(30, 41, 59, 0.4);
      }
      .advanced-details summary {
        font-size: 12px;
        font-weight: 600;
        color: #94a3b8;
        cursor: pointer;
        outline: none;
        user-select: none;
      }
      .advanced-details summary:hover {
        color: #818cf8;
      }
      .toggle-row {
        display: flex;
        align-items: center;
        justify-content: space-between;
        background: rgba(30, 41, 59, 0.5);
        padding: 10px 12px;
        border-radius: 8px;
        border: 1px solid #334155;
      }
      .toggle-label {
        font-size: 13px;
        color: #f8fafc;
        display: flex;
        flex-direction: column;
      }
      .toggle-sub {
        font-size: 11px;
        color: #94a3b8;
      }
      .switch {
        position: relative;
        display: inline-block;
        width: 40px;
        height: 22px;
      }
      .switch input { opacity: 0; width: 0; height: 0; }
      .slider {
        position: absolute; cursor: pointer; top: 0; left: 0; right: 0; bottom: 0;
        background-color: #475569;
        transition: .2s;
        border-radius: 22px;
      }
      .slider:before {
        position: absolute; content: ""; height: 16px; width: 16px; left: 3px; bottom: 3px;
        background-color: white;
        transition: .2s;
        border-radius: 50%;
      }
      input:checked + .slider { background-color: #6366f1; }
      input:checked + .slider:before { transform: translateX(18px); }
      .actions {
        display: flex;
        gap: 10px;
        margin-top: 6px;
      }
      .btn {
        flex: 1;
        padding: 10px 16px;
        border-radius: 8px;
        font-size: 14px;
        font-weight: 600;
        cursor: pointer;
        display: flex;
        align-items: center;
        justify-content: center;
        gap: 6px;
        transition: all 0.15s;
        border: none;
      }
      .btn-primary {
        background: #6366f1;
        color: #ffffff;
      }
      .btn-primary:hover {
        background: #4f46e5;
      }
      .btn-secondary {
        background: #334155;
        color: #f8fafc;
      }
      .btn-secondary:hover {
        background: #475569;
      }
      .footer-links {
        display: flex;
        align-items: center;
        justify-content: space-between;
        margin-top: 2px;
        font-size: 11px;
      }
      .footer-btn {
        background: none;
        border: none;
        color: #818cf8;
        cursor: pointer;
        font-size: 11px;
        font-weight: 600;
        padding: 2px 0;
        transition: color 0.15s;
      }
      .footer-btn:hover {
        color: #a5b4fc;
        text-decoration: underline;
      }
    `;

    this.shadowRoot.innerHTML = `
      <style>${styles}</style>
      <div class="modal-card" id="ak-card">
        <div class="header">
          <div class="title-group">
            <div class="badge-icon">&#9889;</div>
            <div>
              <h2 style="font-size: 16px; font-weight: 700;">Assign Shortcut & Button</h2>
              <span style="font-size: 12px; color: #94a3b8;">Universal Action Mapper</span>
            </div>
          </div>
          <button class="close-btn" id="ak-close" title="Close">&times;</button>
        </div>

        <div class="element-preview">
          <strong>&lt;${escapeHtml(details.tagName)}&gt;</strong>
          <span>${details.id ? '#' + escapeHtml(details.id) : ''}</span>
          <span>${details.accessibleName ? '"' + escapeHtml(details.accessibleName) + '"' : ''}</span>
        </div>

        <div class="form-group">
          <label>Action Name</label>
          <input type="text" id="ak-name" value="${escapeHtml(defaultName)}" autocomplete="off" spellcheck="false" />
        </div>

        <div class="form-group">
          <label>Keyboard Shortcut</label>
          <div class="recorder-wrapper">
            <div class="recorder-box" id="ak-recorder" tabindex="0">
              Click here & press keys (e.g. Alt+S, Ctrl+F, 1)
            </div>
            <button type="button" class="clear-btn" id="ak-clear-shortcut" title="Remove keyboard shortcut">✕ Clear</button>
          </div>
        </div>

        <div class="form-group">
          <label>Action Type</label>
          <select id="ak-action-type">
            <option value="playPause" ${isMedia ? 'selected' : ''}>Play / Pause Media (Audio/Video)</option>
            <option value="click" ${!isMedia ? 'selected' : ''}>Click Element</option>
            <option value="dblclick">Double Click</option>
            <option value="focus">Focus Element</option>
            <option value="scroll">Scroll into View</option>
            <option value="enterText">Enter Text</option>
          </select>
        </div>

        <div class="form-group" id="ak-text-field-container" style="display: none;">
          <label>Text to Type</label>
          <input type="text" id="ak-enter-text" placeholder="Enter text to automatically insert..." />
        </div>

        <details class="advanced-details">
          <summary>⚙️ Target Selector (Editable)</summary>
          <div class="form-group" style="margin-top: 8px;">
            <div style="display: flex; gap: 6px;">
              <input type="text" id="ak-selector" value="${escapeHtml(primarySelector)}" style="flex: 1; font-family: monospace; font-size: 12px;" />
              <button type="button" class="clear-btn" id="ak-test-selector" style="flex: 0 0 auto;">🎯 Test</button>
            </div>
            <span id="ak-test-status" style="font-size: 11px; color: #94a3b8; margin-top: 2px;"></span>
          </div>
        </details>

        <div class="toggle-row">
          <div class="toggle-label">
            <span>Show on Floating Toolbar</span>
            <span class="toggle-sub">Add a fast-click floating button on this site</span>
          </div>
          <label class="switch">
            <input type="checkbox" id="ak-toolbar-btn" checked />
            <span class="slider"></span>
          </label>
        </div>

        <div class="toggle-row">
          <div class="toggle-label">
            <span>Work While Typing</span>
            <span class="toggle-sub">Trigger shortcut even while editing text / transcripts</span>
          </div>
          <label class="switch">
            <input type="checkbox" id="ak-allow-typing" checked />
            <span class="slider"></span>
          </label>
        </div>

        <div class="form-group">
          <label>Scope</label>
          <select id="ak-scope">
            <option value="domain" selected>This Domain (${escapeHtml(domain)})</option>
            <option value="page">This Exact Page URL</option>
            <option value="universal">Universal (All Websites)</option>
          </select>
        </div>

        <div class="actions">
          <button class="btn btn-secondary" id="ak-cancel">Cancel</button>
          <button class="btn btn-primary" id="ak-save">Save Mapping</button>
        </div>

        <div class="footer-links">
          <button type="button" class="footer-btn" id="ak-open-dashboard">⚙️ Open Full Dashboard</button>
        </div>
      </div>
    `;

    (document.body || document.documentElement).appendChild(this.hostEl);

    // Event listeners
    const closeBtn = this.shadowRoot.getElementById('ak-close');
    const cancelBtn = this.shadowRoot.getElementById('ak-cancel');
    const saveBtn = this.shadowRoot.getElementById('ak-save') as HTMLButtonElement | null;
    const recorderBox = this.shadowRoot.getElementById('ak-recorder');
    const clearShortcutBtn = this.shadowRoot.getElementById('ak-clear-shortcut');
    const nameInput = this.shadowRoot.getElementById('ak-name') as HTMLInputElement | null;
    const actionTypeSelect = this.shadowRoot.getElementById('ak-action-type') as HTMLSelectElement | null;
    const textFieldContainer = this.shadowRoot.getElementById('ak-text-field-container') as HTMLDivElement | null;
    const enterTextInput = this.shadowRoot.getElementById('ak-enter-text') as HTMLInputElement | null;
    const selectorInput = this.shadowRoot.getElementById('ak-selector') as HTMLInputElement | null;
    const testSelectorBtn = this.shadowRoot.getElementById('ak-test-selector');
    const testStatusSpan = this.shadowRoot.getElementById('ak-test-status');
    const toolbarCheckbox = this.shadowRoot.getElementById('ak-toolbar-btn') as HTMLInputElement | null;
    const scopeSelect = this.shadowRoot.getElementById('ak-scope') as HTMLSelectElement | null;
    const openDashboardBtn = this.shadowRoot.getElementById('ak-open-dashboard');
    const modalCard = this.shadowRoot.getElementById('ak-card');

    // Auto-focus and select the action name so user can immediately type/edit
    setTimeout(() => {
      nameInput?.focus();
      nameInput?.select();
    }, 60);

    // Stop keyboard propagation out of modal card so the host page doesn't steal keystrokes
    modalCard?.addEventListener('keydown', (e: Event) => {
      e.stopPropagation();
    });
    modalCard?.addEventListener('keyup', (e: Event) => {
      e.stopPropagation();
    });

    closeBtn?.addEventListener('click', () => this.destroy());
    cancelBtn?.addEventListener('click', () => this.destroy());

    // Dismiss when clicking directly on the backdrop (not inside modal card)
    this.hostEl.addEventListener('click', (e) => {
      const path = e.composedPath ? e.composedPath() : [];
      if (path[0] === this.hostEl) {
        this.destroy();
      }
    });

    // Dismiss with Escape key (unless currently recording a shortcut)
    this.escapeHandler = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (this.isRecording) {
          this.isRecording = false;
          if (recorderBox) {
            recorderBox.className = this.recordedShortcut ? 'recorder-box has-key' : 'recorder-box';
            recorderBox.innerText = this.recordedShortcut ? this.recordedShortcut.normalizedString : 'Click here & press keys';
          }
          e.preventDefault();
          e.stopPropagation();
          return;
        }
        e.preventDefault();
        e.stopPropagation();
        this.destroy();
      }
    };
    window.addEventListener('keydown', this.escapeHandler, true);

    // Toggle text input visibility if action type is enterText
    actionTypeSelect?.addEventListener('change', () => {
      if (textFieldContainer) {
        textFieldContainer.style.display = actionTypeSelect.value === 'enterText' ? 'flex' : 'none';
      }
    });

    // Test custom selector button
    testSelectorBtn?.addEventListener('click', () => {
      const customSel = selectorInput?.value.trim() || primarySelector;
      const testLocator = {
        ...this.payload!.locator,
        primarySelector: customSel
      };
      const result = testLocatorInDom(testLocator, document, true);
      if (testStatusSpan) {
        if (result.found) {
          testStatusSpan.style.color = '#34d399';
          testStatusSpan.innerText = `✓ Found ${result.matchCount} matching <${result.tagName}> (Highlighted on page)`;
        } else {
          testStatusSpan.style.color = '#f87171';
          testStatusSpan.innerText = `✕ No element found matching this selector`;
        }
      }
    });

    // Clear shortcut
    clearShortcutBtn?.addEventListener('click', () => {
      this.recordedShortcut = null;
      this.isRecording = false;
      if (recorderBox) {
        recorderBox.className = 'recorder-box';
        recorderBox.innerText = 'Click here & press keys (e.g. Alt+S, Ctrl+F, 1)';
      }
    });

    // Shortcut recording
    recorderBox?.addEventListener('click', () => {
      this.isRecording = true;
      recorderBox.className = 'recorder-box recording';
      recorderBox.innerText = 'Listening... Press your shortcut combination';
      recorderBox.focus();
    });

    recorderBox?.addEventListener('keydown', (e: KeyboardEvent) => {
      if (!this.isRecording) return;
      e.preventDefault();
      e.stopPropagation();

      if (e.key === 'Escape') {
        this.isRecording = false;
        recorderBox.className = this.recordedShortcut ? 'recorder-box has-key' : 'recorder-box';
        recorderBox.innerText = this.recordedShortcut ? this.recordedShortcut.normalizedString : 'Click here & press keys';
        return;
      }

      // Ignore lone modifier keys
      if (['Control', 'Alt', 'Shift', 'Meta'].includes(e.key)) {
        return;
      }

      const shortcutDef = createShortcutFromKeyboardEvent(e, 'requireModifier');
      if (shortcutDef) {
        this.recordedShortcut = shortcutDef;
        this.isRecording = false;
        recorderBox.className = 'recorder-box has-key';
        recorderBox.innerText = shortcutDef.normalizedString;
      }
    });

    // Open full dashboard
    openDashboardBtn?.addEventListener('click', () => {
      this.destroy();
      if (typeof chrome !== 'undefined' && chrome.runtime?.openOptionsPage) {
        chrome.runtime.openOptionsPage();
      } else {
        window.open(chrome.runtime.getURL('options.html'), '_blank');
      }
    });

    // Save action
    saveBtn?.addEventListener('click', async () => {
      try {
        if (saveBtn) {
          saveBtn.disabled = true;
          saveBtn.innerText = 'Saving...';
        }

        const name = nameInput?.value.trim() || defaultName;
        const showToolbar = toolbarCheckbox?.checked || false;
        const scope = scopeSelect?.value || 'domain';
        const actionType = actionTypeSelect?.value || 'click';
        const customSelector = selectorInput?.value.trim() || primarySelector;

        if (customSelector.includes('assign-key-') || customSelector.includes('ak-')) {
          if (saveBtn) {
            saveBtn.disabled = false;
            saveBtn.innerText = 'Save Mapping';
          }
          if (testStatusSpan) {
            testStatusSpan.style.color = '#f87171';
            testStatusSpan.innerText = '✕ Cannot target extension UI elements. Please choose a page element.';
          }
          return;
        }

        const state = await storageRepo.getState();

        // Find or create appropriate profile
        let targetProfileId = DEFAULT_UNIVERSAL_PROFILE.id;
        if (scope === 'domain') {
          let domainProfile = state.profiles.find((p) => p.domain === domain);
          if (!domainProfile) {
            domainProfile = {
              id: `profile-${Date.now()}`,
              name: `${domain} Profile`,
              priority: 50,
              scope: 'domain',
              domain: domain,
              enabled: true,
              createdAt: Date.now(),
              updatedAt: Date.now()
            };
            await storageRepo.saveProfile(domainProfile);
          }
          targetProfileId = domainProfile.id;
        } else if (scope === 'page') {
          const pageProfile: Profile = {
            id: `profile-${Date.now()}`,
            name: `Page: ${document.title.slice(0, 20)}`,
            priority: 80,
            scope: 'pagePattern',
            pagePattern: window.location.href,
            enabled: true,
            createdAt: Date.now(),
            updatedAt: Date.now()
          };
          await storageRepo.saveProfile(pageProfile);
          targetProfileId = pageProfile.id;
        }

        // Build typed action
        let actionConfig: any = {
          type: 'click',
          clickCount: 1,
          waitForNavigation: false
        };

        if (actionType === 'playPause') {
          actionConfig = {
            type: 'playPause',
            forceState: 'toggle'
          };
        } else if (actionType === 'dblclick') {
          actionConfig = {
            type: 'click',
            clickCount: 2,
            waitForNavigation: false
          };
        } else if (actionType === 'focus') {
          actionConfig = {
            type: 'focus',
            selectText: false
          };
        } else if (actionType === 'scroll') {
          actionConfig = {
            type: 'scroll',
            behavior: 'smooth',
            block: 'center'
          };
        } else if (actionType === 'enterText') {
          actionConfig = {
            type: 'enterText',
            text: enterTextInput?.value || '',
            mode: 'replace',
            submitOnEnter: false
          };
        }

        const targetLocator = {
          ...this.payload!.locator,
          primarySelector: customSelector
        };

        const allowTyping = (this.shadowRoot?.getElementById('ak-allow-typing') as HTMLInputElement)?.checked ?? true;
        const shortcutWithTyping = this.recordedShortcut
          ? {
              ...this.recordedShortcut,
              typingBehavior: allowTyping ? ('allow' as const) : ('requireModifier' as const)
            }
          : undefined;

        const newMapping: Mapping = {
          id: `mapping-${Date.now()}`,
          profileId: targetProfileId,
          name,
          description: `Trigger ${details.tagName} on ${domain}`,
          enabled: true,
          shortcut: shortcutWithTyping,
          button: showToolbar
            ? {
                enabled: true,
                label: name.slice(0, 15),
                placement: 'toolbar',
                color: '#6366f1',
                icon: 'zap',
                order: 0
              }
            : undefined,
          targetLocator,
          action: actionConfig,
          requiresConfirmation: false,
          testStatus: 'untested',
          createdAt: Date.now(),
          updatedAt: Date.now()
        };

        await storageRepo.saveMapping(newMapping);
        const shortcutLabel = this.recordedShortcut ? this.recordedShortcut.normalizedString : 'Toolbar button';
        logger.info('storage', `Saved new mapping "${name}" with shortcut ${shortcutLabel}`);

        window.dispatchEvent(new CustomEvent('ak:sync-page-context'));

        this.destroy();
        this.showToast(`Saved "${name}"! Shortcut: ${shortcutLabel}`);

        if (this.onSaveCallback) {
          this.onSaveCallback();
        }
      } catch (err: any) {
        if (saveBtn) {
          saveBtn.disabled = false;
          saveBtn.innerText = 'Save Mapping';
        }
        this.showToast(`Failed to save: ${err?.message || 'Storage error'}`);
      }
    });
  }

  private showToast(message: string): void {
    const toast = document.createElement('div');
    toast.id = 'assign-key-modal-toast';
    Object.assign(toast.style, {
      position: 'fixed',
      bottom: '24px',
      left: '50%',
      transform: 'translateX(-50%)',
      backgroundColor: '#0f172a',
      color: '#38bdf8',
      border: '1px solid #38bdf8',
      borderRadius: '30px',
      padding: '10px 20px',
      fontSize: '13px',
      fontWeight: '600',
      zIndex: '2147483647',
      boxShadow: '0 10px 25px rgba(0,0,0,0.5)',
      fontFamily: '-apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif'
    });
    toast.innerText = message;
    (document.body || document.documentElement).appendChild(toast);
    setTimeout(() => {
      if (toast.parentNode) toast.parentNode.removeChild(toast);
    }, 4000);
  }
}

export const assignModal = new AssignModal();
