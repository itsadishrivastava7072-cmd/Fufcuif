import { Capacitor, registerPlugin } from "@capacitor/core";

const proxyUrl = __JARVIS_PROXY_URL__;
const JarvisDevice = registerPlugin("JarvisDevice");
const REQUEST_TIMEOUT_MS = 12_000;
const FETCH_RETRIES = 2;

function isJsonRequest(options) {
  return typeof options.body === "string" &&
    (options.headers?.["Content-Type"] || options.headers?.["content-type"] || "").includes("application/json");
}

async function nativeRequest(path, options) {
  if (!Capacitor.isNativePlatform() || !isJsonRequest(options)) {
    throw new Error("Native HTTP is not available for this request.");
  }
  const result = await JarvisDevice.nativeHttpPost({
    url: proxyUrl + path,
    headers: {
      "X-App-Client": "com.aether.jarvis",
      ...options.headers
    },
    body: options.body
  });
  let data;
  try {
    data = JSON.parse(result.body);
  } catch {
    throw new Error("The AI proxy returned an invalid response.");
  }
  if (result.status < 200 || result.status >= 300) {
    throw new Error(data.error || `The AI proxy returned HTTP ${result.status}.`);
  }
  return data;
}

export async function proxyRequest(path, options = {}) {
  if (!proxyUrl) throw new Error("The JARVIS proxy is not configured.");
  if (options.signal?.aborted) throw new DOMException("Request stopped.", "AbortError");
  let lastError;
  for (let attempt = 0; attempt <= FETCH_RETRIES; attempt += 1) {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(new Error("Request timed out.")), REQUEST_TIMEOUT_MS);
    const onAbort = () => controller.abort(options.signal.reason);
    options.signal?.addEventListener("abort", onAbort, { once: true });
    try {
      const response = await fetch(proxyUrl + path, {
        ...options,
        signal: controller.signal,
        headers: {
          "X-App-Client": "com.aether.jarvis",
          ...options.headers
        }
      });
      clearTimeout(timeout);
      options.signal?.removeEventListener("abort", onAbort);
      let data;
      try {
        data = await response.json();
      } catch {
        const error = new Error("The AI proxy returned an invalid response.");
        error.retryable = false;
        throw error;
      }
      if (!response.ok) {
        const error = new Error(data.error || `The AI proxy returned HTTP ${response.status}.`);
        error.retryable = false;
        throw error;
      }
      return data;
    } catch (error) {
      clearTimeout(timeout);
      options.signal?.removeEventListener("abort", onAbort);
      if (options.signal?.aborted) throw new DOMException("Request stopped.", "AbortError");
      lastError = error;
      if (error.retryable === false) throw error;
      if (attempt < FETCH_RETRIES) continue;
    }
  }
  try {
    return await nativeRequest(path, options);
  } catch (nativeError) {
    if (nativeError.message === "Native HTTP is not available for this request.") {
      if (lastError?.name === "AbortError" || /failed to fetch|network|timed out/i.test(lastError?.message || "")) {
        throw new Error("Could not reach JARVIS. Check your internet connection or try an offline device command.");
      }
      throw lastError;
    }
    if (/failed to fetch|network|timed out/i.test(nativeError.message)) {
      throw new Error("Could not reach JARVIS. Check your internet connection or try an offline device command.");
    }
    throw nativeError;
  }
}
