import '@testing-library/jest-dom';
import { vi } from 'vitest';

// Create a realistic in-memory chrome.storage.local mock
const storageData: Record<string, any> = {};

const chromeMock = {
  storage: {
    local: {
      get: vi.fn((keys: string | string[] | Record<string, any> | null, callback?: (items: any) => void) => {
        let result: Record<string, any> = {};
        if (typeof keys === 'string') {
          result[keys] = storageData[keys];
        } else if (Array.isArray(keys)) {
          for (const k of keys) {
            result[k] = storageData[k];
          }
        } else if (keys && typeof keys === 'object') {
          for (const k of Object.keys(keys)) {
            result[k] = storageData[k] !== undefined ? storageData[k] : keys[k];
          }
        } else {
          result = { ...storageData };
        }
        if (callback) callback(result);
        return Promise.resolve(result);
      }),
      set: vi.fn((items: Record<string, any>, callback?: () => void) => {
        Object.assign(storageData, items);
        if (callback) callback();
        return Promise.resolve();
      }),
      remove: vi.fn((keys: string | string[], callback?: () => void) => {
        const arr = Array.isArray(keys) ? keys : [keys];
        for (const k of arr) {
          delete storageData[k];
        }
        if (callback) callback();
        return Promise.resolve();
      }),
      clear: vi.fn((callback?: () => void) => {
        for (const k of Object.keys(storageData)) {
          delete storageData[k];
        }
        if (callback) callback();
        return Promise.resolve();
      }),
      onChanged: {
        addListener: vi.fn(),
        removeListener: vi.fn(),
        hasListener: vi.fn()
      }
    }
  },
  runtime: {
    id: 'mock-extension-id',
    sendMessage: vi.fn().mockResolvedValue({ success: true }),
    onMessage: {
      addListener: vi.fn(),
      removeListener: vi.fn(),
      hasListener: vi.fn()
    },
    getURL: vi.fn((path: string) => `chrome-extension://mock-extension-id/${path}`),
    lastError: null
  },
  tabs: {
    query: vi.fn().mockResolvedValue([{ id: 1, url: 'https://example.com/test' }]),
    sendMessage: vi.fn().mockResolvedValue({ success: true }),
    create: vi.fn().mockResolvedValue({ id: 2 }),
    update: vi.fn().mockResolvedValue({ id: 1 })
  },
  permissions: {
    contains: vi.fn().mockResolvedValue(true),
    request: vi.fn().mockResolvedValue(true),
    remove: vi.fn().mockResolvedValue(true)
  },
  scripting: {
    executeScript: vi.fn().mockResolvedValue([])
  }
};

// @ts-ignore
globalThis.chrome = chromeMock;

// Reset storage helper for tests
(globalThis as any).__resetMockStorage = () => {
  for (const k of Object.keys(storageData)) {
    delete storageData[k];
  }
};
