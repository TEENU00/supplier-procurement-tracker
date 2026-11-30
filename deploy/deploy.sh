#!/usr/bin/env bash
# Redeploy the latest committed code onto this EC2 instance.
# Run from the project root on the server: ./deploy/deploy.sh
set -euo pipefail

cd "$(dirname "$0")/.."

git pull --ff-only
npm ci --omit=dev
sudo systemctl restart procurement-tracker
sudo systemctl status procurement-tracker --no-pager -l | head -n 10
