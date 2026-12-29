import { describe, expect, it } from 'vitest';
import { createKeyVault } from './index.ts';

function memory(): Storage {
  const map = new Map<string, string>();
  return {
    getItem: (k: string) => map.get(k) ?? null,
    setItem: (k: string, v: string) => void map.set(k, v),
    removeItem: (k: string) => void map.delete(k),
    get length() { return map.size; },
  } as Storage;
}

describe('key vault', () => {
  it('keeps a key in one place only, trimmed', () => {
    const tab = memory();
    const device = memory();
    const vault = createKeyVault(tab, device);
    vault.set('openai', ' \u200Bsk-1\n', 'device');
    expect(device.getItem('pt.key.openai')).toBe('sk-1');
    vault.set('openai', 'sk-2', 'tab');
    expect(device.getItem('pt.key.openai')).toBeNull();
    expect(vault.get('openai')).toEqual({ key: 'sk-2', lifetime: 'tab' });
    vault.set('openai', '   ', 'tab');
    expect(vault.get('openai')).toBeNull();
  });

  it('forgets one or all', () => {
    const vault = createKeyVault(memory(), memory());
    vault.set('openai', 'a', 'tab');
    vault.set('google', 'b', 'device');
    vault.set('anthropic', 'c', 'device');
    vault.forget('openai');
    expect(vault.get('google')).not.toBeNull();
    vault.forgetAll();
    expect([vault.get('google'), vault.get('anthropic')]).toEqual([null, null]);
  });

  it('survives missing or throwing storage', () => {
    const fail = () => { throw new Error('denied'); };
    const broken = { getItem: fail, setItem: fail, removeItem: fail } as unknown as Storage;
    for (const vault of [createKeyVault(null, null), createKeyVault(broken, broken)]) {
      vault.set('openai', 'a', 'tab');
      vault.forgetAll();
      expect(vault.get('openai')).toBeNull();
    }
    const half = createKeyVault(broken, memory());
    half.set('openai', 'a', 'device');
    expect(half.get('openai')).toEqual({ key: 'a', lifetime: 'device' });
  });
});
