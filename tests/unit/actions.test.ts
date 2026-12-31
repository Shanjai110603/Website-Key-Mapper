import { describe, it, expect, beforeEach, vi } from 'vitest';
import { executeAction } from '@/core/actions/actionExecutor';
import { TargetLocator } from '@/types/storage';

describe('Action Execution Engine', () => {
  beforeEach(() => {
    document.body.innerHTML = '';
  });

  const createDummyLocator = (id: string, selector: string): TargetLocator => ({
    id,
    primarySelector: selector,
    fallbackSelectors: [],
    strategy: 'id',
    confidence: 'high',
    isAmbiguous: false,
    expectedMatchCount: 1
  });

  it('executes click action and dispatches mouse events', async () => {
    const btn = document.createElement('button');
    btn.id = 'click-me';
    let clicked = false;
    btn.addEventListener('click', () => {
      clicked = true;
    });
    document.body.appendChild(btn);

    const locator = createDummyLocator('loc-1', '#click-me');
    const result = await executeAction(
      { type: 'click', clickCount: 1, waitForNavigation: false },
      locator,
      document
    );

    expect(result.success).toBe(true);
    expect(result.elementFound).toBe(true);
    expect(clicked).toBe(true);
  });

  it('executes focus action and selects text when requested', async () => {
    const input = document.createElement('input');
    input.id = 'search-input';
    input.value = 'hello world';
    const selectSpy = vi.spyOn(input, 'select');
    document.body.appendChild(input);

    const locator = createDummyLocator('loc-2', '#search-input');
    const result = await executeAction(
      { type: 'focus', selectText: true },
      locator,
      document
    );

    expect(result.success).toBe(true);
    expect(selectSpy).toHaveBeenCalled();
  });

  it('enters text with input/change events into fields', async () => {
    const input = document.createElement('input');
    input.id = 'text-field';
    let inputEventFired = false;
    input.addEventListener('input', () => {
      inputEventFired = true;
    });
    document.body.appendChild(input);

    const locator = createDummyLocator('loc-3', '#text-field');
    const result = await executeAction(
      { type: 'enterText', text: 'Awesome text', mode: 'replace', submitOnEnter: false },
      locator,
      document
    );

    expect(result.success).toBe(true);
    expect(input.value).toBe('Awesome text');
    expect(inputEventFired).toBe(true);
  });

  it('toggles checkbox state properly', async () => {
    const checkbox = document.createElement('input');
    checkbox.type = 'checkbox';
    checkbox.id = 'opt-in';
    checkbox.checked = false;
    document.body.appendChild(checkbox);

    const locator = createDummyLocator('loc-4', '#opt-in');
    const res1 = await executeAction({ type: 'toggle', forceState: 'toggle' }, locator, document);
    expect(res1.success).toBe(true);
    expect(checkbox.checked).toBe(true);

    const res2 = await executeAction({ type: 'toggle', forceState: 'uncheck' }, locator, document);
    expect(res2.success).toBe(true);
    expect(checkbox.checked).toBe(false);
  });

  it('rejects unsafe navigation URLs', async () => {
    const result = await executeAction(
      { type: 'navigate', url: 'javascript:alert(1)' as any, newTab: false },
      undefined,
      document
    );

    expect(result.success).toBe(false);
    expect(result.error).toContain('Forbidden URL scheme');
  });

  it('executes sequential actions in order', async () => {
    const input = document.createElement('input');
    input.id = 'seq-input';
    document.body.appendChild(input);

    const locator = createDummyLocator('loc-seq', '#seq-input');
    const result = await executeAction(
      {
        type: 'sequence',
        steps: [
          {
            id: 's1',
            action: { type: 'focus', selectText: false },
            delayMs: 10
          },
          {
            id: 's2',
            action: { type: 'enterText', text: 'sequence complete', mode: 'replace', submitOnEnter: false },
            delayMs: 0
          }
        ]
      },
      locator,
      document
    );

    expect(result.success).toBe(true);
    expect(input.value).toBe('sequence complete');
  });

  it('toggles media playback with playPause action', async () => {
    const audio = document.createElement('audio');
    audio.id = 'speech-player';
    audio.play = vi.fn().mockImplementation(async () => {
      Object.defineProperty(audio, 'paused', { value: false, configurable: true });
    });
    audio.pause = vi.fn().mockImplementation(() => {
      Object.defineProperty(audio, 'paused', { value: true, configurable: true });
    });
    Object.defineProperty(audio, 'paused', { value: true, configurable: true });
    document.body.appendChild(audio);

    const locator = createDummyLocator('loc-audio', '#speech-player');
    const res1 = await executeAction({ type: 'playPause', forceState: 'toggle' }, locator, document);
    expect(res1.success).toBe(true);
    expect(audio.play).toHaveBeenCalled();
    expect(audio.paused).toBe(false);

    const res2 = await executeAction({ type: 'playPause', forceState: 'toggle' }, locator, document);
    expect(res2.success).toBe(true);
    expect(audio.pause).toHaveBeenCalled();
    expect(audio.paused).toBe(true);
  });

  it('automatically toggles media playback when click action targets audio element', async () => {
    const audio = document.createElement('audio');
    audio.id = 'native-audio';
    audio.play = vi.fn().mockResolvedValue(undefined);
    audio.pause = vi.fn();
    Object.defineProperty(audio, 'paused', { value: true, configurable: true });
    document.body.appendChild(audio);

    const locator = createDummyLocator('loc-native-audio', '#native-audio');
    const res = await executeAction({ type: 'click', clickCount: 1, waitForNavigation: false }, locator, document);
    expect(res.success).toBe(true);
    expect(audio.play).toHaveBeenCalled();
  });

  it('fails safely when target element is missing', async () => {
    const locator = createDummyLocator('loc-missing', '#does-not-exist');
    const result = await executeAction(
      { type: 'click', clickCount: 1, waitForNavigation: false },
      locator,
      document
    );

    expect(result.success).toBe(false);
    expect(result.elementFound).toBe(false);
    expect(result.error).toContain('Element not found');
  });
});
