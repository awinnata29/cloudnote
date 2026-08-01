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

  const salt = new Uint8Array(saltHex.match(/.{1,2}/g).map((byte) => parseInt(byte, 16)));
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

function validatePin(pin) {
  return /^\d{4,12}$/.test(pin);
}

export async function onRequestPost(context) {
  try {
    const body = await context.request.json();
    const title = String(body.title ?? "").trim().slice(0, 120);
    const content = String(body.content ?? "");
    const pin = String(body.pin ?? "").trim();

    if (!content.trim()) return json({ error: "Teks tidak boleh kosong." }, 400);
    if (content.length > 100000) return json({ error: "Teks maksimal 100.000 karakter." }, 413);
    if (!validatePin(pin)) return json({ error: "PIN harus 4–12 digit angka." }, 400);

    const salt = crypto.getRandomValues(new Uint8Array(16));
    const saltHex = bytesToHex(salt);
    const pinHash = await hashPin(pin, saltHex);

    let id;
    for (let attempt = 0; attempt < 5; attempt += 1) {
      id = randomId();
      const exists = await context.env.DB.prepare(
        "SELECT id FROM shared_notes WHERE id = ?"
      ).bind(id).first();
      if (!exists) break;
    }

    await context.env.DB.prepare(
      `INSERT INTO shared_notes (id, title, content, pin_hash, pin_salt)
       VALUES (?, ?, ?, ?, ?)`
    ).bind(id, title, content, pinHash, saltHex).run();

    const origin = new URL(context.request.url).origin;
    return json({ id, url: `${origin}/?share=${encodeURIComponent(id)}` }, 201);
  } catch (error) {
    console.error(error);
    return json({ error: "Gagal membuat link share." }, 500);
  }
}

export function onRequest() {
  return json({ error: "Metode tidak diizinkan." }, 405);
}
