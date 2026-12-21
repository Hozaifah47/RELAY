CREATE TABLE core_turns (
 id TEXT PRIMARY KEY,
 project TEXT NOT NULL,
 question TEXT NOT NULL,
 intent TEXT NOT NULL,
 direction TEXT NOT NULL DEFAULT '',
 document TEXT,
 revision TEXT,
 answer TEXT,
 model TEXT,
 tokens INTEGER,
 stamp INTEGER NOT NULL
);
CREATE INDEX core_timeline ON core_turns(project,stamp DESC);
