# npm inserts ancestor node_modules/.bin directories before the caller's PATH.
# Prefer Relay's tools and the runtime that launched npm over any unrelated Node.
export PATH="$PWD/node_modules/.bin:${npm_node_execpath%/*}:$PATH"
