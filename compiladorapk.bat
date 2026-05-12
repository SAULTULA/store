@echo off
cd ksm-builder
if not exist node_modules (
    call npm install --no-audit --no-fund
)

if exist node_modules\.bin\electron.cmd (
    start "" node_modules\.bin\electron .
) else (
    call npx electron .
)
exit

