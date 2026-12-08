# ☁️ Panduan Deploy JomGame PWA ke Cloudflare Pages + Functions + KV

Projek ini sedia untuk dijalankan sepenuhnya di atas infrastruktur **Cloudflare Pages** (frontend Vite React) dan **Cloudflare Pages Functions** (backend API + Webhook ToyyibPay) bersama **Cloudflare KV** untuk menyimpan rekod pesanan secara kekal.

---

## 🚀 Kaedah 1: Sambung Terus GitHub di Cloudflare Dashboard (Paling Mudah)

1. Log masuk ke [Cloudflare Dashboard](https://dash.cloudflare.com) > **Workers & Pages** > **Create** > tab **Pages** > **Connect to Git**.
2. Pilih repositori GitHub anda (`KATStudiogithub/JomGame`).
3. Tetapkan konfigurasi binaan (*Build settings*):
   - **Framework preset**: `Vite`
   - **Build command**: `npm run build`
   - **Build output directory**: `dist`
4. Klik **Save and Deploy**. Cloudflare akan membina `dist` dan secara automatik mengaktifkan semua fungsi backend di dalam folder `functions/api/`.

---

## 🗄️ Langkah Penting: Sambungkan Cloudflare KV (`ORDERS_KV`)

Supaya rekod pesanan dan kunci lesen PWA kekal tersimpan:

1. Di Cloudflare Dashboard, buka **Storage & Databases** > **KV** > **Create a namespace** (namakan `ORDERS_KV`).
2. Pergi ke projek Pages anda (`jomgame-pwa`) > **Settings** > **Bindings** (atau **Functions > KV namespace bindings**).
3. Klik **Add** > pilih **KV namespace**:
   - **Variable name**: `ORDERS_KV`
   - **KV namespace**: pilih `ORDERS_KV` yang baru dicipta.
4. *(Pilihan jika guna CLI)*: Jalankan `npx wrangler kv namespace create ORDERS_KV` dan masukkan ID ke dalam `wrangler.toml`.

---

## 🔐 Tetapkan Environment Variables ToyyibPay di Cloudflare

Pergi ke **Settings > Environment variables** pada projek Cloudflare Pages anda dan tambahkan pemboleh ubah berikut (untuk *Production* dan *Preview*):

| Nama Pemboleh Ubah | Nilai |
|---|---|
| `TOYYIBPAY_SECRET_KEY` | Kunci rahsia pedagang daripada portal ToyyibPay anda |
| `TOYYIBPAY_CATEGORY_CODE` | Kod kategori bil daripada ToyyibPay |
| `TOYYIBPAY_SANDBOX` | `true` untuk mod ujian (`dev.toyyibpay.com`) atau `false` untuk live |
| `APP_URL` | *(Pilihan)* URL penuh projek anda, cth. `https://jomgame-pwa.pages.dev` |

> **Nota:** Selepas menambah *Bindings* atau *Environment Variables*, klik **Retry deployment** pada tab **Deployments** supaya tetapan baharu berkuat kuasa.

---

## ⚡ Pengesahan Webhook ToyyibPay

Semua laluan API dikendalikan secara automatik oleh `functions/api/[[route]].ts`:
- `POST /api/toyyibpay/create-bill` — Mencipta bil ToyyibPay terus dari Cloudflare Edge.
- `POST /api/toyyibpay/callback` — Menerima webhook pengesahan FPX daripada ToyyibPay dan menyimpan kunci lesen ke `ORDERS_KV`.
- `GET /api/orders` & `GET /api/orders/:orderId` — Membaca rekod pesanan daripada `ORDERS_KV`.
- `GET /api/health` — Memeriksa status backend Cloudflare Functions dan sambungan `kvBound`.

---

## 🤖 Kaedah 2: Auto-Deploy Melalui GitHub Actions

Fail `.github/workflows/deploy-cloudflare.yml` turut disediakan. Untuk melancarkan deploy melalui GitHub Actions, tambahkan 2 *Secrets* di repositori GitHub anda (**Settings > Secrets and variables > Actions**):
- `CLOUDFLARE_API_TOKEN` (Token API dengan kebenaran *Cloudflare Pages: Edit*)
- `CLOUDFLARE_ACCOUNT_ID` (Account ID daripada papan pemuka Cloudflare anda)
