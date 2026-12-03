# Build ReSpec as an Android app

This repository now includes a Capacitor Android wrapper configuration. The Android native project is generated on the build computer by Capacitor; it is not a precompiled APK.

## Requirements

- Node.js 20 or newer
- Android Studio (current stable)
- Android SDK Platform 35 or newer, Android SDK Build-Tools, and platform-tools
- A public HTTPS URL for the ReSpec FastAPI backend

## 1. Configure the API

Create `.env.production` in this folder with your deployed API URL:

```env
VITE_API_URL=https://YOUR-API-DOMAIN
```

Do not use `localhost` for a phone-installed production app. On the phone, `localhost` means the phone itself, not your server. Deploy the FastAPI backend and configure its CORS allowlist for the app's web origin if applicable.

## 2. Generate the Android project

From this folder run:

```bash
npm install
npm run build
npx cap add android
npx cap sync android
npx cap open android
```

If `android/` already exists, skip `npx cap add android` and run `npx cap sync android`.

## 3. Build a test APK

In Android Studio, wait for Gradle sync, then choose **Build > Build Bundle(s) / APK(s) > Build APK(s)**. The debug APK is normally written to:

`android/app/build/outputs/apk/debug/app-debug.apk`

Install that debug APK on a test device. It is for testing, not public distribution.

## 4. Create a signed release

In Android Studio choose **Build > Generate Signed Bundle / APK**, select **APK** for direct installation or **Android App Bundle** for Google Play, and create/use a release keystore. Keep the keystore and passwords private and backed up. Never commit them to source control. Test the signed release before distribution.

## Important production checklist

- Replace the API placeholder with the real HTTPS backend URL.
- Configure production CORS, authentication, database backups, rate limits, and secure secrets on the server.
- Connect and test a payment provider before enabling real payments; the current checkout flow does not charge money.
- Test sign-in, listing creation, images, orders, disputes, and offline/network recovery on physical devices.
- Review privacy policy, terms, data deletion, and applicable store requirements before publishing.
