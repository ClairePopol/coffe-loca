// Serves /hero/* (the hero background video) with HTTP Range support. Cloudflare's static assets always answer 200
// with the whole file, and Safari on iPhone refuses to play a <video> unless it gets 206 Partial Content.
// Only /hero/* runs through this Worker (assets.run_worker_first in wrangler.jsonc); everything else is served as plain
// static assets, free and unmetered.
export default {
  async fetch(request, env) {
    const asset = await env.ASSETS.fetch(new Request(request.url, { method: "GET" }));
    const headers = new Headers(asset.headers);
    headers.set("Accept-Ranges", "bytes");
    if (asset.ok) headers.set("Cache-Control", "public, max-age=31536000, immutable");
    const range = request.headers.get("Range");
    if (!asset.ok || !range || (request.method !== "GET" && request.method !== "HEAD")) {
      return new Response(request.method === "HEAD" ? null : asset.body, { status: asset.status, headers });
    }
    const body = await asset.arrayBuffer();
    const size = body.byteLength;
    const match = /^bytes=(\d*)-(\d*)$/.exec(range.trim());
    let start = -1;
    let end = -1;
    if (match && (match[1] || match[2])) {
      if (match[1] === "") { start = Math.max(0, size - Number(match[2])); end = size - 1; }
      else { start = Number(match[1]); end = match[2] === "" ? size - 1 : Math.min(Number(match[2]), size - 1); }
    }
    if (start < 0 || start > end || start >= size) {
      headers.set("Content-Range", `bytes */${size}`);
      return new Response(null, { status: 416, headers });
    }
    headers.set("Content-Range", `bytes ${start}-${end}/${size}`);
    headers.set("Content-Length", String(end - start + 1));
    return new Response(request.method === "HEAD" ? null : body.slice(start, end + 1), { status: 206, headers });
  },
};
