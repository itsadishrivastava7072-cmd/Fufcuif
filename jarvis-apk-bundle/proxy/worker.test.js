import test from "node:test";
import assert from "node:assert/strict";
import { handleRequest } from "./worker.js";

const appHeader = { "X-App-Client": "com.aether.jarvis" };

test("rejects requests without the JARVIS client header", async () => {
  const response = await handleRequest(new Request("https://proxy.example/chat", { method: "POST" }), {
    GROQ_API_KEY: "test-secret"
  });
  assert.equal(response.status, 403);
});

test("does not proxy chat until the owner configures the server-side Groq secret", async () => {
  const response = await handleRequest(new Request("https://proxy.example/chat", {
    method: "POST",
    headers: appHeader,
    body: JSON.stringify({ messages: [{ role: "user", content: "Hi" }] })
  }), {});
  assert.equal(response.status, 503);
  assert.match((await response.json()).error, /owner must deploy/i);
});

test("provides an on-demand health response without requiring the Groq secret", async () => {
  const response = await handleRequest(new Request("https://proxy.example/health", {
    method: "POST",
    headers: appHeader,
    body: "{}"
  }), {});
  assert.equal(response.status, 200);
  assert.deepEqual(await response.json(), { status: "ok" });
});

test("rejects browser requests from origins outside the configured allowlist", async () => {
  const response = await handleRequest(new Request("https://proxy.example/chat", {
    method: "POST",
    headers: { ...appHeader, origin: "https://untrusted.example" }
  }), { GROQ_API_KEY: "test-secret" });
  assert.equal(response.status, 403);
  assert.equal(response.headers.get("access-control-allow-origin"), null);
});

test("forwards structured multilingual chat with the secret only in the upstream header", async () => {
  const originalFetch = globalThis.fetch;
  let upstreamRequest;
  globalThis.fetch = async (url, options) => {
    upstreamRequest = { url: String(url), options };
    return Response.json({
      choices: [{
        message: {
          content: JSON.stringify({
            reply: "YouTube khol raha hoon.",
            language: "hi-IN",
            action: { type: "open_app", app: "youtube", query: "Arijit Singh" }
          })
        }
      }]
    });
  };
  try {
    const response = await handleRequest(new Request("https://proxy.example/chat", {
      method: "POST",
      headers: { ...appHeader, "content-type": "application/json", "cf-connecting-ip": "chat-test" },
      body: JSON.stringify({
        language: "auto",
        mode: "AMBIENT",
        messages: [{ role: "user", content: "Arijit Singh ke gaane YouTube par chalao" }]
      })
    }), { GROQ_API_KEY: "server-only-secret" });
    const data = await response.json();
    assert.equal(response.status, 200);
    assert.equal(upstreamRequest.url, "https://api.groq.com/openai/v1/chat/completions");
    assert.equal(upstreamRequest.options.headers.authorization, "Bearer server-only-secret");
    assert.equal(upstreamRequest.options.body.includes("server-only-secret"), false);
    assert.equal(data.language, "hi-IN");
    assert.deepEqual(data.action, { type: "open_app", app: "youtube", query: "Arijit Singh" });
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test("adds bounded saved user facts to the Groq system prompt", async () => {
  const originalFetch = globalThis.fetch;
  let upstreamBody;
  globalThis.fetch = async (_url, options) => {
    upstreamBody = JSON.parse(options.body);
    return Response.json({
      choices: [{ message: { content: JSON.stringify({ reply: "Noted.", action: { type: "none" } }) } }]
    });
  };
  try {
    const response = await handleRequest(new Request("https://proxy.example/chat", {
      method: "POST",
      headers: { ...appHeader, "content-type": "application/json", "cf-connecting-ip": "memory-test" },
      body: JSON.stringify({
        messages: [{ role: "user", content: "Hi" }],
        memory: ["I prefer Hindi replies."]
      })
    }), { GROQ_API_KEY: "server-only-secret" });
    assert.equal(response.status, 200);
    assert.match(upstreamBody.messages[0].content, /I prefer Hindi replies/);
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test("adds a live web snippet for current-information questions", async () => {
  const originalFetch = globalThis.fetch;
  const requestedUrls = [];
  let upstreamBody;
  globalThis.fetch = async (url, options) => {
    requestedUrls.push(String(url));
    if (String(url).includes("api.duckduckgo.com")) {
      return Response.json({ AbstractText: "Live match score: 2-1." });
    }
    upstreamBody = JSON.parse(options.body);
    return Response.json({
      choices: [{ message: { content: JSON.stringify({ reply: "The score is 2-1.", action: { type: "none" } }) } }]
    });
  };
  try {
    const response = await handleRequest(new Request("https://proxy.example/chat", {
      method: "POST",
      headers: { ...appHeader, "content-type": "application/json", "cf-connecting-ip": "search-test" },
      body: JSON.stringify({ messages: [{ role: "user", content: "What is the current cricket score?" }] })
    }), { GROQ_API_KEY: "server-only-secret" });
    assert.equal(response.status, 200);
    assert.match(requestedUrls[0], /api\.duckduckgo\.com/);
    assert.match(upstreamBody.messages[1].content, /Live match score: 2-1/);
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test("discards unsupported device actions returned by the AI", async () => {
  const originalFetch = globalThis.fetch;
  globalThis.fetch = async () => Response.json({
    choices: [{
      message: {
        content: JSON.stringify({
          reply: "Okay.",
          action: { type: "open_app", app: "arbitrary.package", query: "" }
        })
      }
    }]
  });
  try {
    const response = await handleRequest(new Request("https://proxy.example/chat", {
      method: "POST",
      headers: { ...appHeader, "content-type": "application/json", "cf-connecting-ip": "invalid-action-test" },
      body: JSON.stringify({ messages: [{ role: "user", content: "open that app" }] })
    }), { GROQ_API_KEY: "server-only-secret" });
    const data = await response.json();
    assert.equal(response.status, 200);
    assert.deepEqual(data.action, { type: "none" });
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test("passes validated contact-based Android actions to the app", async () => {
  const originalFetch = globalThis.fetch;
  globalThis.fetch = async () => Response.json({
    choices: [{
      message: {
        content: JSON.stringify({
          reply: "Opening a WhatsApp message.",
          action: { type: "send_whatsapp", phoneNumber: "", contactName: "Riya", message: "I am running late." }
        })
      }
    }]
  });
  try {
    const response = await handleRequest(new Request("https://proxy.example/chat", {
      method: "POST",
      headers: { ...appHeader, "content-type": "application/json", "cf-connecting-ip": "contact-action-test" },
      body: JSON.stringify({ messages: [{ role: "user", content: "Message Riya on WhatsApp" }] })
    }), { GROQ_API_KEY: "server-only-secret" });
    const data = await response.json();
    assert.equal(response.status, 200);
    assert.deepEqual(data.action, {
      type: "send_whatsapp",
      phoneNumber: "",
      contactName: "Riya",
      message: "I am running late."
    });
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test("validates saved multi-action voice skills and rejects unsafe actions", async () => {
  const originalFetch = globalThis.fetch;
  const actions = [
    { type: "open_youtube_studio", section: "analytics" },
    { type: "set_volume", percent: 100 },
    { type: "gaming_mode", gameName: "freefiremax" },
    { type: "web_search", query: "YouTube creator trends" }
  ];
  globalThis.fetch = async () => Response.json({
    choices: [{
      message: {
        content: JSON.stringify({
          reply: "Saved.",
          action: { type: "create_custom_skill", trigger: "Creator Mode", actions }
        })
      }
    }]
  });
  try {
    const response = await handleRequest(new Request("https://proxy.example/chat", {
      method: "POST",
      headers: { ...appHeader, "content-type": "application/json", "cf-connecting-ip": "skill-test" },
      body: JSON.stringify({ messages: [{ role: "user", content: "Teach a Creator Mode skill" }] })
    }), { GROQ_API_KEY: "server-only-secret" });
    const data = await response.json();
    assert.equal(response.status, 200);
    assert.deepEqual(data.action, {
      type: "create_custom_skill",
      trigger: "Creator Mode",
      actions: [
        { type: "open_youtube_studio", section: "analytics" },
        { type: "set_volume", percent: 100 },
        { type: "gaming_mode", gameName: "freefiremax" },
        { type: "web_search", query: "YouTube creator trends" }
      ]
    });
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test("activates YouTube Creator Mode and supplies public video metadata", async () => {
  const originalFetch = globalThis.fetch;
  let upstreamBody;
  globalThis.fetch = async (url, options) => {
    const requestedUrl = String(url);
    if (requestedUrl.includes("api.duckduckgo.com")) return Response.json({ AbstractText: "" });
    if (requestedUrl.includes("youtube.com/oembed")) {
      return Response.json({ title: "Sample video", author_name: "Sample channel", author_url: "https://youtube.com/@sample" });
    }
    upstreamBody = JSON.parse(options.body);
    return Response.json({
      choices: [{ message: { content: JSON.stringify({ reply: "SEO suggestions.", action: { type: "none" } }) } }]
    });
  };
  try {
    const response = await handleRequest(new Request("https://proxy.example/chat", {
      method: "POST",
      headers: { ...appHeader, "content-type": "application/json", "cf-connecting-ip": "creator-test" },
      body: JSON.stringify({
        messages: [{ role: "user", content: "Create SEO title ideas for https://youtu.be/abcdefghijk" }]
      })
    }), { GROQ_API_KEY: "server-only-secret" });
    assert.equal(response.status, 200);
    assert.match(upstreamBody.messages[1].content, /YouTube Creator Mode is active/);
    assert.match(upstreamBody.messages[2].content, /Sample video/);
    assert.match(upstreamBody.messages[2].content, /Sample channel/);
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test("fetches public metadata from an explicitly supplied YouTube channel URL", async () => {
  const originalFetch = globalThis.fetch;
  let upstreamBody;
  globalThis.fetch = async (url, options) => {
    const requestedUrl = String(url);
    if (requestedUrl.includes("api.duckduckgo.com")) return Response.json({});
    if (requestedUrl.includes("wikipedia.org/w/api.php")) return Response.json(["channel", [], [], []]);
    if (requestedUrl.includes("youtube.com/@sample")) {
      return new Response('<meta property="og:title" content="Sample &amp; Channel"><meta content="Public channel description" property="og:description">');
    }
    upstreamBody = JSON.parse(options.body);
    return Response.json({
      choices: [{ message: { content: JSON.stringify({ reply: "Channel advice.", action: { type: "none" } }) } }]
    });
  };
  try {
    const response = await handleRequest(new Request("https://proxy.example/chat", {
      method: "POST",
      headers: { ...appHeader, "content-type": "application/json", "cf-connecting-ip": "creator-channel-test" },
      body: JSON.stringify({
        messages: [{ role: "user", content: "Review this channel: https://www.youtube.com/@sample" }]
      })
    }), { GROQ_API_KEY: "server-only-secret" });
    assert.equal(response.status, 200);
    const metadata = upstreamBody.messages.find(message =>
      message.role === "system" && message.content.includes("Public YouTube video metadata")
    );
    assert.match(metadata.content, /Sample & Channel/);
    assert.match(metadata.content, /Public channel description/);
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test("transcribes uploaded audio with Whisper without forwarding a browser API key", async () => {
  const originalFetch = globalThis.fetch;
  let upstreamRequest;
  globalThis.fetch = async (url, options) => {
    upstreamRequest = { url: String(url), options };
    return Response.json({ text: "JARVIS YouTube kholo", language: "hi" });
  };
  try {
    const form = new FormData();
    form.set("file", new File([new Uint8Array([1, 2, 3])], "clip.webm", { type: "audio/webm" }));
    form.set("language", "auto");
    const response = await handleRequest(new Request("https://proxy.example/transcribe", {
      method: "POST",
      headers: { ...appHeader, "cf-connecting-ip": "transcribe-test" },
      body: form
    }), { GROQ_API_KEY: "server-only-secret" });
    const data = await response.json();
    assert.equal(response.status, 200);
    assert.equal(upstreamRequest.url, "https://api.groq.com/openai/v1/audio/transcriptions");
    assert.equal(upstreamRequest.options.headers.authorization, "Bearer server-only-secret");
    assert.equal(upstreamRequest.options.body.get("model"), "whisper-large-v3-turbo");
    assert.equal(upstreamRequest.options.body.has("language"), false);
    assert.equal(data.language, "hi");
  } finally {
    globalThis.fetch = originalFetch;
  }
});
