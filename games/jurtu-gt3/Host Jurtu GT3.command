#!/bin/zsh
cd "${0:A:h}"
if command -v node >/dev/null; then
 exec node drive/server.cjs --lan --open
else
 exec /Applications/ChatGPT.app/Contents/Resources/node drive/server.cjs --lan --open
fi
