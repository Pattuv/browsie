import {
  app,
  BrowserWindow,
  Menu,
  screen,
  WebContentsView,
  type BrowserWindowConstructorOptions,
  type MenuItemConstructorOptions,
} from "electron";
import path from "node:path";
import { fileURLToPath } from "node:url";
import {
  attachSpeechOverlay,
  attachTabs,
  handleShortcut,
  handleTalkKey,
  lockdownChosen,
  onLockdownChosenChange,
} from "./browser/tabs";

const isMac = process.platform === "darwin";

const disableZoom = (webContents: Electron.WebContents) => {
  webContents.setVisualZoomLevelLimits(1, 1);
  webContents.setZoomFactor(1);

  webContents.on("before-input-event", (event, input) => {
    if (input.type !== "keyDown") {
      return;
    }

    const isZoomKey = ["+", "-", "=", "0", "Plus", "Minus"].includes(input.key);

    // Command zooms on macOS, Control elsewhere. Neither may zoom this shell.
    const zoomModifier = isMac ? input.meta || input.control : input.control;

    if (zoomModifier && isZoomKey) {
      event.preventDefault();
    }
  });
};

// Packaged macOS and Windows builds get the icon baked in by forge.config.js. `npm start` runs stock
// Electron, so set it by hand. Linux can't bake one in, so its windows always need the PNG.
const devIconPath = (file: string) => path.join(app.getAppPath(), "src/renderer/assets/icons", file);

const linuxIconPath = () =>
  // forge.config.js copies this file next to the asar.
  app.isPackaged ? path.join(process.resourcesPath, "512x512.png") : devIconPath("linux/icons/512x512.png");

/** The window and taskbar icon. macOS has no window icons: it uses the Dock's (see setDevDockIcon). */
const appIcon = () => {
  if (process.platform === "linux") {
    return linuxIconPath();
  }

  return isMac || app.isPackaged ? undefined : devIconPath("windows/icon.ico");
};

/**
 * `npm start` on macOS: swap Electron's Dock icon for ours. Electron can't load .icns here, so dock.png is
 * the same image. Keep its transparent margin: the Dock draws this one as is, so without it, it's oversized.
 */
export const setDevDockIcon = () => {
  if (isMac && !app.isPackaged) {
    app.dock?.setIcon(devIconPath("macos/dock.png"));
  }
};

/**
 * Shared chrome: hidden title bar.
 * macOS keeps the native traffic lights. y:20 sits them on the same row as the wordmark, and the
 * renderer keeps the left 5rem clear of them (the `mac:` Tailwind variant).
 * Windows draws its own caption buttons in the renderer (TitleBar).
 */
const windowChromeOptions = (): Partial<BrowserWindowConstructorOptions> => ({
  titleBarStyle: "hidden",
  ...(isMac ? { trafficLightPosition: { x: 16, y: 20 } } : { autoHideMenuBar: true }),
  backgroundColor: "#ffffff",
  icon: appIcon(),
  minimizable: true,
  maximizable: true,
  resizable: true,
  // On macOS the green button zooms the window. Full screen is reserved for the browser.
  fullscreenable: false,
});

export const setAppMenu = () => {
  if (!isMac) {
    Menu.setApplicationMenu(null);
    return;
  }

  const template: MenuItemConstructorOptions[] = [
    {
      label: app.name,
      submenu: [
        { role: "about" },
        { type: "separator" },
        { role: "services" },
        { type: "separator" },
        { role: "hide" },
        { role: "hideOthers" },
        { role: "unhide" },
        { type: "separator" },
        { role: "quit" },
      ],
    },
    // Without this, Command-C / Command-V do nothing in text fields.
    { role: "editMenu" },
    { role: "windowMenu" },
  ];

  Menu.setApplicationMenu(Menu.buildFromTemplate(template));
};

// __dirname is .vite/build at runtime (Vite bundles main there), so this path
// does not depend on where this source file lives.
const rendererIndexPath = () =>
  path.join(__dirname, `../renderer/${MAIN_WINDOW_VITE_NAME}/index.html`);

// Windows paths and default macOS volumes are case-insensitive (and Windows drive letters vary, C: vs c:),
// so compare normalized.
const isSamePath = (a: string, b: string) =>
  path.normalize(a).toLowerCase() === path.normalize(b).toLowerCase();

// "Is this one of Browsie's own pages?" Dev: anything on the Vite dev server.
// Packaged: exactly our index.html on disk (any ?window=... query is fine).
export const isAppUrl = (rawUrl: string) => {
  try {
    const url = new URL(rawUrl);

    if (MAIN_WINDOW_VITE_DEV_SERVER_URL) {
      return url.origin === new URL(MAIN_WINDOW_VITE_DEV_SERVER_URL).origin;
    }

    return (
      url.protocol === "file:" &&
      isSamePath(fileURLToPath(url), rendererIndexPath())
    );
  } catch {
    return false;
  }
};

// Our windows carry the preload (window.browsie), so they must never wander off to another site
// or pop open new windows. Real websites will live in separate tabs that get no preload.
const lockNavigation = (webContents: Electron.WebContents) => {
  webContents.on("will-navigate", (event, url) => {
    if (!isAppUrl(url)) {
      event.preventDefault();
    }
  });
  webContents.setWindowOpenHandler(() => ({ action: "deny" }));
};

const loadContents = (
  contents: Electron.WebContents,
  windowKind?: "browser" | "speech",
) => {
  const search = windowKind ? `?window=${windowKind}` : "";

  if (MAIN_WINDOW_VITE_DEV_SERVER_URL) {
    void contents.loadURL(`${MAIN_WINDOW_VITE_DEV_SERVER_URL}${search}`);
    return;
  }

  void contents.loadFile(rendererIndexPath(), {
    search: search.replace(/^\?/, ""),
  });
};

const loadRenderer = (
  window: BrowserWindow,
  windowKind?: "browser",
) => {
  loadContents(window.webContents, windowKind);
};

const wireWindowStateEvents = (window: BrowserWindow) => {
  const notify = () => {
    window.webContents.send("window-maximized-changed", window.isMaximized());
  };

  window.on("maximize", notify);
  window.on("unmaximize", notify);
};

// At most one of each. Kept so "Change mode" can reuse them instead of stacking duplicates.
let mainWindow: BrowserWindow | null = null;
let browserWindow: BrowserWindow | null = null;
// Set once the whole app is quitting, so closing the browser doesn't reopen the Dashboard on the way out.
let quitting = false;
// True while the Dashboard is gone and the browser window does not exist yet.
let holdingLastWindow = false;

export const shouldQuitOnLastWindow = () => !holdingLastWindow;

app.on("before-quit", () => {
  quitting = true;
});

export const getBrowserWindow = () => browserWindow;

// macOS: the Dashboard's close button hides it and Browsie keeps running in the Dock, like other Mac apps.
// A full-screen window would leave an empty Space behind, so leave full screen first.
const hideInsteadOfClose = (window: BrowserWindow) => {
  if (window.isFullScreen()) {
    window.once("leave-full-screen", () => window.hide());
    window.setFullScreen(false);
    return;
  }

  window.hide();
};

// Clicking the Dock icon with no window showing brings the Dashboard back (or a new one, if it's gone).
export const reopenFromDock = () => {
  if (browserWindow || holdingLastWindow) {
    return;
  }

  if (mainWindow && !mainWindow.isDestroyed()) {
    mainWindow.show();
    mainWindow.focus();
    return;
  }

  createMainWindow();
};

export const createMainWindow = () => {
  mainWindow = new BrowserWindow({
    width: 1250,
    height: 800,
    minWidth: 680,
    minHeight: 480,
    ...windowChromeOptions(),
    webPreferences: {
      preload: path.join(__dirname, "preload.js"),
      autoplayPolicy: "no-user-gesture-required",
    },
  });

  // BrowserWindow has no `maximized` constructor option; this is the equivalent.
  mainWindow.maximize();
  disableZoom(mainWindow.webContents);
  lockNavigation(mainWindow.webContents);
  wireWindowStateEvents(mainWindow);
  loadRenderer(mainWindow);

  // macOS: the red button and Command-W hide the Dashboard. Command-Q still quits: before-quit sets
  // `quitting` before any window closes. openBrowser's close is let through via holdingLastWindow.
  // Windows has no tray icon to bring a hidden window back, so there it really closes.
  if (isMac) {
    const dashboard = mainWindow;
    dashboard.on("close", (event) => {
      if (quitting || holdingLastWindow) {
        return;
      }

      event.preventDefault();
      hideInsteadOfClose(dashboard);
    });
  }

  mainWindow.on("closed", () => {
    mainWindow = null;
  });

  return mainWindow;
};

// Pull a window back in front of the browser after sign-in.
export const bringToFront = (window: BrowserWindow) => {
  if (window.isDestroyed()) {
    return;
  }

  if (window.isMinimized()) {
    window.restore();
  }

  // Windows blocks background apps from taking focus (it just flashes the taskbar), but it will
  // raise an always-on-top window, so toggle that around focus(). The same raise works on macOS
  // after sign-in in the system browser.
  window.setAlwaysOnTop(true);
  window.show();
  window.focus();
  window.setAlwaysOnTop(false);
};

// How long the desktop stays up after the Dashboard has closed, before the browser is created.
const BROWSER_HANDOFF_MS = 400;

// The speech pill and the browser chrome share this session. Websites live on another session, so
// this does not grant them a mic. Only an audio request from the chrome or the pill is allowed.
let chromeContentsId = -1;
let speechContentsId = -1;

const mayUseMicrophone = (webContents: Electron.WebContents | null | undefined) =>
  webContents?.id === chromeContentsId || webContents?.id === speechContentsId;

const allowChromeMicrophone = (contents: Electron.WebContents) => {
  chromeContentsId = contents.id;

  contents.session.setPermissionRequestHandler((webContents, permission, callback, details) => {
    if (!mayUseMicrophone(webContents) || permission !== "media" || !("mediaTypes" in details)) {
      callback(false);
      return;
    }

    const types = details.mediaTypes ?? [];
    callback(types.length > 0 && types.every((type) => type === "audio"));
  });

  // A media check has to pass too, or getUserMedia never reaches the request above.
  // Other permissions keep the default check.
  const previous = contents.session.setPermissionCheckHandler;
  void previous;
  contents.session.setPermissionCheckHandler((webContents, permission, _origin, details) => {
    if (permission !== "media") {
      return true;
    }

    return mayUseMicrophone(webContents) && details.mediaType === "audio";
  });
};

const allowSpeechMicrophone = (contents: Electron.WebContents) => {
  speechContentsId = contents.id;
};

// Its own view, above every page. The chrome page cannot paint over a website view, and reserving
// a slot under the page would reflow it. This view only covers the pill, so the page stays put.
const mountSpeechOverlay = () => {
  const view = new WebContentsView({
    webPreferences: {
      preload: path.join(__dirname, "preload.js"),
      sandbox: true,
      contextIsolation: true,
      nodeIntegration: false,
      webviewTag: false,
      autoplayPolicy: "no-user-gesture-required",
      backgroundThrottling: false,
    },
  });

  disableZoom(view.webContents);
  lockNavigation(view.webContents);
  allowSpeechMicrophone(view.webContents);
  // Focus sits here while space is held. Space is never blocked in this view: blocking a keyDown
  // makes Chromium drop the keyUp after it, and the keyUp is how main hears the release.
  view.webContents.on("before-input-event", (_event, input) => {
    handleTalkKey(input);
  });
  loadContents(view.webContents, "speech");
  attachSpeechOverlay(view);
};

// The browser: one frameless window that fills the display and cannot be resized or moved.
// Its own page is the chrome (tabs, address bar), which is trusted and gets the preload.
// Websites are separate views on top (see browser/tabs.ts).
// Created only after the Dashboard has closed and the handoff has elapsed. Nothing is constructed before that.
const createBrowserWindow = (display: Electron.Display) => {
  const window = new BrowserWindow({
    ...display.bounds,
    // Hidden until the splash has painted, so the first thing on screen is the spinner.
    // Not created fullscreen: Windows ignores `show: false` and plays the fullscreen animation immediately,
    // and on macOS the open would animate across the desktop.
    show: false,
    frame: false,
    fullscreenable: true,
    // Left resizable until kiosk is entered. `resizable: false` pins min and max size,
    // and that pin blocks the window from growing to cover the display.
    resizable: true,
    movable: false,
    minimizable: false,
    maximizable: false,
    ...(isMac ? {} : { autoHideMenuBar: true, thickFrame: false, roundedCorners: false }),
    hasShadow: false,
    paintWhenInitiallyHidden: true,
    // Solid. A transparent window on a second monitor is what flickered.
    backgroundColor: "#111111",
    icon: appIcon(),
    webPreferences: {
      preload: path.join(__dirname, "preload.js"),
      sandbox: true,
      contextIsolation: true,
      nodeIntegration: false,
      webviewTag: false,
      // The startup sound plays without anyone clicking first.
      autoplayPolicy: "no-user-gesture-required",
      // A video's HTML fullscreen must not resize this window. It is already the whole display.
      disableHtmlFullscreenWindowResize: true,
    },
  });
  browserWindow = window;
  holdingLastWindow = false;

  disableZoom(window.webContents);
  lockNavigation(window.webContents);
  allowChromeMicrophone(window.webContents);
  window.webContents.on("before-input-event", (event, input) => {
    if (handleTalkKey(input) || handleShortcut(input, "chrome")) {
      event.preventDefault();
    }
  });

  // Manual drags only. setBounds / setKiosk do not emit these, so the lock
  // does not fight the transition into kiosk.
  window.on("will-resize", (event) => {
    event.preventDefault();
  });
  window.on("will-move", (event) => {
    event.preventDefault();
  });

  const lockChrome = () => {
    if (window.isDestroyed()) {
      return;
    }

    window.setResizable(false);
    window.setMovable(false);
    window.setMinimizable(false);
    window.setMaximizable(false);
  };

  // Armed once the open transition has finished. Forcing kiosk back during show() makes
  // the OS leave and re-enter it, which flashes the whole display.
  let enforceFullscreen = false;
  let enteringFullscreen = false;

  // Kiosk mode locks the person in: on macOS it blocks switching apps and desktops. That's for lockdown.
  // With lockdown off, macOS gets ordinary full screen instead, so Command-Tab and switching desktops work.
  // Windows stays in kiosk either way.
  const lockedIn = () => !isMac || lockdownChosen();
  const isCovering = () => (lockedIn() ? window.isKiosk() : window.isFullScreen());

  // Cover the whole display, including the taskbar (or the macOS menu bar and Dock), then freeze the size.
  // Resizable has to stay on until that cover happens (see the constructor note).
  const enterExclusiveFullscreen = () => {
    if (window.isDestroyed() || enteringFullscreen) {
      return;
    }

    if (isCovering()) {
      lockChrome();
      return;
    }

    enteringFullscreen = true;

    try {
      window.setResizable(true);

      const target = screen.getDisplayMatching(window.getBounds());
      window.setBounds(target.bounds);

      if (lockedIn()) {
        window.setKiosk(true);
      } else {
        window.setFullScreen(true);
      }

      if (isCovering()) {
        lockChrome();
      }
    } finally {
      enteringFullscreen = false;
    }
  };

  // Lockdown switched while the browser is open (macOS): move between kiosk and ordinary full screen.
  // Leaving kiosk also leaves full screen, so ask for full screen again; macOS runs the two in turn.
  const followLockdown = () => {
    if (window.isDestroyed() || !enforceFullscreen) {
      return;
    }

    if (lockedIn() && !window.isKiosk()) {
      enterExclusiveFullscreen();
    } else if (!lockedIn() && window.isKiosk()) {
      window.setKiosk(false);
      window.setFullScreen(true);
    }
  };
  const stopFollowingLockdown = onLockdownChosenChange(followLockdown);

  window.on("enter-full-screen", lockChrome);
  window.on("leave-full-screen", () => {
    if (enforceFullscreen) {
      enterExclusiveFullscreen();
    }
  });
  window.on("resize", () => {
    if (!enforceFullscreen || enteringFullscreen || window.isDestroyed()) {
      return;
    }

    if (!isCovering()) {
      enterExclusiveFullscreen();
    }
  });

  attachTabs(window);
  mountSpeechOverlay();

  window.once("ready-to-show", () => {
    // First frame is the deep gray splash and the spinner.
    if (window.isDestroyed()) {
      return;
    }

    enterExclusiveFullscreen();
    window.show();
    window.focus();

    // A kiosk request made while the window was hidden can be dropped.
    // Enter once more only if it never took, so the display does not leave and re-enter kiosk.
    if (!isCovering()) {
      enterExclusiveFullscreen();
    }

    setTimeout(() => {
      if (window.isDestroyed()) {
        return;
      }

      enforceFullscreen = true;
      enterExclusiveFullscreen();
      // Lockdown may have been switched off during the open transition.
      followLockdown();
    }, 700);
  });

  // Leaving the browser lands back on the Dashboard. Opened in 'close' (before the window is gone)
  // for the same zero-windows reason.
  window.on("close", () => {
    if (!quitting && !mainWindow) {
      createMainWindow();
    }
  });
  window.on("closed", () => {
    stopFollowingLockdown();
    browserWindow = null;
  });

  loadRenderer(window, "browser");
};

// "Open browser" on the Dashboard. Takes no URL or options on purpose: the renderer can only say "go".
// Closes the Dashboard first. The browser window is created only after that close, plus the handoff.
export const openBrowser = () => {
  if (browserWindow) {
    bringToFront(browserWindow);
    return;
  }

  if (holdingLastWindow) {
    return;
  }

  const display = mainWindow
    ? screen.getDisplayMatching(mainWindow.getBounds())
    : screen.getPrimaryDisplay();

  const launch = () => {
    setTimeout(() => {
      if (quitting) {
        holdingLastWindow = false;
        return;
      }

      createBrowserWindow(display);
    }, BROWSER_HANDOFF_MS);
  };

  holdingLastWindow = true;

  if (mainWindow && !mainWindow.isDestroyed()) {
    mainWindow.once("closed", launch);
    mainWindow.close();
    return;
  }

  launch();
};

export const createWindow = () => {
  createMainWindow();
};
