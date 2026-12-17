CREATE TABLE teams(id TEXT PRIMARY KEY, stamp INTEGER, payload TEXT);
CREATE TABLE checkpoints(id TEXT PRIMARY KEY, team TEXT REFERENCES teams, stamp INTEGER, payload TEXT);
