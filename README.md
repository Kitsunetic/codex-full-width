# Codex Full Width

A small, unofficial macOS launcher for a wider Codex conversation layout. It
opens your existing, signed app and applies one stylesheet in memory; it does
not modify the official app bundle.

> **This is a personal fork** of
> [Akrabut/codex-full-width](https://github.com/Akrabut/codex-full-width). The
> launch, signature, and security behavior are unchanged; only the stylesheet
> differs. See [What this fork changes](#what-this-fork-changes). One fix from
> it is proposed upstream in
> [Akrabut/codex-full-width#1](https://github.com/Akrabut/codex-full-width/pull/1).

The conversation and composer use 90% of the available conversation area.
Paragraphs and text-only list items in chat and Dot wrap at the full
transcript width. Code, diffs, tables, and the input box keep their available
width. The stylesheet also makes room for the open summary panel, removes one
narrow task-title cap, and gives the fixed title header an opaque background.
Native padding still applies; “full width” does not mean edge-to-edge.

## What this fork changes

All changes are plain CSS in `FULL_WIDTH_CSS` in
[`src/codex-full-width.mjs`](src/codex-full-width.mjs). Values are CSS pixels
measured in the official app 26.1209.22210.

| Area | Upstream | This fork |
| --- | --- | --- |
| Transcript under the open sidebar | Column is shifted left by the app's own `translate`, so the start of each line is clipped | `translate` is cancelled; text stays inside the conversation area (also proposed upstream in #1) |
| Prose width | Paragraphs and list items capped at 48em | No cap; text wraps at the full transcript width |
| Prose line height | 1.8 | 1.6 (as in the Claude Code tab) |
| Gap between consecutive paragraphs | 14px (native) | 0.75em, about 10.5px (as in the Claude Code tab) |
| Gap between turns | about 32px of margin | 12px |
| Hover action rows (copy, feedback, edit) | 26px buttons, 6px top margin | 20px buttons, 2px top margin |
| Table cell padding and line height | 8.75px (header 7px), native line height | 0.5em and 1.6, about 36px per row at 14px text (as in the Claude Code tab) |
| Sidebar rows | 30px rows 1px apart, 10px corners, 16px/24px text, 16px section labels | 32px rows 2px apart, 8px corners, 14px/21px text, 12px/20px section labels (as in the Claude Code tab; panel width left to the app) |
| Table text size | 12.25px (0.875 of the chat font) | 14px, same as chat text |
| Code block text size | 12px | 13px (inline code follows its text at 0.92em, about 12.9px) |

Notes:

- Paragraph spacing applies only to paragraphs that follow each other in chat
  and user messages. Paragraphs inside lists, tables, code, and quotes, and the
  spacing around headings and lists, keep the native values.
- The hover action rows are made shorter instead of being pulled up with a
  negative margin. An overflowing row is clipped by the transcript container,
  which cut off the icons on the last turn.
- Each value is a single number in the stylesheet. To tune one, edit it, rerun
  `bash scripts/install.sh`, then quit Codex and reopen it through
  **Codex Full Width**.
- Checked with `npm test` and `npm run test:integration` (macOS 26.6.2,
  Node.js 22.23.4), plus live DOM measurements in the running app with the
  sidebar and summary panel open and closed. The spacing values were measured,
  not compared against reference screenshots. The integration test covers the
  sidebar `translate` fix, line height, the absence of the prose cap, and the
  table and code font sizes, not the spacing values. The new table and code
  sizes were checked through the app's font variables and the fixture, not on a
  rendered table in the live app.

## Before and after

Real screenshots from the upstream owner's Codex, with private text covered by opaque
redaction blocks. Click either image to view it at full resolution.

| Before: narrow conversation column | After: wider conversation and composer |
| --- | --- |
| [![Codex before: narrow conversation column, with private text redacted](docs/images/before.png)](docs/images/before.png) | [![Codex after: wider conversation and composer, with private text redacted](docs/images/after.png)](docs/images/after.png) |

These historical screenshots come from the upstream project and show different
content and window heights, not a controlled same-content comparison. The after
image uses the earlier 80% preset and predates the prose cap; today's outer
layout uses 90%. They do not show this fork's prose, line, or table spacing.
No cropping, scaling, or AI regeneration was applied to the source images. See
[image provenance](docs/images/README.md).

## Before you install

- macOS only. This release does not ship a Windows helper or offer tested
  Windows support.
- Node.js 22 or newer must be on your terminal's `PATH` when installing.
- This release targets the official OpenAI-signed app at
  `/Applications/ChatGPT.app`, with executable `Contents/MacOS/ChatGPT`.
  Different bundle paths, including `Codex.app`, are not supported; do not
  rename or re-sign an app to bypass these checks.
- This depends on unsupported app internals and can break after an update.

**Security tradeoff:** this launcher starts the app with a random loopback
Chromium debugging port. That endpoint remains open for the app's entire
lifetime, even after the helper disconnects and exits. Other local processes
may use it to control the app, execute code in its renderer, and access chat
data. A random port and loopback binding are not authentication. If that risk
is unacceptable, use the stock app. Fully quit the app to close the endpoint.
Read [SECURITY.md](SECURITY.md) before installing.

## Install

Clone this fork's branch (the upstream project is
`https://github.com/Akrabut/codex-full-width.git`):

```bash
git clone -b local/wide-prose-tight-turns https://github.com/Kitsunetic/codex-full-width.git
cd codex-full-width
```

Then run these commands from the repository directory:

```bash
node --version
bash scripts/install.sh --dry-run
bash scripts/install.sh
```

Do not use `sudo`. No npm dependencies need installing. The installer creates:

- `~/Applications/Codex Full Width.app`
- `~/Library/Application Support/CodexFullWidth/` with the helper and logs

It pins the resolved Node executable so Finder and Dock launches do not depend
on your shell's `PATH`. Rerun the installer if a Node upgrade removes or changes
that path. The installer also disables, unloads, and removes the specifically
named legacy `local.codex-full-width.helper` LaunchAgent, if present. It does
not install a watcher, login item, or background service.

## Use

1. Quit Codex completely with `Cmd-Q`; closing its window is not enough.
2. Open `~/Applications/Codex Full Width.app` in Finder.
3. Optionally drag that launcher to the Dock.

Your existing account, conversations, projects, and settings remain in the
official app's profile. If the app is already running, the launcher refuses to
attach and asks you to quit it first.

Normal in-app conversation navigation retains the style. A full renderer
reload, renderer crash/replacement, or new window does not reliably retain it.
Quit completely and reopen through **Codex Full Width** to reapply it. There
are no reload hooks, app-process signals, or retained helper connections.

To return to the stock layout, fully quit, then open the ordinary app icon.
Opening that icon while a styled instance is still running does not reset it.

The installer copies the official app's currently selected Dock icon locally.
This is an installation-time snapshot, not an icon watcher. Rerun the
installer after changing the selected icon or appearance to refresh it. The
repository contains no extracted OpenAI icons or app-bundle assets. The layout
examples are sanitized, user-provided screenshots published with permission.

In app versions that expose a **Full width pages** setting, that setting has
been separate from chat width; its behavior may change in later versions.

## Limits and checks

This is an unsupported local customization, not an OpenAI product setting or
an OpenAI-endorsed project. Signature, endpoint, renderer, and width checks
refuse unexpected conditions rather than bypassing them. A passing width
probe is not proof that every visual layout works. A failed launch may leave
the official app running with its debugging port open; quit it before retrying.

The helper exits after bounded startup checks and one-shot injection. This
reduces persistent companion work, but does not guarantee lower memory use or
prevent app freezes.

```bash
npm test
```

For local macOS and isolated-browser checks, see [CONTRIBUTING.md](CONTRIBUTING.md).
For errors and logs, see [Troubleshooting](docs/TROUBLESHOOTING.md). Maintainers
should read the [handover](docs/HANDOVER.md), including the real-app checklist.
The initial snapshot's [verification record](docs/VERIFICATION.md) lists tested
versions and the live-app acceptance gap.

## Uninstall

Quit Codex first, then preview and remove only this launcher's files:

```bash
bash scripts/uninstall.sh --dry-run
bash scripts/uninstall.sh
```

This removes the launcher, its support directory and logs, and the named legacy
LaunchAgent file. It does not remove the official app or its account/chat data.
It does not stop a running app: quit and reopen the ordinary app to clear an
active style and close its debugging endpoint.

## License

[MIT](LICENSE). OpenAI and Codex names belong to their respective owners; the
license does not grant rights to their artwork or other proprietary assets.
