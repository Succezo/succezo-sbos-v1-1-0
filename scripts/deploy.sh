#!/usr/bin/env bash
set -euo pipefail
npm ci
npm run typecheck
npm run build
export NODE_ENV=production
exec npm start
