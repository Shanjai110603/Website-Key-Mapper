import { logger } from '../diagnostics/logger';

/**
 * Extracts a match pattern origin from a domain or full URL
 * e.g. "github.com" -> "*://*.github.com/*"
 * e.g. "https://example.com/page" -> "*://*.example.com/*"
 */
export function getOriginPattern(domainOrUrl: string): string {
  try {
    let hostname = domainOrUrl.trim().toLowerCase();
    if (hostname.startsWith('http://') || hostname.startsWith('https://')) {
      const u = new URL(hostname);
      hostname = u.hostname;
    }

    // Strip leading wildcard if any
    if (hostname.startsWith('*.')) {
      hostname = hostname.slice(2);
    }

    return `*://*.${hostname}/*`;
  } catch {
    return `*://*.${domainOrUrl}/*`;
  }
}

export class PermissionManager {
  /**
   * Checks if host permission is already granted for the specified domain or URL
   */
  public async hasHostPermission(domainOrUrl: string): Promise<boolean> {
    if (typeof chrome === 'undefined' || !chrome.permissions?.contains) {
      return true; // Test environment assumption
    }

    const origin = getOriginPattern(domainOrUrl);
    try {
      return await chrome.permissions.contains({ origins: [origin] });
    } catch (err: any) {
      logger.warn('permission', `Permission check error for ${origin}`, { error: err?.message });
      return false;
    }
  }

  /**
   * Requests host permission for a website. Must be triggered from a user gesture (e.g. click in popup or options).
   */
  public async requestHostPermission(domainOrUrl: string): Promise<boolean> {
    if (typeof chrome === 'undefined' || !chrome.permissions?.request) {
      return true;
    }

    const origin = getOriginPattern(domainOrUrl);
    try {
      const granted = await chrome.permissions.request({ origins: [origin] });
      logger.info('permission', `Permission request for ${origin} result: ${granted}`);
      return granted;
    } catch (err: any) {
      logger.error('permission', `Permission request error for ${origin}`, { error: err?.message });
      return false;
    }
  }

  /**
   * Revokes host permission for a website.
   */
  public async revokeHostPermission(domainOrUrl: string): Promise<boolean> {
    if (typeof chrome === 'undefined' || !chrome.permissions?.remove) {
      return true;
    }

    const origin = getOriginPattern(domainOrUrl);
    try {
      const removed = await chrome.permissions.remove({ origins: [origin] });
      logger.info('permission', `Permission revoke for ${origin} result: ${removed}`);
      return removed;
    } catch (err: any) {
      logger.error('permission', `Permission revoke error for ${origin}`, { error: err?.message });
      return false;
    }
  }
}

export const permissionManager = new PermissionManager();
