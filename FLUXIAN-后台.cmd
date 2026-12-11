@echo off
chcp 65001 >nul
title FLUXIAN 后台
cd /d "%~dp0"
where gh >nul 2>nul
if errorlevel 1 (
  echo 未找到 GitHub CLI。请先安装并登录：gh auth login
  pause
  exit /b 1
)
gh auth status >nul 2>nul
if errorlevel 1 (
  echo 尚未登录 GitHub CLI。请在终端运行：gh auth login
  pause
  exit /b 1
)
set FLUXIAN_OPEN=1
node scripts/admin-server.mjs
if errorlevel 1 pause
