@echo off
rem 只装 workbuddy 这一家（选装；额外参数会转给 setup，如 --check）
call "%~dp0install.cmd" --client workbuddy %*
