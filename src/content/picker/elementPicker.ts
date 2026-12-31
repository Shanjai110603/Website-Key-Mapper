import { generateStableLocator, computeAccessibleName } from '@/core/locator/generator';
import { ElementPickedPayload, ExtensionMessageType } from '@/types/messages';
import { logger } from '@/core/diagnostics/logger';
import { assignModal } from './assignModal';

function isExtensionElement(el: Element | null): boolean {
  if (!el) return false;
  const id = el.id || '';
  if (id.startsWith('assign-key-') || id.startsWith('ak-')) return true;

  // Check standard ancestor chain
  try {
    if (el.closest && el.closest('[id^="assign-key-"], [id^="ak-"], #assign-key-toolbar-host, #assign-key-modal-host')) {
      return true;
    }
  } catch {
    // Ignore selector errors
  }

  // Check if inside a ShadowRoot attached to an extension container
  try {
    const root = el.getRootNode ? el.getRootNode() : null;
    if (root && root instanceof ShadowRoot && root.host) {
      const hostId = (root.host as HTMLElement).id || '';
      if (hostId.startsWith('assign-key-') || hostId.startsWith('ak-')) {
        return true;
      }
    }
  } catch {
    // Ignore shadow root check errors
  }

  return false;
}

class ElementPicker {
  private isActive = false;
  private overlayEl: HTMLDivElement | null = null;
  private badgeEl: HTMLDivElement | null = null;
  private currentHoveredEl: HTMLElement | null = null;

  constructor() {
    this.handleMouseMove = this.handleMouseMove.bind(this);
    this.handleClick = this.handleClick.bind(this);
    this.handleKeyDown = this.handleKeyDown.bind(this);
  }

  public start(): void {
    if (this.isActive) return;
    assignModal.destroy();
    this.isActive = true;

    this.createUI();
    document.addEventListener('mousemove', this.handleMouseMove, true);
    document.addEventListener('click', this.handleClick, true);
    document.addEventListener('keydown', this.handleKeyDown, true);

    // Add cursor style to body
    document.body.style.cursor = 'crosshair';
    logger.info('picker', 'Element picker mode activated');
  }

  public stop(): void {
    if (!this.isActive) return;
    this.isActive = false;

    document.removeEventListener('mousemove', this.handleMouseMove, true);
    document.removeEventListener('click', this.handleClick, true);
    document.removeEventListener('keydown', this.handleKeyDown, true);

    document.body.style.cursor = '';
    this.removeUI();
    this.currentHoveredEl = null;
    logger.info('picker', 'Element picker mode deactivated');
  }

  private createUI(): void {
    // Floating highlight box
    this.overlayEl = document.createElement('div');
    this.overlayEl.id = 'assign-key-picker-overlay';
    Object.assign(this.overlayEl.style, {
      position: 'fixed',
      pointerEvents: 'auto',
      cursor: 'crosshair',
      zIndex: '2147483646',
      border: '2px solid #6366f1',
      backgroundColor: 'rgba(99, 102, 241, 0.15)',
      borderRadius: '4px',
      transition: 'top 0.05s ease-out, left 0.05s ease-out, width 0.05s ease-out, height 0.05s ease-out',
      display: 'none'
    });

    // Directly capture clicks and pointerdown on the overlay so browser UA shadow roots cannot swallow them
    this.overlayEl.addEventListener('click', this.handleClick, true);
    this.overlayEl.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      e.stopPropagation();
    }, true);
    this.overlayEl.addEventListener('mousedown', (e) => {
      e.preventDefault();
      e.stopPropagation();
    }, true);

    // Inspector info badge
    this.badgeEl = document.createElement('div');
    this.badgeEl.id = 'assign-key-picker-badge';
    Object.assign(this.badgeEl.style, {
      position: 'fixed',
      pointerEvents: 'none',
      zIndex: '2147483647',
      backgroundColor: '#0f172a',
      color: '#f8fafc',
      fontFamily: 'system-ui, -apple-system, sans-serif',
      fontSize: '12px',
      lineHeight: '1.4',
      padding: '4px 8px',
      borderRadius: '6px',
      boxShadow: '0 4px 12px rgba(0, 0, 0, 0.3)',
      border: '1px solid #334155',
      display: 'none',
      whiteSpace: 'nowrap',
      maxWidth: '360px',
      overflow: 'hidden',
      textOverflow: 'ellipsis'
    });

    document.documentElement.appendChild(this.overlayEl);
    document.documentElement.appendChild(this.badgeEl);
  }

  private removeUI(): void {
    if (this.overlayEl && this.overlayEl.parentNode) {
      this.overlayEl.parentNode.removeChild(this.overlayEl);
    }
    if (this.badgeEl && this.badgeEl.parentNode) {
      this.badgeEl.parentNode.removeChild(this.badgeEl);
    }
    this.overlayEl = null;
    this.badgeEl = null;
  }

  private handleMouseMove(e: MouseEvent): void {
    if (!this.isActive) return;

    if (this.overlayEl) {
      this.overlayEl.style.pointerEvents = 'none';
    }
    let target = document.elementFromPoint(e.clientX, e.clientY) as HTMLElement | null;

    // Pierce open shadow roots (e.g. YouTube & modern Web Components)
    while (target && target.shadowRoot && !isExtensionElement(target)) {
      try {
        const inner = target.shadowRoot.elementFromPoint(e.clientX, e.clientY) as HTMLElement | null;
        if (!inner || inner === target) break;
        target = inner;
      } catch {
        break;
      }
    }

    if (this.overlayEl) {
      this.overlayEl.style.pointerEvents = 'auto';
    }

    if (!target || target === this.overlayEl || target === this.badgeEl || isExtensionElement(target)) {
      return;
    }

    this.currentHoveredEl = target;
    const rect = target.getBoundingClientRect();

    if (this.overlayEl && this.badgeEl) {
      this.overlayEl.style.display = 'block';
      this.overlayEl.style.top = `${rect.top}px`;
      this.overlayEl.style.left = `${rect.left}px`;
      this.overlayEl.style.width = `${rect.width}px`;
      this.overlayEl.style.height = `${rect.height}px`;

      // Position badge directly above element, or below if near top of viewport
      const badgeHeight = 26;
      let badgeTop = rect.top - badgeHeight - 6;
      if (badgeTop < 10) {
        badgeTop = rect.bottom + 6;
      }
      let badgeLeft = Math.max(10, Math.min(rect.left, window.innerWidth - 300));

      this.badgeEl.style.display = 'block';
      this.badgeEl.style.top = `${badgeTop}px`;
      this.badgeEl.style.left = `${badgeLeft}px`;

      const tagName = target.tagName.toLowerCase();
      const idStr = target.id ? `#${target.id}` : '';
      const isMedia = tagName === 'audio' || tagName === 'video';
      const accName = computeAccessibleName(target);
      const accInfo = isMedia
        ? ` (Audio Player: Play / Pause)`
        : accName
        ? ` "${accName.slice(0, 25)}"`
        : '';

      this.badgeEl.innerHTML = `<strong style="color:#818cf8">${tagName}</strong><span style="color:#38bdf8">${idStr}</span><span style="color:${isMedia ? '#34d399' : '#94a3b8'}">${accInfo}</span>`;
    }
  }

  private handleClick(e: MouseEvent): void {
    if (!this.isActive) return;

    e.preventDefault();
    e.stopPropagation();
    e.stopImmediatePropagation();

    let selectedEl = this.currentHoveredEl;
    if (!selectedEl) {
      if (this.overlayEl) this.overlayEl.style.pointerEvents = 'none';
      selectedEl = document.elementFromPoint(e.clientX, e.clientY) as HTMLElement | null;
      while (selectedEl && selectedEl.shadowRoot && !isExtensionElement(selectedEl)) {
        try {
          const inner = selectedEl.shadowRoot.elementFromPoint(e.clientX, e.clientY) as HTMLElement | null;
          if (!inner || inner === selectedEl) break;
          selectedEl = inner;
        } catch {
          break;
        }
      }
    }
    this.stop();

    if (!selectedEl || isExtensionElement(selectedEl)) return;

    // Generate locator
    const locator = generateStableLocator(selectedEl, document);
    const tagName = selectedEl.tagName.toLowerCase();
    const accessibleName = computeAccessibleName(selectedEl);

    // Extract attributes (safely redacting sensitive values like passwords, tokens)
    const isSensitiveInput = selectedEl instanceof HTMLInputElement &&
      (selectedEl.type === 'password' || /password|secret|token|cvv|ssn/i.test(selectedEl.name || selectedEl.id || ''));

    const attributes: Record<string, string> = {};
    for (let i = 0; i < selectedEl.attributes.length; i++) {
      const attr = selectedEl.attributes[i];
      if (attr.name !== 'style') {
        if (isSensitiveInput && attr.name === 'value') {
          attributes[attr.name] = '••••••••';
        } else {
          attributes[attr.name] = attr.value;
        }
      }
    }

    const payload: ElementPickedPayload = {
      locator,
      elementDetails: {
        tagName,
        id: selectedEl.id || undefined,
        classList: Array.from(selectedEl.classList),
        role: selectedEl.getAttribute('role') || undefined,
        accessibleName: accessibleName || undefined,
        textSnippet: isSensitiveInput ? '[REDACTED]' : selectedEl.textContent?.trim().slice(0, 60),
        attributes
      }
    };

    // Send result to popup/background
    if (typeof chrome !== 'undefined' && chrome.runtime?.sendMessage) {
      chrome.runtime.sendMessage({
        type: ExtensionMessageType.ELEMENT_PICKED,
        payload,
        source: 'content',
        timestamp: Date.now()
      }).catch(() => {});
    }

    // Immediately present the in-page quick assignment modal
    assignModal.show(payload);
  }

  private handleKeyDown(e: KeyboardEvent): void {
    if (!this.isActive) return;

    if (e.key === 'Escape') {
      e.preventDefault();
      e.stopPropagation();
      this.stop();

      if (typeof chrome !== 'undefined' && chrome.runtime?.sendMessage) {
        chrome.runtime.sendMessage({
          type: ExtensionMessageType.PICKER_CANCELLED,
          source: 'content',
          timestamp: Date.now()
        });
      }
    }
  }
}

export const elementPicker = new ElementPicker();
