# Panduan Lengkap Migrasi ke Supabase & Deploy ke GitHub Pages

Panduan ini disusun langkah demi langkah untuk memigrasikan **BLINDSPOT — Data Journalism Platform Kabupaten Kapuas Hulu (6108)** ke **Supabase** (PostgreSQL + Row Level Security + Auth Email/Password + 4 Edge Functions) dan men-deploy frontend secara otomatis ke **GitHub Pages** pada subpath repositori (`https://<username>.github.io/<nama-repo>/`).

---

## Ringkasan Arsitektur Produksi

- **Frontend (Static SPA)**: Vite + React di-host gratis di **GitHub Pages** via GitHub Actions (`.github/workflows/deploy-gh-pages.yml`).
- **Database & Auth**: **Supabase PostgreSQL** dengan 5 tabel (`admins`, `regions`, `indicators`, `articles`, `brand_settings`) yang dilindungi **Row Level Security (RLS)** ketat + **Supabase Auth (Email & Password)**.
- **Backend AI & Web API BPS**: **4 Supabase Edge Functions (Deno)** sehingga seluruh API Key (`GEMINI_API_KEY`, `GROQ_API_KEY`, `OPENROUTER_API_KEY`, `BPS_API_KEY`) tetap tersembunyi aman di sisi server Supabase, tidak pernah bocor ke browser:
  1. `ai-analyze-chart` — Analisis grafik & rekomendasi kebijakan (publik, CORS allowlisted).
  2. `ai-generate-article` — Generator artikel investigasi data (khusus Admin terverifikasi).
  3. `bps-proxy` — Proxy katalog & dekoder tabel dinamis Web API BPS v1 (khusus Admin terverifikasi).
  4. `ai-scrape-bps` — Scraper multi-tahun & indikator baru berbasis Web API BPS + audit bukti (khusus Admin terverifikasi).

---

## Prasyarat

Pastikan di komputer Anda sudah terpasang:
- **Node.js v20 atau v22+** (`node -v`)
- **Git** (`git --version`)
- Akun **GitHub** (https://github.com)
- Akun **Supabase** gratis (https://supabase.com)
- Minimal 1 API Key AI (disarankan **Gemini API Key** dari https://aistudio.google.com/apikey dan/atau **Groq API Key** dari https://console.groq.com/keys) + **BPS Web API Key** (https://webapi.bps.go.id).

---

## Langkah 1 — Buat Proyek Supabase Baru

1. Login ke [Supabase Dashboard](https://supabase.com/dashboard) dan klik **New project**.
2. Isi konfigurasi:
   - **Name**: `blindspot-kapuas-hulu` (bebas).
   - **Database Password**: Buat password kuat dan simpan di password manager.
   - **Region**: Pilih **Southeast Asia (Singapore)** (`ap-southeast-1`) agar koneksi paling cepat dari Indonesia.
3. Tunggu 1–2 menit hingga proyek selesai dibuat.
4. Buka menu **Project Settings** (ikon gerigi kiri bawah) -> **API**, lalu salin dan catat 3 nilai ini:
   - **Project URL** (`https://xxxxxxxxxxxx.supabase.co`) -> nanti dipakai untuk `VITE_SUPABASE_URL`
   - **Project Ref** (bagian `xxxxxxxxxxxx` dari URL proyek) -> nanti dipakai saat `supabase link`
   - **Publishable / anon public key** (`eyJhbGciOi...`) -> nanti dipakai untuk `VITE_SUPABASE_ANON_KEY`

> **PENTING**: Jangan pernah memasukkan `service_role` key ke `.env` frontend atau GitHub Actions! Frontend hanya boleh memakai `anon public key`.

---

## Langkah 2 — Jalankan Skema Database & Keamanan RLS

1. Di Supabase Dashboard, buka menu **SQL Editor** -> klik **New query**.
2. Buka file **`supabase/migrations/001_init_schema.sql`** di repositori ini, salin **seluruh isinya**, lalu tempel ke SQL Editor.
3. Klik tombol **Run** (atau tekan `Ctrl+Enter`).
4. Pastikan muncul pesan `Success. No rows returned`.
5. Verifikasi di menu **Table Editor**: pastikan 5 tabel berikut sudah muncul dan semuanya memiliki status **RLS Enabled**:
   - `admins`
   - `regions`
   - `indicators`
   - `articles`
   - `brand_settings`

---

## Langkah 3 — Buat Akun Admin (Email & Password)

1. Di Supabase Dashboard, buka menu **Authentication** -> **Users**.
2. Klik **Add user** -> pilih **Create new user**.
3. Masukkan:
   - **Email**: `lulzec6108@gmail.com` (atau email admin pilihan Anda).
   - **Password**: Buat password admin yang kuat.
   - **Centang** opsi **Auto Confirm User** agar langsung aktif tanpa perlu klik link verifikasi email.
4. Klik **Create user**.
5. **Wajib — Daftarkan user tersebut ke tabel `public.admins`** agar bisa menyimpan data dan mengakses fitur Admin Edge Functions:
   - Buka kembali **SQL Editor** -> **New query**, jalankan perintah ini (sesuaikan email jika Anda memakai email lain):

```sql
INSERT INTO public.admins (user_id, email, role)
SELECT id, email, 'admin'
FROM auth.users
WHERE lower(email) = 'lulzec6108@gmail.com'
ON CONFLICT (user_id) DO NOTHING;

-- Cek hasilnya (harus muncul 1 baris):
SELECT * FROM public.admins;
```

6. *(Opsional tapi disarankan untuk keamanan)*: Buka **Authentication** -> **Providers** -> **Email**, Anda dapat mematikan **Allow new users to sign up** jika tidak ingin publik mendaftar akun sendiri (akun admin baru cukup dibuat manual lewat dashboard Supabase + query `INSERT INTO public.admins` di atas).

---

## Langkah 4 — Set Secrets & Deploy 4 Supabase Edge Functions

Buka terminal di folder root proyek Anda, lalu jalankan perintah berikut secara berurutan:

### 4.1 Login & Hubungkan Proyek Supabase CLI

```bash
npx supabase login
npx supabase link --project-ref <PROJECT_REF_ANDA>
```

*(Ganti `<PROJECT_REF_ANDA>` dengan ID proyek 20 huruf dari URL Supabase Anda, misalnya `abcdefghijklmno12345`.)*

### 4.2 Pasang Secrets Server (API Key & Origin GitHub Pages)

Ganti `<USERNAME_GITHUB>` dengan username GitHub Anda (huruf kecil, **tanpa** garis miring `/` di akhir dan **tanpa** nama repo — cukup domain origin-nya saja):

```bash
npx supabase secrets set \
  ALLOWED_ORIGINS="https://<USERNAME_GITHUB>.github.io" \
  GEMINI_API_KEY="AIzaSy_ISI_GEMINI_KEY_ANDA" \
  BPS_API_KEY="ISI_BPS_WEBAPI_KEY_ANDA"
```

Jika Anda juga ingin menambahkan provider AI cadangan otomatis (auto-cascade saat kuota harian habis), tambahkan yang Anda miliki:

```bash
npx supabase secrets set \
  GROQ_API_KEY="gsk_ISI_GROQ_KEY_ANDA" \
  OPENROUTER_API_KEY="sk-or-v1-ISI_OPENROUTER_KEY_ANDA"
```

> **Catatan tentang Token Router / API yang mewajibkan IP Whitelist**:
> Supabase Edge Functions berjalan di infrastruktur cloud serverless dengan alamat IP keluar yang dinamis (berubah-ubah). Karena itu, penyedia API yang mewajibkan IP whitelist `/24`–`/32` (seperti key "Never expires" di Token Router) tidak cocok dipakai di Edge Functions. Gunakan **Gemini API Key**, **Groq API Key**, **OpenRouter API Key**, atau **DeepSeek API Key** yang tidak mengunci IP.

### 4.3 Deploy Seluruh Edge Functions

#### Cara Paling Mudah (1-Klik via GitHub Actions — Tanpa Terminal & Tanpa Install Node.js)

Repositori ini sudah menyertakan workflow otomatis **`.github/workflows/deploy-supabase-functions.yml`**:
1. Buka [https://supabase.com/dashboard/account/tokens](https://supabase.com/dashboard/account/tokens) → klik **Generate new token** (beri nama misalnya `github-deploy`) → **salin tokennya**.
2. Di repositori GitHub Anda, buka **Settings → Secrets and variables → Actions → New repository secret**:
   - Name: `SUPABASE_ACCESS_TOKEN`
   - Secret: tempel token Supabase yang baru dibuat *(pastikan `VITE_SUPABASE_URL` juga sudah diisi di sini agar Project ID terbaca otomatis)*.
3. Buka tab **Actions** di GitHub → klik **Deploy Supabase Edge Functions** → klik **Run workflow** → **Run workflow**.
4. Tunggu ~1 menit sampai centang hijau — seluruh 5 Edge Functions otomatis aktif!

#### Cara Alternatif (via Terminal Lokal)

```bash
npx supabase functions deploy ai-analyze-chart --no-verify-jwt
npx supabase functions deploy ai-generate-article --no-verify-jwt
npx supabase functions deploy bps-proxy --no-verify-jwt
npx supabase functions deploy ai-scrape-bps --no-verify-jwt
npx supabase functions deploy keep-alive --no-verify-jwt
```

> **Mengapa pakai `--no-verify-jwt`?**
> Flag ini hanya agar permintaan *preflight* browser (`OPTIONS`) tidak terblokir CORS di gateway sebelum sampai ke kode fungsi (dan agar `keep-alive` bisa dipanggil otomatis oleh GitHub Actions / cron gratis). Validasi keamanan sesungguhnya tetap berjalan ketat di dalam kode `ai-generate-article`, `bps-proxy`, dan `ai-scrape-bps` lewat `requireAdmin(req)` yang memverifikasi token JWT Supabase Auth **dan** mengecek keberadaan user di tabel `public.admins`.

Verifikasi di Supabase Dashboard -> menu **Edge Functions**: pastikan kelima fungsi berstatus **Active**.

---

## Langkah 5 — Uji Lokal Sebelum Push (Opsional, Sangat Disarankan)

1. Salin `.env.example` menjadi `.env.local`:
   ```bash
   cp .env.example .env.local
   ```
2. Isi `.env.local` dengan kunci proyek Supabase Anda:
   ```env
   VITE_SUPABASE_URL="https://<PROJECT_REF>.supabase.co"
   VITE_SUPABASE_ANON_KEY="eyJhbGciOi..."
   ```
3. Jalankan tes build subpath untuk memastikan tidak ada error:
   ```bash
   npm install
   VITE_BASE_PATH="/blindspot-kapuas-hulu/" npm run build
   ```
4. Pastikan file `.env.local` **tidak** muncul saat menjalankan `git status` (sudah otomatis diabaikan oleh `.gitignore`).

---

## Langkah 6 — Push Kode ke Repositori GitHub

1. Buat repositori baru di GitHub (misalnya bernama `blindspot-kapuas-hulu`, **Public** agar GitHub Pages gratis aktif). Jangan centang "Add a README" jika ingin langsung push dari folder proyek ini.
2. Di terminal folder proyek Anda, jalankan:

```bash
git init
git branch -M main
git add .
git status
# Pastikan TIDAK ADA file .env / .env.local yang ikut ter-stage!

git commit -m "Migrate to Supabase and configure GitHub Pages deployment"
git remote add origin https://github.com/<USERNAME_GITHUB>/<NAMA_REPO>.git
git push -u origin main
```

---

## Langkah 7 — Atur GitHub Secrets & Aktifkan GitHub Pages

1. Buka repositori Anda di GitHub -> klik tab **Settings**.
2. Di sidebar kiri, pilih **Secrets and variables** -> **Actions**.
3. Klik **New repository secret** dan tambahkan **2 secret** berikut:
   - Name: `VITE_SUPABASE_URL` -> Value: `https://<PROJECT_REF>.supabase.co`
   - Name: `VITE_SUPABASE_ANON_KEY` -> Value: `<anon public key Supabase Anda>`
4. Selanjutnya di sidebar kiri, klik **Pages**.
5. Pada bagian **Build and deployment -> Source**, ubah dari *Deploy from a branch* menjadi **GitHub Actions**.
6. Buka tab **Actions** di repositori GitHub Anda -> klik workflow **Deploy BLINDSPOT to GitHub Pages** -> klik **Run workflow** -> **Run workflow** (atau lakukan commit baru ke `main`).
7. Tunggu ~1–2 menit sampai tahap `build` dan `deploy` berubah menjadi centang hijau. URL live Anda akan muncul di halaman workflow, dengan format:
   ```
   https://<USERNAME_GITHUB>.github.io/<NAMA_REPO>/
   ```

---

## Langkah 8 — Login Admin & Sinkronisasi Dataset Awal (1-Klik)

Saat pertama kali dibuka, tabel Supabase masih kosong sehingga aplikasi menampilkan data bawaan lokal secara otomatis. Untuk mengisi database Supabase Anda dengan seluruh data awal Kapuas Hulu (16 wilayah, seluruh indikator strategis, artikel jurnalisme data, dan konfigurasi brand):

1. Buka halaman Admin khusus di `https://<USERNAME_GITHUB>.github.io/<NAMA_REPO>/admin` (tombol Admin disembunyikan dari halaman utama publik agar tampilan lebih bersih, dan halaman `/admin` tampil penuh tanpa pop-up agar pengelolaan data lebih lega).
2. Login menggunakan **Email & Password** yang Anda buat pada Langkah 3.
3. Masuk ke tab **Sinkronisasi Supabase** (tab paling kanan di Studio Admin).
4. Klik tombol **Sinkronkan Dataset & Artikel ke Supabase**.
5. Tunggu beberapa detik hingga muncul notifikasi sukses.
6. **Refresh browser** -> cek Supabase Dashboard -> **Table Editor** -> seluruh tabel (`regions`, `indicators`, `articles`, `brand_settings`) kini sudah terisi dan tersinkronisasi penuh!

---

## Langkah 9 — Modul Anti-Sleep Supabase (Keep-Alive Otomatis)

Pada paket **Supabase Free Tier**, database otomatis masuk mode *paused/sleep* jika tidak ada query sama sekali selama **7 hari berturut-turut**. Repositori ini sudah dilengkapi **Modul Anti-Sleep 3 lapis** agar database tetap aktif 24/7 secara gratis:

1. **Jalankan migrasi heartbeat (Opsional tapi disarankan)**:
   - Di Supabase **SQL Editor**, salin dan jalankan file **`supabase/migrations/002_keepalive_heartbeat.sql`**.
   - File ini membuat tabel 1 baris (`public.keepalive_heartbeat`) dan fungsi RPC `record_keepalive_ping()` yang dibatasi maksimal 1 kali update per 5 menit (aman dari spam dan tidak akan pernah membengkakkan kuota storage).
2. **Pastikan Edge Function `keep-alive` sudah ter-deploy** (dari Langkah 4.3).
3. **Jadwal Otomatis via GitHub Actions (Sudah Aktif Begitu Di-push)**:
   - File **`.github/workflows/supabase-keepalive.yml`** akan otomatis mengirim ping ringan ke Edge Function `keep-alive` dan PostgREST PostgreSQL **setiap 3 hari sekali pukul 10:00 WIB** menggunakan 2 secret GitHub yang sudah Anda pasang (`VITE_SUPABASE_URL` & `VITE_SUPABASE_ANON_KEY`).
   - Untuk mengetes langsung: buka tab **Actions** di GitHub -> pilih **Supabase Database Keep-Alive** -> klik **Run workflow**.
4. **Uji Ping 1-Klik di Konsol Admin**:
   - Di aplikasi live -> buka **Admin -> Sinkronisasi Supabase -> Modul Anti-Sleep Database** -> klik **Uji Ping Database Sekarang** untuk melihat latensi, waktu ping terakhir, dan jumlah heartbeat.
5. **Tips Tambahan (Jaga-Jaga Batas 60 Hari GitHub Actions)**:
   - GitHub Actions otomatis menonaktifkan jadwal `cron` jika sebuah repositori tidak menerima commit baru selama **60 hari**.
   - Jika Anda jarang update kode, cukup daftar akun gratis di **cron-job.org** atau **UptimeRobot**, klik **Salin URL Endpoint Cron** di Konsol Admin (`https://<PROJECT_REF>.supabase.co/functions/v1/keep-alive?source=external-cron`), lalu jadwalkan `GET` setiap 3–5 hari sekali (tanpa perlu header rahasia).

---

## Checklist Verifikasi Setelah Live

- [ ] Halaman utama terbuka mulus di `https://<username>.github.io/<nama-repo>/` tanpa error 404 pada aset maupun foto avatar penulis artikel (**Fayadh Abiyyi**).
- [ ] Pengguna umum (tanpa login) bisa membaca indikator, grafik perbandingan wilayah, artikel, dan menjalankan **Analisa AI** pada grafik.
- [ ] Pengguna umum **tidak** melihat tombol tulis artikel & **tidak** bisa mengubah data di Supabase (ditolak otomatis oleh RLS).
- [ ] Login Admin (Email & Password) berhasil di Konsol Admin dan menampilkan status **Sesi Admin Aktif**.
- [ ] Edit / tambah indikator, tulis artikel AI investigasi, **Explorer Web API BPS**, dan **Scraper BPS Multi-Tahun** berjalan lancar dan tersimpan permanen setelah refresh halaman.
- [ ] Workflow **Supabase Database Keep-Alive** sukses hijau saat dijalankan manual di tab **Actions** GitHub.

---

## Troubleshooting Cepat

| Gejala | Penyebab Utama | Solusi Cepat |
| --- | --- | --- |
| Error `Origin tidak diizinkan` / CORS di Console Browser | Secret `ALLOWED_ORIGINS` di Supabase belum diset atau masih pakai trailing slash `/` / subpath repo | Jalankan ulang: `npx supabase secrets set ALLOWED_ORIGINS="https://<username>.github.io"` (tanpa nama repo dan tanpa `/` di akhir). |
| Login berhasil tapi muncul *"Akun belum terdaftar pada tabel admins"* | User sudah ada di `auth.users`, tapi belum dimasukkan ke `public.admins` | Jalankan ulang query `INSERT INTO public.admins ...` dari Langkah 3 di Supabase SQL Editor. |
| Analisa AI / Generator Artikel / Scraper gagal (503) | API key AI atau `BPS_API_KEY` belum dipasang di Supabase Secrets | Cek daftar secret dengan `npx supabase secrets list`, lalu set ulang dengan `npx supabase secrets set GEMINI_API_KEY=... BPS_API_KEY=...`. |
| Ingin melihat log error Edge Function secara real-time | Debugging runtime Deno di Supabase | Jalankan `npx supabase functions logs ai-analyze-chart` atau buka Supabase Dashboard -> **Edge Functions** -> pilih fungsi -> tab **Logs**. |
| Halaman blank putih saat pertama buka GitHub Pages | Workflow deploy dijalankan sebelum `VITE_SUPABASE_URL` & `VITE_SUPABASE_ANON_KEY` diisi | Tambahkan kedua secret di GitHub Repository Settings -> Actions -> Secrets, lalu re-run workflow di tab **Actions**. |
| Menambah Admin kedua | Tim redaksi bertambah | Buat user baru di **Authentication -> Users**, lalu jalankan query `INSERT INTO public.admins ...` dengan email user baru tersebut. |
