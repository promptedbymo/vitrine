@echo off
cd /d "%~dp0"
start "" http://localhost:4720
py -3 serve.py 4720
