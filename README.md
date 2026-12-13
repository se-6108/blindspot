# BLINDSPOT — Platform Jurnalisme Data Kabupaten Kapuas Hulu (6108)

Platform analisis indikator strategis, perbandingan 16 wilayah Kalimantan Barat & Nasional, eksplorasi tren historis, jurnalisme data investigatif, serta integrasi **Web API BPS v1** dan **AI Policy Analyzer**.

## Arsitektur

- **Frontend**: React + Vite + TypeScript + Tailwind CSS (siap deploy di subpath **GitHub Pages**).
- **Database & Autentikasi**: **Supabase** (PostgreSQL + Strict Row Level Security + Email/Password Admin Auth).
- **Serverless API**: **Supabase Edge Functions** (`ai-analyze-chart`, `ai-generate-article`, `bps-proxy`, `ai-scrape-bps`).

## Panduan Migrasi & Deployment (Supabase + GitHub Pages)

Ikuti panduan lengkap langkah demi langkah dari nol sampai live di:
- **[`docs/TUTORIAL_MIGRASI_SUPABASE_GITHUB_PAGES.md`](./docs/TUTORIAL_MIGRASI_SUPABASE_GITHUB_PAGES.md)**

## Pengembangan Lokal

```bash
npm install
cp .env.example .env.local
# Isi VITE_SUPABASE_URL dan VITE_SUPABASE_ANON_KEY (atau kosongkan untuk mode pratinjau lokal)
npm run dev
```

Untuk menguji build subpath GitHub Pages secara lokal:

```bash
VITE_BASE_PATH="/nama-repo-anda/" npm run build
```
