const MAX_QUERY_LENGTH = 500;
const ISSUE_KEY_PATTERN = /^[A-Z][A-Z0-9_]+-\d+$/;

function getJiraOrigin(jiraUrl) {
  if (typeof jiraUrl !== "string" || !jiraUrl.trim()) {
    return null;
  }

  try {
    const parsed = new URL(jiraUrl);

    return parsed.protocol === "https:" ? parsed.origin : null;
  } catch {
    return null;
  }
}

function normalizeQuery(query) {
  if (typeof query !== "string") {
    return "";
  }

  return query.replace(/\s+/g, " ").trim().slice(0, MAX_QUERY_LENGTH);
}

function buildRovoSearchUrl(jiraUrl, query) {
  const origin = getJiraOrigin(jiraUrl);
  const text = normalizeQuery(query);

  if (!origin || !text) {
    return null;
  }

  return `${origin}/jira/rovo-search?text=${encodeURIComponent(text)}`;
}

function parseIssueKey(query) {
  const text = normalizeQuery(query).toUpperCase();

  return ISSUE_KEY_PATTERN.test(text) ? text : null;
}

function buildIssueUrl(jiraUrl, issueKey) {
  const origin = getJiraOrigin(jiraUrl);
  const key = parseIssueKey(issueKey);

  if (!origin || !key) {
    return null;
  }

  return `${origin}/browse/${encodeURIComponent(key)}`;
}

module.exports = {
  MAX_QUERY_LENGTH,
  buildIssueUrl,
  buildRovoSearchUrl,
  normalizeQuery,
  parseIssueKey
};
