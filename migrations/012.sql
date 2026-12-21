-- Local annotations expire with the exact graph view. Source files remain immutable.
CREATE TABLE agent_notes(
 document TEXT NOT NULL REFERENCES graph_documents(id) ON DELETE CASCADE,
 node TEXT NOT NULL, turn TEXT NOT NULL, note TEXT NOT NULL,
 PRIMARY KEY(document,node)
) WITHOUT ROWID;
CREATE TRIGGER expire_agent_notes AFTER UPDATE OF revision ON graph_documents
 BEGIN DELETE FROM agent_notes WHERE document=OLD.id; END;
