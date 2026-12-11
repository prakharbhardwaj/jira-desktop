# Jira Desktop

Jira Desktop is a dedicated Jira desktop workspace with fewer browser tabs and safer isolation than a normal browser workflow. It wraps your Jira workspace in a hardened desktop shell, supports multiple tabs, and keeps remote content isolated from the local UI layer.

On first launch, the app asks for your Jira workspace URL and stores it locally so packaged builds work without extra environment setup.

## Download

Download the latest packaged builds from [GitHub Releases](https://github.com/prakharbhardwaj/jira-desktop/releases/latest).

- macOS and Windows builds are attached to each release
- The macOS GitHub Release build is currently unsigned and not notarized, so macOS may require a manual security override the first time you open it

## Features

- Multi-workspace "Spaces" with fully isolated cookies per space
- Multi-tab Jira browsing inside a single desktop window
- Pinned tabs and per-space session restore for saved workspaces
- Keyboard shortcuts for new tab, close tab, and reload actions
- Find on page (Cmd/Ctrl+F) with match count and next/previous navigation
- Quick search palette (Cmd/Ctrl+Shift+F or the sidebar Search button) that opens Rovo search for the active space in a new tab, jumps straight to issue keys like `ABC-123`, and remembers recent searches locally
- Theme toggle, lockable sidebar, and an in-app update banner
- Optional `jira-desktop://` deep-link handler so compatible Jira links from other apps open in Jira Desktop
- Hardened Electron configuration with `contextIsolation`, `sandbox`, and disabled `nodeIntegration`
- Navigation restricted to Jira and approved Atlassian-adjacent hosts
- Setup, loading, and error states for failed network loads
- Unit and smoke test coverage for the desktop shell

## Screenshots

### Workspace shell

Illustrative shell preview showing the current sidebar, pinned-tab, shortcut, and update-banner layout.

![Jira Desktop workspace shell](./assets/screenshots/home-screen.png)

### Setup screen

![Jira Desktop setup screen](./assets/screenshots/setup-screen.png)

### Network error state

![Jira Desktop network error state](./assets/screenshots/error-state.png)

## Requirements

- Node.js 22 or later
- Yarn 1.x
- A Jira Cloud workspace URL such as `https://your-domain.atlassian.net`

## Run locally

```bash
yarn install
yarn start
```

The app will prompt for your Jira URL if one has not been saved yet.

You can also pass the workspace URL on the command line:

```bash
yarn start -- --jira-url=https://your-domain.atlassian.net
```

Or with an environment variable:

```bash
JIRA_URL=https://your-domain.atlassian.net yarn start
```

Both overrides take precedence over the saved local workspace URL.

## First Launch

When no workspace URL is configured, Jira Desktop shows a setup screen and asks for the Jira URL you want to use.

- The entered URL is validated to ensure it is a valid `https://...` Jira URL
- The URL is saved locally on the device for future launches
- The last saved tab session is restored automatically when you reopen the same saved workspace
- You can still override it at runtime with `JIRA_URL` or `--jira-url`

## Configuration

### Saved local workspace state

For normal packaged-app usage, no environment variables are required. The app stores the selected Jira URL locally after the first successful setup.

For saved workspaces, Jira Desktop also persists the last tab session, including:

- Open tab URLs and titles
- Which tabs are pinned
- The active tab from the previous session

### `JIRA_URL`

Optional runtime override. If set, it takes precedence over the saved local workspace URL and skips restoring the saved tab session for that launch.

### `JIRA_ALLOWED_HOSTS`

Optional comma-separated list of additional hosts that should be allowed for top-level navigation or notification permission checks. This is useful for SSO providers or Jira-adjacent domains that participate in your login flow.

Example:

```bash
JIRA_URL=https://your-domain.atlassian.net \
JIRA_ALLOWED_HOSTS=auth.example.com,id.atlassian.com \
yarn start
```

### Deep linking

Jira Desktop can register itself as the handler for the `jira-desktop://` URL scheme. When enabled, links shaped like `jira-desktop://open?url=<url-encoded-https-url>` open the target URL in the app. Links that resolve to a non-allowed host are ignored.

Plain `https://...` Jira URLs are not registered at the OS level, so this setting does not replace your default browser. Raw Jira URLs still work when they are explicitly passed to Jira Desktop at launch, but links from Slack, email, or the browser need to use the `jira-desktop://` wrapper for Jira Desktop to receive them.

- The setting lives in the sidebar header (the link icon) and only appears in packaged builds, so dev runs do not pollute your OS defaults
- The toggle is off by default — turn it on when you want links from Slack, email, or browser bookmarklets to open in Jira Desktop
- When the app is not running, launching it via a `jira-desktop://` URL opens the link after the main window finishes loading
- When multiple spaces are configured, incoming deep links switch to the space whose Jira origin matches the target URL before opening the tab
- The OS-level registration is removed when you turn the toggle off

## Spaces

Jira Desktop supports multiple Jira accounts in one app. Each workspace has its own `WebContentsView` partition, so cookies, storage, and login state are fully isolated.

- The active workspace name is shown at the top of the sidebar, with its accent color as a small dot next to it.
- At the bottom of the sidebar, a row of colored dots represents every workspace — click a dot to switch. The `+` at the right adds a new workspace (name, Jira URL, accent color, optional emoji).
- Two-finger horizontal swipe on a trackpad over the tab list also cycles between workspaces (previous / next with wrap).
- Right-click any dot to edit or delete the workspace. Deleting signs you out of that Jira account on this device and purges its partition data; the last remaining workspace cannot be deleted.
- v1.x users auto-migrate on first v2 launch: the existing workspace becomes your first entry, keeps the default Electron partition, and preserves existing cookies so you stay logged in through the upgrade.
- When `JIRA_URL` or `--jira-url` is set, Jira Desktop runs as a single ephemeral workspace for that launch. Space switching and space management are disabled, and saved sessions are not restored.

## Keyboard Shortcuts

```text
Cmd/Ctrl+T              Open a new tab
Cmd/Ctrl+W              Close the active unpinned tab
Cmd/Ctrl+R or F5        Reload the active tab
Cmd/Ctrl+Shift+R        Force reload the active tab and ignore cache
Shift+F5                Force reload the active tab and ignore cache
Cmd/Ctrl+1..9           Switch to space by index
Cmd/Ctrl+Shift+] / [    Cycle next / previous space (wraps)
Cmd/Ctrl+F              Find on page
Cmd/Ctrl+G / Shift+G    Next / previous match (Enter / Shift+Enter in the find bar)
Cmd/Ctrl+Shift+F        Open the search palette (press again or Esc to close)
```

In the search palette, Enter opens the Rovo search (or issue) in a new tab and Cmd/Ctrl+Enter opens it in the current tab. Searches use the active space's Jira site (`https://<site>/jira/rovo-search?text=...`). Recent searches are stored only on this machine.

The sidebar also includes a lock toggle and a light/dark theme toggle in the shell header.

## Scripts

```bash
yarn start
yarn test:unit
yarn test:smoke
yarn test:smoke-partition
yarn test:smoke-spaces
yarn package:dir
yarn dist
yarn release-mac
yarn release-mac-ci
yarn release-win
```

## Packaging

Production packaging is handled by `electron-builder`.

```bash
yarn package:dir
yarn dist
```

The macOS build uses Electron's standard runtime entitlements for unsigned local distribution.

## macOS Download Warning

The published macOS build is currently unsigned and not notarized because this project does not use a paid Apple Developer account.

- macOS may show a warning such as `Apple could not verify "Jira" is free of malware`
- This is expected for the current open-source release process
- The Windows build does not have this Apple-specific limitation

If you still want to open the macOS build:

1. Download and extract the macOS `.zip`
2. Try opening the app once from Finder
3. Open `System Settings > Privacy & Security`
4. Use `Open Anyway` for Jira Desktop, or right-click the app and choose `Open`

If you want a smoother install experience, use the Windows build or build the app locally from source.

## GitHub Releases

The repository includes a GitHub Actions workflow at `.github/workflows/release.yml`.

- Jira Desktop’s release promise is: `A dedicated Jira desktop workspace with fewer browser tabs and safer isolation than a normal browser workflow.`
- Push a tag such as `v1.3.0` to build macOS and Windows artifacts and publish a GitHub Release
- The tag must match the `version` field in `package.json`
- You can also run the workflow manually and optionally provide an existing release tag
- The CI workflow publishes a macOS `.zip` build for reliability on GitHub-hosted macOS runners; local `yarn release-mac` still builds both `.zip` and `.dmg`
- The macOS GitHub Release artifact is unsigned and requires a manual macOS security override to open
- The desktop app checks the latest GitHub Release on launch and shows an in-app download banner when a newer version is available

## Open Source Notes

- The project is MIT licensed. See `LICENSE`.
- Local build artifacts, logs, and machine-specific files are ignored via `.gitignore`.
- Before publishing your GitHub repository, update `package.json` repository metadata if you want package links to point at the final repo URL.

## Contributing

Contributions are welcome. See `CONTRIBUTING.md` for setup and contribution expectations.
