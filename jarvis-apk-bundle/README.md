# JARVIS APK bundle

This folder contains the orb-first **JARVIS** app and its Capacitor Android wrapper. The intro reads “MADE IN INDIA / BY / ADITYA SHRIVASTAVA.” The app name shown on the phone is JARVIS.

The app uses Groq Llama chat and Whisper multilingual transcription through a serverless proxy. Users do not enter or ship any API key. The app defaults to `https://adi.adibrazilshrivastava.workers.dev`; set `VITE_JARVIS_PROXY_URL` when building to use a different deployment, and configure the Groq key as a hosting-provider secret; see [`proxy/README.md`](proxy/README.md). Until the proxy is deployed and configured, AI chat cannot connect. Proxy headers and CORS are not authentication; read the proxy security notes before sharing a public build.

Voice input supports English and Hindi/Hinglish with native speech-recognition fallback. Android uses native microphone capture and TTS. Wake-word listening is off by default, foreground-only, and automatically sleeps when idle or on low battery. Device actions include opening supported apps, calls and WhatsApp via Android intents, alarms, flashlight, ringer mode, Android settings, wake-screen/keyguard prompt, and optional explicitly enabled Accessibility-service Home/Back. JARVIS never bypasses device authentication. The app builds a **debug APK**; it is not a Play Store-signed release.

## Build on GitHub

Push to `main` or run **Actions → Build JARVIS APK → Run workflow**. The workflow uploads the debug APK as the `JARVIS` artifact and copies it to `JARVIS.apk`.

## Build locally

Install Node.js 24, Java 21, and the Android SDK, then run:

```sh
npm ci
npm run build
npx cap sync android
cd android
./gradlew assembleDebug
```

The APK is written to `android/app/build/outputs/apk/debug/app-debug.apk`.

## Configure the assistant

On Android, the orb records audio and sends it to the private proxy for Whisper transcription. The first voice interaction asks for microphone permission; a device text-to-speech engine is used for replies. Type requests use the same Groq proxy. Device controls that need Accessibility require the user to enable the optional JARVIS service in Android settings; other controls use normal Android permission prompts and system confirmation.
