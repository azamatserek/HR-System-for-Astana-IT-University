# AITU HR Portal

HR recruitment portal for Astana IT University.
Uses sql.js (pure JavaScript SQLite) — NO Visual Studio or C++ build tools needed on Windows.

## Quick Start

```
npm install
npm start
```
Open http://localhost:3000

## Default Accounts

HR:    hr@astanait.edu.kz    / Admin@2024
Admin: admin@astanait.edu.kz / SuperAdmin@2024

Change these passwords immediately in production!

## Deploy to Render (Free)

1. Push to GitHub
2. render.com -> New Web Service -> connect repo
3. Build: npm install | Start: npm start
4. Add Disk: mount path /data, size 1 GB
5. Set env vars:
   - SESSION_SECRET = any long random string
   - DB_PATH = /data/hr_portal.db

## Deploy to Railway

1. Push to GitHub -> railway.app -> New Project -> from repo
2. Add Volume at /data
3. Set env: SESSION_SECRET, DB_PATH=/data/hr_portal.db

## Why no native modules?

This project uses sql.js instead of better-sqlite3.
sql.js is compiled to WebAssembly and runs as pure JavaScript.
No node-gyp, no Visual Studio, no C++ compilation needed.
Works on Windows, Mac, Linux and all cloud platforms.
