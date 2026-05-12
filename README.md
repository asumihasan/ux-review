# UX Review

Chrome extension (Manifest V3) for structured UX reviews. Annotate staging pages, capture screenshots, and file Jira issues — all from the browser side panel.

## Features

- **Side panel** — structured findings with type, severity, status, staging URL, Figma link, PatternFly doc reference, expected vs. actual, and screenshots
- **Content-script overlay** — inspect and region-capture modes injected into staging pages
- **Screenshot capture** — `chrome.tabs.captureVisibleTab` with composite/region support
- **Native messaging** — write findings to a local outbox directory, then create Jira issues via `scripts/create-jira-from-outbox.sh`
- **Projects** — organize findings by project; export JSON bundles

## Quick start

```bash
npm install
npm run build -w extension
```

Load `extension/dist/` as an unpacked extension in `chrome://extensions` (enable Developer mode).

For development with watch mode:

```bash
npm run dev -w extension
```

## Structure

| Path | Description |
|------|-------------|
| `extension/` | Chrome extension — side panel UI, content-script overlay, screenshot capture, native messaging |
| `packages/ux-review-core/` | Shared types, labels, Jira helpers, Markdown export, and finding defaults |
| `scripts/` | Jira REST API helpers and outbox-to-Jira workflow |

## Scripts

| Script | Purpose |
|--------|---------|
| `scripts/jira-api.sh` | Shell functions for Jira Cloud REST API (search, create, edit, comment, link) |
| `scripts/create-jira-from-outbox.sh` | Create Jira issues from native-messaging outbox files |
| `scripts/build_cpux_ux_review_epic.py` | Generate epic payload for CPUX UX review board |
| `scripts/build_cpux_ux_review_stories.py` | Generate story payloads for the epic |

## Native messaging host (optional)

The extension can write findings to `~/ux-review-outbox/` via Chrome native messaging. To register the host on macOS:

```bash
cd extension/native-host
./install-host.sh
```

## Stack

- [Vite](https://vite.dev/), [React 19](https://react.dev/), TypeScript
- [PatternFly React 6](https://www.patternfly.org/)
- [esbuild](https://esbuild.github.io/) for service worker and content script bundles

## Privacy

Screenshots and URLs captured during reviews may be sensitive. Do not commit exported JSON or screenshots to public repositories without redaction.

## License

ISC
