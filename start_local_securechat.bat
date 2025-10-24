@echo off
rem -----------------------------------------------------------------------
rem  SecureChat Local Startup Script
rem
rem  This script sets up environment files, starts the local Supabase stack,
rem  serves the relay and blob storage edge functions, installs dependencies,
rem  and launches the Vite development server. It assumes the Supabase CLI
rem  is installed and available in your PATH. Run this script from the
rem  root of the `lovable-project` folder. You can optionally pass your
rem  LAN IP as the first argument to make the server accessible to other
rem  devices on your network (e.g. "192.168.1.100").
rem
rem  Example usage:
rem    start_local_securechat.bat            (uses localhost)
rem    start_local_securechat.bat 192.168.1.100
rem
rem  Note: You may need to update the ANON_KEY below to match the
rem  "Publishable key" printed by `supabase start` for your local stack.
rem -----------------------------------------------------------------------

rem Determine the IP address to use for client origin. Default to localhost.
set LOCAL_IP=%1
if "%LOCAL_IP%"=="" set LOCAL_IP=localhost

rem Define the local Supabase URL and the publishable anonymous key.
set SUPABASE_URL=http://127.0.0.1:54321
rem TODO: Replace this with the publishable key printed by `supabase start` if
rem it changes. It should begin with sb_publishable_.
set ANON_KEY=sb_publishable_ACJWlzQHlZjBrEguHvfOxg_3BJgxAaH

rem Generate the Vite environment file used by the React app. Overwrites
rem existing file on each run to ensure values remain in sync.
echo Generating .env.local with local Supabase configuration...
(
  echo VITE_SUPABASE_URL=%SUPABASE_URL%
  echo VITE_SUPABASE_ANON_KEY=%ANON_KEY%
  echo VITE_RELAY_BASE_URL=%SUPABASE_URL%/functions/v1
  echo VITE_BLOB_BASE_URL=%SUPABASE_URL%/functions/v1
  echo VITE_HOST=0.0.0.0
  echo VITE_CLIENT_ORIGIN=http://%LOCAL_IP%:5173
) > .env.local

rem Generate .env files for the Supabase edge functions. These files
rem configure CORS to allow requests from the Vite dev server. They are
rem overwritten on each run to reflect the chosen LOCAL_IP.
echo Setting CORS_ALLOW_ORIGIN for relay-api and blob-storage functions...
(
  echo CORS_ALLOW_ORIGIN=http://%LOCAL_IP%:5173
) > supabase\functions\relay-api\.env
(
  echo CORS_ALLOW_ORIGIN=http://%LOCAL_IP%:5173
) > supabase\functions\blob-storage\.env

rem Start the local Supabase development stack in a new terminal window.
echo Starting Supabase local development environment...
start "Supabase" cmd /k supabase start

rem Wait a few seconds to give Supabase time to initialise its containers.
echo Waiting for Supabase to initialise...
timeout /t 10 > nul

rem Serve the relay-api and blob-storage functions in separate windows. The
rem --no-verify-jwt flag disables JWT verification, which is safe in local
rem development environments.
echo Launching relay-api and blob-storage edge functions...
start "Relay API" cmd /k supabase functions serve relay-api --no-verify-jwt
start "Blob Storage" cmd /k supabase functions serve blob-storage --no-verify-jwt

rem Ensure dependencies are installed before running the Vite dev server. We
rem only run npm install if the node_modules folder is missing to avoid
rem unnecessary reinstalls on subsequent runs.
if not exist node_modules (
  echo Installing project dependencies (this may take a few minutes)...
  npm install
)

rem Start the Vite development server so the React app is served on
rem localhost and the chosen LOCAL_IP. This runs in its own window.
echo Starting Vite development server on port 5173...
start "Vite Dev Server" cmd /k npm run dev -- --host 0.0.0.0 --port 5173

echo.
echo ----------------------------------------------------------------------
echo SecureChat local environment is starting. Depending on your system,
echo Supabase and the functions may take a moment to become ready. Once
echo everything is running, open the following URL in your browser:
echo.
echo    http://%LOCAL_IP%:5173
echo.
echo You can pair multiple devices on your local network using this URL.
echo ----------------------------------------------------------------------
pause