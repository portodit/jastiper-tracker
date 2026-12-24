#!/bin/bash
cd /home/ivalora/Jastiper-Tracker
export PORT=8082
export API_PORT=8082
export NODE_ENV=production
node artifacts/api-server/dist/index.mjs
