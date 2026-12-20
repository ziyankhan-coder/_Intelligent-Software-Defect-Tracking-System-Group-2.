#!/usr/bin/env bash
set -o errexit

# 1. Frontend build karo
cd frontend
npm install
npm run build
cd ..

# 2. Backend dependencies aur static files setup karo
pip install -r backend/requirements.txt
python backend/manage.py collectstatic --no-input
python backend/manage.py migrate
