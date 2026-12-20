CREATE TABLE routines(
 id TEXT PRIMARY KEY, project TEXT NOT NULL, template TEXT NOT NULL CHECK(json_valid(template)),
 next INTEGER, remaining INTEGER NOT NULL CHECK(remaining BETWEEN 0 AND 365),
 state TEXT NOT NULL CHECK(state IN ('active','paused','finished','cancelled'))
) STRICT;
CREATE INDEX routine_queue ON routines(project,state,next);
CREATE TABLE occurrences(
 id TEXT PRIMARY KEY, routine TEXT NOT NULL REFERENCES routines ON DELETE CASCADE,
 due INTEGER NOT NULL, stamp INTEGER NOT NULL,
 result TEXT NOT NULL CHECK(result IN ('delivered','review','preparing','prepared','denied','skipped','blocked','cancelled','uncertain','closed')),
 evidence TEXT NOT NULL, team TEXT,
 alert TEXT NOT NULL CHECK(alert IN ('off','intent','shown','failed','uncertain','checked')),
 unread INTEGER NOT NULL DEFAULT 1, UNIQUE(routine,due)
) STRICT;
CREATE INDEX occurrence_inbox ON occurrences(unread,stamp);
CREATE TABLE routine_events(
 occurrence TEXT NOT NULL REFERENCES occurrences ON DELETE CASCADE,
 seq INTEGER PRIMARY KEY, stamp INTEGER NOT NULL, result TEXT NOT NULL, alert TEXT NOT NULL
) STRICT;
CREATE TRIGGER routine_started AFTER INSERT ON occurrences BEGIN
 INSERT INTO routine_events(occurrence,stamp,result,alert) VALUES(new.id,new.stamp,new.result,new.alert);
END;
CREATE TRIGGER routine_changed AFTER UPDATE OF result,alert ON occurrences BEGIN
 INSERT INTO routine_events(occurrence,stamp,result,alert) VALUES(new.id,new.stamp,new.result,new.alert);
END;
