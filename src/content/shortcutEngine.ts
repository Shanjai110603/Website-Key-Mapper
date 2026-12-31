import { Mapping } from '@/types/storage';
import {
  matchesShortcut,
  isTypingInField,
  shouldExecuteGivenTypingStatus
} from '@/core/shortcuts/keyNormalizer';
import { executeAction } from '@/core/actions/actionExecutor';
import { logger } from '@/core/diagnostics/logger';

export class ContentShortcutEngine {
  private activeMappings: Mapping[] = [];
  private isListening = false;

  constructor() {
    this.handleKeyDown = this.handleKeyDown.bind(this);
  }

  public setMappings(mappings: Mapping[]): void {
    this.activeMappings = mappings.filter((m) => m.enabled && m.shortcut?.normalizedString);
    if (!this.isListening && this.activeMappings.length > 0) {
      this.start();
    }
  }

  public start(): void {
    if (this.isListening) return;
    this.isListening = true;
    window.addEventListener('keydown', this.handleKeyDown, true); // Capture phase
  }

  public stop(): void {
    if (!this.isListening) return;
    this.isListening = false;
    window.removeEventListener('keydown', this.handleKeyDown, true);
  }

  private async handleKeyDown(e: KeyboardEvent): Promise<void> {
    if (this.activeMappings.length === 0) return;

    // Do not trigger shortcuts if the assignment modal is open
    if (document.getElementById('assign-key-modal-host')) {
      return;
    }

    // Only suppress shortcuts if the user is typing directly inside an extension input (e.g. toolbar search)
    const target = e.target as HTMLElement | null;
    if (target && (target.id === 'popup-search-input' || (target.tagName === 'INPUT' && (target.id.startsWith('ak-') || target.id.startsWith('assign-key-'))))) {
      return;
    }

    // Find the first matching mapping (precedence is already sorted during active mapping resolution)
    const matchingMapping = this.activeMappings.find((m) => {
      return m.shortcut && matchesShortcut(e, m.shortcut);
    });

    if (!matchingMapping || !matchingMapping.shortcut) {
      return;
    }

    // Never trigger shortcuts for stale mappings targeting extension UI
    const targetSel = matchingMapping.targetLocator?.primarySelector || '';
    if (targetSel.includes('assign-key-') || targetSel.includes('ak-')) {
      return;
    }

    // Traverse shadow roots to find the real focused element
    let activeEl: Element | null = document.activeElement;
    while (activeEl && (activeEl as HTMLElement).shadowRoot && (activeEl as HTMLElement).shadowRoot?.activeElement) {
      activeEl = (activeEl as HTMLElement).shadowRoot!.activeElement;
    }

    const isTyping = isTypingInField(target) || isTypingInField(activeEl);
    const shouldExecute = shouldExecuteGivenTypingStatus(matchingMapping.shortcut, isTyping);

    if (!shouldExecute) {
      return;
    }

    // Prevent default website handling
    if (matchingMapping.shortcut.preventDefault) {
      e.preventDefault();
    }
    if (matchingMapping.shortcut.stopPropagation) {
      e.stopPropagation();
      e.stopImmediatePropagation();
    }

    // Handle high-impact confirmation if required
    if (matchingMapping.requiresConfirmation) {
      try {
        const msg = matchingMapping.highImpactWarning || `Execute "${matchingMapping.name}"?`;
        if (typeof window.confirm === 'function' && !window.confirm(`[Assign Key Confirmation]\n\n${msg}`)) {
          logger.info('shortcut', `Execution of "${matchingMapping.name}" cancelled by user confirmation`);
          return;
        }
      } catch {
        // If confirm dialog is blocked by Chrome policy in content script, proceed safely
      }
    }

    logger.info('shortcut', `Triggering shortcut "${matchingMapping.shortcut.normalizedString}" for mapping "${matchingMapping.name}"`);
    const result = await executeAction(matchingMapping.action, matchingMapping.targetLocator, document);

    if (!result.success) {
      logger.warn('action', `Shortcut action execution failed: ${result.error}`, {
        mappingId: matchingMapping.id,
        shortcut: matchingMapping.shortcut.normalizedString
      });
      this.showToast(`Action "${matchingMapping.name}" failed: ${result.error || 'Element not found'}`);
    }
  }

  private showToast(message: string): void {
    const toast = document.createElement('div');
    toast.id = 'assign-key-shortcut-toast';
    Object.assign(toast.style, {
      position: 'fixed',
      bottom: '24px',
      left: '50%',
      transform: 'translateX(-50%)',
      backgroundColor: '#0f172a',
      color: '#f87171',
      border: '1px solid #f87171',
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

export const shortcutEngine = new ContentShortcutEngine();
