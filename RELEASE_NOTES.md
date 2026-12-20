# AUDIO Release Notes

## v0.1.0 — Initial Windows Desktop Release (Pre-Release / Audit Ready)

Status: Electron architecture and Windows NSIS installer configuration verified via automated checks on Linux. Installer binary (`AUDIO-Setup-0.1.0-x64.exe`) must be built and manually verified on Windows 10/11 x64 before public release.

### Highlights
- **Floating Windows Desktop Shell**: Frameless always-on-top compact mode, resizable expanded reading workspace, and minimized bar with per-mode window position and size persistence across monitors.
- **Global Keyboard Shortcut**: Configurable system-wide shortcut (default `Ctrl + Shift + Space`) to toggle AUDIO and focus the prompt input, with conflict rollback and reserved-shortcut protection.
- **System Tray & Background Operation**: Tray menu for open, compact/expanded switching, always-on-top toggle, optional close-to-tray, and clean quit. Single-instance lock prevents duplicate processes.
- **Optional Windows Startup & Notifications**: Launch on Windows sign-in (`--hidden`, default OFF) and optional native notifications when responses complete while AUDIO is hidden or unfocused.
- **Hardened Embedded Backend & Credential Vault**: Local Express backend binds exclusively to `127.0.0.1` on an ephemeral port with loopback `Host`/`Origin` enforcement, `/api/health` readiness check, and OS-encrypted credential storage via Electron `safeStorage` (Windows DPAPI). API keys never enter renderer storage or plaintext disk.
- **Four AI Providers**: OpenAI (GPT), Anthropic (Claude), xAI (Grok), and Google (Gemini) remain isolated server-side with shared summarization controls and voice playback.

### Known Platform Caveats
- **Speech-to-text inside packaged Electron**: Chromium's `webkitSpeechRecognition` requires a Google Speech API key not bundled with open-source Electron. On Windows packaged builds, voice input may report a network error while typing and **speech synthesis playback (Windows SAPI voices)** continue to work normally.
- **Code Signing**: Windows SmartScreen will display an unrecognized-publisher warning until builds are signed with an Authenticode / EV certificate.
- **Optional Desktop Shortcut**: `electron-builder`'s default NSIS assisted installer creates a desktop shortcut by default. To make it a user-selectable checkbox during setup, add a custom NSIS include script.

### GitHub Releases & Automatic Updates (Phase 10)
- **Publishing Target**: Configured `electron-builder.yml` to publish Windows x64 NSIS installers and update metadata (`latest.yml` + blockmap) to GitHub Releases (`dharshangugaliya-ship-it/Audio`).
- **Automated Release Workflow**: Added `.github/workflows/release-windows.yml`, triggered by `v*.*.*` tag pushes on `windows-latest`, validating that the Git tag matches `package.json` version and publishing using `${{ secrets.GITHUB_TOKEN }}` (`contents: write`).
- **Consent-Driven Auto-Updater**: Integrated `electron-updater` in the Electron main process (`autoDownload: false`, `autoInstallOnAppQuit: false`, `allowPrerelease: false`), checking on startup and every 4 hours, with manual checks in Settings and the system tray, download progress, sanitized plain-text release notes, dismissal ("Remind me later"), and restart-when-ready controls.
- **Verification Status**: Automated unit tests, typechecks, and production builds pass on Linux. Building the signed Windows installer and verifying a real two-version update cycle (e.g., `v0.1.0` -> `v0.2.0`) require GitHub Actions / Windows 10/11 x64.
- **Code Signing Note**: Authenticode signing (`WIN_CSC_LINK` / `WIN_CSC_KEY_PASSWORD`) is still recommended for production releases so Windows SmartScreen and publisher verification succeed cleanly.
