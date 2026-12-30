import { SpeechRecognition } from "@capacitor-community/speech-recognition";
import { TextToSpeech } from "@capacitor-community/text-to-speech";
import { Capacitor, registerPlugin } from "@capacitor/core";
import { proxyRequest } from "./apiClient.js";

const proxyUrl = __JARVIS_PROXY_URL__;
const JarvisDevice = registerPlugin("JarvisDevice");
const MAX_AUDIO_BYTES = 20 * 1024 * 1024;
let activeRecorder;
let activeStream;
let meterContext;
let meterAnalyser;
let meterSamples;
let recordedChunks;
let activeBrowserRecognition;
let recognitionSession = 0;
let appPaused = false;

window.addEventListener("jarvis:background", () => { appPaused = true; });
window.addEventListener("jarvis:foreground", () => { appPaused = false; });

const nativeVoice = {
  isNative: Capacitor.isNativePlatform(),
  proxyUrlConfigured: Boolean(proxyUrl),

  chat(messages, language, mode, memory, signal) {
    return proxyRequest("/chat", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ messages, language, mode, memory }),
      signal
    });
  },

  checkProxy() {
    return proxyRequest("/health", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: "{}"
    });
  },

  async startRecording() {
    if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === "undefined") {
      throw new Error("Audio recording is unavailable on this device.");
    }
    if (appPaused || document.visibilityState === "hidden") {
      throw new Error("Voice recording requires JARVIS to be in the foreground.");
    }
    if (this.isNative && !await this.requestMicrophonePermission()) {
      throw new Error("Microphone permission was not granted.");
    }
    if (appPaused || document.visibilityState === "hidden") {
      throw new Error("Voice recording requires JARVIS to be in the foreground.");
    }
    const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
    if (appPaused || document.visibilityState === "hidden") {
      stream.getTracks().forEach(track => track.stop());
      throw new Error("Voice recording requires JARVIS to be in the foreground.");
    }
    activeStream = stream;
    try {
      const AudioContext = window.AudioContext || window.webkitAudioContext;
      if (AudioContext) {
        meterContext = new AudioContext();
        meterAnalyser = meterContext.createAnalyser();
        meterAnalyser.fftSize = 256;
        meterSamples = new Uint8Array(meterAnalyser.frequencyBinCount);
        meterContext.createMediaStreamSource(stream).connect(meterAnalyser);
      }
    } catch (error) {
      console.warn("Live orb audio metering is unavailable.", error);
    }
    const mimeType = ["audio/webm;codecs=opus", "audio/webm", "audio/mp4"]
      .find(type => MediaRecorder.isTypeSupported(type));
    activeRecorder = mimeType ? new MediaRecorder(activeStream, { mimeType }) : new MediaRecorder(activeStream);
    recordedChunks = [];
    activeRecorder.addEventListener("dataavailable", event => {
      if (event.data.size) recordedChunks.push(event.data);
    });
    activeRecorder.start(250);
  },

  async stopRecording(language) {
    if (!activeRecorder || activeRecorder.state === "inactive") {
      throw new Error("No voice recording is active.");
    }
    const recorder = activeRecorder;
    const chunks = recordedChunks;
    const stream = activeStream;
    activeRecorder = undefined;
    recordedChunks = undefined;
    activeStream = undefined;
    let audio;
    try {
      audio = await new Promise((resolve, reject) => {
        recorder.addEventListener("stop", () => resolve(new Blob(chunks, { type: recorder.mimeType || "audio/webm" })), { once: true });
        recorder.addEventListener("error", event => reject(event.error || new Error("Audio recording failed.")), { once: true });
        recorder.stop();
      });
    } finally {
      stream.getTracks().forEach(track => track.stop());
      await this.stopOrbMeter();
    }
    if (!audio.size) throw new Error("No audio was captured. Please try again.");
    if (audio.size > MAX_AUDIO_BYTES) throw new Error("That recording is larger than 20 MB. Please try a shorter voice message.");
    const extension = audio.type.includes("mp4") ? "m4a" : "webm";
    const form = new FormData();
    form.set("file", audio, `jarvis-recording.${extension}`);
    form.set("language", language || "auto");
    const result = await proxyRequest("/transcribe", { method: "POST", body: form });
    return result;
  },

  async cancelRecording() {
    const recorder = activeRecorder;
    const stream = activeStream;
    activeRecorder = undefined;
    activeStream = undefined;
    recordedChunks = undefined;
    if (recorder && recorder.state !== "inactive") recorder.stop();
    stream?.getTracks().forEach(track => track.stop());
    await this.stopOrbMeter();
  },

  readOrbAmplitude() {
    if (!meterAnalyser || !meterSamples) return 0;
    meterAnalyser.getByteFrequencyData(meterSamples);
    let total = 0;
    for (const sample of meterSamples) total += sample;
    return total / (meterSamples.length * 255);
  },

  async stopOrbMeter() {
    const context = meterContext;
    meterContext = undefined;
    meterAnalyser = undefined;
    meterSamples = undefined;
    if (context && context.state !== "closed") await context.close();
  },

  async listenWithDevice(language) {
    const session = ++recognitionSession;
    if (this.isNative) {
      if (!await this.requestMicrophonePermission()) throw new Error("Microphone permission was not granted.");
      if (session !== recognitionSession || appPaused || document.visibilityState === "hidden") return { text: "", language: "" };
      const availability = await SpeechRecognition.available();
      if (!availability.available) throw new Error("No Android speech-recognition service is available.");
      const locales = language === "hi" ? ["hi-IN", "en-IN", "en-US"] :
        language === "en" ? ["en-IN", "en-US", "hi-IN"] : ["en-IN", "hi-IN", "en-US"];
      for (const locale of locales) {
        if (session !== recognitionSession || appPaused || document.visibilityState === "hidden") return { text: "", language: "" };
        const result = await SpeechRecognition.start({
          language: locale,
          maxResults: 1,
          partialResults: false,
          popup: false
        });
        if (session !== recognitionSession || appPaused || document.visibilityState === "hidden") return { text: "", language: "" };
        const text = result.matches?.[0]?.trim() || "";
        if (text) return { text, language: locale };
      }
      return { text: "", language: "" };
    }
    return browserSpeechRecognition(language, () =>
      session === recognitionSession && !appPaused && document.visibilityState !== "hidden"
    );
  },

  async requestMicrophonePermission() {
    if (!this.isNative) return true;
    const current = await SpeechRecognition.checkPermissions();
    if (current.speechRecognition === "granted") return true;
    const permission = await SpeechRecognition.requestPermissions();
    return permission.speechRecognition === "granted";
  },

  async checkMicrophonePermission() {
    if (this.isNative) return SpeechRecognition.checkPermissions();
    if (!navigator.permissions?.query) return { state: "unknown" };
    const permission = await navigator.permissions.query({ name: "microphone" });
    return { state: permission.state };
  },

  async stopListening() {
    recognitionSession += 1;
    if (activeBrowserRecognition) {
      activeBrowserRecognition.stop();
      activeBrowserRecognition = undefined;
      return;
    }
    if (!this.isNative) return;
    const { listening } = await SpeechRecognition.isListening();
    if (listening) await SpeechRecognition.stop();
  },

  async speak({ text, language, rate, pitch }) {
    await TextToSpeech.speak({
      text,
      lang: language || "en-IN",
      rate,
      pitch,
      volume: 1,
      queueStrategy: 0
    });
  },

  stopSpeaking() {
    return TextToSpeech.stop();
  }
};

function browserSpeechRecognition(language, isCurrent) {
  const Recognition = window.SpeechRecognition || window.webkitSpeechRecognition;
  if (!Recognition) return Promise.reject(new Error("Speech recognition is unavailable."));
  const locales = language === "hi" ? ["hi-IN", "en-IN", "en-US"] :
    language === "en" ? ["en-IN", "en-US", "hi-IN"] : ["en-IN", "hi-IN", "en-US"];
  return (async () => {
    for (const locale of locales) {
      if (!isCurrent()) return { text: "", language: "" };
      const result = await new Promise((resolve, reject) => {
        const recognition = new Recognition();
        activeBrowserRecognition = recognition;
        recognition.lang = locale;
        recognition.interimResults = false;
        recognition.maxAlternatives = 1;
        recognition.onresult = event => resolve({ text: event.results[0]?.[0]?.transcript?.trim() || "", language: locale });
        recognition.onerror = event => reject(new Error(event.error || "Speech recognition failed."));
        recognition.onend = () => resolve({ text: "", language: "" });
        recognition.addEventListener("end", () => {
          if (activeBrowserRecognition === recognition) activeBrowserRecognition = undefined;
        }, { once: true });
        recognition.start();
      });
      if (!isCurrent()) return { text: "", language: "" };
      if (result.text) return result;
    }
    return { text: "", language: "" };
  })();
}

window.JarvisNativeVoice = nativeVoice;
window.JarvisDevice = JarvisDevice;
