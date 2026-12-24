import branded from "./wolf-branded-worker.js";
import { WOLF_THEME_CSS } from "./branding/wolf-self-hosted-theme.js";

// MASTER YOUSEF WOLF self-hosted entry.
// Adds the dark-gold theme to HTML responses only. Routes, auth and data stay unchanged.
export default {
  async fetch(request, env, ctx) {
    const response = await branded.fetch(request, env, ctx);
    if (response.status === 101 || !response.body) return response;
    const contentType = (response.headers.get("content-type") || "").toLowerCase();
    if (!contentType.includes("text/html")) return response;

    let body = await response.text();
    if (/id="wolf-self-hosted-theme"/.test(body)) return new Response(body, response);

    const themeStyle = '<style id="wolf-self-hosted-theme">' + WOLF_THEME_CSS + "</style>";
    body = /<\/head>/i.test(body)
      ? body.replace(/<\/head>/i, themeStyle + "</head>")
      : "<head>" + themeStyle + "</head>" + body;

    const headers = new Headers(response.headers);
    headers.delete("content-length");
    headers.delete("content-encoding");
    headers.delete("etag");
    headers.delete("last-modified");
    headers.set("content-type", "text/html; charset=utf-8");
    headers.set("cache-control", "no-store");
    return new Response(body, { status: response.status, statusText: response.statusText, headers });
  }
};
