// Google (and some other identity providers) refuse to sign users in from
// user agents that identify as an embedded browser, showing "This browser or
// app may not be secure". Electron's default user agent advertises itself with
// an `Electron/<version>` token and, when packaged, an `<appName>/<version>`
// token. Removing both leaves the plain Chrome user agent of the bundled
// Chromium, which is what the page is actually running on.

function escapeRegExp(value) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function sanitizeUserAgent(userAgent, { appName = "", appVersion = "" } = {}) {
  if (typeof userAgent !== "string" || !userAgent) {
    return userAgent;
  }

  let result = userAgent.replace(/\s+Electron\/\S+/g, "");

  if (appName && appVersion) {
    // Electron drops whitespace from the name when it builds the token
    // ("Jira Desktop" becomes "JiraDesktop/2.1.0"), so match both spellings.
    const names = Array.from(new Set([appName, appName.replace(/\s+/g, "")]));

    for (const name of names) {
      const appToken = new RegExp(`\\s+${escapeRegExp(name)}\\/${escapeRegExp(appVersion)}(?=\\s|$)`, "g");

      result = result.replace(appToken, "");
    }
  }

  return result.replace(/\s{2,}/g, " ").trim();
}

module.exports = {
  sanitizeUserAgent
};
