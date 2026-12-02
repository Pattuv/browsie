import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const userData = { dir: '' };

vi.mock('electron', () => ({
  app: { getPath: () => userData.dir },
  BrowserWindow: { getAllWindows: () => [] },
}));

// A fresh copy of the store for each test, reading from its own empty userData folder.
const freshStore = async () => {
  vi.resetModules();
  const store = await import('./localStore');
  store.loadLocalStore();
  return store;
};

const driveCopy = (userMode: unknown, settings: Record<string, unknown> = { appearance: 'dark' }) => ({
  schemaVersion: 1,
  updatedAt: '2026-12-01T00:00:00.000Z',
  deviceId: 'other-device',
  userMode,
  settings,
});

beforeEach(() => {
  userData.dir = fs.mkdtempSync(path.join(os.tmpdir(), 'browsie-store-'));
});

afterEach(() => {
  fs.rmSync(userData.dir, { recursive: true, force: true });
});

describe('applyRemote', () => {
  it("takes Drive's settings when no mode was ever saved", async () => {
    const store = await freshStore();

    expect(store.applyRemote(driveCopy(null))).toBe(true);
    expect(store.getData()).toEqual({ userMode: null, settings: { appearance: 'dark' } });
  });

  it("reads an older Drive copy's 'caretaker' as 'caregiver'", async () => {
    const store = await freshStore();

    expect(store.applyRemote(driveCopy('caretaker'))).toBe(true);
    expect(store.getData().userMode).toBe('caregiver');
  });

  it('still refuses a copy it cannot trust', async () => {
    const store = await freshStore();

    expect(store.applyRemote(driveCopy('someone-else'))).toBe(false);
    expect(store.applyRemote({ ...driveCopy(null), schemaVersion: 2 })).toBe(false);
    expect(store.applyRemote(driveCopy(null, ['not', 'settings'] as never))).toBe(false);
  });
});

describe('loadLocalStore', () => {
  it("reads a saved 'caretaker' as 'caregiver'", async () => {
    fs.writeFileSync(
      path.join(userData.dir, 'browsie-data.json'),
      JSON.stringify({ ...driveCopy('caretaker'), dirty: false, lastSyncedAt: null }),
    );
    const store = await freshStore();

    expect(store.getData().userMode).toBe('caregiver');
  });
});
