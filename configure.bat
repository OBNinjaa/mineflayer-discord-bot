@echo off
setlocal enabledelayedexpansion

echo Enter your Minecraft bot username
set /p username=Username: 
cls

echo Enter your Minecraft server host
set /p host=Host: 
cls

echo Enter your Minecraft server port
set /p port=Port: 
cls

echo Enter your Minecraft server version
set /p version=Version: 
cls

echo Enter auth method (microsoft/offline)
set /p auth=Auth: 
cls

echo Choose AFK mode (chat/rotate/none)
set /p afk_mode=AFK Mode: 
cls

echo Enter AFK interval in seconds (minimum 5)
set /p afk_interval=AFK Interval Seconds: 
cls

echo Enter the AFK chat message (used when mode=chat)
set /p afk_message=AFK Message: 
cls

echo Should the bot expose coordinates in Discord (true/false)
set /p expose_coordinates=Expose Coordinates: 
cls

(
echo {
echo   "minecraft": {
echo     "username": "!username!",
echo     "host": "!host!",
echo     "port": !port!,
echo     "version": "!version!",
echo     "auth": "!auth!"
echo   },
echo   "afk": {
echo     "mode": "!afk_mode!",
echo     "intervalSeconds": !afk_interval!,
echo     "message": "!afk_message!"
echo   },
echo   "exposeCoordinates": !expose_coordinates!
echo }
) > settings.json

cls
echo Your settings have been saved to settings.json
echo Press ENTER to begin installing modules
pause
call npm install
echo Press enter to register Discord commands
pause
call npm run register
cls
echo Installation complete.
echo You can now start the bot by running:
echo npm start
echo.
pause >nul
cmd /k
