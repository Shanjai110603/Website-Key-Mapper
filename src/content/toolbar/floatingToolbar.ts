import { Mapping, UserPreferences } from '@/types/storage';
import { executeAction } from '@/core/actions/actionExecutor';
import { logger } from '@/core/diagnostics/logger';
import { elementPicker } from '../picker/elementPicker';

class FloatingToolbar {
  private hostEl: HTMLElement | null = null;
  private shadowRoot: ShadowRoot | null = null;
  private mappings: Mapping[] = [];
  private allPageMappings: Mapping[] = [];
  private preferences: UserPreferences | null = null;
  private isCollapsed = false;
  private isPopupOpen = false;
  private searchQuery = '';
  private isDragging = false;
  private dragStartX = 0;
  private dragStartY = 0;

  public init(mappings: Mapping[], preferences: UserPreferences): void {
    this.allPageMappings = mappings.filter((m) => m.enabled);
    this.mappings = mappings.filter(
      (m) => m.enabled && m.button?.enabled && (m.button.placement === 'toolbar' || m.button.placement === 'both')
    );
    this.preferences = preferences;
    this.isCollapsed = preferences.toolbarCollapsed || false;

    // Check if toolbar is enabled globally or disabled for this domain
    const currentDomain = window.location.hostname.toLowerCase();
    const cleanDomain = currentDomain.replace(/^www\./, '');
    const isDomainDisabled = preferences.disabledDomains.some(
      (d) => d.toLowerCase() === currentDomain || d.toLowerCase() === cleanDomain
    );

    if (!preferences.toolbarEnabled || isDomainDisabled) {
      this.destroy();
      return;
    }

    this.render();
  }

  public update(mappings: Mapping[], preferences: UserPreferences): void {
    this.init(mappings, preferences);
  }

  private outsideClickHandler: ((e: MouseEvent) => void) | null = null;

  public destroy(): void {
    if (this.outsideClickHandler) {
      window.removeEventListener('click', this.outsideClickHandler);
      this.outsideClickHandler = null;
    }
    if (this.hostEl && this.hostEl.parentNode) {
      this.hostEl.parentNode.removeChild(this.hostEl);
    }
    this.hostEl = null;
    this.shadowRoot = null;
  }

  private render(): void {
    if (!this.hostEl) {
      this.hostEl = document.createElement('div');
      this.hostEl.id = 'assign-key-toolbar-host';
      this.hostEl.style.position = 'fixed';
      this.hostEl.style.zIndex = '2147483640';
      this.hostEl.style.pointerEvents = 'auto';
      this.hostEl.style.fontFamily = '-apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif';
      this.applyInitialPosition();
      this.shadowRoot = this.hostEl.attachShadow({ mode: 'open' });
      (document.body || document.documentElement).appendChild(this.hostEl);
    }

    if (!this.shadowRoot) return;

    const domain = window.location.hostname;
    const filteredMappings = this.searchQuery
      ? this.allPageMappings.filter((m) =>
          m.name.toLowerCase().includes(this.searchQuery.toLowerCase()) ||
          (m.shortcut?.normalizedString || '').toLowerCase().includes(this.searchQuery.toLowerCase())
        )
      : this.allPageMappings;

    // Shadow DOM isolated CSS styles
    const styles = `
      * { box-sizing: border-box; margin: 0; padding: 0; }
      
      .widget-wrapper {
        position: relative;
        display: flex;
        flex-direction: column;
        align-items: flex-end;
        gap: 10px;
        user-select: none;
      }

      /* Floating Popup Panel */
      .popup-panel {
        width: 320px;
        max-width: 90vw;
        background: rgba(15, 23, 42, 0.95);
        backdrop-filter: blur(16px);
        -webkit-backdrop-filter: blur(16px);
        border: 1px solid rgba(255, 255, 255, 0.15);
        border-radius: 16px;
        padding: 16px;
        box-shadow: 0 20px 40px -10px rgba(0, 0, 0, 0.6), 0 0 25px rgba(99, 102, 241, 0.25);
        color: #f8fafc;
        display: flex;
        flex-direction: column;
        gap: 12px;
        animation: panelSlideUp 0.18s cubic-bezier(0.16, 1, 0.3, 1);
      }

      @keyframes panelSlideUp {
        from { opacity: 0; transform: translateY(10px) scale(0.97); }
        to { opacity: 1; transform: translateY(0) scale(1); }
      }

      .popup-header {
        display: flex;
        align-items: center;
        justify-content: space-between;
      }

      .popup-title-group {
        display: flex;
        align-items: center;
        gap: 8px;
      }

      .popup-badge {
        background: linear-gradient(135deg, #6366f1, #818cf8);
        width: 24px;
        height: 24px;
        border-radius: 6px;
        display: flex;
        align-items: center;
        justify-content: center;
        font-size: 13px;
        color: #fff;
        font-weight: 700;
      }

      .popup-title {
        font-size: 14px;
        font-weight: 700;
        color: #f8fafc;
      }

      .popup-domain-tag {
        font-size: 11px;
        color: #94a3b8;
        background: rgba(30, 41, 59, 0.8);
        padding: 2px 6px;
        border-radius: 4px;
        border: 1px solid #334155;
        max-width: 140px;
        overflow: hidden;
        text-overflow: ellipsis;
        white-space: nowrap;
      }

      .primary-picker-btn {
        background: linear-gradient(135deg, #6366f1, #4f46e5);
        color: #ffffff;
        border: none;
        border-radius: 10px;
        padding: 10px 14px;
        font-size: 13px;
        font-weight: 600;
        cursor: pointer;
        display: flex;
        align-items: center;
        justify-content: center;
        gap: 8px;
        box-shadow: 0 4px 14px rgba(99, 102, 241, 0.4);
        transition: all 0.15s ease;
      }

      .primary-picker-btn:hover {
        background: linear-gradient(135deg, #4f46e5, #4338ca);
        transform: translateY(-1px);
        box-shadow: 0 6px 18px rgba(99, 102, 241, 0.5);
      }

      .search-box {
        background: #1e293b;
        border: 1px solid #334155;
        border-radius: 8px;
        padding: 6px 10px;
        color: #f8fafc;
        font-size: 12px;
        outline: none;
        width: 100%;
        transition: border-color 0.15s;
      }

      .search-box:focus {
        border-color: #6366f1;
      }

      .mappings-list {
        display: flex;
        flex-direction: column;
        gap: 6px;
        max-height: 180px;
        overflow-y: auto;
        padding-right: 2px;
      }

      .mapping-item {
        display: flex;
        align-items: center;
        justify-content: space-between;
        background: rgba(30, 41, 59, 0.6);
        border: 1px solid #334155;
        border-radius: 8px;
        padding: 6px 10px;
        font-size: 12px;
        transition: background 0.15s, border-color 0.15s;
      }

      .mapping-item:hover {
        background: rgba(51, 65, 85, 0.7);
        border-color: #475569;
      }

      .mapping-info {
        display: flex;
        flex-direction: column;
        gap: 2px;
        overflow: hidden;
        margin-right: 8px;
      }

      .mapping-name {
        font-weight: 600;
        color: #f8fafc;
        white-space: nowrap;
        overflow: hidden;
        text-overflow: ellipsis;
      }

      .mapping-target {
        font-size: 10px;
        color: #94a3b8;
        white-space: nowrap;
        overflow: hidden;
        text-overflow: ellipsis;
      }

      .mapping-actions {
        display: flex;
        align-items: center;
        gap: 6px;
        flex-shrink: 0;
      }

      .shortcut-tag {
        font-family: monospace;
        font-size: 10px;
        background: rgba(0, 0, 0, 0.4);
        padding: 2px 6px;
        border-radius: 4px;
        border: 1px solid rgba(255, 255, 255, 0.2);
        color: #38bdf8;
      }

      .trigger-btn {
        background: #334155;
        border: 1px solid #475569;
        color: #f8fafc;
        border-radius: 6px;
        padding: 4px 8px;
        font-size: 11px;
        font-weight: 600;
        cursor: pointer;
        transition: all 0.15s;
      }

      .trigger-btn:hover {
        background: #6366f1;
        border-color: #6366f1;
      }

      .empty-state {
        text-align: center;
        padding: 12px 8px;
        color: #94a3b8;
        font-size: 12px;
        line-height: 1.4;
      }

      .popup-footer {
        display: flex;
        align-items: center;
        justify-content: space-between;
        padding-top: 8px;
        border-top: 1px solid rgba(255, 255, 255, 0.1);
        font-size: 11px;
      }

      .footer-link {
        background: none;
        border: none;
        color: #818cf8;
        cursor: pointer;
        padding: 2px 4px;
        font-size: 11px;
        font-weight: 600;
        transition: color 0.15s;
      }

      .footer-link:hover {
        color: #a5b4fc;
        text-decoration: underline;
      }

      .footer-link.danger {
        color: #f87171;
      }

      /* Floating Bottom Bar Pill */
      .toolbar-container {
        display: flex;
        align-items: center;
        gap: 6px;
        background: rgba(15, 23, 42, 0.92);
        backdrop-filter: blur(12px);
        -webkit-backdrop-filter: blur(12px);
        border: 1px solid rgba(255, 255, 255, 0.18);
        border-radius: 30px;
        padding: 5px 8px;
        box-shadow: 0 10px 25px -5px rgba(0, 0, 0, 0.5), 0 0 15px rgba(99, 102, 241, 0.3);
        color: #f8fafc;
        transition: all 0.2s cubic-bezier(0.4, 0, 0.2, 1);
      }

      .toolbar-container.collapsed {
        padding: 4px;
        border-radius: 50%;
      }

      .drag-handle {
        cursor: grab;
        display: flex;
        align-items: center;
        justify-content: center;
        padding: 4px;
        color: #94a3b8;
        border-radius: 6px;
        font-size: 13px;
      }

      .drag-handle:active {
        cursor: grabbing;
      }

      .popup-toggle-btn {
        background: linear-gradient(135deg, #1e293b, #0f172a);
        border: 1px solid #475569;
        color: #f8fafc;
        border-radius: 20px;
        padding: 5px 12px;
        font-size: 12px;
        font-weight: 600;
        cursor: pointer;
        display: inline-flex;
        align-items: center;
        gap: 6px;
        transition: all 0.15s ease;
      }

      .popup-toggle-btn:hover {
        border-color: #6366f1;
        background: #1e293b;
        box-shadow: 0 0 10px rgba(99, 102, 241, 0.3);
      }

      .popup-toggle-btn.active {
        background: #4f46e5;
        border-color: #6366f1;
      }

      .count-badge {
        background: #6366f1;
        color: #fff;
        border-radius: 10px;
        padding: 1px 6px;
        font-size: 10px;
        font-weight: 700;
      }

      .quick-action-btn {
        background: #1e293b;
        color: #f8fafc;
        border: 1px solid #334155;
        border-radius: 20px;
        padding: 5px 10px;
        font-size: 12px;
        font-weight: 600;
        cursor: pointer;
        display: inline-flex;
        align-items: center;
        gap: 4px;
        transition: all 0.15s ease;
        white-space: nowrap;
      }

      .quick-action-btn:hover {
        background: #334155;
        border-color: #6366f1;
        transform: translateY(-1px);
      }

      .icon-btn {
        background: transparent;
        border: none;
        color: #94a3b8;
        cursor: pointer;
        padding: 4px 6px;
        border-radius: 6px;
        display: flex;
        align-items: center;
        justify-content: center;
        font-size: 13px;
        transition: color 0.15s;
      }

      .icon-btn:hover {
        color: #f8fafc;
        background: rgba(255, 255, 255, 0.1);
      }
    `;

    // Render HTML content
    const pinnedButtonsHtml = this.mappings
      .slice(0, 3)
      .map((m) => {
        const btn = m.button!;
        return `
          <button class="quick-action-btn" data-mapping-id="${m.id}" title="${btn.tooltip || m.name}">
            <span>${btn.label}</span>
          </button>
        `;
      })
      .join('');

    const mappingsListHtml = filteredMappings.length > 0
      ? filteredMappings.map((m) => `
          <div class="mapping-item">
            <div class="mapping-info">
              <span class="mapping-name">${m.name}</span>
              <span class="mapping-target">${m.action.type} &bull; ${m.targetLocator?.elementTag || 'element'}</span>
            </div>
            <div class="mapping-actions">
              ${m.shortcut ? `<span class="shortcut-tag">${m.shortcut.normalizedString}</span>` : ''}
              <button class="trigger-btn" data-mapping-id="${m.id}">Run</button>
            </div>
          </div>
        `).join('')
      : `<div class="empty-state">
           No shortcuts mapped for this site yet.<br/>
           Click <strong>"🎯 Pick Element to Map"</strong> above!
         </div>`;

    this.shadowRoot.innerHTML = `
      <style>${styles}</style>
      <div class="widget-wrapper">
        ${
          this.isPopupOpen
            ? `
            <div class="popup-panel" id="floating-popup-card">
              <div class="popup-header">
                <div class="popup-title-group">
                  <div class="popup-badge">⚡</div>
                  <span class="popup-title">Assign Key</span>
                  <span class="popup-domain-tag">${domain}</span>
                </div>
                <button class="icon-btn" id="popup-close-btn" title="Close Popup">✕</button>
              </div>

              <button class="primary-picker-btn" id="popup-start-picker-btn">
                <span>🎯 Pick Element to Map</span>
              </button>

              <input
                type="text"
                class="search-box"
                id="popup-search-input"
                placeholder="Search shortcuts..."
                value="${this.searchQuery}"
              />

              <div class="mappings-list">
                ${mappingsListHtml}
              </div>

              <div class="popup-footer">
                <button class="footer-link" id="popup-open-dashboard-btn">⚙️ Full Dashboard</button>
                <button class="footer-link danger" id="popup-hide-site-btn">Hide on this site</button>
              </div>
            </div>
          `
            : ''
        }

        <div class="toolbar-container ${this.isCollapsed ? 'collapsed' : ''}" id="toolbar-root">
          <div class="drag-handle" id="drag-handle" title="Drag to reposition">⋮⋮</div>
          ${
            !this.isCollapsed
              ? `
                <button class="popup-toggle-btn ${this.isPopupOpen ? 'active' : ''}" id="popup-toggle-btn" title="Open Shortcut & Button Panel">
                  <span>⚡ Shortcuts</span>
                  <span class="count-badge">${this.allPageMappings.length}</span>
                  <span style="font-size: 10px;">${this.isPopupOpen ? '▼' : '▲'}</span>
                </button>
                <button class="quick-action-btn" id="toolbar-picker-btn" title="Visual Element Picker" style="color: #818cf8;">
                  <span>🎯 + Picker</span>
                </button>
                ${pinnedButtonsHtml}
                <button class="icon-btn" id="collapse-btn" title="Minimize to icon">❮</button>
                <button class="icon-btn" id="close-btn" title="Hide toolbar on this website">✕</button>
              `
              : `<button class="icon-btn" id="expand-btn" title="Expand shortcuts" style="font-size: 16px; color: #818cf8;">⚡</button>`
          }
        </div>
      </div>
    `;

    this.attachEventListeners();

    // Ensure widget remains completely inside viewport if expanded
    if (this.hostEl && this.isPopupOpen && this.hostEl.style.top && this.hostEl.style.top !== 'auto') {
      requestAnimationFrame(() => {
        if (!this.hostEl) return;
        const rect = this.hostEl.getBoundingClientRect();
        if (rect.bottom > window.innerHeight) {
          this.hostEl.style.top = `${Math.max(10, window.innerHeight - rect.height - 16)}px`;
        }
      });
    }
  }

  private applyInitialPosition(): void {
    if (!this.hostEl) return;
    const pos = this.preferences?.toolbarPosition || 'bottom-right';

    this.hostEl.style.top = '';
    this.hostEl.style.bottom = '';
    this.hostEl.style.left = '';
    this.hostEl.style.right = '';

    switch (pos) {
      case 'bottom-right':
        this.hostEl.style.bottom = '24px';
        this.hostEl.style.right = '24px';
        break;
      case 'bottom-left':
        this.hostEl.style.bottom = '24px';
        this.hostEl.style.left = '24px';
        break;
      case 'top-right':
        this.hostEl.style.top = '24px';
        this.hostEl.style.right = '24px';
        break;
      case 'top-left':
        this.hostEl.style.top = '24px';
        this.hostEl.style.left = '24px';
        break;
    }
  }

  private attachEventListeners(): void {
    if (!this.shadowRoot) return;

    // Toggle popup panel open/closed
    const toggleBtn = this.shadowRoot.getElementById('popup-toggle-btn');
    if (toggleBtn) {
      toggleBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        this.isPopupOpen = !this.isPopupOpen;
        this.render();
      });
    }

    // Close popup panel inside card
    const popupCloseBtn = this.shadowRoot.getElementById('popup-close-btn');
    if (popupCloseBtn) {
      popupCloseBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        this.isPopupOpen = false;
        this.render();
      });
    }

    // Start picker from popup
    const popupStartPickerBtn = this.shadowRoot.getElementById('popup-start-picker-btn');
    if (popupStartPickerBtn) {
      popupStartPickerBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        this.isPopupOpen = false;
        this.render();
        elementPicker.start();
      });
    }

    // Start picker from toolbar button
    const toolbarPickerBtn = this.shadowRoot.getElementById('toolbar-picker-btn');
    if (toolbarPickerBtn) {
      toolbarPickerBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        this.isPopupOpen = false;
        elementPicker.start();
      });
    }

    // Search input
    const searchInput = this.shadowRoot.getElementById('popup-search-input') as HTMLInputElement | null;
    if (searchInput) {
      searchInput.addEventListener('input', (e) => {
        this.searchQuery = (e.target as HTMLInputElement).value;
        const listEl = this.shadowRoot?.querySelector('.mappings-list');
        if (listEl) {
          const filtered = this.searchQuery
            ? this.allPageMappings.filter((m) =>
                m.name.toLowerCase().includes(this.searchQuery.toLowerCase()) ||
                (m.shortcut?.normalizedString || '').toLowerCase().includes(this.searchQuery.toLowerCase())
              )
            : this.allPageMappings;

          listEl.innerHTML = filtered.length > 0
            ? filtered.map((m) => `
                <div class="mapping-item">
                  <div class="mapping-info">
                    <span class="mapping-name">${m.name}</span>
                    <span class="mapping-target">${m.action.type} &bull; ${m.targetLocator?.elementTag || 'element'}</span>
                  </div>
                  <div class="mapping-actions">
                    ${m.shortcut ? `<span class="shortcut-tag">${m.shortcut.normalizedString}</span>` : ''}
                    <button class="trigger-btn" data-mapping-id="${m.id}">Run</button>
                  </div>
                </div>
              `).join('')
            : `<div class="empty-state">No matching shortcuts found.</div>`;

          this.attachTriggerListeners();
        }
      });
    }

    // Open options dashboard
    const openDashboardBtn = this.shadowRoot.getElementById('popup-open-dashboard-btn');
    if (openDashboardBtn) {
      openDashboardBtn.addEventListener('click', () => {
        if (typeof chrome !== 'undefined' && chrome.runtime?.openOptionsPage) {
          chrome.runtime.openOptionsPage();
        } else {
          window.open(chrome.runtime.getURL('options.html'), '_blank');
        }
      });
    }

    // Close floating popup when clicking outside the widget
    if (!this.outsideClickHandler) {
      this.outsideClickHandler = (e: MouseEvent) => {
        if (!this.isPopupOpen) return;
        const path = e.composedPath ? e.composedPath() : [];
        if (this.hostEl && !path.includes(this.hostEl)) {
          this.isPopupOpen = false;
          this.render();
        }
      };
      window.addEventListener('click', this.outsideClickHandler);
    }

    // Hide on site
    const hideSiteBtn = this.shadowRoot.getElementById('popup-hide-site-btn');
    if (hideSiteBtn) {
      hideSiteBtn.addEventListener('click', () => {
        const domain = window.location.hostname.toLowerCase();
        this.destroy();
        this.showToast(`Floating widget hidden on ${domain}. Re-enable anytime from the extension icon.`);
        if (typeof chrome !== 'undefined' && chrome.runtime?.sendMessage) {
          chrome.runtime.sendMessage({
            type: 'DISABLE_TOOLBAR_DOMAIN',
            payload: { domain },
            source: 'content',
            timestamp: Date.now()
          });
        }
      });
    }

    // Drag handle
    const dragHandle = this.shadowRoot.getElementById('drag-handle');
    if (dragHandle) {
      dragHandle.addEventListener('mousedown', (e) => {
        this.isDragging = true;
        this.dragStartX = e.clientX;
        this.dragStartY = e.clientY;

        const onMouseMove = (moveEvent: MouseEvent) => {
          if (!this.isDragging || !this.hostEl) return;
          const dx = moveEvent.clientX - this.dragStartX;
          const dy = moveEvent.clientY - this.dragStartY;
          this.dragStartX = moveEvent.clientX;
          this.dragStartY = moveEvent.clientY;

          const rect = this.hostEl.getBoundingClientRect();
          this.hostEl.style.left = `${Math.max(10, Math.min(rect.left + dx, window.innerWidth - rect.width - 10))}px`;
          this.hostEl.style.top = `${Math.max(10, Math.min(rect.top + dy, window.innerHeight - rect.height - 10))}px`;
          this.hostEl.style.right = 'auto';
          this.hostEl.style.bottom = 'auto';
        };

        const onMouseUp = () => {
          this.isDragging = false;
          window.removeEventListener('mousemove', onMouseMove);
          window.removeEventListener('mouseup', onMouseUp);
        };

        window.addEventListener('mousemove', onMouseMove);
        window.addEventListener('mouseup', onMouseUp);
      });
    }

    // Collapse toggle
    const collapseBtn = this.shadowRoot.getElementById('collapse-btn');
    if (collapseBtn) {
      collapseBtn.addEventListener('click', () => {
        this.isCollapsed = true;
        this.isPopupOpen = false;
        this.render();
      });
    }

    // Expand toggle
    const expandBtn = this.shadowRoot.getElementById('expand-btn');
    if (expandBtn) {
      expandBtn.addEventListener('click', () => {
        this.isCollapsed = false;
        this.render();
      });
    }

    // Close button: instant disable on this website (non-blocking)
    const closeBtn = this.shadowRoot.getElementById('close-btn');
    if (closeBtn) {
      closeBtn.addEventListener('click', () => {
        const domain = window.location.hostname.toLowerCase();
        this.destroy();
        this.showToast(`Floating widget hidden on ${domain}. Re-enable anytime from the extension icon.`);
        if (typeof chrome !== 'undefined' && chrome.runtime?.sendMessage) {
          chrome.runtime.sendMessage({
            type: 'DISABLE_TOOLBAR_DOMAIN',
            payload: { domain },
            source: 'content',
            timestamp: Date.now()
          });
        }
      });
    }

    this.attachTriggerListeners();
  }

  private attachTriggerListeners(): void {
    if (!this.shadowRoot) return;

    // Trigger action buttons
    const triggerBtns = this.shadowRoot.querySelectorAll('.trigger-btn, .quick-action-btn:not(#toolbar-picker-btn)');
    triggerBtns.forEach((btn) => {
      btn.addEventListener('click', async (e) => {
        (e.currentTarget as HTMLElement)?.blur();
        const mappingId = (e.currentTarget as HTMLElement).getAttribute('data-mapping-id');
        const mapping = this.allPageMappings.find((m) => m.id === mappingId);
        if (mapping) {
          logger.info('action', `Executing shortcut button: ${mapping.name}`);
          const res = await executeAction(mapping.action, mapping.targetLocator, document);
          if (!res.success) {
            this.showToast(`Action failed: ${res.error || 'Element not found on this page'}`);
          }
        }
      });
    });
  }

  private showToast(message: string): void {
    const toast = document.createElement('div');
    toast.id = 'assign-key-toolbar-toast';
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

export const floatingToolbar = new FloatingToolbar();
