const { FusesPlugin } = require('@electron-forge/plugin-fuses');
const { FuseV1Options, FuseVersion } = require('@electron/fuses');
const devAppName = require('./devscripts/devAppName');

const ICONS_DIR = 'src/renderer/assets/icons';
const LINUX_ICONS_DIR = `${ICONS_DIR}/linux/icons`;

// Shared by the .deb and .rpm. They install as `browsie-browser` (the package.json name), which
// `desktopName` in package.json must match, or Linux can't tie the running app to its icon.
const linuxInstallerOptions = {
  // The packaged executable is named after productName, not the package.json name.
  bin: 'Browsie',
  categories: ['Network', 'WebBrowser'],
  icon: Object.fromEntries(
    [16, 32, 48, 64, 128, 256, 512].map((size) => [`${size}x${size}`, `${LINUX_ICONS_DIR}/${size}x${size}.png`]),
  ),
};

module.exports = {
  packagerConfig: {
    asar: true,
    // No extension: the packager adds .icns on macOS and .ico on Windows. Linux ignores this.
    icon: process.platform === 'darwin' ? `${ICONS_DIR}/macos/icon` : `${ICONS_DIR}/windows/icon`,
    // Linux can't embed an icon in the app, so ship it for src/main/windows.ts to load.
    extraResource: process.platform === 'linux' ? [`${LINUX_ICONS_DIR}/512x512.png`] : [],
    // macOS only (Finder / App Store category). Ignored on Windows.
    appCategoryType: 'public.app-category.productivity',
    // macOS: the line shown in the microphone prompt. Without it, macOS refuses the mic outright.
    extendInfo: {
      NSMicrophoneUsageDescription: 'Browsie listens while you hold the spacebar, so you can tell it what to do.',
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
    {
      name: '@electron-forge/maker-deb',
      platforms: ['linux'],
      config: { options: linuxInstallerOptions },
    },
    {
      name: '@electron-forge/maker-rpm',
      platforms: ['linux'],
      config: { options: linuxInstallerOptions },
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
