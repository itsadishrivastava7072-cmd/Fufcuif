import { build } from "esbuild";

const proxyUrl = (process.env.VITE_JARVIS_PROXY_URL || process.env.PROXY_URL || "https://adi.adibrazilshrivastava.workers.dev").replace(/\/+$/, "");

await build({
  entryPoints: ["src/native-voice.js"],
  outfile: "www/native-voice.js",
  bundle: true,
  platform: "browser",
  format: "iife",
  target: "es2020",
  define: {
    __JARVIS_PROXY_URL__: JSON.stringify(proxyUrl)
  }
});
