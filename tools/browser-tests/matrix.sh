#!/bin/bash
# $1 image  $2 browser  $3 label
cd "$(dirname "$0")"
docker rm -f grid >/dev/null 2>&1
docker run -d --name grid --network host --shm-size 2g "$1" >/dev/null
for i in $(seq 1 60); do curl -s localhost:4444/status | grep -q '"ready": *true' && break; sleep 1; done
for s in "1440 900 desktop" "1366 768 laptop" "390 844 mobile"; do
  set -- $s
  python3 blocker_test.py http://localhost:8082/install/ "$BROWSER" $1 $2 "$LABEL-$3" 2>&1 | python3 -c "
import sys,json
for l in sys.stdin:
  try: d=json.loads(l)
  except Exception: print('ERR', l.strip()[:200]); continue
  n,b=d['noBlocker'],d['withEasyList']
  print(f\"{d['tag']:<22} {d['ua']:<28} vp {n.get('vw')}x{n.get('vh')}  btn y={n.get('top')}-{n.get('bottom')}  visible:{n['visibleNoScroll']} bar:{n['barVisible']} | +EasyList visible:{b['visibleNoScroll']} bar:{b['barVisible']} blocked:{d['blockedClassesOnPage']}\")"
done
