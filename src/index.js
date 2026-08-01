const JSON_HEADERS = {
  "content-type": "application/json; charset=utf-8",
  "cache-control": "no-store",
};

const encoder = new TextEncoder();

function json(data, status = 200) {
  return new Response(JSON.stringify(data), { status, headers: JSON_HEADERS });
}

function bytesToHex(bytes) {
  return [...new Uint8Array(bytes)]
    .map((byte) => byte.toString(16).padStart(2, "0"))
    .join("");
}

function randomId(length = 12) {
  const alphabet = "abcdefghijkmnopqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  const bytes = crypto.getRandomValues(new Uint8Array(length));
  return [...bytes].map((byte) => alphabet[byte % alphabet.length]).join("");
}

async function hashPin(pin, saltHex) {
  const key = await crypto.subtle.importKey(
    "raw",
    encoder.encode(pin),
    "PBKDF2",
    false,
    ["deriveBits"]
  );

  const pairs = saltHex.match(/.{1,2}/g);
  if (!pairs) throw new Error("Salt PIN tidak valid.");
  const salt = new Uint8Array(pairs.map((byte) => Number.parseInt(byte, 16)));
  const bits = await crypto.subtle.deriveBits(
    {
      name: "PBKDF2",
      hash: "SHA-256",
      salt,
      iterations: 120000,
    },
    key,
    256
  );

  return bytesToHex(bits);
}

function safeEqual(a, b) {
  if (a.length !== b.length) return false;
  let result = 0;
  for (let i = 0; i < a.length; i += 1) {
    result |= a.charCodeAt(i) ^ b.charCodeAt(i);
  }
  return result === 0;
}

function validatePin(pin) {
  return /^\d{4,12}$/.test(pin);
}

async function createShare(request, env) {
  try {
    const body = await request.json();
    const title = String(body.title ?? "").trim().slice(0, 120);
    const content = String(body.content ?? "");
    const pin = String(body.pin ?? "").trim();

    if (!content.trim()) return json({ error: "Teks tidak boleh kosong." }, 400);
    if (content.length > 100000) {
      return json({ error: "Teks maksimal 100.000 karakter." }, 413);
    }
    if (!validatePin(pin)) {
      return json({ error: "PIN harus 4–12 digit angka." }, 400);
    }

    const saltHex = bytesToHex(crypto.getRandomValues(new Uint8Array(16)));
    const pinHash = await hashPin(pin, saltHex);

    let id = "";
    for (let attempt = 0; attempt < 5; attempt += 1) {
      const candidate = randomId();
      const exists = await env.DB.prepare(
        "SELECT id FROM shared_notes WHERE id = ?"
      ).bind(candidate).first();
      if (!exists) {
        id = candidate;
        break;
      }
    }

    if (!id) return json({ error: "Gagal membuat ID catatan." }, 500);

    await env.DB.prepare(
      `INSERT INTO shared_notes (id, title, content, pin_hash, pin_salt)
       VALUES (?, ?, ?, ?, ?)`
    ).bind(id, title, content, pinHash, saltHex).run();

    const origin = new URL(request.url).origin;
    return json({ id, url: `${origin}/?share=${encodeURIComponent(id)}` }, 201);
  } catch (error) {
    console.error("createShare", error);
    return json({ error: "Gagal membuat link share." }, 500);
  }
}

async function unlockShare(request, env, id) {
  try {
    const body = await request.json();
    const pin = String(body.pin ?? "").trim();

    const note = await env.DB.prepare(
      `SELECT title, content, pin_hash, pin_salt, created_at
       FROM shared_notes
       WHERE id = ? AND (expires_at IS NULL OR expires_at > CURRENT_TIMESTAMP)`
    ).bind(id).first();

    if (!note) return json({ error: "Link atau PIN salah." }, 404);

    const candidate = await hashPin(pin, note.pin_salt);
    if (!safeEqual(candidate, note.pin_hash)) {
      return json({ error: "Link atau PIN salah." }, 401);
    }

    return json({
      title: note.title,
      content: note.content,
      createdAt: note.created_at,
    });
  } catch (error) {
    console.error("unlockShare", error);
    return json({ error: "Gagal membuka catatan." }, 500);
  }
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);

    if (url.pathname === "/api/share") {
      if (request.method !== "POST") {
        return json({ error: "Metode tidak diizinkan." }, 405);
      }
      return createShare(request, env);
    }

    const match = url.pathname.match(/^\/api\/share\/([^/]+)$/);
    if (match) {
      if (request.method !== "POST") {
        return json({ error: "Metode tidak diizinkan." }, 405);
      }
      return unlockShare(request, env, decodeURIComponent(match[1]));
    }

    return env.ASSETS.fetch(request);
  },
};
