import { useEffect, useLayoutEffect, useRef, useState, type RefObject } from 'react';
import SplashScreen from './SplashScreen';
import TabStrip from './TabStrip';
import Toolbar from './Toolbar';
import BookmarksBar from './BookmarksBar';
import AgentHighlight from './AgentHighlight';
import SessionSidebar from './SessionSidebar';
import SettingsPage from './pages/SettingsPage';
import BookmarksPage from './pages/BookmarksPage';
import HistoryPage from './pages/HistoryPage';
import NewTab from './pages/NewTab';
import { playStartupSound, startupSoundLoaded } from '../sounds';
import { browserStateLoaded, useActiveTab, usePageSnapshot } from '../stores/browserStore';

// The splash stays up at least this long, even if everything loads instantly.
const MIN_SPLASH_MS = 5000;
// The chrome's frame scaling and blurring in (matches .chrome-materialize).
const CHROME_IN_MS = 1000;
// The sound starts a beat before the glass begins to clear, so they land together.
const SOUND_LEAD_MS = 120;
// The glass clearing (matches the .splash-leaving animations).
const SPLASH_EXIT_MS = 900;
// Entrance timing (ms after the glass starts clearing).
const STRIP_DELAY = 120;
const TOOLBAR_DELAY = 420;
const LAUNCH_PAGE_DELAY = 520;

// splash (glass over the blurred wallpaper, no chrome) → loaded (the chrome's empty frame scales and
// blurs in behind the glass) → reveal (sound, glass clearing, contents fading in)
// → ready (safe to measure the page area for websites).
// restoring: this page reloaded under a browser that already launched (see alreadyLaunched); it waits
// for the same data, then goes straight to ready with no splash, sound or entrance.
type Phase = 'restoring' | 'splash' | 'loaded' | 'reveal' | 'ready';

// The launch sequence plays once per browser window. This page can reload under an open window: in
// `npm start` the dev server reloads it when its connection comes back after the computer sleeps.
// sessionStorage belongs to this window's page, so it survives a reload but not a new browser window.
const LAUNCHED_KEY = 'browsie-browser-launched';

const alreadyLaunched = () => {
  try {
    return sessionStorage.getItem(LAUNCHED_KEY) === '1';
  } catch {
    return false;
  }
};

const rememberLaunched = () => {
  try {
    sessionStorage.setItem(LAUNCHED_KEY, '1');
  } catch {
    // A blocked store only means a later reload plays the launch again.
  }
};

const wait = (ms: number) => new Promise<void>((resolve) => window.setTimeout(resolve, ms));

// Everything the chrome's first frame needs, so nothing pops in after the splash lifts.
// allSettled: a font or sound that fails to load must never strand the user on the splash.
const loadChrome = () =>
  Promise.allSettled([
    browserStateLoaded,
    startupSoundLoaded,
    document.fonts.load('400 16px Inter'),
    document.fonts.load('400 16px "Bricolage Grotesque"'),
  ]);

function useLaunchSequence(restored: boolean) {
  const [phase, setPhase] = useState<Phase>(restored ? 'restoring' : 'splash');

  useEffect(() => {
    let cancelled = false;
    const timers: number[] = [];

    if (restored) {
      void loadChrome().then(() => {
        if (!cancelled) {
          setPhase('ready');
        }
      });

      return () => {
        cancelled = true;
      };
    }

    // The chrome starts coming in late enough that it lands right as the minimum splash ends,
    // so the glass and spinner hold first and the sound follows the chrome without a gap.
    void Promise.all([wait(MIN_SPLASH_MS - CHROME_IN_MS), loadChrome()])
      .then(() => {
        if (!cancelled) {
          setPhase('loaded');
        }

        return wait(CHROME_IN_MS);
      })
      .then(() => {
        if (cancelled) {
          return;
        }

        playStartupSound();
        timers.push(window.setTimeout(() => setPhase('reveal'), SOUND_LEAD_MS));
        timers.push(window.setTimeout(() => setPhase('ready'), SOUND_LEAD_MS + SPLASH_EXIT_MS));
      });

    return () => {
      cancelled = true;
      timers.forEach(window.clearTimeout);
    };
  }, [restored]);

  return phase;
}

// Websites aren't part of this page: main lays them over it as separate views. So we measure the
// empty page area and tell main exactly where to put them, again whenever it changes size.
function useReportContentBounds(ref: RefObject<HTMLDivElement | null>, enabled: boolean) {
  useLayoutEffect(() => {
    const element = ref.current;
    const browser = window.browsie?.browser;

    if (!enabled || !element || !browser) {
      return;
    }

    const report = () => {
      const { x, y, width, height } = element.getBoundingClientRect();
      void browser.setContentBounds({ x, y, width, height });
    };

    report();
    const observer = new ResizeObserver(report);
    observer.observe(element);
    window.addEventListener('resize', report);

    return () => {
      observer.disconnect();
      window.removeEventListener('resize', report);
    };
  }, [ref, enabled]);
}

/** The browser window's own page: splash on launch, then the tab strip and page card. */
function BrowserChrome() {
  const [restored] = useState(alreadyLaunched);
  const phase = useLaunchSequence(restored);
  const activeTab = useActiveTab();
  const pageSnapshot = usePageSnapshot((state) => state.src);
  const viewportRef = useRef<HTMLDivElement>(null);
  const [sessionOpen, setSessionOpen] = useState(false);
  const showChrome = phase !== 'splash' && phase !== 'restoring';

  // Tabs whose New Tab page has already been on screen. A fresh tab fades in; switching back to one doesn't.
  const shownNewTabs = useRef(new Set<number>());
  // After a reload, the New Tab already on screen was seen before, so it doesn't fade in again.
  const restoringNewTab = useRef(restored);

  useReportContentBounds(viewportRef, phase === 'ready');

  // The browser window's page hides the pointer from its first paint (see index.css).
  // Give it back once the splash has finished and the chrome is ready.
  useLayoutEffect(() => {
    if (phase === 'ready') {
      document.documentElement.dataset.chromeReady = 'true';
      void window.browsie?.browser?.chromeReady();
      rememberLaunched();
      restoringNewTab.current = false;
    }
  }, [phase]);

  // Claim the id during render so switching back (or activating while dragging) never replays the fade.
  const newTabEntranceDelay = (tabId: number) => {
    if (shownNewTabs.current.has(tabId)) {
      return null;
    }

    if (restoringNewTab.current) {
      shownNewTabs.current.add(tabId);
      return null;
    }

    const delay = phase === 'ready' ? 0 : LAUNCH_PAGE_DELAY;
    shownNewTabs.current.add(tabId);
    return delay;
  };

  return (
    // What shows behind the rounded corners. Not bg-black, which turns white on the dark appearances.
    <div className="bg-[#000000]">
      {/* Solid gray at first. Once loaded, the chrome's frame scales and blurs in behind the splash.
          chrome-waiting freezes every entrance inside it until the glass starts clearing.
          On macOS the window fills the screen (full screen or kiosk), so the top corners are rounded here.
          Websites start below the tab strip, so they never reach them. */}
      <div
        className={`browser-chrome smooth relative h-screen overflow-hidden bg-[#111111] mac:rounded-t-[30px] ${phase === 'loaded' ? 'chrome-waiting' : ''} ${
          restored ? 'chrome-restored' : ''
        }`}
      >
        {showChrome && (
          <div className="chrome-materialize absolute inset-0 bg-(--chrome-bar)">
            <AgentHighlight />
            <TabStrip style={{ animationDelay: `${STRIP_DELAY}ms` }} />
            <main
              id="browser-chrome-card"
              className="absolute inset-x-0 bottom-0 top-12 flex flex-col overflow-hidden bg-white"
            >
              <Toolbar
                tab={activeTab}
                entranceDelay={TOOLBAR_DELAY}
                sessionOpen={sessionOpen}
                onToggleSession={() => setSessionOpen((open) => !open)}
              />
              <BookmarksBar style={{ animationDelay: `${TOOLBAR_DELAY + 60}ms` }} />
              {/* The page area shrinks when the session sidebar is open. Websites are laid exactly over it. */}
              <div className="flex min-h-0 flex-1">
                <div ref={viewportRef} className="browser-viewport relative min-h-0 min-w-0 flex-1">
                  {/* Keyed by tab, so each tab gets its own page. */}
                  {activeTab?.url === null && activeTab.page === 'history' && <HistoryPage key={activeTab.id} />}
                  {activeTab?.url === null && activeTab.page === 'bookmarks' && <BookmarksPage key={activeTab.id} />}
                  {activeTab?.url === null && activeTab.page === 'settings' && <SettingsPage key={activeTab.id} />}
                  {activeTab?.url === null && activeTab.page === 'newtab' && (
                    <NewTab
                      key={activeTab.id}
                      entranceDelay={newTabEntranceDelay(activeTab.id)}
                      launched={phase === 'ready'}
                    />
                  )}
                  {/* Freeze-frame of the website while a popover has the real page hidden (see setChromeOverlay). */}
                  {pageSnapshot && activeTab?.url !== null && (
                    <img
                      src={pageSnapshot}
                      alt=""
                      draggable={false}
                      className="pointer-events-none absolute inset-0 h-full w-full"
                    />
                  )}
                </div>
                <SessionSidebar open={sessionOpen} onClose={() => setSessionOpen(false)} />
              </div>
            </main>
          </div>
        )}

        {phase !== 'ready' && phase !== 'restoring' && <SplashScreen leaving={phase === 'reveal'} />}
      </div>
    </div>
  );
}

export default BrowserChrome;
