import { storageRepo } from '@/core/storage/storageRepo';
import { resolveActiveProfilesForUrl, resolveActiveMappingsForUrl } from '@/core/profiles/profileResolver';
import { shortcutEngine } from './shortcutEngine';
import { floatingToolbar } from './toolbar/floatingToolbar';
import { elementPicker } from './picker/elementPicker';
import { testLocatorInDom } from '@/core/locator/validator';
import { executeAction } from '@/core/actions/actionExecutor';
import { ExtensionMessageType, PageContextPayload } from '@/types/messages';

let currentHref = window.location.href;

/**
 * Checks whether the extension context is still active (prevents orphaned content script errors after extension reload)
 */
export function isExtensionContextValid(): boolean {
  try {
    return Boolean(typeof chrome !== 'undefined' && chrome.runtime?.id);
  } catch {
    return false;
  }
}

/**
 * Syncs active mappings and toolbar according to the current URL
 */
async function syncPageContext(): Promise<void> {
  if (!isExtensionContextValid()) {
    shortcutEngine.stop();
    floatingToolbar.destroy();
    return;
  }

  try {
    const state = await storageRepo.getState();
    const url = window.location.href;

    const { activeMappings } = resolveActiveMappingsForUrl(
      state.profiles,
      state.mappings,
      url
    );

    // Update keyboard shortcut engine
    shortcutEngine.setMappings(activeMappings);

    // Update floating toolbar (only in top-level window, not child iframes)
    if (window === window.top) {
      floatingToolbar.update(activeMappings, state.preferences);
    }
  } catch {
    // Ignore sync errors
  }
}

/**
 * Listen for extension runtime messages
 */
function setupMessageListener(): void {
  if (typeof chrome === 'undefined' || !chrome.runtime?.onMessage) return;

  chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
    if (!message || !message.type) return;

    switch (message.type) {
      case ExtensionMessageType.START_PICKER: {
        if (window === window.top) {
          elementPicker.start();
          sendResponse({ success: true });
        }
        break;
      }

      case ExtensionMessageType.STOP_PICKER: {
        if (window === window.top) {
          elementPicker.stop();
          sendResponse({ success: true });
        }
        break;
      }

      case ExtensionMessageType.TEST_LOCATOR: {
        const payload = message.payload;
        if (payload?.locator) {
          const result = testLocatorInDom(payload.locator, document, payload.highlight !== false);
          sendResponse(result);
        } else {
          sendResponse({ found: false, matchCount: 0, isAmbiguous: false, confidence: 'low' });
        }
        break;
      }

      case ExtensionMessageType.EXECUTE_MAPPING: {
        const mapping = message.payload?.mapping;
        if (mapping) {
          executeAction(mapping.action, mapping.targetLocator, document).then((res) => {
            sendResponse(res);
          });
          return true; // Keep message channel open for async response
        }
        break;
      }

      case ExtensionMessageType.GET_PAGE_CONTEXT: {
        storageRepo.getState().then((state) => {
          const activeProfiles = resolveActiveProfilesForUrl(state.profiles, window.location.href);
          const { activeMappings } = resolveActiveMappingsForUrl(
            state.profiles,
            state.mappings,
            window.location.href
          );

          const context: PageContextPayload = {
            url: window.location.href,
            domain: window.location.hostname,
            title: document.title,
            hasPermission: true,
            activeProfileIds: activeProfiles.map((p) => p.id),
            activeMappingsCount: activeMappings.length,
            toolbarVisible: state.preferences.toolbarEnabled && !state.preferences.disabledDomains.includes(window.location.hostname.toLowerCase())
          };
          sendResponse(context);
        });
        return true;
      }

      case ExtensionMessageType.STORAGE_UPDATED: {
        syncPageContext().then(() => sendResponse({ success: true }));
        return true;
      }
    }

    return true;
  });
}

/**
 * Handle SPA (Single Page Application) navigation safely without breaking page History APIs
 */
function setupSpaObserver(): void {
  const checkUrl = () => {
    if (window.location.href !== currentHref) {
      currentHref = window.location.href;
      syncPageContext();
    }
  };

  window.addEventListener('popstate', checkUrl);
  window.addEventListener('hashchange', checkUrl);
  window.addEventListener('yt-navigate-finish', checkUrl);
  document.addEventListener('yt-navigate-finish', checkUrl);

  // Periodic safe check for SPAs that change URL via internal router without firing popstate
  setInterval(checkUrl, 1000);
}

// Bootstrap with singleton guard
(async function initContentScript() {
  if ((window as any).__ASSIGN_KEY_CONTENT_SCRIPT_INITIALIZED__) {
    // Avoid re-running on duplicate injection
    return;
  }
  (window as any).__ASSIGN_KEY_CONTENT_SCRIPT_INITIALIZED__ = true;

  try {
    await storageRepo.initialize();
    await syncPageContext();
    setupMessageListener();
    setupSpaObserver();
    window.addEventListener('ak:sync-page-context', () => {
      syncPageContext();
    });
  } catch {
    // Suppress bootstrap errors
  }
})();
