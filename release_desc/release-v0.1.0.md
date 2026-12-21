# Browsie Cirrus v0.1.0 (beta)

The first release of Browsie with installers for Windows and macOS. Browsie is a voice-controlled AI browser for blind and low-vision users. A sighted caregiver sets it up, and then the person using it controls everything by voice.

> **Note:** Browsie is in beta. The installers aren't code-signed yet, so Windows and macOS show a warning the first time Browsie opens. On Windows, click **More info**, then **Run anyway**. On macOS, try to open Browsie once, then go to System Settings → Privacy & Security, click **Open Anyway** next to the Browsie message, and confirm. See the [Setup Guide](https://browsie.org/setup-guide) for setting Browsie up.

## Run it from source
The Windows and macOS installers are published in their own releases. To run this version from source in dev mode instead:

1. **Install [Node.js](https://nodejs.org/) and [Git](https://git-scm.com/).**
2. **Get the code at this release and install its dependencies:**

   ```bash
   git clone https://github.com/Pattuv/browsie.git
   cd browsie
   git checkout v0.1.0
   npm install
   ```

3. **Add your Google OAuth client.** Sign-in needs an OAuth client that isn't in the repo. Create a **Desktop app** client in Google Cloud Console with the Gmail, Google Calendar and Google Drive APIs turned on. The README's Installation section has the full steps. Then create a `.env` file in the `browsie` folder:

   ```bash
   GOOGLE_CLIENT_ID=your-client-id.apps.googleusercontent.com
   GOOGLE_CLIENT_SECRET=your-client-secret
   ```

   `.env` stays on your computer. The OpenRouter key is entered later, inside the app.

4. **Start Browsie:**

   ```bash
   npm start
   ```

   Setup starts on the first launch, the same as an installed copy. The dev version and an installed copy share the same saved data, so if you've used Browsie before, it opens already set up. To start fresh, use **Factory reset** in Settings.

5. **Run the tests** (optional):

   ```bash
   npm run typecheck
   npm test
   ```

## What's included

### Voice agent
- **Push-to-talk:** hold Space, speak, and let go. A speech pill shows when Browsie is listening.
- **Interrupt at any time:** tap Space, or say "stop" or "cancel". Holding Space while Browsie is speaking cuts it off. If Browsie was asking a question, the question stays open so you can still answer it.
- **Voice commands:** "repeat", "louder", "quieter", "slower" and "faster".
- **Speech:** ElevenLabs Scribe v2 handles transcription and Eleven v4 Turbo handles the voice. Stock lines use prerecorded clips.
- **Routing:** a fast classifier sends each request to the right lane: chat, help, browser control, the open page, or the Google account. A request that needs more than one lane is split into ordered tasks.
- **Model fallback:** Haiku 5.5 classifies, Sonnet 5.5 handles conversation and the lanes, and Opus 5.5 takes over after two failed steps.
- **Knows its version:** ask "what version are you?" and Browsie tells you.
- **Session sidebar** listing past agent sessions.

### Browsing by voice
- Open, close and switch tabs, go to a site or search, go back, zoom, and save or open bookmarks.
- Read the current page aloud, click things, and fill in forms with details the user says. This works from an accessibility snapshot of the page.
- Highlights on screen show what the agent is working on.

### Google Workspace
- **Gmail:** search, read, draft, send, mark read or unread, archive, star, and trash.
- **Calendar:** list, create, update, and delete events.
- **Drive:** search files, read Docs, Sheets and Slides, create and append to Docs, rename, and trash.
- Gmail, Calendar and Drive are connected together, during setup or later from Settings → Integrations. They stay connected when you sign out and back in.

### Safety
- **Confirmation first:** before paying, sending mail, posting, or deleting, Browsie reads out the details and waits for a "yes". The same goes for calendar invitations and for changes to events other people are invited to, since Google emails them.
- **No secrets:** Browsie never types passwords or verification codes.
- **Lockdown mode (on by default):** the mouse and keyboard do nothing on web pages, but voice still works, on Windows and macOS.
- **Policy checks:** the main process keeps its own record of what the user said and checks every page action against navigation rules, confirmations, and a spending cap for each task. Browsie only opens a web address it was already shown on the task, or one made from words the user said, so it can't carry information from a page off to another site.
- **Hands off settings:** the agent can't change Browsie's settings, lockdown, AI key, site permissions, or sign-in, and can't clear data.
- **Isolated agent:** the agent runs in a separate process with no API keys and no Electron access.
- **SafeSearch on by default** for Google, Bing, and DuckDuckGo.
- **Safe downloads:** files go to one folder per account, and executable files are blocked.
- **Site permissions:** camera, microphone, location, and notifications are blocked unless allowed for a site.

### Privacy
- **No-retention AI routing:** every OpenRouter request (models, transcription, and speech) asks for providers that don't keep or train on your data.
- **Card numbers are masked:** a card number in any form field reaches the AI as its last four digits only. This covers page text, not screenshots (see Known limitations).
- **Audio isn't saved:** recordings stay in memory and are sent only for transcription.
- **No analytics or tracking.**
- **Per-account memory:** the agent forgets recent conversation when a different account signs in or the current one signs out.
- **Remove my data:** signing out with "Remove my data from this device" deletes that account's cookies, logins, bookmarks, history, downloads, and AI key from the computer.
- **Factory reset** deletes everything Browsie saved on the computer, for every account, revokes Browsie's Google access, and closes Browsie. The next time it opens, it starts like a fresh install.

### Browser
- Tabs, a toolbar with address suggestions, a bookmarks bar, and History, Bookmarks and New Tab pages.
- A site info panel showing the security certificate and permissions.
- A Google apps menu, a profile menu, a utility menu, and an About card with the version (click the Browsie icon in the tab strip).
- **Dark mode reaches websites:** sites that have a dark design, Google Search included, follow Browsie's appearance.

### Setup and accounts
- Guided caregiver onboarding: Google sign-in, a setup guide, microphone access, an OpenRouter key, Google permissions, appearance, and a final confirmation.
- On first launch, a tab signs the browser in to Google websites. Closing it asks first, and you can sign in again any time from Settings → Integrations.
- Google OAuth with PKCE, sandboxed so websites can't reach it.
- If a Google sign-in expires, Browsie returns to the sign-in screen and says why, with no reset needed.
- Settings, bookmarks, history, and site permissions back up to Google Drive and follow the account to other computers.
- A single OpenRouter key covers the AI models and speech, with usage tracking in Settings → Billing.
- Appearance themes: Light, Dark, High Contrast, and System.
- Factory reset and sign-out.

### Known limitations
- The installers aren't code-signed, so the operating system warns before the first launch.
- No automatic updates. Install new versions by hand.
- Google shows an "unverified app" warning when connecting Gmail, Calendar and Drive. Google's verification is in progress.
- Full WCAG compliance is still in progress.
- **Screenshots aren't masked.** When a page has too little text for Browsie to work from, it sends a screenshot of the visible page to the AI. A card number showing on screen can appear in that screenshot.
- **Downloads made while signed out stay on the computer.** They're kept in a separate guest folder that "Remove my data" doesn't delete. A factory reset does.
- **Drive backups stay in Google Drive.** Signing out with "Remove my data" and a factory reset don't delete the backup files. To delete them, go to drive.google.com → Settings → Manage apps, find Browsie, and choose **Delete hidden app data**.
- **Closing the window during the first Google sign-in doesn't ask first.** Closing the sign-in tab asks, but closing the whole window or going to another page doesn't. Sign in again from Settings → Integrations.
- **Switching to dark mode can interrupt the agent once.** The first Google search after an appearance change reloads to turn dark, which can cut off a step Browsie was taking on that page. Ask again and it carries on.
