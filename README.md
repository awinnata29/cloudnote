# CloudNote

Notepad online gratis untuk Cloudflare Pages, dengan:

- Autosave ke `localStorage` perangkat.
- Share teks melalui link.
- PIN berbeda untuk setiap link share.
- PIN tidak disimpan langsung; server menyimpan hash PBKDF2-SHA256.
- Backend Cloudflare Pages Functions.
- Database Cloudflare D1.

## Deploy melalui GitHub + Cloudflare Pages

### 1. Upload proyek ke GitHub

```bash
git init
git add .
git commit -m "Initial CloudNote"
git branch -M main
git remote add origin https://github.com/USERNAME/NAMA-REPO.git
git push -u origin main
```

### 2. Buat database D1

Di terminal yang sudah login ke Cloudflare:

```bash
npm install
npx wrangler login
npx wrangler d1 create cloudnote-db
```

Cloudflare akan memberikan `database_id`. Salin nilainya lalu ganti:

```json
"database_id": "GANTI_DENGAN_DATABASE_ID_D1"
```

pada `wrangler.jsonc`.

### 3. Buat tabel database

```bash
npx wrangler d1 execute cloudnote-db --remote --file=./schema.sql
```

### 4. Push perubahan konfigurasi

```bash
git add .
git commit -m "Configure D1"
git push
```

### 5. Hubungkan ke Cloudflare Pages

1. Cloudflare Dashboard → **Workers & Pages**.
2. Pilih **Create application** → **Pages** → impor repository GitHub.
3. Framework preset: **None**.
4. Build command: kosongkan.
5. Build output directory: `public`.
6. Deploy.

Jika binding dari `wrangler.jsonc` belum terbaca, buka proyek Pages → **Settings → Bindings → Add binding → D1 database**:

- Variable name: `DB`
- D1 database: `cloudnote-db`

Lalu lakukan redeploy.

## Menjalankan lokal

```bash
npm install
npx wrangler d1 execute cloudnote-db --local --file=./schema.sql
npx wrangler pages dev public
```

Buka alamat lokal yang ditampilkan Wrangler.

## Catatan keamanan

- Share bersifat read-only.
- Batas isi catatan adalah 100.000 karakter.
- PIN harus 4–12 digit.
- Sebaiknya kirim link dan PIN melalui kanal berbeda.
- Untuk aplikasi publik berskala besar, tambahkan Turnstile/rate limiting agar API tidak disalahgunakan.
