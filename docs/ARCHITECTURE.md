# Relay architecture

Electron main validates the sending window, frame and URL, owns the native picker and restarts the utility on demand after a crash. The isolated preload exposes named, schema-checked operations. The utility serializes work, observes changes through Chokidar and owns SQLite in the OS profile. Every transition and its sequenced event are committed together. A snapshot includes current event history. The renderer uses Zustand for view navigation, Radix for destructive confirmations and a virtual list for long history and note lists.

## Memory

Each granted directory has a canonical path and device/inode identity. The Linux reader walks open directory descriptors, skips symlinks, hard links, hidden files, common outputs, ignored paths, binary notes and recognizable secrets. Secret detection is heuristic. Only grant folders appropriate for local storage. Limits are 1 MiB per file, 64 MiB and 10,000 notes per folder. Content is stored locally in plaintext. There is no telemetry.

Each source carries project scope, relative location, revision, time, summary and pin/lock controls. The tree derives directories from source paths. Source bodies are untrusted. The FTS index stores heading and line chunks. A scan checks hashes, rewrites changed rows and invalidates the local packet cache. Reconciliation currently reads the eligible folder on each search and before effects. Large trees will cost more I/O. Ranking prioritizes pins, FTS weights and freshness. Archive directories, stale filenames and stale status markers are filtered heuristically. The token estimate uses four UTF-8 bytes per token. Only excerpt bodies count toward this local retrieval limit.

Forget removes the selected path's index, dependent mission content and cache entries. A scoped path hash prevents automatic reimport until restored. A copy at another path can still be indexed. Local deletion cannot remove originals, independent exports, external provider records, OS backups or guarantee forensic erasure. User-edited summaries are local annotations. Lock protects annotations from refresh and editing. Preference memory and full typed knowledge relationships remain pending.

## Authority and recovery

Local writes are single-use, expire after 15 minutes and bind a project, mission, sequence and content hash. Only an automatically named new digest can be created. The broker checks source hashes, records intent and uses exclusive creation with mode 0600. It syncs and reopens the file and rechecks source revisions before recording verification. Line fragments in links depend on viewer support. A crash after intent is uncertain. Reconcile checks the existing file without writing. Stop cannot undo a completed disk operation. There is no protection against a hostile local account with access to the profile.

The interface follows the brief's graphite console, mint signal paths and Inter typography. JetBrains Mono separates evidence from prose. Amber identifies permission decisions. The central composer has the strongest visual weight on first launch. On narrow windows the navigation moves above the content. No continuous motion or remote assets are used.
