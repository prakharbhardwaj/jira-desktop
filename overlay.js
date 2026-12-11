(() => {
  const api = window.jiraOverlay;
  const isMac = api.platform === "darwin";
  const modKey = isMac ? "⌘" : "Ctrl";

  const FIND_DEBOUNCE_MS = 90;
  const RECENT_STORAGE_KEY = "jiraDesktop.recentSearches";
  const RECENT_LIMIT = 8;
  const MATCHING_RECENT_LIMIT = 5;
  const ISSUE_KEY_PATTERN = /^[A-Z][A-Z0-9_]+-\d+$/;

  const findEl = document.getElementById("find");
  const findInput = document.getElementById("find-input");
  const findCount = document.getElementById("find-count");
  const findPrev = document.getElementById("find-prev");
  const findNext = document.getElementById("find-next");
  const findClose = document.getElementById("find-close");

  const searchEl = document.getElementById("search");
  const palette = document.getElementById("palette");
  const searchInput = document.getElementById("search-input");
  const searchResults = document.getElementById("search-results");
  const searchEmpty = document.getElementById("search-empty");
  const sectionHeader = document.getElementById("search-section-header");
  const sectionTitle = document.getElementById("search-section-title");
  const clearRecentBtn = document.getElementById("search-clear-recent");
  const searchHost = document.getElementById("search-host");

  document.getElementById("search-mod-key").textContent = modKey;
  findPrev.title = `Previous match (${isMac ? "⇧⌘G" : "Shift+Ctrl+G"})`;
  findNext.title = `Next match (${isMac ? "⌘G" : "Ctrl+G"})`;

  let mode = null;
  let findTimer = null;
  let items = [];
  let selectedIndex = 0;

  /* ── Helpers ─────────────────────────────────────────── */

  function normalizeQuery(value) {
    return String(value || "").replace(/\s+/g, " ").trim();
  }

  function parseIssueKey(value) {
    const text = normalizeQuery(value).toUpperCase();

    return ISSUE_KEY_PATTERN.test(text) ? text : null;
  }

  function restartAnimation(element) {
    element.classList.remove("is-entering");
    void element.offsetWidth;
    element.classList.add("is-entering");
  }

  function createIcon(kind) {
    const span = document.createElement("span");
    span.className = "palette-item-icon";
    span.setAttribute("aria-hidden", "true");

    const paths = {
      search:
        '<circle cx="7" cy="7" r="4.75" stroke="currentColor" stroke-width="1.4"/><path d="M10.5 10.5L14 14" stroke="currentColor" stroke-width="1.4" stroke-linecap="round"/>',
      issue:
        '<rect x="2.5" y="2.5" width="11" height="11" rx="2.5" stroke="currentColor" stroke-width="1.4"/><path d="M5.5 8.2l1.7 1.7 3.3-3.6" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round"/>',
      recent:
        '<circle cx="8" cy="8" r="5.75" stroke="currentColor" stroke-width="1.4"/><path d="M8 5v3.2l2 1.3" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round"/>'
    };

    span.innerHTML = `<svg width="16" height="16" viewBox="0 0 16 16" fill="none">${paths[kind] || paths.search}</svg>`;

    return span;
  }

  /* ── Recent searches (stored only in this app's local storage) ── */

  function readRecent() {
    try {
      const parsed = JSON.parse(localStorage.getItem(RECENT_STORAGE_KEY) || "[]");

      return Array.isArray(parsed)
        ? parsed.filter((entry) => entry && typeof entry.value === "string" && (entry.kind === "search" || entry.kind === "issue"))
        : [];
    } catch {
      return [];
    }
  }

  function writeRecent(list) {
    try {
      localStorage.setItem(RECENT_STORAGE_KEY, JSON.stringify(list.slice(0, RECENT_LIMIT)));
    } catch {
      // Storage may be unavailable; recent searches are a convenience only.
    }
  }

  function rememberRecent(entry) {
    const key = entry.value.toLowerCase();
    const next = [entry, ...readRecent().filter((item) => item.value.toLowerCase() !== key)];
    writeRecent(next);
  }

  function forgetRecent(entry) {
    const key = entry.value.toLowerCase();
    writeRecent(readRecent().filter((item) => item.value.toLowerCase() !== key));
  }

  /* ── Find bar ────────────────────────────────────────── */

  function setFindCount(result) {
    const hasQuery = normalizeQuery(findInput.value).length > 0;

    if (!hasQuery || !result) {
      findCount.textContent = "";
      findEl.classList.remove("has-no-results");
      return;
    }

    if (!result.matches) {
      findCount.textContent = "No results";
      findEl.classList.add("has-no-results");
      return;
    }

    findCount.textContent = `${result.activeMatchOrdinal || 0} of ${result.matches}`;
    findEl.classList.remove("has-no-results");
  }

  function runFind({ immediate = false } = {}) {
    clearTimeout(findTimer);

    const run = () => {
      findTimer = null;
      const text = findInput.value;

      if (!text) {
        setFindCount(null);
      }

      api.findQuery(text);
    };

    if (immediate) {
      run();
    } else {
      findTimer = setTimeout(run, FIND_DEBOUNCE_MS);
    }
  }

  function stepFind(forward) {
    if (!findInput.value) {
      return;
    }

    // Flush a pending query first so Enter right after typing lands on the
    // freshly searched text rather than the previous one.
    if (findTimer) {
      runFind({ immediate: true });
      return;
    }

    api.findStep(forward);
  }

  function openFind() {
    const wasHidden = findEl.hidden;

    searchEl.hidden = true;
    findEl.hidden = false;
    findInput.focus();
    findInput.select();

    // Pressing ⌘F again while the bar is open only refocuses it, as browsers do.
    if (!wasHidden) {
      return;
    }

    restartAnimation(findEl);
    setFindCount(null);

    if (findInput.value) {
      runFind({ immediate: true });
    }
  }

  findInput.addEventListener("input", () => runFind());
  findInput.addEventListener("keydown", (event) => {
    if (event.key === "Enter") {
      event.preventDefault();
      stepFind(!event.shiftKey);
    } else if (event.key === "Escape") {
      event.preventDefault();
      api.close();
    }
  });
  findPrev.addEventListener("click", () => stepFind(false));
  findNext.addEventListener("click", () => stepFind(true));
  findClose.addEventListener("click", () => api.close());

  api.onFindResult((result) => setFindCount(result));

  /* ── Search palette ──────────────────────────────────── */

  function buildItems(query) {
    const text = normalizeQuery(query);
    const recent = readRecent();
    const list = [];

    if (!text) {
      for (const entry of recent) {
        list.push({ ...entry, source: "recent" });
      }

      return list;
    }

    const issueKey = parseIssueKey(text);

    if (issueKey) {
      list.push({ kind: "issue", value: issueKey, source: "query" });
    }

    list.push({ kind: "search", value: text, source: "query" });

    const lowered = text.toLowerCase();
    const matches = recent
      .filter((entry) => entry.value.toLowerCase() !== lowered && entry.value.toLowerCase().includes(lowered))
      .slice(0, MATCHING_RECENT_LIMIT);

    for (const entry of matches) {
      list.push({ ...entry, source: "recent" });
    }

    return list;
  }

  function describeItem(item) {
    if (item.kind === "issue") {
      return { title: `Open ${item.value}`, subtitle: "Go to work item" };
    }

    if (item.source === "recent") {
      return { title: item.value, subtitle: "Recent search" };
    }

    return { title: item.value, subtitle: "Search with Rovo" };
  }

  function updateSelection() {
    const nodes = searchResults.querySelectorAll(".palette-item");

    nodes.forEach((node, index) => {
      const isSelected = index === selectedIndex;
      node.classList.toggle("is-selected", isSelected);
      node.setAttribute("aria-selected", isSelected ? "true" : "false");

      if (isSelected) {
        searchInput.setAttribute("aria-activedescendant", node.id);
        node.scrollIntoView({ block: "nearest" });
      }
    });

    if (!nodes.length) {
      searchInput.removeAttribute("aria-activedescendant");
    }
  }

  function renderItems() {
    const query = normalizeQuery(searchInput.value);

    items = buildItems(query);
    selectedIndex = Math.min(selectedIndex, Math.max(0, items.length - 1));
    searchResults.innerHTML = "";

    const showingRecentOnly = !query && items.length > 0;
    sectionHeader.hidden = !showingRecentOnly;
    sectionTitle.textContent = "Recent searches";
    searchEmpty.hidden = items.length > 0;

    items.forEach((item, index) => {
      const { title, subtitle } = describeItem(item);
      const li = document.createElement("li");
      li.className = "palette-item";
      li.id = `palette-item-${index}`;
      li.setAttribute("role", "option");
      li.dataset.index = String(index);

      li.appendChild(createIcon(item.kind === "issue" ? "issue" : item.source === "recent" ? "recent" : "search"));

      const text = document.createElement("span");
      text.className = "palette-item-text";
      const titleEl = document.createElement("span");
      titleEl.className = "palette-item-title";
      titleEl.textContent = title;
      const subtitleEl = document.createElement("span");
      subtitleEl.className = "palette-item-subtitle";
      subtitleEl.textContent = subtitle;
      text.append(titleEl, subtitleEl);
      li.appendChild(text);

      if (item.source === "recent") {
        const remove = document.createElement("button");
        remove.type = "button";
        remove.className = "palette-item-remove";
        remove.setAttribute("aria-label", `Remove “${item.value}” from recent searches`);
        remove.title = "Remove";
        remove.innerHTML =
          '<svg width="10" height="10" viewBox="0 0 16 16" fill="none" aria-hidden="true"><path d="M4 4l8 8M12 4l-8 8" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/></svg>';
        remove.addEventListener("mousedown", (event) => event.preventDefault());
        remove.addEventListener("click", (event) => {
          event.stopPropagation();
          forgetRecent(item);
          renderItems();
          searchInput.focus();
        });
        li.appendChild(remove);
      } else {
        const enter = document.createElement("kbd");
        enter.className = "palette-item-enter";
        enter.textContent = "↵";
        li.appendChild(enter);
      }

      li.addEventListener("mousemove", () => {
        if (selectedIndex !== index) {
          selectedIndex = index;
          updateSelection();
        }
      });
      li.addEventListener("mousedown", (event) => event.preventDefault());
      li.addEventListener("click", (event) => {
        submit(item, event.metaKey || event.ctrlKey ? "current-tab" : "new-tab");
      });

      searchResults.appendChild(li);
    });

    updateSelection();
  }

  function submit(item, target) {
    if (!item || !item.value) {
      return;
    }

    rememberRecent({ kind: item.kind, value: item.value });
    api.submitSearch({ kind: item.kind, value: item.value, target });
  }

  function openSearch(payload) {
    findEl.hidden = true;
    searchEl.hidden = false;
    restartAnimation(palette);
    restartAnimation(searchEl);

    searchHost.textContent = payload.host ? payload.host : "";
    searchHost.title = payload.host ? `Searching ${payload.host}` : "";

    if (typeof payload.query === "string") {
      searchInput.value = payload.query;
    }

    selectedIndex = 0;
    renderItems();
    searchInput.focus();
    searchInput.select();
  }

  searchInput.addEventListener("input", () => {
    selectedIndex = 0;
    renderItems();
  });

  searchInput.addEventListener("keydown", (event) => {
    if (event.key === "ArrowDown" || (event.ctrlKey && event.key === "n")) {
      event.preventDefault();
      if (items.length) {
        selectedIndex = (selectedIndex + 1) % items.length;
        updateSelection();
      }
    } else if (event.key === "ArrowUp" || (event.ctrlKey && event.key === "p")) {
      event.preventDefault();
      if (items.length) {
        selectedIndex = (selectedIndex - 1 + items.length) % items.length;
        updateSelection();
      }
    } else if (event.key === "Enter" && !event.isComposing) {
      event.preventDefault();
      submit(items[selectedIndex], event.metaKey || event.ctrlKey ? "current-tab" : "new-tab");
    } else if (event.key === "Escape") {
      event.preventDefault();

      if (searchInput.value) {
        searchInput.value = "";
        selectedIndex = 0;
        renderItems();
      } else {
        api.close();
      }
    } else if (event.key === "Tab") {
      // Keep focus inside the dialog.
      event.preventDefault();
    }
  });

  clearRecentBtn.addEventListener("mousedown", (event) => event.preventDefault());
  clearRecentBtn.addEventListener("click", () => {
    writeRecent([]);
    renderItems();
    searchInput.focus();
  });

  searchEl.addEventListener("mousedown", (event) => {
    if (event.target === searchEl) {
      event.preventDefault();
      api.close();
    }
  });

  /* ── Lifecycle ───────────────────────────────────────── */

  function applyTheme(theme) {
    document.documentElement.dataset.theme = theme === "light" ? "light" : "dark";
  }

  api.onTheme(applyTheme);

  api.onOpen((payload = {}) => {
    if (payload.theme) {
      applyTheme(payload.theme);
    }

    mode = payload.mode;
    document.body.dataset.mode = mode || "";

    if (mode === "find") {
      openFind();
    } else if (mode === "search") {
      openSearch(payload);
    }
  });

  api.onClose(() => {
    clearTimeout(findTimer);
    findTimer = null;
    mode = null;
    document.body.dataset.mode = "";
    findEl.hidden = true;
    searchEl.hidden = true;
    searchInput.value = "";
  });
})();
