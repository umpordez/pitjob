#!/bin/bash

set -e
cd "$(dirname "$0")"

(cd ui/web && npm install)
(cd server && npm install)
npm run build

echo "Ready: ./dev.sh"
