#!/bin/zsh
# PROTOTYPE (#199): record one video's walkthrough and make its MP4.
# Usage: ./one.sh <id>   (map, run, detours, gates, places)
id=$1; cd ${0:a:h}; mkdir -p out
node record.mjs $id out/$id > out/$id.log 2>&1 && python3 post.py out/$id out/$id.mp4 >> out/$id.log 2>&1 && echo "$id ok: $(tail -1 out/$id.log)" || { echo "$id FAILED"; tail -20 out/$id.log; }
