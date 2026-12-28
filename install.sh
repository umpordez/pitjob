#!/bin/bash

set -e
cd "$(dirname "$0")"

(cd ui/web && npm install)
npm install

echo "Ready: ./dev.sh"
