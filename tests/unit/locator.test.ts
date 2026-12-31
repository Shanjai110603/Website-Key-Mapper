import { describe, it, expect, beforeEach } from 'vitest';
import {
  isUnstableId,
  computeAccessibleName,
  generateStableLocator
} from '@/core/locator/generator';
import { testLocatorInDom, resolveTargetElement } from '@/core/locator/validator';

describe('Locator Generator & Validator', () => {
  beforeEach(() => {
    document.body.innerHTML = '';
  });

  it('correctly filters out dynamic or unstable IDs', () => {
    expect(isUnstableId(':r1:')).toBe(true);
    expect(isUnstableId('radix-1234')).toBe(true);
    expect(isUnstableId('ember-492')).toBe(true);
    expect(isUnstableId('button-9381923')).toBe(true);
    expect(isUnstableId('78291')).toBe(true);

    expect(isUnstableId('submit-btn')).toBe(false);
    expect(isUnstableId('main-nav')).toBe(false);
    expect(isUnstableId('search-bar')).toBe(false);
  });

  it('computes accessible names from aria-label, labels, or content', () => {
    const btn = document.createElement('button');
    btn.setAttribute('aria-label', 'Close Dialog');
    expect(computeAccessibleName(btn)).toBe('Close Dialog');

    const input = document.createElement('input');
    input.setAttribute('placeholder', 'Search documentation...');
    expect(computeAccessibleName(input)).toBe('Search documentation...');

    const simpleBtn = document.createElement('button');
    simpleBtn.textContent = '  Save Changes  ';
    expect(computeAccessibleName(simpleBtn)).toBe('Save Changes');

    // Media element default accessible name (avoids fallback inner text like 'Your browser does not support...')
    const audio = document.createElement('audio');
    audio.textContent = 'Your browser does not support the audio element.';
    expect(computeAccessibleName(audio)).toBe('Audio Player (Play/Pause)');

    const video = document.createElement('video');
    video.textContent = 'Your browser does not support HTML5 video.';
    expect(computeAccessibleName(video)).toBe('Video Player (Play/Pause)');
  });

  it('prefers stable ID when available', () => {
    const btn = document.createElement('button');
    btn.id = 'checkout-button';
    btn.textContent = 'Checkout';
    document.body.appendChild(btn);

    const locator = generateStableLocator(btn, document);
    expect(locator.strategy).toBe('id');
    expect(locator.primarySelector).toBe('#checkout-button');
    expect(locator.confidence).toBe('high');
    expect(locator.isAmbiguous).toBe(false);
  });

  it('prefers data-testid or data-action when ID is unstable or absent', () => {
    const div = document.createElement('div');
    div.id = ':r5:'; // unstable React 18 useId
    div.setAttribute('data-testid', 'user-profile-menu');
    div.textContent = 'Profile';
    document.body.appendChild(div);

    const locator = generateStableLocator(div, document);
    expect(locator.strategy).toBe('data-attribute');
    expect(locator.primarySelector).toBe('div[data-testid="user-profile-menu"]');
    expect(locator.confidence).toBe('high');
  });

  it('validates targets and detects ambiguity when multiple matches exist', () => {
    const container = document.createElement('div');
    container.innerHTML = `
      <button class="action-btn">Action 1</button>
      <button class="action-btn">Action 2</button>
    `;
    document.body.appendChild(container);

    const locator = {
      id: 'loc-test',
      primarySelector: 'button.action-btn',
      fallbackSelectors: [],
      strategy: 'css-path' as const,
      confidence: 'medium' as const,
      isAmbiguous: true,
      expectedMatchCount: 1
    };

    const result = testLocatorInDom(locator, document, false);
    expect(result.found).toBe(true);
    expect(result.matchCount).toBe(2);
    expect(result.isAmbiguous).toBe(true);
    expect(result.confidence).toBe('low');
  });

  it('uses fallback selector when primary selector fails', () => {
    const btn = document.createElement('button');
    btn.id = 'real-btn';
    btn.textContent = 'Real Button';
    document.body.appendChild(btn);

    const locator = {
      id: 'loc-test',
      primarySelector: '#non-existent-button',
      fallbackSelectors: ['#real-btn'],
      strategy: 'id' as const,
      confidence: 'high' as const,
      isAmbiguous: false,
      expectedMatchCount: 1
    };

    const resolved = resolveTargetElement(locator, document);
    expect(resolved.element).toBe(btn);
    expect(resolved.usedFallback).toBe(true);
  });

  it('rejects generating locators for extension UI elements or their children', () => {
    const extensionHost = document.createElement('div');
    extensionHost.id = 'assign-key-modal-host';
    const child = document.createElement('div');
    extensionHost.appendChild(child);
    document.body.appendChild(extensionHost);

    expect(() => generateStableLocator(extensionHost, document)).toThrow(/extension's own UI/);
    expect(() => generateStableLocator(child, document)).toThrow(/extension's own UI/);
  });
});
