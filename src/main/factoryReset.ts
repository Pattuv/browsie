import fs from 'node:fs';
import path from 'node:path';
import { app } from 'electron';

// Factory reset deletes everything in userData: the sign-in vault, AI keys, bookmarks, history, downloads,
// website logins and caches, and the renderer's "setup done" flag. Chromium holds many of those files open
// while Browsie runs (and Windows won't delete an open file), so the reset only leaves a marker and quits.
// The next launch wipes the folder before Chromium opens anything in it, and starts like a fresh install.
const MARKER = '.factory-reset-pending';

const markerPath = () => path.join(app.getPath('userData'), MARKER);

/** Main only. Call after signing out. Quits Browsie; the wipe happens on the next launch. */
export const quitForFactoryReset = () => {
  fs.mkdirSync(app.getPath('userData'), { recursive: true });
  fs.writeFileSync(markerPath(), '');
  app.quit();
};

/** Call at startup, before app is ready: Chromium opens the profile in userData once it is. */
export const finishPendingFactoryReset = () => {
  const userData = app.getPath('userData');

  if (!fs.existsSync(markerPath())) {
    return;
  }

  for (const entry of fs.readdirSync(userData)) {
    if (entry === MARKER) {
      continue;
    }

    try {
      fs.rmSync(path.join(userData, entry), { recursive: true, force: true, maxRetries: 3 });
    } catch {
      // Whatever can't be deleted now stays; the rest of the reset still happens.
    }
  }

  // Last, so a launch cut short partway through the wipe tries again next time.
  fs.rmSync(markerPath(), { force: true });
};
