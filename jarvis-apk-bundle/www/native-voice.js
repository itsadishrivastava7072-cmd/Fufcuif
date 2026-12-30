(() => {
  var __defProp = Object.defineProperty;
  var __getOwnPropNames = Object.getOwnPropertyNames;
  var __esm = (fn, res, err) => function __init() {
    if (err) throw err[0];
    try {
      return fn && (res = (0, fn[__getOwnPropNames(fn)[0]])(fn = 0)), res;
    } catch (e) {
      throw err = [e], e;
    }
  };
  var __export = (target, all) => {
    for (var name in all)
      __defProp(target, name, { get: all[name], enumerable: true });
  };

  // node_modules/@capacitor/core/dist/index.js
  var ExceptionCode, CapacitorException, getPlatformId, createCapacitor, initCapacitorGlobal, Capacitor, registerPlugin, WebPlugin, encode, decode, CapacitorCookiesPluginWeb, CapacitorCookies, readBlobAsBase64, normalizeHttpHeaders, buildUrlParams, buildRequestInit, CapacitorHttpPluginWeb, CapacitorHttp, SystemBarsStyle, SystemBarType, SystemBarsPluginWeb, SystemBars;
  var init_dist = __esm({
    "node_modules/@capacitor/core/dist/index.js"() {
      (function(ExceptionCode2) {
        ExceptionCode2["Unimplemented"] = "UNIMPLEMENTED";
        ExceptionCode2["Unavailable"] = "UNAVAILABLE";
      })(ExceptionCode || (ExceptionCode = {}));
      CapacitorException = class extends Error {
        constructor(message, code, data) {
          super(message);
          this.message = message;
          this.code = code;
          this.data = data;
        }
      };
      getPlatformId = (win) => {
        var _a, _b;
        if (win === null || win === void 0 ? void 0 : win.androidBridge) {
          return "android";
        } else if ((_b = (_a = win === null || win === void 0 ? void 0 : win.webkit) === null || _a === void 0 ? void 0 : _a.messageHandlers) === null || _b === void 0 ? void 0 : _b.bridge) {
          return "ios";
        } else {
          return "web";
        }
      };
      createCapacitor = (win) => {
        const capCustomPlatform = win.CapacitorCustomPlatform || null;
        const cap = win.Capacitor || {};
        const Plugins = cap.Plugins = cap.Plugins || {};
        const getPlatform = () => {
          return capCustomPlatform !== null ? capCustomPlatform.name : getPlatformId(win);
        };
        const isNativePlatform = () => getPlatform() !== "web";
        const isPluginAvailable = (pluginName) => {
          const plugin = registeredPlugins.get(pluginName);
          if (plugin === null || plugin === void 0 ? void 0 : plugin.platforms.has(getPlatform())) {
            return true;
          }
          if (getPluginHeader(pluginName)) {
            return true;
          }
          return false;
        };
        const getPluginHeader = (pluginName) => {
          var _a;
          return (_a = cap.PluginHeaders) === null || _a === void 0 ? void 0 : _a.find((h) => h.name === pluginName);
        };
        const handleError = (err) => win.console.error(err);
        const registeredPlugins = /* @__PURE__ */ new Map();
        const registerPlugin2 = (pluginName, jsImplementations = {}) => {
          const registeredPlugin = registeredPlugins.get(pluginName);
          if (registeredPlugin) {
            console.warn(`Capacitor plugin "${pluginName}" already registered. Cannot register plugins twice.`);
            return registeredPlugin.proxy;
          }
          const platform = getPlatform();
          const pluginHeader = getPluginHeader(pluginName);
          let jsImplementation;
          const loadPluginImplementation = async () => {
            if (!jsImplementation && platform in jsImplementations) {
              jsImplementation = typeof jsImplementations[platform] === "function" ? jsImplementation = await jsImplementations[platform]() : jsImplementation = jsImplementations[platform];
            } else if (capCustomPlatform !== null && !jsImplementation && "web" in jsImplementations) {
              jsImplementation = typeof jsImplementations["web"] === "function" ? jsImplementation = await jsImplementations["web"]() : jsImplementation = jsImplementations["web"];
            }
            return jsImplementation;
          };
          const createPluginMethod = (impl, prop) => {
            var _a, _b;
            if (pluginHeader) {
              const methodHeader = pluginHeader === null || pluginHeader === void 0 ? void 0 : pluginHeader.methods.find((m) => prop === m.name);
              if (methodHeader) {
                if (methodHeader.rtype === "promise") {
                  return (options) => cap.nativePromise(pluginName, prop.toString(), options);
                } else {
                  return (options, callback) => cap.nativeCallback(pluginName, prop.toString(), options, callback);
                }
              } else if (impl) {
                return (_a = impl[prop]) === null || _a === void 0 ? void 0 : _a.bind(impl);
              }
            } else if (impl) {
              return (_b = impl[prop]) === null || _b === void 0 ? void 0 : _b.bind(impl);
            } else {
              throw new CapacitorException(`"${pluginName}" plugin is not implemented on ${platform}`, ExceptionCode.Unimplemented);
            }
          };
          const createPluginMethodWrapper = (prop) => {
            let remove;
            const wrapper = (...args) => {
              const p = loadPluginImplementation().then((impl) => {
                const fn = createPluginMethod(impl, prop);
                if (fn) {
                  const p2 = fn(...args);
                  remove = p2 === null || p2 === void 0 ? void 0 : p2.remove;
                  return p2;
                } else {
                  throw new CapacitorException(`"${pluginName}.${prop}()" is not implemented on ${platform}`, ExceptionCode.Unimplemented);
                }
              });
              if (prop === "addListener") {
                p.remove = async () => remove();
              }
              return p;
            };
            wrapper.toString = () => `${prop.toString()}() { [capacitor code] }`;
            Object.defineProperty(wrapper, "name", {
              value: prop,
              writable: false,
              configurable: false
            });
            return wrapper;
          };
          const addListener = createPluginMethodWrapper("addListener");
          const removeListener = createPluginMethodWrapper("removeListener");
          const addListenerNative = (eventName, callback) => {
            const call = addListener({ eventName }, callback).then((callbackId) => callbackId);
            const remove = async () => {
              const callbackId = await call;
              await removeListener({
                eventName,
                callbackId
              });
            };
            const p = new Promise((resolve) => call.then(() => resolve({ remove })));
            p.remove = async () => {
              console.warn(`Using addListener() without 'await' is deprecated.`);
              await remove();
            };
            return p;
          };
          const proxy = new Proxy({}, {
            get(_, prop) {
              switch (prop) {
                // https://github.com/facebook/react/issues/20030
                case "$$typeof":
                  return void 0;
                case "toJSON":
                  return () => ({});
                case "addListener":
                  return pluginHeader ? addListenerNative : addListener;
                case "removeListener":
                  return removeListener;
                default:
                  return createPluginMethodWrapper(prop);
              }
            }
          });
          Plugins[pluginName] = proxy;
          registeredPlugins.set(pluginName, {
            name: pluginName,
            proxy,
            platforms: /* @__PURE__ */ new Set([...Object.keys(jsImplementations), ...pluginHeader ? [platform] : []])
          });
          return proxy;
        };
        if (!cap.convertFileSrc) {
          cap.convertFileSrc = (filePath) => filePath;
        }
        cap.getPlatform = getPlatform;
        cap.handleError = handleError;
        cap.isNativePlatform = isNativePlatform;
        cap.isPluginAvailable = isPluginAvailable;
        cap.registerPlugin = registerPlugin2;
        cap.Exception = CapacitorException;
        cap.DEBUG = !!cap.DEBUG;
        cap.isLoggingEnabled = !!cap.isLoggingEnabled;
        return cap;
      };
      initCapacitorGlobal = (win) => win.Capacitor = createCapacitor(win);
      Capacitor = /* @__PURE__ */ initCapacitorGlobal(typeof globalThis !== "undefined" ? globalThis : typeof self !== "undefined" ? self : typeof window !== "undefined" ? window : typeof global !== "undefined" ? global : {});
      registerPlugin = Capacitor.registerPlugin;
      WebPlugin = class {
        constructor() {
          this.listeners = {};
          this.retainedEventArguments = {};
          this.windowListeners = {};
        }
        addListener(eventName, listenerFunc) {
          let firstListener = false;
          const listeners = this.listeners[eventName];
          if (!listeners) {
            this.listeners[eventName] = [];
            firstListener = true;
          }
          this.listeners[eventName].push(listenerFunc);
          const windowListener = this.windowListeners[eventName];
          if (windowListener && !windowListener.registered) {
            this.addWindowListener(windowListener);
          }
          if (firstListener) {
            this.sendRetainedArgumentsForEvent(eventName);
          }
          const remove = async () => this.removeListener(eventName, listenerFunc);
          const p = Promise.resolve({ remove });
          return p;
        }
        async removeAllListeners() {
          this.listeners = {};
          for (const listener in this.windowListeners) {
            this.removeWindowListener(this.windowListeners[listener]);
          }
          this.windowListeners = {};
        }
        notifyListeners(eventName, data, retainUntilConsumed) {
          const listeners = this.listeners[eventName];
          if (!listeners) {
            if (retainUntilConsumed) {
              let args = this.retainedEventArguments[eventName];
              if (!args) {
                args = [];
              }
              args.push(data);
              this.retainedEventArguments[eventName] = args;
            }
            return;
          }
          listeners.forEach((listener) => listener(data));
        }
        hasListeners(eventName) {
          var _a;
          return !!((_a = this.listeners[eventName]) === null || _a === void 0 ? void 0 : _a.length);
        }
        registerWindowListener(windowEventName, pluginEventName) {
          this.windowListeners[pluginEventName] = {
            registered: false,
            windowEventName,
            pluginEventName,
            handler: (event) => {
              this.notifyListeners(pluginEventName, event);
            }
          };
        }
        unimplemented(msg = "not implemented") {
          return new Capacitor.Exception(msg, ExceptionCode.Unimplemented);
        }
        unavailable(msg = "not available") {
          return new Capacitor.Exception(msg, ExceptionCode.Unavailable);
        }
        async removeListener(eventName, listenerFunc) {
          const listeners = this.listeners[eventName];
          if (!listeners) {
            return;
          }
          const index = listeners.indexOf(listenerFunc);
          if (index !== -1) {
            this.listeners[eventName].splice(index, 1);
          }
          if (!this.listeners[eventName].length) {
            this.removeWindowListener(this.windowListeners[eventName]);
          }
        }
        addWindowListener(handle) {
          window.addEventListener(handle.windowEventName, handle.handler);
          handle.registered = true;
        }
        removeWindowListener(handle) {
          if (!handle) {
            return;
          }
          window.removeEventListener(handle.windowEventName, handle.handler);
          handle.registered = false;
        }
        sendRetainedArgumentsForEvent(eventName) {
          const args = this.retainedEventArguments[eventName];
          if (!args) {
            return;
          }
          delete this.retainedEventArguments[eventName];
          args.forEach((arg) => {
            this.notifyListeners(eventName, arg);
          });
        }
      };
      encode = (str) => encodeURIComponent(str).replace(/%(2[346B]|5E|60|7C)/g, decodeURIComponent).replace(/[()]/g, escape);
      decode = (str) => str.replace(/(%[\dA-F]{2})+/gi, decodeURIComponent);
      CapacitorCookiesPluginWeb = class extends WebPlugin {
        async getCookies() {
          const cookies = document.cookie;
          const cookieMap = {};
          cookies.split(";").forEach((cookie) => {
            if (cookie.length <= 0)
              return;
            let [key, value] = cookie.replace(/=/, "CAP_COOKIE").split("CAP_COOKIE");
            key = decode(key).trim();
            value = decode(value).trim();
            cookieMap[key] = value;
          });
          return cookieMap;
        }
        async setCookie(options) {
          try {
            const encodedKey = encode(options.key);
            const encodedValue = encode(options.value);
            const expires = options.expires ? `; expires=${options.expires.replace("expires=", "")}` : "";
            const path = (options.path || "/").replace("path=", "");
            const domain = options.url != null && options.url.length > 0 ? `domain=${options.url}` : "";
            document.cookie = `${encodedKey}=${encodedValue || ""}${expires}; path=${path}; ${domain};`;
          } catch (error) {
            return Promise.reject(error);
          }
        }
        async deleteCookie(options) {
          try {
            document.cookie = `${options.key}=; Max-Age=0`;
          } catch (error) {
            return Promise.reject(error);
          }
        }
        async clearCookies() {
          try {
            const cookies = document.cookie.split(";") || [];
            for (const cookie of cookies) {
              document.cookie = cookie.replace(/^ +/, "").replace(/=.*/, `=;expires=${(/* @__PURE__ */ new Date()).toUTCString()};path=/`);
            }
          } catch (error) {
            return Promise.reject(error);
          }
        }
        async clearAllCookies() {
          try {
            await this.clearCookies();
          } catch (error) {
            return Promise.reject(error);
          }
        }
      };
      CapacitorCookies = registerPlugin("CapacitorCookies", {
        web: () => new CapacitorCookiesPluginWeb()
      });
      readBlobAsBase64 = async (blob) => new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => {
          const base64String = reader.result;
          resolve(base64String.indexOf(",") >= 0 ? base64String.split(",")[1] : base64String);
        };
        reader.onerror = (error) => reject(error);
        reader.readAsDataURL(blob);
      });
      normalizeHttpHeaders = (headers = {}) => {
        const originalKeys = Object.keys(headers);
        const loweredKeys = Object.keys(headers).map((k) => k.toLocaleLowerCase());
        const normalized = loweredKeys.reduce((acc, key, index) => {
          acc[key] = headers[originalKeys[index]];
          return acc;
        }, {});
        return normalized;
      };
      buildUrlParams = (params, shouldEncode = true) => {
        if (!params)
          return null;
        const output = Object.entries(params).reduce((accumulator, entry) => {
          const [key, value] = entry;
          let encodedValue;
          let item;
          if (Array.isArray(value)) {
            item = "";
            value.forEach((str) => {
              encodedValue = shouldEncode ? encodeURIComponent(str) : str;
              item += `${key}=${encodedValue}&`;
            });
            item.slice(0, -1);
          } else {
            encodedValue = shouldEncode ? encodeURIComponent(value) : value;
            item = `${key}=${encodedValue}`;
          }
          return `${accumulator}&${item}`;
        }, "");
        return output.substr(1);
      };
      buildRequestInit = (options, extra = {}) => {
        const output = Object.assign({ method: options.method || "GET", headers: options.headers }, extra);
        const headers = normalizeHttpHeaders(options.headers);
        const type = headers["content-type"] || "";
        if (typeof options.data === "string") {
          output.body = options.data;
        } else if (type.includes("application/x-www-form-urlencoded")) {
          const params = new URLSearchParams();
          for (const [key, value] of Object.entries(options.data || {})) {
            params.set(key, value);
          }
          output.body = params.toString();
        } else if (type.includes("multipart/form-data") || options.data instanceof FormData) {
          const form = new FormData();
          if (options.data instanceof FormData) {
            options.data.forEach((value, key) => {
              form.append(key, value);
            });
          } else {
            for (const key of Object.keys(options.data)) {
              form.append(key, options.data[key]);
            }
          }
          output.body = form;
          const headers2 = new Headers(output.headers);
          headers2.delete("content-type");
          output.headers = headers2;
        } else if (type.includes("application/json") || typeof options.data === "object") {
          output.body = JSON.stringify(options.data);
        }
        return output;
      };
      CapacitorHttpPluginWeb = class extends WebPlugin {
        /**
         * Perform an Http request given a set of options
         * @param options Options to build the HTTP request
         */
        async request(options) {
          const requestInit = buildRequestInit(options, options.webFetchExtra);
          const urlParams = buildUrlParams(options.params, options.shouldEncodeUrlParams);
          const url = urlParams ? `${options.url}?${urlParams}` : options.url;
          const response = await fetch(url, requestInit);
          const contentType = response.headers.get("content-type") || "";
          let { responseType = "text" } = response.ok ? options : {};
          if (contentType.includes("application/json")) {
            responseType = "json";
          }
          let data;
          let blob;
          switch (responseType) {
            case "arraybuffer":
            case "blob":
              blob = await response.blob();
              data = await readBlobAsBase64(blob);
              break;
            case "json":
              data = await response.json();
              break;
            case "document":
            case "text":
            default:
              data = await response.text();
          }
          const headers = {};
          response.headers.forEach((value, key) => {
            headers[key] = value;
          });
          return {
            data,
            headers,
            status: response.status,
            url: response.url
          };
        }
        /**
         * Perform an Http GET request given a set of options
         * @param options Options to build the HTTP request
         */
        async get(options) {
          return this.request(Object.assign(Object.assign({}, options), { method: "GET" }));
        }
        /**
         * Perform an Http POST request given a set of options
         * @param options Options to build the HTTP request
         */
        async post(options) {
          return this.request(Object.assign(Object.assign({}, options), { method: "POST" }));
        }
        /**
         * Perform an Http PUT request given a set of options
         * @param options Options to build the HTTP request
         */
        async put(options) {
          return this.request(Object.assign(Object.assign({}, options), { method: "PUT" }));
        }
        /**
         * Perform an Http PATCH request given a set of options
         * @param options Options to build the HTTP request
         */
        async patch(options) {
          return this.request(Object.assign(Object.assign({}, options), { method: "PATCH" }));
        }
        /**
         * Perform an Http DELETE request given a set of options
         * @param options Options to build the HTTP request
         */
        async delete(options) {
          return this.request(Object.assign(Object.assign({}, options), { method: "DELETE" }));
        }
      };
      CapacitorHttp = registerPlugin("CapacitorHttp", {
        web: () => new CapacitorHttpPluginWeb()
      });
      (function(SystemBarsStyle2) {
        SystemBarsStyle2["Dark"] = "DARK";
        SystemBarsStyle2["Light"] = "LIGHT";
        SystemBarsStyle2["Default"] = "DEFAULT";
      })(SystemBarsStyle || (SystemBarsStyle = {}));
      (function(SystemBarType2) {
        SystemBarType2["StatusBar"] = "StatusBar";
        SystemBarType2["NavigationBar"] = "NavigationBar";
      })(SystemBarType || (SystemBarType = {}));
      SystemBarsPluginWeb = class extends WebPlugin {
        async setStyle() {
          this.unavailable("not available for web");
        }
        async getStyle() {
          throw this.unavailable("not available for web");
        }
        async setAnimation() {
          this.unavailable("not available for web");
        }
        async show() {
          this.unavailable("not available for web");
        }
        async hide() {
          this.unavailable("not available for web");
        }
      };
      SystemBars = registerPlugin("SystemBars", {
        web: () => new SystemBarsPluginWeb()
      });
    }
  });

  // node_modules/@capacitor-community/speech-recognition/dist/esm/web.js
  var web_exports = {};
  __export(web_exports, {
    SpeechRecognition: () => SpeechRecognition,
    SpeechRecognitionWeb: () => SpeechRecognitionWeb
  });
  var SpeechRecognitionWeb, SpeechRecognition;
  var init_web = __esm({
    "node_modules/@capacitor-community/speech-recognition/dist/esm/web.js"() {
      init_dist();
      SpeechRecognitionWeb = class extends WebPlugin {
        available() {
          throw this.unimplemented("Method not implemented on web.");
        }
        start(_options) {
          throw this.unimplemented("Method not implemented on web.");
        }
        stop() {
          throw this.unimplemented("Method not implemented on web.");
        }
        getSupportedLanguages() {
          throw this.unimplemented("Method not implemented on web.");
        }
        hasPermission() {
          throw this.unimplemented("Method not implemented on web.");
        }
        isListening() {
          throw this.unimplemented("Method not implemented on web.");
        }
        requestPermission() {
          throw this.unimplemented("Method not implemented on web.");
        }
        checkPermissions() {
          throw this.unimplemented("Method not implemented on web.");
        }
        requestPermissions() {
          throw this.unimplemented("Method not implemented on web.");
        }
      };
      SpeechRecognition = new SpeechRecognitionWeb();
    }
  });

  // node_modules/@capacitor-community/text-to-speech/dist/esm/web.js
  var web_exports2 = {};
  __export(web_exports2, {
    TextToSpeechWeb: () => TextToSpeechWeb
  });
  var TextToSpeechWeb;
  var init_web2 = __esm({
    "node_modules/@capacitor-community/text-to-speech/dist/esm/web.js"() {
      init_dist();
      TextToSpeechWeb = class extends WebPlugin {
        constructor() {
          super();
          this.speechSynthesis = null;
          if ("speechSynthesis" in window) {
            this.speechSynthesis = window.speechSynthesis;
            window.addEventListener("beforeunload", () => {
              this.stop();
            });
          }
        }
        async speak(options) {
          if (!this.speechSynthesis) {
            this.throwUnsupportedError();
          }
          await this.stop();
          const speechSynthesis = this.speechSynthesis;
          const utterance = this.createSpeechSynthesisUtterance(options);
          return new Promise((resolve, reject) => {
            utterance.onend = () => {
              resolve();
            };
            utterance.onerror = (event) => {
              reject(event);
            };
            speechSynthesis.speak(utterance);
          });
        }
        async stop() {
          if (!this.speechSynthesis) {
            this.throwUnsupportedError();
          }
          this.speechSynthesis.cancel();
        }
        async getSupportedLanguages() {
          const voices = this.getSpeechSynthesisVoices();
          const languages = voices.map((voice) => voice.lang);
          const filteredLanguages = languages.filter((v, i, a) => a.indexOf(v) == i);
          return { languages: filteredLanguages };
        }
        async getSupportedVoices() {
          const voices = this.getSpeechSynthesisVoices();
          return { voices };
        }
        async isLanguageSupported(options) {
          const result = await this.getSupportedLanguages();
          const isLanguageSupported = result.languages.includes(options.lang);
          return { supported: isLanguageSupported };
        }
        async openInstall() {
          this.throwUnimplementedError();
        }
        createSpeechSynthesisUtterance(options) {
          const voices = this.getSpeechSynthesisVoices();
          const utterance = new SpeechSynthesisUtterance();
          const { text, lang, rate, pitch, volume, voice } = options;
          if (voice !== void 0) {
            utterance.voice = voices[voice];
          }
          if (volume !== void 0) {
            utterance.volume = volume >= 0 && volume <= 1 ? volume : 1;
          }
          if (rate !== void 0) {
            utterance.rate = rate >= 0.1 && rate <= 10 ? rate : 1;
          }
          if (pitch !== void 0) {
            utterance.pitch = pitch >= 0 && pitch <= 2 ? pitch : 2;
          }
          if (lang) {
            utterance.lang = lang;
          }
          utterance.text = text;
          return utterance;
        }
        getSpeechSynthesisVoices() {
          if (!this.speechSynthesis) {
            this.throwUnsupportedError();
          }
          if (!this.supportedVoices || this.supportedVoices.length < 1) {
            this.supportedVoices = this.speechSynthesis.getVoices();
          }
          return this.supportedVoices;
        }
        throwUnsupportedError() {
          throw this.unavailable("SpeechSynthesis API not available in this browser.");
        }
        throwUnimplementedError() {
          throw this.unimplemented("Not implemented on web.");
        }
      };
    }
  });

  // node_modules/@capacitor-community/speech-recognition/dist/esm/index.js
  init_dist();
  var SpeechRecognition2 = registerPlugin("SpeechRecognition", {
    web: () => Promise.resolve().then(() => (init_web(), web_exports)).then((m) => new m.SpeechRecognitionWeb())
  });

  // node_modules/@capacitor-community/text-to-speech/dist/esm/index.js
  init_dist();

  // node_modules/@capacitor-community/text-to-speech/dist/esm/definitions.js
  var QueueStrategy;
  (function(QueueStrategy2) {
    QueueStrategy2[QueueStrategy2["Flush"] = 0] = "Flush";
    QueueStrategy2[QueueStrategy2["Add"] = 1] = "Add";
  })(QueueStrategy || (QueueStrategy = {}));

  // node_modules/@capacitor-community/text-to-speech/dist/esm/index.js
  var TextToSpeech = registerPlugin("TextToSpeech", {
    web: () => Promise.resolve().then(() => (init_web2(), web_exports2)).then((m) => new m.TextToSpeechWeb())
  });
  if ("speechSynthesis" in window) {
    window.speechSynthesis;
  }

  // src/native-voice.js
  init_dist();

  // src/apiClient.js
  init_dist();
  var proxyUrl = "https://adi.adibrazilshrivastava.workers.dev";
  var JarvisDevice = registerPlugin("JarvisDevice");
  var REQUEST_TIMEOUT_MS = 12e3;
  var FETCH_RETRIES = 2;
  function isJsonRequest(options) {
    return typeof options.body === "string" && (options.headers?.["Content-Type"] || options.headers?.["content-type"] || "").includes("application/json");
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
  async function proxyRequest(path, options = {}) {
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

  // src/native-voice.js
  var proxyUrl2 = "https://adi.adibrazilshrivastava.workers.dev";
  var JarvisDevice2 = registerPlugin("JarvisDevice");
  var MAX_AUDIO_BYTES = 20 * 1024 * 1024;
  var activeRecorder;
  var activeStream;
  var meterContext;
  var meterAnalyser;
  var meterSamples;
  var recordedChunks;
  var activeBrowserRecognition;
  var recognitionSession = 0;
  var appPaused = false;
  window.addEventListener("jarvis:background", () => {
    appPaused = true;
  });
  window.addEventListener("jarvis:foreground", () => {
    appPaused = false;
  });
  var nativeVoice = {
    isNative: Capacitor.isNativePlatform(),
    proxyUrlConfigured: Boolean(proxyUrl2),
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
        stream.getTracks().forEach((track) => track.stop());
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
      const mimeType = ["audio/webm;codecs=opus", "audio/webm", "audio/mp4"].find((type) => MediaRecorder.isTypeSupported(type));
      activeRecorder = mimeType ? new MediaRecorder(activeStream, { mimeType }) : new MediaRecorder(activeStream);
      recordedChunks = [];
      activeRecorder.addEventListener("dataavailable", (event) => {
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
      activeRecorder = void 0;
      recordedChunks = void 0;
      activeStream = void 0;
      let audio;
      try {
        audio = await new Promise((resolve, reject) => {
          recorder.addEventListener("stop", () => resolve(new Blob(chunks, { type: recorder.mimeType || "audio/webm" })), { once: true });
          recorder.addEventListener("error", (event) => reject(event.error || new Error("Audio recording failed.")), { once: true });
          recorder.stop();
        });
      } finally {
        stream.getTracks().forEach((track) => track.stop());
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
      activeRecorder = void 0;
      activeStream = void 0;
      recordedChunks = void 0;
      if (recorder && recorder.state !== "inactive") recorder.stop();
      stream?.getTracks().forEach((track) => track.stop());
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
      meterContext = void 0;
      meterAnalyser = void 0;
      meterSamples = void 0;
      if (context && context.state !== "closed") await context.close();
    },
    async listenWithDevice(language) {
      const session = ++recognitionSession;
      if (this.isNative) {
        if (!await this.requestMicrophonePermission()) throw new Error("Microphone permission was not granted.");
        if (session !== recognitionSession || appPaused || document.visibilityState === "hidden") return { text: "", language: "" };
        const availability = await SpeechRecognition2.available();
        if (!availability.available) throw new Error("No Android speech-recognition service is available.");
        const locales = language === "hi" ? ["hi-IN", "en-IN", "en-US"] : language === "en" ? ["en-IN", "en-US", "hi-IN"] : ["en-IN", "hi-IN", "en-US"];
        for (const locale of locales) {
          if (session !== recognitionSession || appPaused || document.visibilityState === "hidden") return { text: "", language: "" };
          const result = await SpeechRecognition2.start({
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
      return browserSpeechRecognition(
        language,
        () => session === recognitionSession && !appPaused && document.visibilityState !== "hidden"
      );
    },
    async requestMicrophonePermission() {
      if (!this.isNative) return true;
      const current = await SpeechRecognition2.checkPermissions();
      if (current.speechRecognition === "granted") return true;
      const permission = await SpeechRecognition2.requestPermissions();
      return permission.speechRecognition === "granted";
    },
    async checkMicrophonePermission() {
      if (this.isNative) return SpeechRecognition2.checkPermissions();
      if (!navigator.permissions?.query) return { state: "unknown" };
      const permission = await navigator.permissions.query({ name: "microphone" });
      return { state: permission.state };
    },
    async stopListening() {
      recognitionSession += 1;
      if (activeBrowserRecognition) {
        activeBrowserRecognition.stop();
        activeBrowserRecognition = void 0;
        return;
      }
      if (!this.isNative) return;
      const { listening } = await SpeechRecognition2.isListening();
      if (listening) await SpeechRecognition2.stop();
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
    const locales = language === "hi" ? ["hi-IN", "en-IN", "en-US"] : language === "en" ? ["en-IN", "en-US", "hi-IN"] : ["en-IN", "hi-IN", "en-US"];
    return (async () => {
      for (const locale of locales) {
        if (!isCurrent()) return { text: "", language: "" };
        const result = await new Promise((resolve, reject) => {
          const recognition = new Recognition();
          activeBrowserRecognition = recognition;
          recognition.lang = locale;
          recognition.interimResults = false;
          recognition.maxAlternatives = 1;
          recognition.onresult = (event) => resolve({ text: event.results[0]?.[0]?.transcript?.trim() || "", language: locale });
          recognition.onerror = (event) => reject(new Error(event.error || "Speech recognition failed."));
          recognition.onend = () => resolve({ text: "", language: "" });
          recognition.addEventListener("end", () => {
            if (activeBrowserRecognition === recognition) activeBrowserRecognition = void 0;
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
  window.JarvisDevice = JarvisDevice2;
})();
/*! Bundled license information:

@capacitor/core/dist/index.js:
  (*! Capacitor: https://capacitorjs.com/ - MIT License *)
*/
