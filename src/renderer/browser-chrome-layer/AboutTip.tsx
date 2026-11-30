import { version } from '../../../package.json';
import wordmark from '../assets/wordmark.svg';
import DropdownMenu from '../components/DropdownMenu';
import Mascot from '../components/Mascot';
import { trackChromeMenu } from '../stores/browserStore';

// The release's name. The number next to it comes from package.json.
const RELEASE_NAME = 'Cirrus';

// Module-level so it's the same function every render (see TabStrip).
const handleOpenChange = trackChromeMenu('about');

/** The Browsie icon in the tab strip. Click it for a small black card with the wordmark and version. */
function AboutTip() {
  return (
    <DropdownMenu
      variant="tip"
      role="dialog"
      label="About Browsie"
      align="left"
      className="relative mb-1.5 shrink-0"
      onOpenChange={handleOpenChange}
      trigger={({ open, toggle }) => (
        <button
          type="button"
          title="About Browsie"
          aria-label="About Browsie"
          aria-haspopup="dialog"
          aria-expanded={open}
          onClick={toggle}
          className="app-region-no-drag flex h-6 w-6 cursor-pointer items-center justify-center transition-transform duration-150 ease-out active:scale-90"
        >
          <Mascot className="h-full w-full" />
        </button>
      )}
    >
      {() => (
        <>
          <img src={wordmark} alt="Browsie" draggable={false} className="theme-invert-on-black h-5 w-auto" />
          <span>
            {RELEASE_NAME} v{version}
          </span>
        </>
      )}
    </DropdownMenu>
  );
}

export default AboutTip;
