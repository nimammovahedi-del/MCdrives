#!/bin/sh
cd "$(dirname "$0")" && { cat src/head.html src/game.js; echo; echo '// =============================================================== the 3D world'; cat src/world.js src/overlay.js; echo '</script>'; echo '</body>'; echo '</html>'; } > index.html && node -e "
const s=require('fs').readFileSync('index.html','utf8'); const m=s.match(/<script>\n([\s\S]*)<\/script>/); try{ new Function(m[1]); console.log('syntax ok', s.length);}catch(e){console.log('SYNTAX', e.message)}"
