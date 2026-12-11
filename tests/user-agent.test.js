const assert = require("assert");

const { sanitizeUserAgent } = require("../main/user-agent");

const CHROME_UA =
  "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/146.0.7680.166 Safari/537.36";

function runUserAgentTests() {
  // Unpackaged Electron: only the Electron token is present.
  assert.strictEqual(
    sanitizeUserAgent(
      "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/146.0.7680.166 Electron/41.1.1 Safari/537.36"
    ),
    CHROME_UA
  );

  // Packaged app: the app name/version token is removed too.
  assert.strictEqual(
    sanitizeUserAgent(
      "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) jira-desktop/2.1.0 Chrome/146.0.7680.166 Electron/41.1.1 Safari/537.36",
      { appName: "jira-desktop", appVersion: "2.1.0" }
    ),
    CHROME_UA
  );

  // App names with spaces or regex characters are matched literally.
  assert.strictEqual(
    sanitizeUserAgent(
      "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Jira Desktop/2.1.0 Chrome/146.0.7680.166 Electron/41.1.1 Safari/537.36",
      { appName: "Jira Desktop", appVersion: "2.1.0" }
    ),
    "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/146.0.7680.166 Safari/537.36"
  );
  // Electron's real token for "Jira Desktop" has the space removed.
  assert.strictEqual(
    sanitizeUserAgent(
      "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) JiraDesktop/2.1.0 Chrome/146.0.7680.166 Electron/41.1.1 Safari/537.36",
      { appName: "Jira Desktop", appVersion: "2.1.0" }
    ),
    CHROME_UA
  );
  assert.strictEqual(sanitizeUserAgent(`${CHROME_UA} a.b/1.0`, { appName: "a+b", appVersion: "1.0" }), `${CHROME_UA} a.b/1.0`);

  // Already-clean user agents and non-strings pass through.
  assert.strictEqual(sanitizeUserAgent(CHROME_UA, { appName: "jira-desktop", appVersion: "2.1.0" }), CHROME_UA);
  assert.strictEqual(sanitizeUserAgent(""), "");
  assert.strictEqual(sanitizeUserAgent(undefined), undefined);
}

module.exports = {
  runUserAgentTests
};
