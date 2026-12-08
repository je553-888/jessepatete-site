/* ==========================================================
   jessepatete.com Worker
   Serves the site from the static files, plus a small API for the
   Play page's pixel board:

   GET  /api/posts?cursor=…      approved drawings, newest first
   POST /api/posts               a visitor submits a drawing (waits for approval)
   GET  /api/admin/pending       drawings waiting for approval   (needs ADMIN_KEY)
   POST /api/admin/approve {id}  show a drawing on the board     (needs ADMIN_KEY)
   POST /api/admin/delete  {id}  remove a drawing                (needs ADMIN_KEY)

   Storage: the BOARD KV namespace. ADMIN_KEY is a secret set in the
   Cloudflare dashboard (Worker > Settings > Variables and Secrets).
   ========================================================== */

const SIZES = [16, 32, 64];         // drawings are 16, 32 or 64 pixels square
const MAX_NAME = 24;
const MAX_CAPTION = 80;
const PAGE = 24;                    // drawings per page on the board
const WAIT_SECONDS = 60;            // one post per minute from the same visitor

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (!url.pathname.startsWith("/api/")) return env.ASSETS.fetch(request);
    try {
      return await api(request, env, url);
    } catch (e) {
      return json({ error: "Something went wrong." }, 500);
    }
  }
};

async function api(request, env, url) {
  const path = url.pathname;
  const method = request.method;
  if (!env.BOARD) return json({ error: "The board isn't set up yet." }, 503);

  if (path === "/api/posts" && method === "GET") return listPosts(env, "approved:", url.searchParams.get("cursor"));
  if (path === "/api/posts" && method === "POST") return createPost(request, env);

  if (path.startsWith("/api/admin/")) {
    if (!isAdmin(request, env)) return json({ error: "Wrong key." }, 401);
    if (path === "/api/admin/pending" && method === "GET") return listPosts(env, "pending:", url.searchParams.get("cursor"), 100);
    if (path === "/api/admin/approved" && method === "GET") return listPosts(env, "approved:", url.searchParams.get("cursor"), 100);
    const body = await request.json().catch(() => ({}));
    const id = typeof body.id === "string" && /^[0-9a-z-]{10,40}$/.test(body.id) ? body.id : null;
    if (!id) return json({ error: "Missing id." }, 400);
    if (path === "/api/admin/approve" && method === "POST") {
      const value = await env.BOARD.get("pending:" + id);
      if (!value) return json({ error: "Not found." }, 404);
      await env.BOARD.put("approved:" + id, value);
      await env.BOARD.delete("pending:" + id);
      return json({ ok: true });
    }
    if (path === "/api/admin/delete" && method === "POST") {
      await env.BOARD.delete("pending:" + id);
      await env.BOARD.delete("approved:" + id);
      return json({ ok: true });
    }
  }
  return json({ error: "Not found." }, 404);
}

async function listPosts(env, prefix, cursor, limit = PAGE) {
  const page = await env.BOARD.list({ prefix, limit, cursor: cursor || undefined });
  const posts = (await Promise.all(page.keys.map(async (k) => {
    const v = await env.BOARD.get(k.name, "json");
    return v ? { id: k.name.slice(prefix.length), ...v } : null;
  }))).filter(Boolean);
  return json({ posts, cursor: page.list_complete ? null : page.cursor });
}

async function createPost(request, env) {
  const ip = request.headers.get("CF-Connecting-IP") || "unknown";
  const limitKey = "wait:" + (await hash(ip));
  if (await env.BOARD.get(limitKey)) return json({ error: "One drawing a minute, please. Try again soon." }, 429);

  const body = await request.json().catch(() => null);
  if (!body || !Array.isArray(body.pixels) || !SIZES.some((n) => n * n === body.pixels.length)) return json({ error: "That drawing didn't come through." }, 400);
  const pixels = body.pixels.map((p) => (typeof p === "string" && /^#[0-9a-f]{6}$/i.test(p) ? p.toLowerCase() : null));
  if (pixels.filter(Boolean).length < 3) return json({ error: "Draw a little more first." }, 400);
  const name = clean(body.name, MAX_NAME) || "anonymous";
  const caption = clean(body.caption, MAX_CAPTION);

  // Newest first: keys sort by an upside-down timestamp
  const now = Date.now();
  const id = String(9999999999999 - now).padStart(13, "0") + "-" + Math.random().toString(36).slice(2, 8);
  await env.BOARD.put("pending:" + id, JSON.stringify({ pixels: pack(pixels), name, caption, at: now }));
  await env.BOARD.put(limitKey, "1", { expirationTtl: WAIT_SECONDS });
  return json({ ok: true, pending: true }, 201);
}

// Store pixels compactly: a list of colours plus one index per pixel
function pack(pixels) {
  const colours = [];
  const index = pixels.map((p) => {
    if (!p) return -1;
    let i = colours.indexOf(p);
    if (i < 0) { colours.push(p); i = colours.length - 1; }
    return i;
  });
  return { colours, index };
}

function clean(text, max) {
  if (typeof text !== "string") return "";
  return text.replace(/[\u0000-\u001f\u007f<>]/g, "").replace(/\s+/g, " ").trim().slice(0, max);
}

function isAdmin(request, env) {
  const given = (request.headers.get("Authorization") || "").replace(/^Bearer /, "");
  const want = env.ADMIN_KEY || "";
  if (!want || given.length !== want.length) return false;
  let diff = 0;
  for (let i = 0; i < want.length; i++) diff |= given.charCodeAt(i) ^ want.charCodeAt(i);
  return diff === 0;
}

async function hash(text) {
  const d = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text));
  return [...new Uint8Array(d)].slice(0, 12).map((b) => b.toString(16).padStart(2, "0")).join("");
}

function json(data, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store" }
  });
}
