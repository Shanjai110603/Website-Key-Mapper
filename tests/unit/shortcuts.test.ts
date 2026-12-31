import { describe, it, expect } from 'vitest';
import {
  normalizeKey,
  formatShortcutString,
  createShortcutFromKeyboardEvent,
  isReservedShortcut,
  matchesShortcut,
  isTypingInField,
  shouldExecuteGivenTypingStatus
} from '@/core/shortcuts/keyNormalizer';

describe('Key Normalizer & Shortcut Engine', () => {
  it('normalizes single letters to uppercase', () => {
    expect(normalizeKey('k')).toBe('K');
    expect(normalizeKey('a')).toBe('A');
    expect(normalizeKey('Z')).toBe('Z');
  });

  it('normalizes special keys consistently', () => {
    expect(normalizeKey(' ')).toBe('Space');
    expect(normalizeKey('Esc')).toBe('Escape');
    expect(normalizeKey('Left')).toBe('ArrowLeft');
    expect(normalizeKey('Del')).toBe('Delete');
  });

  it('formats shortcut strings deterministically with standard modifier order', () => {
    const formatted = formatShortcutString(
      { ctrlKey: true, altKey: false, shiftKey: true, metaKey: false },
      'k'
    );
    expect(formatted).toBe('Ctrl+Shift+K');

    const formattedAll = formatShortcutString(
      { ctrlKey: true, altKey: true, shiftKey: true, metaKey: false },
      'j'
    );
    expect(formattedAll).toBe('Ctrl+Alt+Shift+J');
  });

  it('detects browser reserved combinations', () => {
    expect(isReservedShortcut('Ctrl+W')).toBe(true);
    expect(isReservedShortcut('Ctrl+T')).toBe(true);
    expect(isReservedShortcut('Ctrl+Shift+I')).toBe(true);
    expect(isReservedShortcut('F12')).toBe(true);
    expect(isReservedShortcut('Ctrl+Shift+K')).toBe(false);
  });

  it('creates shortcut definition from KeyboardEvent and ignores bare modifiers', () => {
    const modifierEvent = new KeyboardEvent('keydown', { key: 'Shift' });
    expect(createShortcutFromKeyboardEvent(modifierEvent)).toBeNull();

    const realEvent = new KeyboardEvent('keydown', {
      key: 'p',
      code: 'KeyP',
      ctrlKey: true,
      altKey: true
    });
    const def = createShortcutFromKeyboardEvent(realEvent);
    expect(def).not.toBeNull();
    expect(def?.normalizedString).toBe('Ctrl+Alt+P');
    expect(def?.key).toBe('P');
  });

  it('correctly matches active KeyboardEvent against stored definition', () => {
    const def = {
      key: 'K',
      ctrlKey: true,
      altKey: false,
      shiftKey: false,
      metaKey: false,
      normalizedString: 'Ctrl+K',
      typingBehavior: 'ignore' as const,
      preventDefault: true,
      stopPropagation: true,
      preventRepeat: true
    };

    const matchingEvent = new KeyboardEvent('keydown', { key: 'k', ctrlKey: true });
    expect(matchesShortcut(matchingEvent, def)).toBe(true);

    const nonMatchingModifier = new KeyboardEvent('keydown', { key: 'k', ctrlKey: true, shiftKey: true });
    expect(matchesShortcut(nonMatchingModifier, def)).toBe(false);

    const repeatEvent = new KeyboardEvent('keydown', { key: 'k', ctrlKey: true, repeat: true });
    expect(matchesShortcut(repeatEvent, def)).toBe(false); // blocked by preventRepeat
  });

  it('detects when user is typing in form controls or contenteditable elements', () => {
    const input = document.createElement('input');
    input.type = 'text';
    expect(isTypingInField(input)).toBe(true);

    const checkbox = document.createElement('input');
    checkbox.type = 'checkbox';
    expect(isTypingInField(checkbox)).toBe(false);

    const textarea = document.createElement('textarea');
    expect(isTypingInField(textarea)).toBe(true);

    const editable = document.createElement('div');
    editable.contentEditable = 'true';
    expect(isTypingInField(editable)).toBe(true);

    const button = document.createElement('button');
    expect(isTypingInField(button)).toBe(false);
  });

  it('evaluates typing status against typing behavior rules', () => {
    const baseDef = {
      key: 'J',
      ctrlKey: false,
      altKey: false,
      shiftKey: false,
      metaKey: false,
      normalizedString: 'J',
      typingBehavior: 'ignore' as const,
      preventDefault: true,
      stopPropagation: true,
      preventRepeat: true
    };

    // When not typing, all behaviors execute
    expect(shouldExecuteGivenTypingStatus(baseDef, false)).toBe(true);

    // When typing with 'ignore', it must NOT execute
    expect(shouldExecuteGivenTypingStatus({ ...baseDef, typingBehavior: 'ignore' }, true)).toBe(false);

    // When typing with 'allow', it executes
    expect(shouldExecuteGivenTypingStatus({ ...baseDef, typingBehavior: 'allow' }, true)).toBe(true);

    // When typing with 'requireModifier', only executes if Ctrl/Alt/Meta is pressed
    expect(shouldExecuteGivenTypingStatus({ ...baseDef, typingBehavior: 'requireModifier' }, true)).toBe(false);
    expect(shouldExecuteGivenTypingStatus({ ...baseDef, ctrlKey: true, typingBehavior: 'requireModifier' }, true)).toBe(true);

    // Function keys (F1-F12) and Escape always execute even during typing (transcription friendly)
    expect(shouldExecuteGivenTypingStatus({ ...baseDef, key: 'F2' }, true)).toBe(true);
    expect(shouldExecuteGivenTypingStatus({ ...baseDef, key: 'Escape' }, true)).toBe(true);
  });
});
