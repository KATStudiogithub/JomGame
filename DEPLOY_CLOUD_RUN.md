# 🚀 Panduan Deploy JomGame PWA ke Google Cloud Run & Konfigurasi ToyyibPay

Dokumentasi ini menyediakan langkah demi langkah untuk melancarkan (deploy) kedai e-dagang permainan PWA ini ke **Google Cloud Run** menggunakan Dockerfile yang disediakan serta mengintegrasikan gerbang bayaran **ToyyibPay**.

---

## 📋 Keperluan Asas (Prerequisites)

1. Akaun Google Cloud dengan pengebilan diaktifkan (Billing enabled).
2. [Google Cloud CLI (`gcloud`)](https://cloud.google.com/sdk/docs/install) telah dipasang pada komputer anda.
3. Akaun ToyyibPay ([toyyibpay.com](https://toyyibpay.com) untuk live atau [dev.toyyibpay.com](https://dev.toyyibpay.com) untuk Sandbox).
4. Dapatkan **User Secret Key** dan **Category Code** daripada papan pemuka (dashboard) ToyyibPay anda.

---

## 🛠️ Kaedah 1: Deploy Terus Menggunakan Sumber Kod (Paling Mudah)

Google Cloud Run boleh membina Dockerfile dan melancarkan servis secara automatik dalam satu arahan sahaja:

```bash
# 1. Log masuk ke akaun Google Cloud
gcloud auth login

# 2. Tetapkan projek GCP anda
gcloud config set project [NAMA_PROJEK_GCP_ANDA]

# 3. Lancarkan ke Cloud Run terus dari folder projek
gcloud run deploy jomgame-pwa \
  --source . \
  --region asia-southeast1 \
  --platform managed \
  --allow-unauthenticated \
  --set-env-vars TOYYIBPAY_SANDBOX=false \
  --set-env-vars TOYYIBPAY_SECRET_KEY="your_toyyibpay_secret_key" \
  --set-env-vars TOYYIBPAY_CATEGORY_CODE="your_toyyibpay_category_code"
```

*Nota: Rantau `asia-southeast1` (Singapura) dipilih kerana paling dekat dan pantas untuk pengguna di Malaysia.*

---

## 🐳 Kaedah 2: Bina Imej Docker & Deploy Melalui Google Artifact Registry

Jika anda ingin mengawal versi imej Docker (CI/CD):

### Langkah 1: Aktifkan API yang diperlukan
```bash
gcloud services enable run.googleapis.com artifactregistry.googleapis.com
```

### Langkah 2: Cipta Repositori Docker di Artifact Registry
```bash
gcloud artifacts repositories create jomgame-repo \
  --repository-format=docker \
  --location=asia-southeast1 \
  --description="Repositori Docker Kedai Game PWA"
```

### Langkah 3: Bina & Hantar Imej (Build & Push)
```bash
# Tag imej
export PROJECT_ID=$(gcloud config get-value project)
export IMAGE_URL="asia-southeast1-docker.pkg.dev/${PROJECT_ID}/jomgame-repo/jomgame-pwa:latest"

# Bina dan hantar menggunakan Google Cloud Build
gcloud builds submit --tag $IMAGE_URL
```

### Langkah 4: Deploy Imej ke Cloud Run
```bash
gcloud run deploy jomgame-pwa \
  --image $IMAGE_URL \
  --region asia-southeast1 \
  --platform managed \
  --allow-unauthenticated \
  --port 3000 \
  --set-env-vars TOYYIBPAY_SANDBOX=false \
  --set-env-vars TOYYIBPAY_SECRET_KEY="your_toyyibpay_secret_key" \
  --set-env-vars TOYYIBPAY_CATEGORY_CODE="your_toyyibpay_category_code" \
  --set-env-vars APP_URL="https://[URL_CLOUD_RUN_ANDA].run.app"
```

---

## 🔐 Pemboleh Ubah Persekitaran (Environment Variables)

| Pemboleh Ubah | Keterangan | Contoh Nilai |
|---|---|---|
| `TOYYIBPAY_SECRET_KEY` | Kunci rahsia pedagang daripada ToyyibPay | `8923hjkd-xxxx-xxxx-xxxx` |
| `TOYYIBPAY_CATEGORY_CODE` | Kod kategori bil yang dicipta di ToyyibPay | `k8y2x9b1` |
| `TOYYIBPAY_SANDBOX` | `true` untuk mod ujian (dev.toyyibpay.com), `false` untuk bayaran sebenar | `false` |
| `APP_URL` | URL penuh perkhidmatan Cloud Run anda | `https://jomgame-pwa-xxx.a.run.app` |
| `PORT` | Port server (Cloud Run menyuntik nilai ini secara automatik) | `3000` |

---

## ⚡ Konfigurasi Webhook Callback di ToyyibPay

Selepas deploy, anda akan menerima URL servis Cloud Run (contoh: `https://jomgame-pwa-abcde-as.a.run.app`).

1. Log masuk ke portal ToyyibPay:
   - Sandbox: [https://dev.toyyibpay.com](https://dev.toyyibpay.com)
   - Live: [https://toyyibpay.com](https://toyyibpay.com)
2. Buka menu **Category** > Pilih kategori anda > **Edit**.
3. Sistem ini telah menyertakan URL callback secara dinamik di dalam API `createBill`:
   - **Callback URL:** `https://[URL_CLOUD_RUN_ANDA]/api/toyyibpay/callback`
   - **Return URL:** `https://[URL_CLOUD_RUN_ANDA]/?order_id=[ORDER_ID]&view=order-status`
4. Apabila pelanggan selesai membayar melalui FPX mana-mana bank tempatan (Maybank, CIMB, Bank Islam, RHB, dll.), ToyyibPay akan menghantar status `1` (berjaya) ke webhook tersebut. Server akan secara automatik mengesahkan bayaran dan menjana Kunci Lesen PWA digital serta akses bermain serta-merta!

---

## 🤖 Kaedah 3: Auto-Deploy Melalui GitHub Actions (CI/CD)

Fail workflow telah disediakan di `.github/workflows/deploy-cloud-run.yml`. Sebaik sahaja anda *push* kod ini ke GitHub (branch `main` atau `master`), tab **Actions** di GitHub akan terus menjalankan ujian unit, semakan TypeScript, dan binaan Docker secara automatik.

Untuk mengaktifkan auto-deploy ke Google Cloud Run daripada GitHub Actions, tambahkan **Repository Secrets** di GitHub (**Settings > Secrets and variables > Actions**):

| Nama Secret | Keterangan |
|---|---|
| `GCP_PROJECT_ID` | ID projek Google Cloud anda |
| `GCP_SA_KEY` | JSON key bagi Service Account GCP (dengan peranan *Cloud Run Admin*, *Service Account User*, dan *Cloud Build Editor* / *Storage Admin*) |
| `TOYYIBPAY_SECRET_KEY` | Kunci rahsia pedagang ToyyibPay anda |
| `TOYYIBPAY_CATEGORY_CODE` | Kod kategori bil ToyyibPay anda |

*(Pilihan)* Di tab **Variables**, anda juga boleh menetapkan `TOYYIBPAY_SANDBOX` kepada `false` untuk mod bayaran sebenar.

---

## 🎮 Ciri Keselamatan & Skala Automatik Cloud Run

- **Scale-to-Zero:** Kos sifar jika tiada trafik.
- **Auto-Scale:** Mengendalikan lonjakan ribuan pembeli serentak secara automatik.
- **PWA Caching:** Aset permainan dan ikon disimpan secara tempatan pada peranti pembeli, mengurangkan beban server Cloud Run.
