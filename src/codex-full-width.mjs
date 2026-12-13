import { execFile as execFileCallback, spawnSync } from "node:child_process";
import { promisify } from "node:util";

const execFile = promisify(execFileCallback);

export const MAIN_EXECUTABLE =
  "/Applications/ChatGPT.app/Contents/MacOS/ChatGPT";
const APP_BUNDLE = "/Applications/ChatGPT.app";
export class InspectorConnection {
  constructor(url, WebSocketImpl = globalThis.WebSocket, { timeoutMs = 10000 } = {}) {
    this.url = url;
    this.WebSocketImpl = WebSocketImpl;
    this.nextId = 1;
    this.pending = new Map();
    this.socket = null;
    this.timeoutMs = timeoutMs;
    this.isClosed = false;
    this.connectReject = null;
    this.connectTimer = null;
    this.closed = new Promise((resolve) => {
      this.resolveClosed = resolve;
    });
  }

  connect() {
    return new Promise((resolve, reject) => {
      if (this.socket || this.isClosed) {
        reject(new Error("Inspector connection is already open or closed"));
        return;
      }
      const socket = new this.WebSocketImpl(this.url);
      this.socket = socket;
      this.connectReject = reject;
      this.connectTimer = setTimeout(() => {
        this.close(Object.assign(new Error("Inspector connection timed out"), { code: "cdp-timeout" }));
      }, this.timeoutMs);
      socket.onopen = () => {
        if (this.isClosed) return;
        clearTimeout(this.connectTimer);
        this.connectReject = null;
        resolve();
      };
      socket.onerror = () => this.close(new Error("Inspector WebSocket failed"));
      socket.onmessage = (event) => {
        let message;
        try {
          message = JSON.parse(String(event.data));
        } catch {
          return;
        }
        if (!message.id) return;
        const pending = this.pending.get(message.id);
        if (!pending) return;
        this.pending.delete(message.id);
        clearTimeout(pending.timer);
        if (message.error) {
          pending.reject(new Error(message.error.message ?? "Inspector error"));
          return;
        }
        if (message.result?.exceptionDetails) {
          pending.reject(
            new Error(
              message.result.exceptionDetails.exception?.description ??
                message.result.exceptionDetails.text ??
                "Inspector evaluation failed",
            ),
          );
          return;
        }
        pending.resolve(message.result);
      };
      socket.onclose = () => this.finish(new Error("Inspector WebSocket closed"));
    });
  }

  finish(error) {
    if (this.isClosed) return;
    this.isClosed = true;
    clearTimeout(this.connectTimer);
    this.connectReject?.(error);
    this.connectReject = null;
    for (const pending of this.pending.values()) {
      clearTimeout(pending.timer);
      pending.reject(error);
    }
    this.pending.clear();
    this.resolveClosed();
  }

  send(method, params = {}) {
    if (!this.socket || this.isClosed) {
      return Promise.reject(new Error("Inspector connection is closed"));
    }
    const id = this.nextId++;
    const request = { id, method, params };
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => {
        this.close(Object.assign(new Error(`Inspector request timed out: ${method}`), { code: "cdp-timeout" }));
      }, this.timeoutMs);
      this.pending.set(id, { resolve, reject, timer });
      try {
        this.socket.send(JSON.stringify(request));
      } catch (error) {
        this.pending.delete(id);
        clearTimeout(timer);
        reject(error);
      }
    });
  }

  async evaluate(expression) {
    const result = await this.send("Runtime.evaluate", {
      expression,
      awaitPromise: true,
      returnByValue: true,
    });
    return result?.result?.value;
  }

  close(error = new Error("Inspector WebSocket closed")) {
    this.finish(error);
    try {
      this.socket?.close();
    } catch {}
  }
}

export function isOfficialSignature(verifyStatus, details) {
  return (
    verifyStatus === 0 &&
    /^Identifier=com\.openai\.codex$/m.test(details) &&
    /^TeamIdentifier=2DC432GLL2$/m.test(details)
  );
}

export async function verifyOfficialApp() {
  const verify = spawnSync(
    "/usr/bin/codesign",
    ["--verify", "--deep", "--strict", APP_BUNDLE],
    { encoding: "utf8" },
  );
  const details = spawnSync(
    "/usr/bin/codesign",
    ["-dv", "--verbose=4", APP_BUNDLE],
    { encoding: "utf8" },
  );
  if (!isOfficialSignature(verify.status, details.stderr)) {
    throw new Error("ChatGPT.app is not the expected OpenAI-signed application");
  }
}

export async function processList() {
  const { stdout } = await execFile("/bin/ps", ["-axo", "pid=,command="]);
  return stdout;
}

export const FULL_WIDTH_CSS = `
:root[data-codex-window-type="electron"] body {
  --codex-summary-panel-reserve: 0px !important;
  --thread-content-max-width: 90% !important;
  --composer-adjacent-max-width: 90% !important;
}

/* The app shifts the transcript column left with the individual translate
   property (not transform) to re-center its narrow default column. At 90% width
   that shift pushes text under the open sidebar, so cancel it. */
:root[data-codex-window-type="electron"] .thread-scroll-container > div {
  translate: none !important;
}

/* Prose uses the full transcript width; only line spacing is adjusted. */
:root[data-codex-window-type="electron"] :is(
  .thread-scroll-container :is([data-markdown-text-style="assistant-message"], [data-markdown-text-tone="user-message"]),
  .messaging-root .message-text:not(.big-emoji)
) :is(p, li):not(:where(table *, pre *, [data-diff-view] *)),
:root[data-codex-window-type="electron"] .messaging-root .message-text:not(.big-emoji)
  [data-fitted-message-text]:not([data-markdown-text-style]) {
  line-height: 1.6;
  max-inline-size: none !important;
}

/* Paragraph gap of 0.75em, as in the Claude Code tab (the app uses 14px). First
   and last children keep their native zero margin against the container. */
:root[data-codex-window-type="electron"] .thread-scroll-container
  :is([data-markdown-text-style="assistant-message"], [data-markdown-text-tone="user-message"])
  p:not(:where(li *, table *, pre *, blockquote *)):not(:first-child) {
  margin-top: 0.75em !important;
}

:root[data-codex-window-type="electron"] .thread-scroll-container
  :is([data-markdown-text-style="assistant-message"], [data-markdown-text-tone="user-message"])
  p:not(:where(li *, table *, pre *, blockquote *)):not(:last-child) {
  margin-bottom: 0.75em !important;
}

/* Tighter vertical rhythm between turns. The hover action rows (copy, edit,
   feedback) are made shorter instead of being pulled up with a negative
   margin: an overflowing row is clipped by the transcript container. */
:root[data-codex-window-type="electron"] .thread-scroll-container
  :has(> [class*="data-virtualized-turn-content"]) {
  margin-top: 12px !important;
}

:root[data-codex-window-type="electron"] .thread-scroll-container
  .turn-action-controls {
  margin-top: 2px !important;
}

:root[data-codex-window-type="electron"] .thread-scroll-container
  :is(.turn-action-controls, [class*="group/user-message"] > div:last-child) button {
  padding-block: 1px !important;
  height: 20px !important;
}

:root[data-codex-window-type="electron"]
  [data-markdown-table="true"] {
  --thread-content-max-width: 100% !important;
  width: 100% !important;
  margin-inline: 0 !important;
  transform: none !important;
}

:root[data-codex-window-type="electron"]
  [data-markdown-table="true"] div:has(> table) {
  width: 100% !important;
  min-width: 100% !important;
}

:root[data-codex-window-type="electron"]
  [data-markdown-table="true"] table {
  width: 100% !important;
  min-width: 100% !important;
}

/* Larger text in tables (the app uses 0.875 of the chat font size, 12.25px) and
   code blocks (the app's code font variable is 12px). Inline code follows the
   surrounding text at 0.92em. */
:root[data-codex-window-type="electron"] {
  --codex-chat-code-font-size: 13px !important;
}

:root[data-codex-window-type="electron"]
  [data-markdown-table="true"] :is(td, th) {
  font-size: var(--codex-chat-font-size, 14px) !important;
}

/* Table cells as in the Claude Code tab: 0.5em vertical padding and 1.6 line
   height (the app uses 8.75px padding, 7px in the header). */
:root[data-codex-window-type="electron"]
  [data-markdown-table="true"] :is(td, th) {
  padding-block: 0.5em !important;
  line-height: 1.6 !important;
}

/* Sidebar rows as in the Claude Code tab: 32px rows 2px apart, 8px corners,
   14px/21px text, 12px/20px section labels. The app uses 30px rows 1px apart,
   10px corners and 16px/24px text. The panel width is left to the app because
   the user can drag it. */
:root[data-codex-window-type="electron"] nav.sidebar-foreground {
  --spacing-nav-row-gap: 2px;
}

:root[data-codex-window-type="electron"] nav.sidebar-foreground
  :is(button[class*="focus-visible:outline-solid"], [class*="cursor-interaction"][class*="hover:bg-secondary-ghost-hover"]) {
  box-sizing: border-box !important;
  height: 32px !important;
  padding-block: 0 !important;
  border-radius: 8px !important;
}

:root[data-codex-window-type="electron"] nav.sidebar-foreground
  :is(button[class*="focus-visible:outline-solid"], [class*="cursor-interaction"][class*="hover:bg-secondary-ghost-hover"])
  :is(div, span, button) {
  font-size: 14px !important;
  line-height: 21px !important;
}

:root[data-codex-window-type="electron"] nav.sidebar-foreground
  [class*="group/section-toggle"] {
  min-height: 28px;
}

:root[data-codex-window-type="electron"] nav.sidebar-foreground
  [class*="group/section-toggle"] :is(div, span) {
  font-size: 12px !important;
  line-height: 20px !important;
}

:root[data-codex-window-type="electron"] header:has(
    [data-testid="app-shell-header-context-menu-surface"]
  ) {
  background-color: var(--color-token-main-surface-primary) !important;
}

:root[data-codex-window-type="electron"] body:has(
    [data-pip-obstacle="thread-summary-panel"]
  ),
:root[data-codex-window-type="electron"] body:has(
    [data-slot="popover-content"][data-state="open"]
      [data-slot^="thread-summary-panel-"]
  ) {
  --codex-summary-panel-reserve: 316px !important;
}

:root[data-codex-window-type="electron"] body:has(
    [data-pip-obstacle="thread-summary-panel"]
  ) .thread-scroll-container > div,
:root[data-codex-window-type="electron"] body:has(
    [data-slot="popover-content"][data-state="open"]
      [data-slot^="thread-summary-panel-"]
  ) .thread-scroll-container > div {
  --thread-wide-block-inline-shift: 0px !important;
  box-sizing: border-box !important;
  padding-inline-start: 0 !important;
  padding-inline-end: var(--codex-summary-panel-reserve) !important;
  transform: none !important;
}

:root[data-codex-window-type="electron"]
  [data-testid="app-shell-header-context-menu-surface"]
  [class*="max-w-[320px]"] {
  max-width: none !important;
}`;
