const assert = require("assert");

const { buildIssueUrl, buildRovoSearchUrl, MAX_QUERY_LENGTH, parseIssueKey } = require("../main/search-url");

function runSearchUrlTests() {
  const base = "https://example.atlassian.net";

  assert.strictEqual(
    buildRovoSearchUrl(base, "login bug"),
    "https://example.atlassian.net/jira/rovo-search?text=login%20bug"
  );
  // Uses the workspace origin, dropping any path, query or hash on the saved URL.
  assert.strictEqual(
    buildRovoSearchUrl("https://example.atlassian.net/jira/your-work?x=1#y", "a"),
    "https://example.atlassian.net/jira/rovo-search?text=a"
  );
  // Special characters are encoded and cannot inject extra parameters.
  assert.strictEqual(
    buildRovoSearchUrl(base, "a&b=c #d/é"),
    "https://example.atlassian.net/jira/rovo-search?text=a%26b%3Dc%20%23d%2F%C3%A9"
  );
  // Whitespace is collapsed and trimmed.
  assert.strictEqual(
    buildRovoSearchUrl(base, "  sprint \n  review  "),
    "https://example.atlassian.net/jira/rovo-search?text=sprint%20review"
  );
  // Long queries are capped.
  const longUrl = buildRovoSearchUrl(base, "x".repeat(MAX_QUERY_LENGTH + 50));
  assert.strictEqual(new URL(longUrl).searchParams.get("text").length, MAX_QUERY_LENGTH);

  assert.strictEqual(buildRovoSearchUrl(base, ""), null);
  assert.strictEqual(buildRovoSearchUrl(base, "   "), null);
  assert.strictEqual(buildRovoSearchUrl(base, 42), null);
  assert.strictEqual(buildRovoSearchUrl("http://example.atlassian.net", "a"), null);
  assert.strictEqual(buildRovoSearchUrl("not a url", "a"), null);
  assert.strictEqual(buildRovoSearchUrl("", "a"), null);

  assert.strictEqual(parseIssueKey("abc-123"), "ABC-123");
  assert.strictEqual(parseIssueKey(" PROJ2-7 "), "PROJ2-7");
  assert.strictEqual(parseIssueKey("ABC-"), null);
  assert.strictEqual(parseIssueKey("1ABC-2"), null);
  assert.strictEqual(parseIssueKey("ABC-12 more"), null);

  assert.strictEqual(buildIssueUrl(base, "abc-123"), "https://example.atlassian.net/browse/ABC-123");
  assert.strictEqual(buildIssueUrl(base, "not an issue"), null);
  assert.strictEqual(buildIssueUrl("http://insecure.example", "ABC-1"), null);
}

module.exports = {
  runSearchUrlTests
};
