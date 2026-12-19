CREATE TABLE tool_scopes(
  run TEXT PRIMARY KEY REFERENCES tool_runs(id) ON DELETE CASCADE,
  project TEXT NOT NULL
);
CREATE INDEX tool_scopes_project ON tool_scopes(project);
