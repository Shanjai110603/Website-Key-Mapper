import {
  ActionConfig,
  ActionExecutionResult,
  SingleActionConfig
} from '@/types/actions';
import { TargetLocator } from '@/types/storage';
import { resolveTargetElement } from '../locator/validator';
import { logger } from '../diagnostics/logger';

/**
 * Dispatches realistic input events that notify modern SPA frameworks (React, Vue, Angular, Svelte)
 */
function setElementValueSafely(el: HTMLElement, text: string, mode: 'append' | 'replace'): void {
  const currentVal = (el as any).value !== undefined ? (el as any).value : el.textContent || '';
  const newVal = mode === 'append' ? currentVal + text : text;

  if (el instanceof HTMLInputElement || el instanceof HTMLTextAreaElement) {
    // React 16+ value tracker bypass
    const valueSetter = Object.getOwnPropertyDescriptor(
      el instanceof HTMLInputElement ? HTMLInputElement.prototype : HTMLTextAreaElement.prototype,
      'value'
    )?.set;

    if (valueSetter) {
      valueSetter.call(el, newVal);
    } else {
      el.value = newVal;
    }

    el.dispatchEvent(new Event('input', { bubbles: true, cancelable: true }));
    el.dispatchEvent(new Event('change', { bubbles: true }));
  } else if (el.isContentEditable || el.getAttribute('contenteditable') === 'true') {
    el.textContent = newVal;
    el.dispatchEvent(new Event('input', { bubbles: true, cancelable: true }));
  }
}

/**
 * Safely executes a single action on a DOM element or window context
 */
export async function executeSingleAction(
  action: SingleActionConfig,
  locator?: TargetLocator,
  doc: Document = document
): Promise<ActionExecutionResult> {
  const startTime = Date.now();
  const dispatchedAt = startTime;

  try {
    // 1. Navigation Action (Does not require a target element)
    if (action.type === 'navigate') {
      const url = action.url;
      // Reject dangerous URI schemes
      if (!url.startsWith('http://') && !url.startsWith('https://')) {
        return {
          success: false,
          actionType: 'navigate',
          dispatchedAt,
          elementFound: false,
          error: 'Forbidden URL scheme. Only http:// and https:// URLs are permitted.'
        };
      }

      if (action.newTab) {
        if (typeof chrome !== 'undefined' && chrome.tabs?.create) {
          chrome.tabs.create({ url });
        } else {
          window.open(url, '_blank', 'noopener,noreferrer');
        }
      } else {
        window.location.href = url;
      }

      return {
        success: true,
        actionType: 'navigate',
        dispatchedAt,
        elementFound: false,
        message: `Navigated to ${url}`,
        durationMs: Date.now() - startTime
      };
    }

    // Target element is required for DOM actions
    if (!locator) {
      return {
        success: false,
        actionType: action.type,
        dispatchedAt,
        elementFound: false,
        error: 'Target locator is required for this action.'
      };
    }

    const { element, matchedCount } = resolveTargetElement(locator, doc);

    if (!element) {
      logger.warn('action', `Target element not found for selector: ${locator.primarySelector}`);
      return {
        success: false,
        actionType: action.type,
        dispatchedAt,
        elementFound: false,
        matchedCount: 0,
        error: `Element not found for selector: ${locator.primarySelector}`,
        durationMs: Date.now() - startTime
      };
    }

    // Execute according to typed action
    switch (action.type) {
      case 'playPause': {
        const media = (element instanceof HTMLMediaElement || element.tagName.toLowerCase() === 'audio' || element.tagName.toLowerCase() === 'video')
          ? (element as HTMLMediaElement)
          : (element.querySelector<HTMLMediaElement>('audio, video') || doc.querySelector<HTMLMediaElement>('audio, video'));

        if (media) {
          const forceState = 'forceState' in action ? action.forceState : 'toggle';
          let isPlaying = false;
          try {
            if (forceState === 'play') {
              const p = media.play();
              if (p !== undefined) p.catch(() => {});
              isPlaying = true;
            } else if (forceState === 'pause') {
              media.pause();
              isPlaying = false;
            } else {
              if (media.paused) {
                const p = media.play();
                if (p !== undefined) p.catch(() => {});
                isPlaying = true;
              } else {
                media.pause();
                isPlaying = false;
              }
            }
          } catch {
            media.click();
            isPlaying = !media.paused;
          }

          return {
            success: true,
            actionType: 'playPause',
            dispatchedAt,
            elementFound: true,
            matchedCount,
            message: `${isPlaying ? 'Playing' : 'Paused'} <${media.tagName.toLowerCase()}>`,
            durationMs: Date.now() - startTime
          };
        }

        // Fallback: click target element (e.g. custom SVG play button)
        element.click();
        return {
          success: true,
          actionType: 'playPause',
          dispatchedAt,
          elementFound: true,
          matchedCount,
          message: `Clicked <${element.tagName.toLowerCase()}> as media control fallback`,
          durationMs: Date.now() - startTime
        };
      }

      case 'click': {
        // If element is or contains an audio/video player, toggle media playback directly
        const media = (element instanceof HTMLMediaElement || element.tagName.toLowerCase() === 'audio' || element.tagName.toLowerCase() === 'video')
          ? (element as HTMLMediaElement)
          : element.querySelector<HTMLMediaElement>('audio, video');

        if (media) {
          let isPlaying = false;
          try {
            if (media.paused) {
              const p = media.play();
              if (p !== undefined) p.catch(() => {});
              isPlaying = true;
            } else {
              media.pause();
              isPlaying = false;
            }
          } catch {
            element.click();
            isPlaying = !media.paused;
          }

          return {
            success: true,
            actionType: 'click',
            dispatchedAt,
            elementFound: true,
            matchedCount,
            message: `${isPlaying ? 'Playing' : 'Paused'} <${media.tagName.toLowerCase()}>`,
            durationMs: Date.now() - startTime
          };
        }

        const count = action.clickCount || 1;
        for (let i = 0; i < count; i++) {
          const rect = element.getBoundingClientRect();
          const clientX = rect.left + rect.width / 2;
          const clientY = rect.top + rect.height / 2;

          const eventInit: MouseEventInit = {
            bubbles: true,
            cancelable: true,
            composed: true,
            view: window,
            clientX,
            clientY,
            screenX: clientX,
            screenY: clientY,
            button: 0,
            buttons: 1
          };

          try {
            if (typeof PointerEvent !== 'undefined') {
              element.dispatchEvent(new PointerEvent('pointerover', { ...eventInit, pointerId: 1, pointerType: 'mouse', isPrimary: true }));
            }
            element.dispatchEvent(new MouseEvent('mouseover', eventInit));

            if (typeof PointerEvent !== 'undefined') {
              element.dispatchEvent(new PointerEvent('pointerdown', { ...eventInit, pointerId: 1, pointerType: 'mouse', isPrimary: true }));
            }
            element.dispatchEvent(new MouseEvent('mousedown', eventInit));
            if (typeof PointerEvent !== 'undefined') {
              element.dispatchEvent(new PointerEvent('pointerup', { ...eventInit, pointerId: 1, pointerType: 'mouse', isPrimary: true, buttons: 0 }));
            }
            element.dispatchEvent(new MouseEvent('mouseup', { ...eventInit, buttons: 0 }));
          } catch {
            // Safe fallback
          }

          element.click();

          if (count > 1 && i === 1) {
            try {
              element.dispatchEvent(new MouseEvent('dblclick', { ...eventInit, buttons: 0 }));
            } catch {
              // Safe fallback
            }
          }
        }
        return {
          success: true,
          actionType: 'click',
          dispatchedAt,
          elementFound: true,
          matchedCount,
          message: `Dispatched ${count} click(s) to ${element.tagName.toLowerCase()}`,
          durationMs: Date.now() - startTime
        };
      }

      case 'focus': {
        element.focus();
        if (action.selectText && (element instanceof HTMLInputElement || element instanceof HTMLTextAreaElement)) {
          element.select();
        }
        return {
          success: true,
          actionType: 'focus',
          dispatchedAt,
          elementFound: true,
          matchedCount,
          message: `Focused ${element.tagName.toLowerCase()}`,
          durationMs: Date.now() - startTime
        };
      }

      case 'scroll': {
        if (action.position === 'top') {
          window.scrollTo({ top: 0, behavior: action.behavior });
        } else if (action.position === 'bottom') {
          window.scrollTo({ top: document.body.scrollHeight, behavior: action.behavior });
        } else if (action.position === 'byOffset' && action.offsetY !== undefined) {
          window.scrollBy({ top: action.offsetY, behavior: action.behavior });
        } else {
          // toElement
          element.scrollIntoView({
            behavior: action.behavior,
            block: action.block
          });
        }
        return {
          success: true,
          actionType: 'scroll',
          dispatchedAt,
          elementFound: true,
          matchedCount,
          message: `Scrolled to target element`,
          durationMs: Date.now() - startTime
        };
      }

      case 'enterText': {
        element.focus();
        setElementValueSafely(element, action.text, action.mode);

        if (action.submitOnEnter) {
          // Trigger Enter keypress
          element.dispatchEvent(
            new KeyboardEvent('keydown', { key: 'Enter', code: 'Enter', bubbles: true, cancelable: true })
          );
          // If in a form, trigger submit
          const form = element.closest('form');
          if (form) {
            form.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
          }
        }

        return {
          success: true,
          actionType: 'enterText',
          dispatchedAt,
          elementFound: true,
          matchedCount,
          message: `Entered text into ${element.tagName.toLowerCase()}`,
          durationMs: Date.now() - startTime
        };
      }

      case 'toggle': {
        if (element instanceof HTMLInputElement && (element.type === 'checkbox' || element.type === 'radio')) {
          if (action.forceState === 'check') element.checked = true;
          else if (action.forceState === 'uncheck') element.checked = false;
          else element.checked = !element.checked;

          element.dispatchEvent(new Event('input', { bubbles: true }));
          element.dispatchEvent(new Event('change', { bubbles: true }));
        } else {
          // Toggle aria-checked attribute
          const currentAria = element.getAttribute('aria-checked');
          const isChecked = currentAria === 'true';
          const next = action.forceState === 'check' ? true : action.forceState === 'uncheck' ? false : !isChecked;
          element.setAttribute('aria-checked', String(next));
          element.click();
        }

        return {
          success: true,
          actionType: 'toggle',
          dispatchedAt,
          elementFound: true,
          matchedCount,
          message: `Toggled state of ${element.tagName.toLowerCase()}`,
          durationMs: Date.now() - startTime
        };
      }

      case 'copySelection': {
        let textToCopy = window.getSelection()?.toString() || '';

        if (!textToCopy && action.fallbackFromTarget) {
          if (element instanceof HTMLInputElement || element instanceof HTMLTextAreaElement) {
            textToCopy = element.value;
          } else {
            textToCopy = element.textContent || '';
          }
        }

        if (textToCopy) {
          if (navigator.clipboard?.writeText) {
            await navigator.clipboard.writeText(textToCopy);
          } else {
            // Document execCommand fallback
            const dummy = document.createElement('textarea');
            dummy.value = textToCopy;
            document.body.appendChild(dummy);
            dummy.select();
            document.execCommand('copy');
            document.body.removeChild(dummy);
          }
        }

        return {
          success: true,
          actionType: 'copySelection',
          dispatchedAt,
          elementFound: true,
          matchedCount,
          message: `Copied ${textToCopy.length} characters to clipboard`,
          durationMs: Date.now() - startTime
        };
      }

      default:
        return {
          success: false,
          actionType: (action as any).type,
          dispatchedAt,
          elementFound: true,
          error: `Unsupported action type: ${(action as any).type}`
        };
    }
  } catch (err: any) {
    logger.error('action', `Action execution error`, { error: err?.message, actionType: action.type });
    return {
      success: false,
      actionType: action.type,
      dispatchedAt,
      elementFound: false,
      error: err?.message || 'Unknown execution error',
      durationMs: Date.now() - startTime
    };
  }
}

/**
 * Main action executor: Handles both single and sequenced actions
 */
export async function executeAction(
  action: ActionConfig,
  locator?: TargetLocator,
  doc: Document = document
): Promise<ActionExecutionResult> {
  if (action.type !== 'sequence') {
    return executeSingleAction(action, locator, doc);
  }

  // Sequenced action execution
  const startTime = Date.now();
  const dispatchedAt = startTime;

  for (let i = 0; i < action.steps.length; i++) {
    const step = action.steps[i];
    const res = await executeSingleAction(step.action, locator, doc);

    if (!res.success) {
      return {
        success: false,
        actionType: 'sequence',
        dispatchedAt,
        elementFound: res.elementFound,
        error: `Sequence aborted at step ${i + 1}: ${res.error}`,
        durationMs: Date.now() - startTime
      };
    }

    if (step.delayMs > 0 && i < action.steps.length - 1) {
      await new Promise((resolve) => setTimeout(resolve, step.delayMs));
    }
  }

  return {
    success: true,
    actionType: 'sequence',
    dispatchedAt,
    elementFound: true,
    message: `Executed sequence of ${action.steps.length} steps successfully`,
    durationMs: Date.now() - startTime
  };
}
