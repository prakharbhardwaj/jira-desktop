const assert = require("assert");

const { computeOverlayBounds, createOverlayView, FIND_BOX } = require("../main/overlay-view");

function createFakeWebContents() {
  const handlers = new Map();

  return {
    sent: [],
    focused: 0,
    loadedUrl: null,
    destroyed: false,
    on(event, handler) {
      handlers.set(event, handler);
    },
    emit(event, ...args) {
      const handler = handlers.get(event);

      if (handler) {
        handler(...args);
      }
    },
    send(channel, payload) {
      this.sent.push([channel, payload]);
    },
    focus() {
      this.focused += 1;
    },
    isDestroyed() {
      return this.destroyed;
    },
    close() {
      this.destroyed = true;
    },
    loadURL(url) {
      this.loadedUrl = url;
      return Promise.resolve();
    },
    setVisualZoomLevelLimits() {},
    setZoomLevel() {},
    setWindowOpenHandler(handler) {
      this.windowOpenHandler = handler;
    }
  };
}

function createHarness() {
  const created = [];
  const children = [];
  let contentBounds = { x: 240, y: 0, width: 1000, height: 700 };

  class FakeWebContentsView {
    constructor(options) {
      this.options = options;
      this.webContents = createFakeWebContents();
      this.bounds = null;
      created.push(this);
    }

    setBackgroundColor(color) {
      this.backgroundColor = color;
    }

    setBounds(bounds) {
      this.bounds = bounds;
    }
  }

  const fakeWindow = {
    isDestroyed: () => false,
    contentView: {
      addChildView(view) {
        const index = children.indexOf(view);

        if (index !== -1) {
          children.splice(index, 1);
        }

        children.push(view);
      },
      removeChildView(view) {
        const index = children.indexOf(view);

        if (index !== -1) {
          children.splice(index, 1);
        }
      }
    }
  };

  const modeChanges = [];
  const overlay = createOverlayView({
    WebContentsView: FakeWebContentsView,
    getMainWindow: () => fakeWindow,
    getContentBounds: () => contentBounds,
    overlayUrl: "file:///overlay.html",
    preloadPath: "/overlay-preload.js",
    onModeChanged: (mode) => modeChanges.push(mode)
  });

  return {
    children,
    created,
    modeChanges,
    overlay,
    setContentBounds: (bounds) => {
      contentBounds = bounds;
    }
  };
}

function runOverlayViewTests() {
  const content = { x: 240, y: 0, width: 1000, height: 700 };

  assert.deepStrictEqual(computeOverlayBounds("search", content), content);
  assert.deepStrictEqual(computeOverlayBounds("find", content), {
    x: 240 + 1000 - FIND_BOX.width - FIND_BOX.marginRight,
    y: FIND_BOX.marginTop,
    width: FIND_BOX.width,
    height: FIND_BOX.height
  });
  // A narrow content area never produces negative offsets or oversized boxes.
  const narrow = computeOverlayBounds("find", { x: 6, y: 0, width: 200, height: 40 });
  assert.strictEqual(narrow.width, 200);
  assert.strictEqual(narrow.height, 40);
  assert.strictEqual(narrow.x, 6);
  assert.deepStrictEqual(computeOverlayBounds("unknown", content), { x: 0, y: 0, width: 0, height: 0 });

  {
    const { children, created, modeChanges, overlay } = createHarness();

    assert.strictEqual(overlay.isOpen(), false);
    assert.strictEqual(overlay.open("bogus"), false);
    assert.strictEqual(created.length, 0);

    // The view is created hardened and transparent.
    assert.strictEqual(overlay.open("search", { host: "example.atlassian.net" }), true);
    const [view] = created;
    assert.strictEqual(view.options.webPreferences.contextIsolation, true);
    assert.strictEqual(view.options.webPreferences.sandbox, true);
    assert.strictEqual(view.options.webPreferences.nodeIntegration, false);
    assert.strictEqual(view.backgroundColor, "#00000000");
    assert.strictEqual(view.webContents.loadedUrl, "file:///overlay.html");
    assert.deepStrictEqual(view.bounds, content);
    assert.strictEqual(children[children.length - 1], view);
    assert.strictEqual(view.webContents.focused, 1);
    assert.deepStrictEqual(modeChanges, ["search"]);

    // Messages are queued until the overlay page has loaded.
    assert.strictEqual(view.webContents.sent.length, 0);
    view.webContents.emit("did-finish-load");
    assert.deepStrictEqual(view.webContents.sent, [
      ["overlay:open", { host: "example.atlassian.net", mode: "search" }]
    ]);

    // The overlay never navigates or opens windows.
    let prevented = false;
    view.webContents.emit("will-navigate", { preventDefault: () => (prevented = true) });
    assert.strictEqual(prevented, true);
    assert.deepStrictEqual(view.webContents.windowOpenHandler(), { action: "deny" });

    // Switching mode reuses the same view and resizes it.
    overlay.open("find");
    assert.strictEqual(created.length, 1);
    assert.strictEqual(overlay.getMode(), "find");
    assert.strictEqual(view.bounds.width, FIND_BOX.width);
    assert.deepStrictEqual(modeChanges, ["search", "find"]);

    // A newly attached tab view goes on top; sync raises the overlay again.
    const tabView = { id: "tab" };
    children.push(tabView);
    overlay.sync({ raise: true });
    assert.strictEqual(children[children.length - 1], view);

    assert.strictEqual(overlay.close(), "find");
    assert.strictEqual(overlay.isOpen(), false);
    assert.strictEqual(children.includes(view), false);
    assert.deepStrictEqual(view.webContents.sent[view.webContents.sent.length - 1], ["overlay:close", { mode: "find" }]);
    assert.deepStrictEqual(modeChanges, ["search", "find", null]);
    assert.strictEqual(overlay.close(), null);

    // Sync while closed is a no-op.
    overlay.sync({ raise: true });
    assert.strictEqual(children.includes(view), false);

    overlay.destroy();
    assert.strictEqual(view.webContents.destroyed, true);
    assert.strictEqual(overlay.getWebContents(), null);
  }

  {
    // Resizing the content area (sidebar toggled, window resized) re-lays out the overlay.
    const { created, overlay, setContentBounds } = createHarness();

    overlay.open("search");
    setContentBounds({ x: 6, y: 0, width: 1234, height: 700 });
    overlay.sync();
    assert.deepStrictEqual(created[0].bounds, { x: 6, y: 0, width: 1234, height: 700 });
  }
}

module.exports = {
  runOverlayViewTests
};
