import { version } from '../../../package.json';
import boldMascot from '../assets/boldmascot.svg';
import wordmark from '../assets/wordmark.svg';
import DropdownMenu from '../components/DropdownMenu';
import { trackChromeMenu } from '../stores/browserStore';

// The release's name. The number next to it comes from package.json.
const RELEASE_NAME = 'Cirrus';

// Module-level so it's the same function every render (see TabStrip).
const handleOpenChange = trackChromeMenu('about');

/** The Browsie icon in the tab strip. Click it for a small illustrated card with the wordmark and version. */
function AboutTip() {
  return (
    <DropdownMenu
      variant="about"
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
          className="app-region-no-drag flex h-6 cursor-pointer items-center justify-center transition-transform duration-150 ease-out active:scale-90"
        >
          <img src={boldMascot} alt="" draggable={false} className="theme-invert h-full w-auto max-w-none" />
        </button>
      )}
    >
      {() => (
        <>
          <img src={wordmark} alt="Browsie" draggable={false} className="theme-invert-on-black h-[23px] w-auto" />
          <span className="flex items-center gap-1.5 leading-none">
            <span className="about-card-version text-xs leading-none tracking-tight text-white/65">
              {RELEASE_NAME} v{version}
            </span>
            <span className="rounded-[4px] bg-white/80 px-1 py-[2.5px] text-[10px] leading-none font-medium text-black">
              BETA
            </span>
          </span>
        </>
      )}
    </DropdownMenu>
  );
}

export default AboutTip;
