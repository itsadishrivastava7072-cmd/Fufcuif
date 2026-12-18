import { handleRequest } from "../proxy/worker.js";

export const config = {
  api: {
    bodyParser: false
  }
};

async function readBody(request, limit) {
  const chunks = [];
  let size = 0;
  for await (const chunk of request) {
    size += chunk.length;
    if (size > limit) throw new Error("Request body is too large.");
    chunks.push(chunk);
  }
  return Buffer.concat(chunks);
}

export default async function handler(request, response) {
  const endpoint = request.query?.endpoint;
  if (endpoint !== "chat" && endpoint !== "transcribe" && endpoint !== "health") {
    response.status(404).json({ error: "Not found." });
    return;
  }
  try {
    const url = new URL(request.url, `https://${request.headers.host || "localhost"}`);
    url.pathname = `/${endpoint}`;
    const headers = new Headers(request.headers);
    headers.delete("host");
    const body = request.method === "GET" || request.method === "HEAD"
      ? undefined
      : await readBody(request, endpoint === "transcribe" ? 22 * 1024 * 1024 : 600 * 1024);
    const proxyRequest = new Request(url, {
      method: request.method,
      headers,
      body,
      duplex: "half"
    });
    const result = await handleRequest(proxyRequest, {
      GROQ_API_KEY: process.env.GROQ_API_KEY,
      ALLOWED_ORIGINS: process.env.ALLOWED_ORIGINS
    });
    response.status(result.status);
    result.headers.forEach((value, key) => response.setHeader(key, value));
    response.send(Buffer.from(await result.arrayBuffer()));
  } catch (error) {
    const tooLarge = error.message === "Request body is too large.";
    response.status(tooLarge ? 413 : 502)
      .json({ error: tooLarge ? error.message : "The AI proxy could not complete the request." });
  }
}
