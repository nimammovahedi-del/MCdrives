#!/bin/sh
# assembles the OC Lockdown website: launcher page at /, the game and its world data at /play/
set -e; cd "$(dirname "$0")"; G=/home/claude/game-mocks; rm -rf site; mkdir -p site/play site/assets
python3 - <<'P'
import json; s=open('src.html').read().replace('/*LEVELS*/[]', open('levels.json').read()).replace('77,000','82,000'); open('site/index.html','w').write(s)
P
cp -r assets/levels assets/hero assets/icons assets/img site/assets/; cp favicon.ico site/
sed 's|<a id="home" href="#"|<a id="home" href="../" title="Back to the front page"|' $G/cordon4/index.html > site/play/index.html
cp $G/cordon4/arenas.json $G/cordon4/scenarios.json $G/cordon4/*_map.png site/play/
for a in balboa woodbridge costamesa laguna spectrum turtlerock; do mkdir site/play/$a; cp $G/cordon3d/$a/*.png $G/cordon3d/$a/info.json site/play/$a/; done
find site -type f | wc -l; du -sh site
