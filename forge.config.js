const { FusesPlugin } = require('@electron-forge/plugin-fuses');
const { FuseV1Options, FuseVersion } = require('@electron/fuses');
const { execFileSync } = require('node:child_process');
const path = require('node:path');
const devAppName = require('./devscripts/devAppName');
const { productName } = require('./package.json');

const ICONS_DIR = 'src/renderer/assets/icons';
const LINUX_ICONS_DIR = `${ICONS_DIR}/linux/icons`;

module.exports = {
  packagerConfig: {
    asar: true,
    // No extension: the packager adds .ico on Windows. Linux ignores this. On macOS it uses both
    // icon.icon (Icon Composer, compiled with Xcode 26's actool, shown on macOS 26+) and icon.icns
    // (older macOS). The .icns and dock.png are rendered from icon.icon, so redo them when it changes.
    icon: process.platform === 'darwin' ? `${ICONS_DIR}/macos/icon` : `${ICONS_DIR}/windows/icon`,
    // Linux can't embed an icon in the app, so ship it for src/main/windows.ts to load.
    extraResource: process.platform === 'linux' ? [`${LINUX_ICONS_DIR}/512x512.png`] : [],
    // macOS only (Finder / App Store category). Ignored on Windows.
    appCategoryType: 'public.app-category.productivity',
    // macOS: the line shown in the microphone prompt. Without it, macOS refuses the mic outright.
    extendInfo: {
      NSMicrophoneUsageDescription: 'Browsie listens while you hold the spacebar, so you can tell it what to do.',
    },
    // macOS: an ad-hoc ("-") signature, no Apple Developer certificate needed. Packaging changes the app
    // after Electron signed it, and a downloaded app with a broken signature shows "Browsie is damaged"
    // with no way to open it. Ad-hoc, it gets the usual "Open Anyway" in Privacy & Security instead.
    // Hardened runtime is off: it's only needed for notarization, and it would block the mic without the
    // audio-input entitlement. Switch both when signing with a Developer ID.
    osxSign: {
      identity: '-',
      identityValidation: false,
      optionsForFile: () => ({ hardenedRuntime: false }),
    },
  },
  hooks: {
    // Fail the build if the signature is broken, rather than ship an app macOS calls damaged.
    postPackage: async (_config, { platform, outputPaths }) => {
      if (platform !== 'darwin') {
        return;
      }

      for (const outputPath of outputPaths) {
        const app = path.join(outputPath, `${productName}.app`);
        execFileSync('codesign', ['--verify', '--deep', '--strict', '--verbose=2', app], { stdio: 'inherit' });
      }
    },
  },
  rebuildConfig: {},
  // `npm run make` builds the installer for the OS it runs on.
  makers: [
    {
      name: '@electron-forge/maker-squirrel',
      platforms: ['win32'],
      config: {
        setupIcon: `${ICONS_DIR}/windows/icon.ico`,
        // Windows' installed apps list. It must be a public URL, and defaults to Electron's icon.
        iconUrl: `https://raw.githubusercontent.com/Pattuv/browsie/main/${ICONS_DIR}/windows/icon.ico`,
      },
    },
    {
      name: '@electron-forge/maker-zip',
      platforms: ['darwin'],
    },
  ],
  plugins: [
    devAppName,
    {
      name: '@electron-forge/plugin-vite',
      config: {
        // `build` can specify multiple entry builds, which can be Main process, Preload scripts, Worker process, etc.
        // If you are familiar with Vite configuration, it will look really familiar.
        build: [
          {
            // `entry` is just an alias for `build.lib.entry` in the corresponding file of `config`.
            entry: 'src/main/main.ts',
            config: 'vite.main.config.mjs',
            target: 'main',
          },
          {
            // The agent utilityProcess: its own bundle, forked by src/main/agent/host.ts.
            entry: 'src/agent/worker.ts',
            config: 'vite.main.config.mjs',
            target: 'main',
          },
          {
            entry: 'src/preload.ts',
            config: 'vite.preload.config.mjs',
            target: 'preload',
          },
        ],
        renderer: [
          {
            name: 'main_window',
            config: 'vite.renderer.config.mjs',
          },
        ],
      },
    },
    // Fuses are used to enable/disable various Electron functionality
    // at package time, before code signing the application
    new FusesPlugin({
      version: FuseVersion.V1,
      [FuseV1Options.RunAsNode]: false,
      [FuseV1Options.EnableCookieEncryption]: true,
      [FuseV1Options.EnableNodeOptionsEnvironmentVariable]: false,
      [FuseV1Options.EnableNodeCliInspectArguments]: false,
      [FuseV1Options.EnableEmbeddedAsarIntegrityValidation]: true,
      [FuseV1Options.OnlyLoadAppFromAsar]: true,
    }),
  ],
};
