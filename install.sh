#!/bin/bash

set -e
cd "$(dirname "$0")"

(cd ui/web && npm install)
(cd server && npm install)

echo "Ready: ./dev.sh"
