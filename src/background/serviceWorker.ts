import { storageRepo } from '@/core/storage/storageRepo';
import { permissionManager } from '@/core/permissions/permissionManager';
import { ExtensionMessageType } from '@/types/messages';
import { logger } from '@/core/diagnostics/logger';

// On extension installed or updated
chrome.runtime.onInstalled.addListener(async (details) => {
  logger.info('storage', `Extension installed/updated: ${details.reason}`);
  await storageRepo.initialize();
});

// Broadcast storage updates to all tabs when configuration changes
chrome.storage.onChanged.addListener(async (changes, areaName) => {
  if (areaName === 'local') {
    // Check if repository data or config changed
    if (!changes['assign_key_browser_data'] && !changes['mappings'] && !changes['profiles'] && !changes['preferences']) {
      return;
    }

    try {
      const tabs = await chrome.tabs.query({});
      for (const tab of tabs) {
        if (tab.id) {
          chrome.tabs.sendMessage(tab.id, {
            type: ExtensionMessageType.STORAGE_UPDATED,
            timestamp: Date.now()
          }).catch(() => {
            // Tab may not have content script injected yet or is internal
          });
        }
      }
    } catch {
      // Ignore broadcast errors
    }
  }
});

// Background message listener
chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  if (!message || !message.type) return;

  switch (message.type) {
    case ExtensionMessageType.CHECK_HOST_PERMISSION: {
      const domain = message.payload?.domain;
      if (domain) {
        permissionManager.hasHostPermission(domain).then((has) => sendResponse({ hasPermission: has }));
        return true;
      }
      break;
    }

    case ExtensionMessageType.REQUEST_HOST_PERMISSION: {
      const domain = message.payload?.domain;
      if (domain) {
        permissionManager.requestHostPermission(domain).then((granted) => sendResponse({ granted }));
        return true;
      }
      break;
    }

    case ExtensionMessageType.REVOKE_HOST_PERMISSION: {
      const domain = message.payload?.domain;
      if (domain) {
        permissionManager.revokeHostPermission(domain).then((revoked) => sendResponse({ revoked }));
        return true;
      }
      break;
    }

    case 'DISABLE_TOOLBAR_DOMAIN': {
      const domain = message.payload?.domain;
      if (domain) {
        storageRepo.getPreferences().then((prefs) => {
          if (!prefs.disabledDomains.includes(domain)) {
            storageRepo.updatePreferences({
              disabledDomains: [...prefs.disabledDomains, domain]
            });
          }
        });
      }
      break;
    }

    case 'INJECT_CONTENT_SCRIPT': {
      const tabId = message.payload?.tabId || sender.tab?.id;
      if (tabId) {
        chrome.scripting.executeScript({
          target: { tabId },
          files: ['content.js']
        }).then(() => {
          sendResponse({ success: true });
        }).catch((err) => {
          sendResponse({ success: false, error: err?.message });
        });
        return true;
      }
      break;
    }
  }

  return true;
});
