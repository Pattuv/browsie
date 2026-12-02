# Next steps: finishing Cirrus (v0.1.2 beta)

Cirrus ships as an **unverified-OAuth beta**. Google verification, code-signing certificates and auto-updates come after it (see "After Cirrus").

Status as of Dec 2, 2026: `main` is at 0.1.2, and the release notes are in `release_desc/release-v0.1.2.md`. Nothing is built or tagged yet.

---

## Before release (blocking)

### 1. Google OAuth app: move out of "Testing"
- [ ] In Google Cloud Console → Google Auth Platform → Audience, set the publishing status to **In production**. It stays unverified.
  - **Why:** while the app is in Testing, refresh tokens expire after 7 days, so every beta user gets signed out weekly, and only listed test users can sign in at all.
  - **What changes:** users see Google's "unverified app" warning instead. The release notes already mention it.
  - **Limit:** an unverified app with restricted scopes (Gmail, full Drive) is capped at 100 users. Fine for the beta, but keep count.

### 2. Privacy policy and terms on browsie.org
- [ ] Publish `/privacy` and `/terms`. The app already links to both from the sign-in screen (`Auth.tsx`).
- [ ] Write them from the data inventory. It was deleted from the repo, so get it back with `git show fda52a6:DATA_INVENTORY.md`. Its §2 and §9 describe the branch that's now merged, so they match what ships.
- [ ] Include Google's Limited Use disclosure: Google data goes to OpenRouter (Anthropic models, ElevenLabs) only to answer the user's request, and is never used for training or ads.
- [ ] Add the GPL v3 copyright footer to the landing page, with a link to the source.

### 3. Remove leftover development code
- [ ] `src/main/data/openRouterUsage.ts:73`: delete the `TEMP` debug logging. It only runs in dev builds, but it's marked temporary.
- [ ] `src/agent/web/loop.ts:144`: file upload is marked **"WIP feature NOT DONE"**. Either finish it, or turn it off and take "Uploads can only come from that same folder" out of the release notes.

### 4. Package and sign for Mac and Windows
- [ ] **Windows:** the Squirrel installer is unsigned, so SmartScreen shows "More info → Run anyway". That's acceptable for the beta.
- [ ] Run `npm run make` and check the output file names in `out/make/` against the release notes' Download section.
- [ ] **Test the download path, not the local build.** Download each installer from a browser on a *different* machine (one Mac, one Windows PC) and follow the release notes' first-launch steps word for word.
- [ ] Decide about Linux. `forge.config.js` still has deb and rpm makers, but the release notes only cover Windows and macOS. Either remove the makers or test and list Linux.
- [ ] Delete `out/` after uploading the release. No production builds stay in the repo folder.

### 5. Test by hand in the packaged app
None of these have automated tests that run Electron.

**Data removal**
- [ ] **Plain sign out:** you're signed out and session memory is cleared, but bookmarks, history and logins stay on the device, and Google access is *not* revoked.
- [ ] **Sign out with "Remove my data":** deletes the account's website data, bookmarks, history, Browsie Downloads folder and AI key, and revokes Google access.
- [ ] **Factory reset:** everything above, plus you're back at setup with the browser closed.
- [ ] **Account switch:** the agent doesn't remember the previous account's conversation.

**Google**
- [ ] **First launch:** closing the Google sign-in tab shows "Close Google sign-in?". Both buttons work.
- [ ] **Settings → Integrations → "Google sign-in in Browsie":** Sign in works from both the Dashboard and the browser.
- [ ] **Drive sync on a second computer:** appearance and SafeSearch come down from Drive, and Drive's copy is **not** overwritten. This tests the fix in `43f4582`.

**Appearance and voice**
- [ ] **Dark mode:** the first Google search reloads once and comes back dark. Test both signed in and signed out of Google.
- [ ] **Windows:** set Windows' app mode to Dark with Browsie on System, and check that the chrome and websites follow it.
- [ ] **Mic setup step:** the permission prompt, the denied state, and the "Open Settings" link, on both operating systems.

### 6. Tag and publish
- [ ] Tag `cirrus-v0.1.2` on the commit you built from, and publish the GitHub release with `release_desc/release-v0.1.2.md` and the installers attached.
  - **Naming:** the existing tag is `v0.1.1`. Pick one scheme and keep it from here on.
- [ ] Ask anyone still on v0.1.1 to update. v0.1.1 has the Drive-sync bug that overwrites the settings backup.

---

## Known gaps to accept for the beta (or fix if there's time)

| Gap | Impact | Where |
|---|---|---|
| A v0.1.1 install skips settings sync from accounts that also use 0.1.2 and had a saved mode | Few users, and they go away once everyone updates | `localStore.ts` |
| Settings backups already overwritten by the old sync bug | Can't be recovered. Bookmarks and history weren't affected | — |
| Closing the whole window, or navigating away, during Google sign-in doesn't ask first | The user loses the sign-in. They can redo it from Settings | `tabs.ts` |
| If the agent closes the sign-in tab and the user keeps it, the agent still says it's closed | Confusing, not harmful | `tabs.ts` |
| The dark-mode reload can interrupt an agent step on a Google search | At most once per appearance change | `webTheme.ts` |
| `Browsie Downloads/guest` is never deleted | Files downloaded while signed out stay on disk | `webSession.ts` |
| Screenshots sent to the model aren't masked | Card numbers on screen can be visible in a screenshot | `snapshot.ts` |
| Typed-text check trusts model-written goals for multi-step tasks | Weaker than the address check | `policy.ts`, `host.ts` |
| Nothing in the app deletes Browsie's backup files on Drive | Users delete them through Drive settings | `syncEngine.ts` |

---

## After Cirrus

- **Google verification:**
  - Switch `calendar` to `calendar.events` (`googleOAuth.ts:15`). Make the connected-check in `session.ts:57` accept either scope, so existing users don't show as disconnected.
  - Submit the scopes with their justifications.
  - Record the demo video.
  - Book the CASA security assessment for `gmail.modify` and `drive`.
- **Apple Developer ID signing and notarization** ($99/year), so the "unverified" warning goes away on macOS.
- **A Windows code-signing certificate**, so the SmartScreen warning goes away.
- **Auto-updates.** Right now every version has to be installed by hand.
- **WCAG 2.2 AA audit** of the chrome, setup and Settings.
- **Independent mode.** It's still stubbed, and `ipc.ts` refuses it.
