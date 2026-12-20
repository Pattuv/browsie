import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { finishPendingFactoryReset, quitForFactoryReset } from './factoryReset';

const userData = { dir: '' };
const quit = vi.fn();

vi.mock('electron', () => ({
  app: { getPath: () => userData.dir, quit: () => quit() },
}));

// A userData folder like a used install: files and nested folders.
const fillUserData = () => {
  fs.writeFileSync(path.join(userData.dir, 'session.bin'), 'vault');
  fs.mkdirSync(path.join(userData.dir, 'Local Storage', 'leveldb'), { recursive: true });
  fs.writeFileSync(path.join(userData.dir, 'Local Storage', 'leveldb', '000003.log'), 'browsie-setup-done');
  fs.mkdirSync(path.join(userData.dir, 'ai-keys'));
  fs.writeFileSync(path.join(userData.dir, 'ai-keys', 'account.bin'), 'key');
};

beforeEach(() => {
  userData.dir = fs.mkdtempSync(path.join(os.tmpdir(), 'browsie-reset-'));
  quit.mockClear();
});

afterEach(() => {
  fs.rmSync(userData.dir, { recursive: true, force: true });
});

describe('factory reset', () => {
  it('quits, and the next launch deletes everything in userData', () => {
    fillUserData();

    quitForFactoryReset();
    expect(quit).toHaveBeenCalledOnce();

    finishPendingFactoryReset();
    expect(fs.readdirSync(userData.dir)).toEqual([]);
  });

  it('leaves userData alone when no reset is pending', () => {
    fillUserData();

    finishPendingFactoryReset();
    expect(fs.readdirSync(userData.dir).sort()).toEqual(['Local Storage', 'ai-keys', 'session.bin']);
  });
});
