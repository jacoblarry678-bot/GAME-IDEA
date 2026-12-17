#!/bin/bash
# render missing frames in small batches (fresh process per batch keeps memory bounded)
P=${1:-3}
cd /tmp/work
missing=()
for f in $(seq 1 620); do [ -f /tmp/frames/$(printf %04d $f).png ] || missing+=($f); done
echo "missing ${#missing[@]}"
batches=()
for ((i=0;i<${#missing[@]};i+=15)); do batches+=("$(IFS=,; echo "${missing[*]:i:15}")"); done
printf '%s\n' "${batches[@]}" | xargs -P $P -I{} sh -c '/tmp/bvenv/bin/python -I /tmp/scripts/render.py -- /tmp/frames 100 "{}," 8 >> /tmp/work/log_batches.txt 2>&1'
echo ALLDONE
