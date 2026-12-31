import { ShortcutDefinition, TypingBehavior } from '@/types/storage';

export const isMacOS = typeof navigator !== 'undefined' && /Mac|iPod|iPhone|iPad/.test(navigator.userAgent);

// Known browser-reserved shortcut combinations that Chromium will not allow extensions or web pages to intercept or override
export const BROWSER_RESERVED_COMBINATIONS = new Set([
  'ctrl+w',
  'ctrl+t',
  'ctrl+n',
  'ctrl+shift+w',
  'ctrl+shift+t',
  'ctrl+shift+n',
  'ctrl+tab',
  'ctrl+shift+tab',
  'ctrl+shift+i',
  'ctrl+shift+j',
  'ctrl+shift+c',
  'f12',
  'ctrl+alt+delete',
  'ctrl+escape',
  'meta+w',
  'meta+t',
  'meta+n',
  'meta+shift+w',
  'meta+shift+t',
  'meta+shift+n',
  'meta+option+i'
]);

/**
 * Normalizes a KeyboardEvent key name to a canonical string
 */
export function normalizeKey(key: string, _code?: string): string {
  if (!key) return '';

  // Handle common special keys first
  switch (key) {
    case ' ':
    case 'Spacebar':
      return 'Space';
    case 'Esc':
      return 'Escape';
    case 'Left':
      return 'ArrowLeft';
    case 'Right':
      return 'ArrowRight';
    case 'Up':
      return 'ArrowUp';
    case 'Down':
      return 'ArrowDown';
    case 'Del':
      return 'Delete';
    case 'Ins':
      return 'Insert';
  }

  // Standardize single characters
  if (key.length === 1) {
    return key.toUpperCase();
  }

  return key;
}

/**
 * Builds a standardized normalized shortcut string (e.g. "Ctrl+Shift+K")
 */
export function formatShortcutString(modifiers: {
  ctrlKey?: boolean;
  altKey?: boolean;
  shiftKey?: boolean;
  metaKey?: boolean;
}, key: string): string {
  const parts: string[] = [];

  // Deterministic order: Ctrl -> Alt -> Shift -> Meta -> Key
  if (modifiers.ctrlKey) parts.push('Ctrl');
  if (modifiers.altKey) parts.push('Alt');
  if (modifiers.shiftKey) parts.push('Shift');
  if (modifiers.metaKey) parts.push(isMacOS ? 'Cmd' : 'Meta');

  const normalized = normalizeKey(key);
  if (normalized && !['Control', 'Alt', 'Shift', 'Meta'].includes(normalized)) {
    parts.push(normalized);
  }

  return parts.join('+');
}

/**
 * Creates a ShortcutDefinition from a KeyboardEvent
 */
export function createShortcutFromKeyboardEvent(
  e: KeyboardEvent,
  typingBehavior: TypingBehavior = 'ignore'
): ShortcutDefinition | null {
  const normalizedKey = normalizeKey(e.key, e.code);

  // Ignore bare modifier keydown events (e.g. user just pressed Shift)
  if (['Control', 'Alt', 'Shift', 'Meta'].includes(e.key)) {
    return null;
  }

  const normalizedString = formatShortcutString(
    {
      ctrlKey: e.ctrlKey,
      altKey: e.altKey,
      shiftKey: e.shiftKey,
      metaKey: e.metaKey
    },
    normalizedKey
  );

  return {
    key: normalizedKey,
    code: e.code,
    ctrlKey: e.ctrlKey,
    altKey: e.altKey,
    shiftKey: e.shiftKey,
    metaKey: e.metaKey,
    normalizedString,
    typingBehavior,
    preventDefault: true,
    stopPropagation: true,
    preventRepeat: true
  };
}

/**
 * Checks if a shortcut is reserved by Chromium or OS
 */
export function isReservedShortcut(shortcutString: string): boolean {
  const lower = shortcutString.toLowerCase();
  return BROWSER_RESERVED_COMBINATIONS.has(lower);
}

/**
 * Matches an active KeyboardEvent against a stored ShortcutDefinition
 */
export function matchesShortcut(event: KeyboardEvent, def: ShortcutDefinition): boolean {
  // Prevent unintended repeated activation when user holds key down
  if (def.preventRepeat && event.repeat) {
    return false;
  }

  // Check modifier parity
  if (Boolean(def.ctrlKey) !== Boolean(event.ctrlKey)) return false;
  if (Boolean(def.altKey) !== Boolean(event.altKey)) return false;
  if (Boolean(def.shiftKey) !== Boolean(event.shiftKey)) return false;
  if (Boolean(def.metaKey) !== Boolean(event.metaKey)) return false;

  const eventNormalizedKey = normalizeKey(event.key, event.code);
  const defNormalizedKey = normalizeKey(def.key, def.code);

  // Match either by key value or code value for layout independence
  if (eventNormalizedKey.toLowerCase() === defNormalizedKey.toLowerCase()) {
    return true;
  }

  if (def.code && event.code && def.code.toLowerCase() === event.code.toLowerCase()) {
    return true;
  }

  return false;
}

/**
 * Checks if active focus is inside an input, textarea, contenteditable, or rich text editor
 */
export function isTypingInField(target: EventTarget | null): boolean {
  if (!target || !(target instanceof HTMLElement)) {
    return false;
  }

  const tagName = target.tagName.toLowerCase();
  if (tagName === 'input') {
    const inputType = (target as HTMLInputElement).type?.toLowerCase();
    // Non-text inputs (buttons, checkboxes, radio, hidden) don't capture text typing
    const nonTextTypes = ['button', 'submit', 'reset', 'checkbox', 'radio', 'range', 'color', 'file', 'hidden', 'image'];
    return !nonTextTypes.includes(inputType);
  }

  if (tagName === 'textarea' || tagName === 'select') {
    return true;
  }

  // ContentEditable check (supports browser isContentEditable and DOM contentEditable property/attribute)
  const contentEditableAttr = target.getAttribute ? target.getAttribute('contenteditable') : null;
  if (
    target.isContentEditable ||
    (target as any).contentEditable === 'true' ||
    contentEditableAttr === 'true' ||
    contentEditableAttr === ''
  ) {
    return true;
  }

  // Check ARIA rich editor roles
  const role = target.getAttribute('role');
  if (role === 'textbox' || role === 'searchbox' || role === 'combobox') {
    return true;
  }

  // Active rich code editor input areas
  if (target.closest('.monaco-editor .inputarea, .CodeMirror textarea, .ql-editor, .public-DraftEditor-content')) {
    return true;
  }

  return false;
}

/**
 * Determines if a shortcut should execute given current typing status
 */
export function shouldExecuteGivenTypingStatus(
  def: ShortcutDefinition,
  isTyping: boolean
): boolean {
  if (!isTyping) {
    return true;
  }

  // Function keys (F1-F12) and Escape never type characters into text boxes
  if (/^F([1-9]|1[0-2])$/i.test(def.key) || def.key === 'Escape') {
    return true;
  }

  switch (def.typingBehavior) {
    case 'ignore':
      return false; // Suppress shortcut while user is typing in field
    case 'allow':
      return true;  // Trigger anyway
    case 'requireModifier':
      // Only allow if user held Ctrl, Alt, or Meta
      return Boolean(def.ctrlKey || def.altKey || def.metaKey);
    default:
      return false;
  }
}
