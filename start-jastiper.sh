#!/bin/bash
cd /home/ivalora/Jastiper-Tracker
export NODE_ENV=production
export PORT=8082
export API_PORT=8082
node artifacts/api-server/dist/index.mjs

