@echo off
chcp 65001 >nul
title 列车贪吃派对 · 本地复刻版
cd /d "%~dp0app"

set "NODE_EXE=node"
where node >nul 2>nul
if errorlevel 1 set "NODE_EXE=C:\Users\airinfp\.dsh\dsh-runtimes\dsh-primary-runtime\dependencies\node\bin\node.exe"
if not exist "%NODE_EXE%" if not "%NODE_EXE%"=="node" (
  echo 未找到 Node.js，请安装 Node 18+ 或修改本脚本里的 NODE_EXE 路径。
  pause
  exit /b 1
)

start "train-party-server" /min "%NODE_EXE%" server.mjs
timeout /t 2 /nobreak >nul
start "" "http://127.0.0.1:4173"
echo 服务已在最小化窗口启动：http://127.0.0.1:4173
echo 关闭弹出的浏览器页面不会停止服务；要停止可关闭最小化的 train-party-server 窗口。
timeout /t 3 /nobreak >nul
