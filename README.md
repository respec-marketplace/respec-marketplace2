# ReSpec installable app (PWA)

This frontend is configured as an installable Progressive Web App. After it is deployed to an HTTPS website and connected to the API, Android users can install it from Chrome and it appears in the app drawer with the ReSpec icon, opening in a standalone app window.

## Run locally
1. Start the ReSpec FastAPI backend and PostgreSQL.
2. Install Node.js 20+.
3. Run `npm install`, then `npm run dev`.
4. Open the Vite URL. Localhost is treated as a secure development origin.

## Build
`npm run build`

Deploy the generated `dist/` folder to an HTTPS host. Configure the backend CORS allowlist for the deployed frontend origin and set `VITE_API_URL` to the public API URL before building.

## Install on Android
1. Open the deployed HTTPS ReSpec website in Chrome.
2. Tap the browser's **Install app** prompt or Chrome menu > **Install app** / **Add to Home screen**.
3. Confirm. ReSpec will appear as an app icon and launch in standalone mode.

## Important
A PWA is installed from its secure website; it is not an APK file. A directly downloadable Android APK requires an Android build/signing environment and a configured production API endpoint. The included app still requires the backend to be hosted and reachable for marketplace data and account features.

## Native Android build

See [ANDROID-BUILD.md](ANDROID-BUILD.md) for the Capacitor Android wrapper setup, Android Studio build steps, and signed-release instructions. A production HTTPS API URL is required; `localhost` will not work on an installed phone.
