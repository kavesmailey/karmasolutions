#!/bin/bash
set -e
rsync -a --delete --exclude node_modules --exclude .next --exclude '.env*' frontend/ kave@85.198.54.111:~/app/
ssh -o ServerAliveInterval=20 -o ServerAliveCountMax=15 kave@85.198.54.111 'cd ~/app && npm ci --silent 2>&1 | tail -2; npm run build > /tmp/build.log 2>&1 || { tail -25 /tmp/build.log; exit 1; }; sudo systemctl restart karma-app && echo "build ok, restarted"'
