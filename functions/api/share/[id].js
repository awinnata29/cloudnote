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

async function hashPin(pin, saltHex) {
  const key = await crypto.subtle.importKey(
    "raw",
    encoder.encode(pin),
    "PBKDF2",
    false,
    ["deriveBits"]
  );
  const salt = new Uint8Array(saltHex.match(/.{1,2}/g).map((byte) => parseInt(byte, 16)));
  const bits = await crypto.subtle.deriveBits(
    { name: "PBKDF2", hash: "SHA-256", salt, iterations: 120000 },
    key,
    256
  );
  return bytesToHex(bits);
}

function safeEqual(a, b) {
  if (a.length !== b.length) return false;
  let result = 0;
  for (let i = 0; i < a.length; i += 1) result |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return result === 0;
}

export async function onRequestPost(context) {
  try {
    const id = String(context.params.id ?? "");
    const { pin = "" } = await context.request.json();

    const note = await context.env.DB.prepare(
      `SELECT title, content, pin_hash, pin_salt, created_at
       FROM shared_notes
       WHERE id = ? AND (expires_at IS NULL OR expires_at > CURRENT_TIMESTAMP)`
    ).bind(id).first();

    // Respons sama agar ID valid/tidak valid tidak mudah ditebak.
    if (!note) return json({ error: "Link atau PIN salah." }, 404);

    const candidate = await hashPin(String(pin).trim(), note.pin_salt);
    if (!safeEqual(candidate, note.pin_hash)) {
      return json({ error: "Link atau PIN salah." }, 401);
    }

    return json({
      title: note.title,
      content: note.content,
      createdAt: note.created_at,
    });
  } catch (error) {
    console.error(error);
    return json({ error: "Gagal membuka catatan." }, 500);
  }
}

export function onRequest() {
  return json({ error: "Metode tidak diizinkan." }, 405);
}
