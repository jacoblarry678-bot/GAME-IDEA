#!/bin/bash
cd /tmp/work
for r in 1-155 156-310 311-465 466-620; do
  /tmp/bvenv/bin/python -I /tmp/scripts/render.py -- /tmp/frames 100 $r 8 > /tmp/work/log_$r.txt 2>&1 &
done
wait
echo ALLDONE
