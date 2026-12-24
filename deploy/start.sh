#!/bin/sh
# Bouwt dræd opnieuw en (her)start de container. Vanuit eender welke map te draaien.
# DRAED_DATAMAP: map op de host voor de projecten. DRAED_GEBRUIKERS: wie erin mag (Remote-User, met komma's).
set -e
cd "$(dirname "$0")/.."
DATAMAP="${DRAED_DATAMAP:-/mnt/cache/system/docker/appdata/draed/data}"
docker build -f deploy/Dockerfile -t draed:lokaal .
docker rm -f draed >/dev/null 2>&1 || true
docker run -d --name draed \
  --network voordeur \
  -p 127.0.0.1:8109:8000 \
  --restart unless-stopped \
  --read-only --tmpfs /tmp \
  --cap-drop ALL --security-opt no-new-privileges \
  --memory 192m \
  -e TZ=Europe/Brussels -e DRAED_GEBRUIKERS="${DRAED_GEBRUIKERS:-klaas}" \
  -v "$DATAMAP:/data" \
  draed:lokaal
