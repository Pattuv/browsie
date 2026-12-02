const { execFileSync } = require('node:child_process');
const fs = require('node:fs');
const path = require('node:path');
const { productName } = require('../package.json');

const setPlist = (bundle, values) => {
  for (const [key, value] of Object.entries(values)) {
    execFileSync('plutil', ['-replace', key, '-string', value, path.join(bundle, 'Contents/Info.plist')]);
  }
};

// The background processes Activity Monitor lists: "Electron Helper (GPU)" and so on. With those gone,
// Electron looks for helpers named after the app's CFBundleName, which is how packaged builds work too.
const renameHelpers = (frameworks) => {
  for (const file of fs.readdirSync(frameworks)) {
    if (!/^Electron Helper.*\.app$/.test(file)) {
      continue;
    }

    const oldName = path.basename(file, '.app');
    const newName = oldName.replace('Electron', productName);
    const helper = path.join(frameworks, `${newName}.app`);

    fs.renameSync(path.join(frameworks, file), helper);
    fs.renameSync(path.join(helper, 'Contents/MacOS', oldName), path.join(helper, 'Contents/MacOS', newName));
    setPlist(helper, { CFBundleName: newName, CFBundleDisplayName: newName, CFBundleExecutable: newName });
  }
};

// `npm start` runs stock Electron, and macOS takes the menu bar and Dock names from the app bundle (its
// Info.plist and file name), not from app.name. So run a renamed copy of Electron.app instead.
// The copy sits beside the original in node_modules, so reinstalling or updating Electron clears it.
// Keep the main executable named "Electron": app.isPackaged is true under any other name.
const namedElectron = () => {
  // Outside Electron, this is the path to its executable: …/Electron.app/Contents/MacOS/Electron.
  const executable = require('electron');
  const original = path.resolve(executable, '../../..');
  const renamed = path.join(path.dirname(original), `${productName}.app`);

  if (!fs.existsSync(renamed)) {
    // Build it under another name first, so an interrupted copy is never mistaken for a finished one.
    const unfinished = `${renamed}.tmp`;
    fs.rmSync(unfinished, { recursive: true, force: true });
    fs.cpSync(original, unfinished, {
      recursive: true,
      // Keep the frameworks' relative links, and share disk space with the original where possible.
      verbatimSymlinks: true,
      mode: fs.constants.COPYFILE_FICLONE,
    });

    setPlist(unfinished, { CFBundleName: productName, CFBundleDisplayName: productName });
    renameHelpers(path.join(unfinished, 'Contents/Frameworks'));
    fs.renameSync(unfinished, renamed);
  }

  return path.join(renamed, path.relative(original, executable));
};

/** Forge plugin, for `npm start` only. Packaged builds already get their name from productName. */
module.exports = {
  __isElectronForgePlugin: true,
  name: 'dev-app-name',
  init() {},
  getHooks: () => ({}),
  // Forge runs the executable this returns. False means its usual one.
  startLogic: async () => (process.platform === 'darwin' ? namedElectron() : false),
};
