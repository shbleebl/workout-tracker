import { formatBytes, getStorageInfo, requestPersistentStorage } from './storage';

describe('formatBytes', () => {
  it('formats small and large sizes', () => {
    expect(formatBytes(0)).toBe('0 B');
    expect(formatBytes(999)).toBe('999 B');
    expect(formatBytes(1500)).toBe('1.5 KB');
    expect(formatBytes(3_400_000)).toBe('3.4 MB');
    expect(formatBytes(250_000_000)).toBe('250 MB');
    expect(formatBytes(64_000_000_000)).toBe('64.0 GB');
  });

  it('handles bad input', () => {
    expect(formatBytes(-1)).toBe('—');
    expect(formatBytes(NaN)).toBe('—');
  });
});

describe('storage API wrappers', () => {
  const original = Object.getOwnPropertyDescriptor(navigator, 'storage');
  afterEach(() => {
    if (original) Object.defineProperty(navigator, 'storage', original);
    else delete (navigator as { storage?: unknown }).storage;
  });

  function mockStorage(value: unknown) {
    Object.defineProperty(navigator, 'storage', { value, configurable: true });
  }

  it('reads usage, quota and persistence', async () => {
    mockStorage({
      estimate: async () => ({ usage: 1234, quota: 5_000_000 }),
      persisted: async () => true,
    });
    expect(await getStorageInfo()).toEqual({ usedBytes: 1234, quotaBytes: 5_000_000, persisted: true });
  });

  it('returns nulls when the browser has no storage API', async () => {
    mockStorage(undefined);
    expect(await getStorageInfo()).toEqual({ usedBytes: null, quotaBytes: null, persisted: null });
    expect(await requestPersistentStorage()).toBe(false);
  });

  it('only asks for persistence when not already persisted', async () => {
    const persist = vi.fn(async () => true);
    mockStorage({ persisted: async () => true, persist });
    expect(await requestPersistentStorage()).toBe(true);
    expect(persist).not.toHaveBeenCalled();

    mockStorage({ persisted: async () => false, persist });
    expect(await requestPersistentStorage()).toBe(true);
    expect(persist).toHaveBeenCalledOnce();
  });
});
