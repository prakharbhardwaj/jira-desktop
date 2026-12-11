// A transparent WebContentsView stacked above the active Jira tab. It hosts the
// floating shell UI that must sit on top of Jira content (the find bar and the
// search palette), which the shell renderer cannot do because tab views are
// drawn over it.

const OVERLAY_MODES = ["find", "search"];

// The find card is drawn inside this box; the extra space leaves room for its
// drop shadow so it is not clipped by the view bounds.
const FIND_BOX = { width: 420, height: 76, marginTop: 0, marginRight: 8 };

function computeOverlayBounds(mode, contentBounds) {
  const bounds = contentBounds || { x: 0, y: 0, width: 0, height: 0 };

  if (mode === "search") {
    return { x: bounds.x, y: bounds.y, width: bounds.width, height: bounds.height };
  }

  if (mode === "find") {
    const width = Math.min(FIND_BOX.width, Math.max(0, bounds.width));
    const height = Math.min(FIND_BOX.height, Math.max(0, bounds.height));

    return {
      x: bounds.x + Math.max(0, bounds.width - width - FIND_BOX.marginRight),
      y: bounds.y + FIND_BOX.marginTop,
      width,
      height
    };
  }

  return { x: 0, y: 0, width: 0, height: 0 };
}

function createOverlayView({
  WebContentsView,
  getMainWindow,
  getContentBounds,
  isZoomShortcut,
  overlayUrl,
  preloadPath,
  registerShortcutHandler,
  onModeChanged
}) {
  let view = null;
  let mode = null;
  let attached = false;
  let ready = false;
  let pendingMessages = [];

  function getWindow() {
    const win = typeof getMainWindow === "function" ? getMainWindow() : null;

    return win && !win.isDestroyed() ? win : null;
  }

  function isViewAlive() {
    return !!(view && view.webContents && !view.webContents.isDestroyed());
  }

  function send(channel, payload) {
    if (!isViewAlive()) {
      return;
    }

    if (!ready) {
      pendingMessages.push([channel, payload]);
      return;
    }

    view.webContents.send(channel, payload);
  }

  function ensureView() {
    if (isViewAlive()) {
      return view;
    }

    ready = false;
    pendingMessages = [];
    view = new WebContentsView({
      webPreferences: {
        preload: preloadPath,
        contextIsolation: true,
        sandbox: true,
        nodeIntegration: false,
        spellcheck: false
      }
    });
    view.setBackgroundColor("#00000000");

    const { webContents } = view;

    webContents.setVisualZoomLevelLimits(1, 1);
    webContents.on("zoom-changed", () => webContents.setZoomLevel(0));
    webContents.on("before-input-event", (event, input) => {
      if (typeof isZoomShortcut === "function" && isZoomShortcut(input)) {
        event.preventDefault();
      }
    });
    webContents.on("will-navigate", (event) => event.preventDefault());
    webContents.setWindowOpenHandler(() => ({ action: "deny" }));
    webContents.on("did-finish-load", () => {
      ready = true;
      const queued = pendingMessages;
      pendingMessages = [];

      for (const [channel, payload] of queued) {
        webContents.send(channel, payload);
      }
    });

    if (typeof registerShortcutHandler === "function") {
      registerShortcutHandler(webContents);
    }

    void webContents.loadURL(overlayUrl);

    return view;
  }

  function attach() {
    const win = getWindow();

    if (!win || !view) {
      return;
    }

    // Adding a view that is already a child moves it to the top of the stack.
    win.contentView.addChildView(view);
    attached = true;
  }

  function detach() {
    const win = getWindow();

    if (win && view && attached) {
      try {
        win.contentView.removeChildView(view);
      } catch {
        // The window may already be tearing down.
      }
    }

    attached = false;
  }

  function layout() {
    if (!mode || !view) {
      return;
    }

    view.setBounds(computeOverlayBounds(mode, getContentBounds()));
  }

  function notifyModeChanged() {
    if (typeof onModeChanged === "function") {
      onModeChanged(mode);
    }
  }

  function open(nextMode, payload = {}) {
    if (!OVERLAY_MODES.includes(nextMode) || !getWindow()) {
      return false;
    }

    const previousMode = mode;

    ensureView();
    mode = nextMode;
    attach();
    layout();
    send("overlay:open", { ...payload, mode: nextMode });
    view.webContents.focus();

    if (previousMode !== mode) {
      notifyModeChanged();
    }

    return true;
  }

  function close() {
    if (!mode) {
      return null;
    }

    const previousMode = mode;

    mode = null;
    send("overlay:close", { mode: previousMode });
    detach();
    notifyModeChanged();

    return previousMode;
  }

  // Called whenever the shell re-lays out the active tab: keep the overlay on
  // top of a freshly attached tab view and track content-area size changes.
  function sync({ raise = false } = {}) {
    if (!mode) {
      return;
    }

    if (raise) {
      attach();
    }

    layout();
  }

  function warm() {
    if (getWindow()) {
      ensureView();
    }
  }

  function destroy() {
    detach();
    mode = null;

    if (isViewAlive()) {
      view.webContents.close();
    }

    view = null;
    ready = false;
    pendingMessages = [];
  }

  return {
    close,
    destroy,
    getMode: () => mode,
    getWebContents: () => (isViewAlive() ? view.webContents : null),
    isOpen: () => mode !== null,
    open,
    send,
    sync,
    warm
  };
}

module.exports = {
  FIND_BOX,
  OVERLAY_MODES,
  computeOverlayBounds,
  createOverlayView
};
