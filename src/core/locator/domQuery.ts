/**
 * Queries elements across standard DOM and open ShadowRoots
 * Inspired by Vimium and Web Component traversal engines
 */
export function findElementsAcrossDOM(selector: string, doc: Document = document): HTMLElement[] {
  const results: HTMLElement[] = [];
  try {
    results.push(...Array.from(doc.querySelectorAll<HTMLElement>(selector)));
  } catch {
    // Selector syntax error
    return results;
  }

  // If not found in main document, traverse open shadow roots
  if (results.length === 0) {
    try {
      const all = doc.querySelectorAll('*');
      for (let i = 0; i < all.length; i++) {
        const shadow = all[i].shadowRoot;
        if (shadow) {
          try {
            const matches = shadow.querySelectorAll<HTMLElement>(selector);
            if (matches.length > 0) {
              results.push(...Array.from(matches));
            }
          } catch {
            // Ignore syntax errors in inner shadow root queries
          }
        }
      }
    } catch {
      // Ignore
    }
  }

  return results;
}
