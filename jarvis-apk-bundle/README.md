# JARVIS APK bundle

This folder contains the orb-first **JARVIS** app and its Capacitor Android wrapper. The intro reads “MADE IN INDIA / BY / ADITYA SHRIVASTAVA.” The app name shown on the phone is JARVIS.

The app uses Groq Llama chat and Whisper multilingual transcription through a serverless proxy. Users do not enter or ship any API key. The app defaults to `https://adi.adibrazilshrivastava.workers.dev`; set `VITE_JARVIS_PROXY_URL` when building to use a different deployment, and configure the Groq key as a hosting-provider secret; see [`proxy/README.md`](proxy/README.md). Until the proxy is deployed and configured, AI chat cannot connect. Proxy headers and CORS are not authentication; read the proxy security notes before sharing a public build.

Voice input supports English and Hindi/Hinglish with native speech-recognition fallback. Android uses native microphone capture and TTS. The optional screen-off “Hello JARVIS” wake-word service is off by default, foreground-notified, and stops below 20% battery. Call Guard is opt-in; its SMS and WhatsApp actions open editable drafts and never send messages in the background. Device actions include opening supported apps, YouTube Studio, Free Fire Gaming Mode (no game-touch automation), calls and WhatsApp via Android intents, alarms, flashlight, ringer mode, Android settings, wake-screen/keyguard prompt, and optional explicitly enabled Accessibility-service Home/Back. JARVIS never bypasses device authentication.

## Build on GitHub

Push to `main` or run **Actions → Build Android APK → Run workflow**. The workflow builds a signed release APK, uploads it as the `JARVIS` artifact, and copies it to `JARVIS.apk`.

For a stable release signing identity, configure repository Actions secrets `KEYSTORE_BASE64` (base64-encoded JKS/PKCS12 keystore), `KEYSTORE_PASSWORD`, `KEY_ALIAS`, and `KEY_PASSWORD`. If those are missing, CI creates a one-run fallback keystore so the release build remains signed; that fallback key is not persistent and cannot sign future updates. Do not publish or commit a private keystore.

## Build locally

Install Node.js 24, Java 21, and the Android SDK, then run:

```sh
npm ci
npm run build
npx cap sync android
cd android
export KEYSTORE_FILE=/path/to/jarvis-release.jks
export KEYSTORE_PASSWORD=...
export KEY_ALIAS=...
export KEY_PASSWORD=...
./gradlew assembleRelease
```

The APK is written to `android/app/build/outputs/apk/release/app-release.apk`.

## Configure the assistant

On Android, the orb records audio and sends it to the private proxy for Whisper transcription. The first voice interaction asks for microphone permission; a device text-to-speech engine is used for replies. Type requests use the same Groq proxy. Device controls that need Accessibility require the user to enable the optional JARVIS service in Android settings; other controls use normal Android permission prompts and system confirmation.
