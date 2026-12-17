CREATE TABLE sessions(id TEXT PRIMARY KEY, stamp INTEGER, payload TEXT);
CREATE TABLE session_events(id TEXT PRIMARY KEY, session TEXT REFERENCES sessions, seq INTEGER, state TEXT, stamp INTEGER, UNIQUE(session,seq));
CREATE TABLE session_actions(session TEXT REFERENCES sessions, name TEXT, hash TEXT, outcome TEXT, PRIMARY KEY(session,name));
