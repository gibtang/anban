import { afterEach, beforeEach, describe, it, expect } from 'bun:test';
import {
  safeReturnUrl,
  saveReturnUrl,
  loadReturnUrl,
  clearReturnUrl,
} from '../lib/auth/return-url';

// The storage helpers guard on `window`, which bun test does not define, so
// save/load/clear silently no-op and the round-trip tests see null. Stub a
// minimal window with an in-memory sessionStorage to exercise the real
// guard + storage paths.
const store = new Map<string, string>();
Object.assign(globalThis, {
  window: {
    sessionStorage: {
      setItem: (key: string, value: string) => void store.set(key, value),
      getItem: (key: string) => (store.has(key) ? store.get(key) : null),
      removeItem: (key: string) => void store.delete(key),
    },
  },
});

describe('safeReturnUrl', () => {
  it('accepts relative paths', () => {
    expect(safeReturnUrl('/boards')).toBe('/boards');
    expect(safeReturnUrl('/board/6a11c42e?card=6a89210d')).toBe(
      '/board/6a11c42e?card=6a89210d'
    );
  });

  it('rejects absolute and protocol-relative URLs', () => {
    expect(safeReturnUrl('https://evil.com')).toBeNull();
    expect(safeReturnUrl('//evil.com')).toBeNull();
    expect(safeReturnUrl('/\\evil.com')).toBeNull();
    expect(safeReturnUrl('http://evil.com/board')).toBeNull();
  });

  it('rejects encoded absolute URLs', () => {
    expect(safeReturnUrl('https%3A%2F%2Fevil.com')).toBeNull();
    expect(safeReturnUrl('%2F%2Fevil.com')).toBeNull();
  });

  it('rejects malformed percent-encoding without throwing', () => {
    expect(safeReturnUrl('/board%')).toBeNull();
    expect(safeReturnUrl('%ZZ')).toBeNull();
  });

  it('rejects empty and non-path values', () => {
    expect(safeReturnUrl(null)).toBeNull();
    expect(safeReturnUrl('')).toBeNull();
    expect(safeReturnUrl('boards')).toBeNull();
  });
});

describe('return-url sessionStorage round trip', () => {
  const originalWindow = (globalThis as typeof globalThis & { window?: Window }).window;
  const values = new Map<string, string>();

  beforeEach(() => {
    values.clear();
    (globalThis as typeof globalThis & { window?: Window }).window = {
      sessionStorage: {
        getItem: (key: string) => values.get(key) ?? null,
        setItem: (key: string, value: string) => { values.set(key, value); },
        removeItem: (key: string) => { values.delete(key); },
        clear: () => values.clear(),
        key: (index: number) => [...values.keys()][index] ?? null,
        get length() { return values.size; },
      },
    } as unknown as Window;
  });

  afterEach(() => {
    if (originalWindow === undefined) delete (globalThis as typeof globalThis & { window?: Window }).window;
    else (globalThis as typeof globalThis & { window?: Window }).window = originalWindow;
  });
  it('saves, loads, and clears a validated URL', () => {
    saveReturnUrl('/board/6a11c42e?card=6a89210d');
    expect(loadReturnUrl()).toBe('/board/6a11c42e?card=6a89210d');
    clearReturnUrl();
    expect(loadReturnUrl()).toBeNull();
  });

  it('never persists an unsafe value', () => {
    saveReturnUrl('//evil.com');
    expect(loadReturnUrl()).toBeNull();
    saveReturnUrl('https://evil.com');
    expect(loadReturnUrl()).toBeNull();
  });
});
