CREATE TABLE model_receipts(
 turn TEXT PRIMARY KEY,
 project TEXT NOT NULL,
 stamp INTEGER NOT NULL,
 payload TEXT NOT NULL CHECK(json_valid(payload))
);
CREATE INDEX model_history ON model_receipts(project,stamp DESC);
