const { contextBridge, ipcRenderer } = require("electron");

function subscribe(channel, callback) {
  const listener = (_event, payload) => callback(payload);
  ipcRenderer.on(channel, listener);

  return () => {
    ipcRenderer.removeListener(channel, listener);
  };
}

contextBridge.exposeInMainWorld("jiraOverlay", {
  platform: process.platform,
  close: () => ipcRenderer.send("overlay:close"),
  findQuery: (text) => ipcRenderer.send("overlay:find-query", typeof text === "string" ? text : ""),
  findStep: (forward) => ipcRenderer.send("overlay:find-step", forward !== false),
  submitSearch: (request) => ipcRenderer.send("overlay:search-submit", request),
  onOpen: (callback) => subscribe("overlay:open", callback),
  onClose: (callback) => subscribe("overlay:close", callback),
  onFindResult: (callback) => subscribe("overlay:find-result", callback),
  onTheme: (callback) => subscribe("overlay:theme", callback)
});
