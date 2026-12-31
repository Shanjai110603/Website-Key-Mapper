import { TargetLocator } from '@/types/storage';
import { findElementsAcrossDOM } from './domQuery';

/**
 * Checks whether an ID appears to be dynamic, generated, or unstable
 * Examples to avoid: "radix-:r1:", "ember-1234", "css-893jk", random UUIDs, long numeric sequences
 */
export function isUnstableId(id: string): boolean {
  if (!id || typeof id !== 'string') return true;

  // Never use extension's own UI IDs
  if (id.startsWith('assign-key-') || id.startsWith('ak-')) return true;

  // React 18+ useId format (e.g., ":r1:", ":R3b6:")
  if (/^:[a-zA-Z0-9_-]+:$/.test(id)) return true;

  // Framework auto-generated prefixes
  const unstablePrefixes = [
    'radix-',
    'headlessui-',
    'ember',
    'chakra-',
    'mantine-',
    'react-',
    'mui-',
    'nextjs-',
    'ant-',
    'ng-'
  ];
  if (unstablePrefixes.some((p) => id.toLowerCase().startsWith(p))) {
    return true;
  }

  // Purely numeric or numeric ending (e.g., "button-3819284")
  if (/^\d+$/.test(id) || /-[0-9]{4,}$/.test(id)) {
    return true;
  }

  // UUID pattern
  if (/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id)) {
    return true;
  }

  // CSS modules / styled-components hashed id (e.g. "button-a8f1b2", "box_1x9a8")
  // Only flag if it has digits mixed with alphanumeric hash characters, not pure words like "checkout-button"
  if (/^[a-z]+[_-][a-z0-9]*\d[a-z0-9]*$/i.test(id) && id.split(/[_-]/)[1]?.length >= 6) {
    return true;
  }

  return false;
}

/**
 * Computes an accessible name for an element
 */
export function computeAccessibleName(el: HTMLElement): string {
  // 1. aria-label
  const ariaLabel = el.getAttribute('aria-label');
  if (ariaLabel && ariaLabel.trim()) {
    return ariaLabel.trim();
  }

  // 2. aria-labelledby
  const ariaLabelledBy = el.getAttribute('aria-labelledby');
  if (ariaLabelledBy) {
    const labelledByEl = document.getElementById(ariaLabelledBy);
    if (labelledByEl && labelledByEl.textContent) {
      return labelledByEl.textContent.trim();
    }
  }

  // 3. For form elements, check associated <label>
  if (el instanceof HTMLInputElement || el instanceof HTMLTextAreaElement || el instanceof HTMLSelectElement) {
    if (el.labels && el.labels.length > 0 && el.labels[0].textContent) {
      return el.labels[0].textContent.trim();
    }
    const placeholder = el.getAttribute('placeholder');
    if (placeholder) {
      return placeholder.trim();
    }
  }

  // 4. alt attribute on images
  if (el instanceof HTMLImageElement && el.alt) {
    return el.alt.trim();
  }

  // 5. title attribute
  const title = el.getAttribute('title');
  if (title && title.trim()) {
    return title.trim();
  }

  // 6. Media elements (<audio>, <video>) default accessible name
  const tag = el.tagName.toLowerCase();
  if (tag === 'audio' || (typeof HTMLAudioElement !== 'undefined' && el instanceof HTMLAudioElement)) {
    return 'Audio Player (Play/Pause)';
  }
  if (tag === 'video' || (typeof HTMLVideoElement !== 'undefined' && el instanceof HTMLVideoElement)) {
    return 'Video Player (Play/Pause)';
  }

  // 7. text content (truncated)
  const text = el.textContent?.trim();
  if (text && text.length > 0 && text.length < 80) {
    return text.replace(/\s+/g, ' ');
  }

  return '';
}

export function safeCssEscape(value: string): string {
  if (typeof CSS !== 'undefined' && typeof CSS.escape === 'function') {
    return CSS.escape(value);
  }
  // Basic fallback escaping for CSS selectors
  return value.replace(/([!"#$%&'()*+,.\/:;<=>?@[\\\]^`{|}~])/g, '\\$1');
}

/**
 * Generates the most stable practical locator for an element
 */
export function generateStableLocator(
  element: HTMLElement,
  doc: Document = document
): TargetLocator {
  const isExtensionUi = (el: HTMLElement | null): boolean => {
    if (!el) return false;
    if (el.id?.startsWith('assign-key-') || el.id?.startsWith('ak-')) return true;
    try {
      if (el.closest && el.closest('[id^="assign-key-"], [id^="ak-"], #assign-key-toolbar-host, #assign-key-modal-host, #assign-key-picker-overlay, #assign-key-picker-badge')) {
        return true;
      }
    } catch {}
    try {
      const root = el.getRootNode ? el.getRootNode() : null;
      if (root instanceof ShadowRoot && root.host) {
        const hostId = (root.host as HTMLElement).id || '';
        if (hostId.startsWith('assign-key-') || hostId.startsWith('ak-')) return true;
      }
    } catch {}
    return false;
  };

  if (isExtensionUi(element)) {
    throw new Error('Cannot map shortcuts to the extension\'s own UI elements.');
  }

  const tagName = element.tagName.toLowerCase();
  const accessibleName = computeAccessibleName(element);
  const elementText = element.textContent?.trim().slice(0, 80).replace(/\s+/g, ' ');

  const candidateSelectors: { selector: string; strategy: TargetLocator['strategy']; priority: number }[] = [];

  // 1. Stable ID
  if (element.id && !isUnstableId(element.id)) {
    const safeId = safeCssEscape(element.id);
    candidateSelectors.push({
      selector: `#${safeId}`,
      strategy: 'id',
      priority: 10
    });
  }

  // 2. High-priority Data Attributes (Test & QA attributes)
  const testAttributes = [
    'data-testid',
    'data-test',
    'data-qa',
    'data-cy',
    'data-action',
    'data-nav',
    'data-key'
  ];

  for (const attr of testAttributes) {
    const val = element.getAttribute(attr);
    if (val) {
      const sel = `${tagName}[${attr}="${safeCssEscape(val)}"]`;
      candidateSelectors.push({
        selector: sel,
        strategy: 'data-attribute',
        priority: 9
      });
    }
  }

  // 3. Aria-label / Accessible name
  const ariaLabel = element.getAttribute('aria-label');
  if (ariaLabel) {
    const sel = `${tagName}[aria-label="${safeCssEscape(ariaLabel)}"]`;
    candidateSelectors.push({
      selector: sel,
      strategy: 'aria',
      priority: 8
    });
  }

  // 4. Role + accessible name / title
  const role = element.getAttribute('role');
  if (role && accessibleName) {
    const sel = `[role="${safeCssEscape(role)}"][aria-label="${safeCssEscape(accessibleName)}"]`;
    candidateSelectors.push({
      selector: sel,
      strategy: 'role-and-name',
      priority: 7
    });
  }

  // 5. Form controls: name, type, placeholder
  if (element instanceof HTMLInputElement || element instanceof HTMLButtonElement) {
    const name = element.getAttribute('name');
    if (name) {
      const sel = `${tagName}[name="${safeCssEscape(name)}"]`;
      candidateSelectors.push({
        selector: sel,
        strategy: 'form-control',
        priority: 8
      });
    }
  }

  // 6. Stable class combinations (excluding framework generated utility classes like `css-`, `tw-`, etc.)
  const stableClasses = Array.from(element.classList).filter((c) => {
    return !/^(css-|tw-|jsx-|svelte-|sc-|_[a-z0-9]{4,})/.test(c) && !/^\d+$/.test(c);
  });

  if (stableClasses.length > 0) {
    const classSel = `${tagName}.${stableClasses.map((c) => safeCssEscape(c)).join('.')}`;
    candidateSelectors.push({
      selector: classSel,
      strategy: 'css-path',
      priority: 5
    });
  }

  // 7. Media element tag selector (high priority if uniquely present on page)
  if (tagName === 'audio' || tagName === 'video') {
    candidateSelectors.push({
      selector: tagName,
      strategy: 'css-path',
      priority: 6
    });
  }

  // 8. Structural CSS fallback path
  const structuralPath = generateStructuralPath(element);
  candidateSelectors.push({
    selector: structuralPath,
    strategy: 'css-path',
    priority: 2
  });

  // Evaluate candidates against DOM to find the most unique, confident selector
  let bestCandidate = candidateSelectors[0];
  let bestConfidence: TargetLocator['confidence'] = 'low';
  let isAmbiguous = false;
  let matchCount = 0;

  const validSelectors: string[] = [];

  for (const cand of candidateSelectors) {
    try {
      const matches = findElementsAcrossDOM(cand.selector, doc);
      if (matches.length === 1 && matches[0] === element) {
        // Unique match found!
        if (!bestCandidate || bestCandidate.priority < cand.priority) {
          bestCandidate = cand;
          bestConfidence = cand.priority >= 7 ? 'high' : 'medium';
          isAmbiguous = false;
          matchCount = 1;
        }
        if (!validSelectors.includes(cand.selector)) {
          validSelectors.push(cand.selector);
        }
      } else if (matches.length > 1) {
        // Ambiguous match - still useful as structural fallback
        if (!validSelectors.includes(cand.selector)) {
          validSelectors.push(cand.selector);
        }
        if (!bestCandidate) {
          bestCandidate = cand;
          matchCount = matches.length;
          isAmbiguous = true;
          bestConfidence = 'low';
        }
      }
    } catch {
      // Invalid selector syntax, ignore
    }
  }

  // If still ambiguous, qualify best candidate with parent or structural path
  let primarySelector = bestCandidate ? bestCandidate.selector : structuralPath;
  let finalStrategy = bestCandidate ? bestCandidate.strategy : 'css-path';

  try {
    const finalMatches = findElementsAcrossDOM(primarySelector, doc);
    matchCount = finalMatches.length;
    isAmbiguous = matchCount > 1;
    if (matchCount === 1) {
      bestConfidence = bestCandidate?.priority >= 7 ? 'high' : 'medium';
    } else {
      bestConfidence = 'low';
    }
  } catch {
    // Fallback safe
    primarySelector = structuralPath;
  }

  const fallbackSelectors = validSelectors.filter((s) => s !== primarySelector).slice(0, 4);

  return {
    id: `loc-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`,
    primarySelector,
    fallbackSelectors,
    strategy: finalStrategy,
    elementTag: tagName,
    elementText,
    accessibleName,
    confidence: bestConfidence,
    isAmbiguous,
    expectedMatchCount: 1
  };
}

/**
 * Builds a clean structural path traversing up parent nodes
 */
export function generateStructuralPath(element: HTMLElement): string {
  const path: string[] = [];
  let current: HTMLElement | null = element;

  while (current && current !== document.body && current !== document.documentElement) {
    const tag = current.tagName.toLowerCase();

    // If an ancestor has a stable ID, anchor from it
    if (current.id && !isUnstableId(current.id)) {
      path.unshift(`#${safeCssEscape(current.id)}`);
      break;
    }

    const parent = current.parentElement;
    if (parent) {
      const siblings = Array.from(parent.children).filter(
        (child) => child.tagName.toLowerCase() === tag
      );
      if (siblings.length > 1) {
        const index = siblings.indexOf(current) + 1;
        path.unshift(`${tag}:nth-of-type(${index})`);
      } else {
        path.unshift(tag);
      }
    } else {
      path.unshift(tag);
    }

    current = current.parentElement;
    if (path.length >= 5) break; // Avoid overly deep selectors
  }

  return path.join(' > ');
}
