import React, { useState } from 'react';
import {
  Cloud,
  Terminal,
  Copy,
  Check,
  Server,
  FileCode,
  ShieldCheck,
  Globe,
  Zap,
  ExternalLink,
  ChevronRight
} from 'lucide-react';

interface CloudRunGuideModalProps {
  onClose?: () => void;
}

export const CloudRunGuideModal: React.FC<CloudRunGuideModalProps> = ({ onClose }) => {
  const [projectId, setProjectId] = useState('my-gcp-project');
  const [serviceName, setServiceName] = useState('jomgame-pwa');
  const [region, setRegion] = useState('asia-southeast1');
  const [secretKey, setSecretKey] = useState('');
  const [categoryCode, setCategoryCode] = useState('');
  const [isSandbox, setIsSandbox] = useState(true);
  const [copiedSection, setCopiedSection] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState<'cloudflare' | 'deploy' | 'dockerfile' | 'webhook'>('cloudflare');

  const copyToClipboard = (text: string, id: string) => {
    navigator.clipboard.writeText(text);
    setCopiedSection(id);
    setTimeout(() => setCopiedSection(null), 2000);
  };

  const generatedDeployCommand = `gcloud run deploy ${serviceName} \\
  --source . \\
  --project ${projectId} \\
  --region ${region} \\
  --platform managed \\
  --allow-unauthenticated \\
  --port 3000 \\
  --set-env-vars TOYYIBPAY_SANDBOX=${isSandbox ? 'true' : 'false'} \\
  --set-env-vars TOYYIBPAY_SECRET_KEY="${secretKey || 'YOUR_TOYYIBPAY_SECRET_KEY'}" \\
  --set-env-vars TOYYIBPAY_CATEGORY_CODE="${categoryCode || 'YOUR_CATEGORY_CODE'}"`;

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-10 space-y-8">
      {/* Header */}
      <div className="border-b border-slate-800 pb-6 flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2">
            <div className="w-8 h-8 rounded-lg bg-sky-500/20 text-sky-400 flex items-center justify-center">
              <Cloud className="w-5 h-5" />
            </div>
            <h2 className="text-2xl font-black text-white">Panduan Deploy Cloudflare Pages & ToyyibPay</h2>
          </div>
          <p className="text-xs sm:text-sm text-slate-400 mt-1">
            Arahan deploy backend Cloudflare Pages Functions + KV atau Google Cloud Run bersama integrasi ToyyibPay.
          </p>
        </div>

        {/* Tab Switcher */}
        <div className="flex flex-wrap p-1 rounded-xl bg-slate-900 border border-slate-800 gap-1">
          <button
            onClick={() => setActiveTab('cloudflare')}
            className={`px-3 py-1.5 rounded-lg text-xs font-bold transition ${
              activeTab === 'cloudflare' ? 'bg-amber-600 text-white' : 'text-slate-400 hover:text-white'
            }`}
          >
            Cloudflare Pages + KV
          </button>
          <button
            onClick={() => setActiveTab('deploy')}
            className={`px-3 py-1.5 rounded-lg text-xs font-bold transition ${
              activeTab === 'deploy' ? 'bg-indigo-600 text-white' : 'text-slate-400 hover:text-white'
            }`}
          >
            Cloud Run (gcloud)
          </button>
          <button
            onClick={() => setActiveTab('dockerfile')}
            className={`px-3 py-1.5 rounded-lg text-xs font-bold transition ${
              activeTab === 'dockerfile' ? 'bg-indigo-600 text-white' : 'text-slate-400 hover:text-white'
            }`}
          >
            Dockerfile
          </button>
          <button
            onClick={() => setActiveTab('webhook')}
            className={`px-3 py-1.5 rounded-lg text-xs font-bold transition ${
              activeTab === 'webhook' ? 'bg-indigo-600 text-white' : 'text-slate-400 hover:text-white'
            }`}
          >
            Webhook ToyyibPay
          </button>
        </div>
      </div>

      {/* Tab 0: Cloudflare Pages + Functions + KV */}
      {activeTab === 'cloudflare' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <div className="bg-slate-900 rounded-2xl border border-slate-800 p-6 space-y-4">
            <h3 className="text-sm font-bold text-amber-400 uppercase tracking-wider flex items-center gap-2">
              <Cloud className="w-4 h-4" />
              <span>1. Sambung GitHub ke Cloudflare Pages</span>
            </h3>
            <ol className="space-y-2.5 text-xs text-slate-300 list-decimal list-inside leading-relaxed">
              <li>Buka Cloudflare Dashboard &gt; <strong>Workers &amp; Pages</strong> &gt; <strong>Create</strong> &gt; <strong>Pages</strong> &gt; <strong>Connect to Git</strong>.</li>
              <li>Pilih repositori GitHub anda dan tetapkan <strong>Build command</strong>: <code className="px-1.5 py-0.5 rounded bg-slate-800 text-indigo-300">npm run build</code> dan <strong>Output directory</strong>: <code className="px-1.5 py-0.5 rounded bg-slate-800 text-indigo-300">dist</code>.</li>
              <li>Backend API ToyyibPay di <code className="px-1.5 py-0.5 rounded bg-slate-800 text-amber-300">functions/api/[[route]].ts</code> akan diaktifkan secara automatik.</li>
            </ol>

            <div className="pt-2 border-t border-slate-800 space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-white">Atau Deploy via CLI Wrangler</span>
                <button
                  onClick={() => copyToClipboard('npx wrangler kv namespace create ORDERS_KV\nnpx wrangler pages deploy dist --project-name=jomgame-pwa', 'cf-cli')}
                  className="text-xs text-slate-400 hover:text-white flex items-center gap-1"
                >
                  {copiedSection === 'cf-cli' ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
                  <span>Salin</span>
                </button>
              </div>
              <pre className="p-3.5 rounded-xl bg-slate-950 text-amber-300 font-mono text-xs overflow-x-auto border border-slate-800">
{`npx wrangler kv namespace create ORDERS_KV
npx wrangler pages deploy dist --project-name=jomgame-pwa`}
              </pre>
            </div>
          </div>

          <div className="bg-slate-900 rounded-2xl border border-slate-800 p-6 space-y-4">
            <h3 className="text-sm font-bold text-emerald-400 uppercase tracking-wider flex items-center gap-2">
              <ShieldCheck className="w-4 h-4" />
              <span>2. Tetapan KV Binding &amp; Secrets ToyyibPay</span>
            </h3>
            <div className="space-y-3 text-xs text-slate-300">
              <div className="p-3.5 rounded-xl bg-slate-950 border border-slate-800 space-y-1">
                <span className="font-bold text-white block">KV Namespace Binding (Wajib untuk storan kekal)</span>
                <p className="text-slate-400">
                  Cipta KV Namespace bernama <code className="text-amber-300">ORDERS_KV</code>, kemudian di projek Pages pergi ke <strong>Settings &gt; Bindings</strong> dan tambah KV binding dengan Variable name: <code className="text-emerald-300 font-mono">ORDERS_KV</code>.
                </p>
              </div>

              <div className="p-3.5 rounded-xl bg-slate-950 border border-slate-800 space-y-1">
                <span className="font-bold text-white block">Environment Variables (Settings &gt; Environment variables)</span>
                <ul className="text-slate-400 space-y-1 mt-1 font-mono text-[11px]">
                  <li>• TOYYIBPAY_SECRET_KEY = &lt;kunci_rahsia_anda&gt;</li>
                  <li>• TOYYIBPAY_CATEGORY_CODE = &lt;kod_kategori_anda&gt;</li>
                  <li>• TOYYIBPAY_SANDBOX = true / false</li>
                </ul>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Tab 1: Deploy Generator */}
      {activeTab === 'deploy' && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
          {/* Settings Customizer */}
          <div className="lg:col-span-1 bg-slate-900 rounded-2xl border border-slate-800 p-6 space-y-4">
            <h3 className="text-sm font-bold text-white uppercase tracking-wider flex items-center gap-2">
              <Server className="w-4 h-4 text-indigo-400" />
              <span>Parameter Cloud Run</span>
            </h3>

            <div className="space-y-3 text-xs">
              <div>
                <label className="block text-slate-300 font-semibold mb-1">GCP Project ID</label>
                <input
                  type="text"
                  value={projectId}
                  onChange={e => setProjectId(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg bg-slate-800 border border-slate-700 text-white"
                />
              </div>

              <div>
                <label className="block text-slate-300 font-semibold mb-1">Nama Servis Cloud Run</label>
                <input
                  type="text"
                  value={serviceName}
                  onChange={e => setServiceName(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg bg-slate-800 border border-slate-700 text-white"
                />
              </div>

              <div>
                <label className="block text-slate-300 font-semibold mb-1">Rantau (Region)</label>
                <select
                  value={region}
                  onChange={e => setRegion(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg bg-slate-800 border border-slate-700 text-white"
                >
                  <option value="asia-southeast1">asia-southeast1 (Singapura - Terpantas di MY)</option>
                  <option value="asia-east1">asia-east1 (Taiwan)</option>
                  <option value="asia-northeast1">asia-northeast1 (Tokyo)</option>
                  <option value="us-central1">us-central1 (Iowa)</option>
                </select>
              </div>

              <div className="pt-2 border-t border-slate-800">
                <label className="block text-slate-300 font-semibold mb-1">ToyyibPay User Secret Key</label>
                <input
                  type="text"
                  placeholder="cth: 91ab28..."
                  value={secretKey}
                  onChange={e => setSecretKey(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg bg-slate-800 border border-slate-700 text-white font-mono text-[11px]"
                />
              </div>

              <div>
                <label className="block text-slate-300 font-semibold mb-1">ToyyibPay Category Code</label>
                <input
                  type="text"
                  placeholder="cth: 3x9a10bc"
                  value={categoryCode}
                  onChange={e => setCategoryCode(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg bg-slate-800 border border-slate-700 text-white font-mono text-[11px]"
                />
              </div>

              <div className="pt-1">
                <label className="flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={isSandbox}
                    onChange={e => setIsSandbox(e.target.checked)}
                    className="rounded bg-slate-800 text-indigo-600 focus:ring-0"
                  />
                  <span className="text-slate-300">Mod Ujian Sandbox (dev.toyyibpay.com)</span>
                </label>
              </div>
            </div>
          </div>

          {/* Generated Commands & Steps */}
          <div className="lg:col-span-2 space-y-6">
            {/* Step 1 */}
            <div className="bg-slate-900 rounded-2xl border border-slate-800 p-6 space-y-3">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-indigo-400 uppercase tracking-wider">
                  Langkah 1: Log Masuk & Aktifkan Cloud Run
                </span>
                <button
                  onClick={() => copyToClipboard('gcloud auth login && gcloud services enable run.googleapis.com', 'step1')}
                  className="text-xs text-slate-400 hover:text-white flex items-center gap-1"
                >
                  {copiedSection === 'step1' ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
                  <span>Salin</span>
                </button>
              </div>
              <pre className="p-3.5 rounded-xl bg-slate-950 text-indigo-300 font-mono text-xs overflow-x-auto border border-slate-800">
                gcloud auth login{'\n'}gcloud services enable run.googleapis.com
              </pre>
            </div>

            {/* Step 2 - Main Command */}
            <div className="bg-slate-900 rounded-2xl border border-slate-800 p-6 space-y-3">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-emerald-400 uppercase tracking-wider flex items-center gap-1.5">
                  <Zap className="w-3.5 h-3.5" />
                  <span>Langkah 2: Lancarkan (Deploy) Satu Arahan</span>
                </span>
                <button
                  onClick={() => copyToClipboard(generatedDeployCommand, 'step2')}
                  className="px-3 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-bold flex items-center gap-1.5 shadow"
                >
                  {copiedSection === 'step2' ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                  <span>Salin Arahan Deploy</span>
                </button>
              </div>

              <pre className="p-4 rounded-xl bg-slate-950 text-emerald-300 font-mono text-xs overflow-x-auto border border-slate-800 leading-relaxed">
                {generatedDeployCommand}
              </pre>

              <p className="text-[11px] text-slate-400">
                Arahan ini membina imej Docker menggunakan fail <code className="text-slate-200">Dockerfile</code> yang disediakan dan melancarkannya ke Cloud Run secara automatik dengan sokongan autoscaling dan HTTPS SSL percuma!
              </p>
            </div>

            {/* Value Props */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="p-4 rounded-xl bg-slate-900/50 border border-slate-800">
                <h4 className="text-xs font-bold text-white mb-1 flex items-center gap-1.5">
                  <Globe className="w-4 h-4 text-sky-400" />
                  Domain Tersuai (Custom Domain)
                </h4>
                <p className="text-[11px] text-slate-400">
                  Selepas servis sedia di Cloud Run, anda boleh hubungkan domain sendiri seperti <code className="text-slate-300">kedai-game.com</code> melalui tab 'Custom Domains' di Google Cloud Console.
                </p>
              </div>

              <div className="p-4 rounded-xl bg-slate-900/50 border border-slate-800">
                <h4 className="text-xs font-bold text-white mb-1 flex items-center gap-1.5">
                  <ShieldCheck className="w-4 h-4 text-emerald-400" />
                  Skala Sifar (Scale to Zero)
                </h4>
                <p className="text-[11px] text-slate-400">
                  Google Cloud Run tidak mengenakan sebarang caj apabila kedai tidak menerima sebarang pelawat, menjadikannya pilihan paling jimat kos untuk perniagaan game PWA.
                </p>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Tab 2: Dockerfile View */}
      {activeTab === 'dockerfile' && (
        <div className="bg-slate-900 rounded-2xl border border-slate-800 p-6 space-y-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <FileCode className="w-5 h-5 text-indigo-400" />
              <h3 className="text-base font-bold text-white">Struktur Multi-Stage Dockerfile</h3>
            </div>
            <button
              onClick={() => copyToClipboard(`FROM node:22-alpine AS builder\nWORKDIR /app\nCOPY package*.json ./\nRUN npm ci\nCOPY . .\nRUN npm run build\n\nFROM node:22-alpine AS runner\nWORKDIR /app\nENV NODE_ENV=production\nENV PORT=3000\nCOPY package*.json ./\nRUN npm ci --omit=dev && npm install -g tsx\nCOPY --from=builder /app/dist ./dist\nCOPY server.ts ./\nCOPY src/data ./src/data\nCOPY src/types.ts ./src/types.ts\nCOPY src/utils ./src/utils\nCOPY tsconfig.json ./\nEXPOSE 3000\nCMD ["tsx", "server.ts"]`, 'dockerfile')}
              className="px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-xs text-slate-200 border border-slate-700 flex items-center gap-1.5"
            >
              {copiedSection === 'dockerfile' ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
              <span>Salin Dockerfile</span>
            </button>
          </div>

          <p className="text-xs text-slate-400">
            Dockerfile menggunakan reka bentuk dua fasa (Multi-stage build) berasaskan imej ringan Alpine Linux:
          </p>

          <pre className="p-4 rounded-xl bg-slate-950 text-indigo-200 font-mono text-xs overflow-x-auto border border-slate-800 leading-relaxed max-h-96">
{`# 1. Builder Stage: Susun kod frontend Vite & TypeScript
FROM node:22-alpine AS builder
WORKDIR /app
COPY package*.json ./
RUN npm ci
COPY . .
RUN npm run build

# 2. Production Runner Stage: Pelayan Express Node.js & Pengendali Webhook
FROM node:22-alpine AS runner
WORKDIR /app
ENV NODE_ENV=production
ENV PORT=3000
COPY package*.json ./
RUN npm ci --omit=dev && npm install -g tsx
COPY --from=builder /app/dist ./dist
COPY server.ts ./
COPY src/data ./src/data
COPY src/types.ts ./src/types.ts
COPY src/utils ./src/utils
COPY tsconfig.json ./

EXPOSE 3000
CMD ["tsx", "server.ts"]`}
          </pre>
        </div>
      )}

      {/* Tab 3: Webhook Details */}
      {activeTab === 'webhook' && (
        <div className="bg-slate-900 rounded-2xl border border-slate-800 p-6 space-y-5">
          <div className="flex items-center gap-2">
            <Terminal className="w-5 h-5 text-amber-400" />
            <h3 className="text-base font-bold text-white">Panduan Integrasi Endpoint Webhook ToyyibPay</h3>
          </div>

          <p className="text-xs text-slate-300 leading-relaxed">
            Sistem backend Express menyediakan dua endpoint utama untuk berkomunikasi dengan ToyyibPay:
          </p>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="p-4 rounded-xl bg-slate-950 border border-slate-800 space-y-2">
              <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-indigo-500/20 text-indigo-400 font-mono">
                POST /api/toyyibpay/create-bill
              </span>
              <h4 className="text-xs font-bold text-white">Penciptaan Bil Bayaran</h4>
              <p className="text-[11px] text-slate-400">
                Menerima data troli dan pelanggan, menukar RM kepada sen, dan memanggil API ToyyibPay <code className="text-slate-300">createBill</code> untuk mendapatkan <code className="text-amber-300 font-mono">BillCode</code>.
              </p>
            </div>

            <div className="p-4 rounded-xl bg-slate-950 border border-slate-800 space-y-2">
              <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-emerald-500/20 text-emerald-400 font-mono">
                POST /api/toyyibpay/callback
              </span>
              <h4 className="text-xs font-bold text-white">Pengesahan Status Bayaran (Webhook)</h4>
              <p className="text-[11px] text-slate-400">
                Dihubungi secara automatik oleh ToyyibPay sebaik sahaja bayaran FPX berjaya. Server mengesahkan transaksi, menjana kunci lesen PWA serta-merta, dan membalas dengan status HTTP 200 "OK".
              </p>
            </div>
          </div>

          <div className="p-4 rounded-xl bg-amber-500/10 border border-amber-500/30 text-amber-300 text-xs">
            <strong>Petua Penting:</strong> Di dalam portal ToyyibPay (Menu: <em>Category &gt; Edit</em>), pastikan anda memasukkan URL Callback yang menghala ke domain Cloud Run anda: <code className="bg-black/30 px-1 py-0.5 rounded text-white font-mono">https://[DOMAIN_ANDA]/api/toyyibpay/callback</code>.
          </div>
        </div>
      )}
    </div>
  );
};
