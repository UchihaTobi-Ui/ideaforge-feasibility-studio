@echo off
cd /d "%~dp0"
echo Starting IdeaForge Venture Feasibility Studio on http://localhost:3847 ...
start "" "http://localhost:3847"
node server.mjs
pause
