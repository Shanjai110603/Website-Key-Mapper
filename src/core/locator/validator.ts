import { TargetLocator } from '@/types/storage';
import { TestLocatorResultPayload } from '@/types/messages';
import { computeAccessibleName } from './generator';

/**
 * Checks if an element is currently visible in the DOM
 */
export function isElementVisible(el: HTMLElement): boolean {
  if (!el.isConnected) return false;

  // Check hidden attribute
  if (el.hidden || el.getAttribute('aria-hidden') === 'true') {
    return false;
  }

  // Check offsetParent (false for display:none except for <body> or fixed)
  if (el.offsetParent === null && el.tagName.toLowerCase() !== 'body') {
    const style = window.getComputedStyle ? window.getComputedStyle(el) : null;
    if (style && (style.position === 'fixed' || style.position === 'sticky')) {
      return style.display !== 'none' && style.visibility !== 'hidden' && style.opacity !== '0';
    }
    return false;
  }

  const style = window.getComputedStyle ? window.getComputedStyle(el) : null;
  if (style) {
    if (style.display === 'none' || style.visibility === 'hidden' || style.opacity === '0') {
      return false;
    }
  }

  const rect = el.getBoundingClientRect();
  return rect.width > 0 && rect.height > 0;
}

/**
 * Highlights an element temporarily with an outline / pulse animation
 */
export function flashHighlightElement(el: HTMLElement, durationMs = 1500): void {
  const originalOutline = el.style.outline;
  const originalOutlineOffset = el.style.outlineOffset;
  const originalTransition = el.style.transition;

  el.style.transition = 'outline 0.15s ease-in-out';
  el.style.outline = '3px solid #6366f1';
  el.style.outlineOffset = '2px';

  setTimeout(() => {
    el.style.outline = originalOutline;
    el.style.outlineOffset = originalOutlineOffset;
    el.style.transition = originalTransition;
  }, durationMs);
}

import { findElementsAcrossDOM } from './domQuery';
export { findElementsAcrossDOM };

/**
 * Finds an element using primary selector with fallbacks
 */
export function resolveTargetElement(
  locator: TargetLocator,
  doc: Document = document
): { element: HTMLElement | null; matchedCount: number; usedFallback: boolean } {
  // 1. Try primary selector
  try {
    const primaryMatches = findElementsAcrossDOM(locator.primarySelector, doc);
    if (primaryMatches.length > 0) {
      return {
        element: primaryMatches[0],
        matchedCount: primaryMatches.length,
        usedFallback: false
      };
    }
  } catch {
    // Primary selector error, proceed to fallbacks
  }

  // 2. Try fallbacks
  if (Array.isArray(locator.fallbackSelectors)) {
    for (const fallback of locator.fallbackSelectors) {
      try {
        const matches = findElementsAcrossDOM(fallback, doc);
        if (matches.length > 0) {
          return {
            element: matches[0],
            matchedCount: matches.length,
            usedFallback: true
          };
        }
      } catch {
        // Fallback error, try next
      }
    }
  }

  // 3. Dynamic state-resilient fallback:
  // If element was a toggle button whose aria-label, aria-pressed, or aria-expanded changed after clicking
  if (locator.primarySelector && /\[aria-(label|pressed|expanded)=[^\]]+\]/.test(locator.primarySelector)) {
    try {
      const stripped = locator.primarySelector.replace(/\[aria-(label|pressed|expanded)=[^\]]+\]/g, '');
      if (stripped && stripped !== locator.primarySelector) {
        const matches = findElementsAcrossDOM(stripped, doc);
        if (matches.length > 0) {
          return {
            element: matches[0],
            matchedCount: matches.length,
            usedFallback: true
          };
        }
      }
    } catch {
      // Ignore
    }
  }

  return { element: null, matchedCount: 0, usedFallback: false };
}

/**
 * Validates a locator against the live DOM and returns structured diagnostic payload
 */
export function testLocatorInDom(
  locator: TargetLocator,
  doc: Document = document,
  highlight = true
): TestLocatorResultPayload {
  const { element, matchedCount } = resolveTargetElement(locator, doc);

  if (!element) {
    return {
      found: false,
      matchCount: 0,
      isAmbiguous: false,
      confidence: 'low'
    };
  }

  const isVisible = isElementVisible(element);
  const accessibleName = computeAccessibleName(element);
  const tagName = element.tagName.toLowerCase();
  const previewText = element.textContent?.trim().slice(0, 60);

  const isClickable = !('disabled' in element && (element as any).disabled) &&
    !(element.getAttribute('aria-disabled') === 'true');

  if (highlight && isVisible) {
    flashHighlightElement(element);
  }

  const isAmbiguous = matchedCount > 1;
  const confidence = isAmbiguous ? 'low' : locator.confidence || 'high';

  return {
    found: true,
    matchCount: matchedCount,
    tagName,
    accessibleName,
    isVisible,
    isClickable,
    isAmbiguous,
    confidence,
    previewText
  };
}
