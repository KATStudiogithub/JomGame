# Multi-stage Dockerfile untuk JomGame PWA E-Commerce & ToyyibPay Gateway
# Dioptimumkan khas untuk Google Cloud Run & Docker Containerized Deployments

# -------------------------------------------------------------
# Fasa 1: Build (Penyusunan Frontend Vite & TypeScript)
# -------------------------------------------------------------
FROM node:22-alpine AS builder

WORKDIR /app

# Salin dependencies definition
COPY package*.json ./

# Pasang semua dependencies termasuk devDependencies untuk build
RUN if [ -f package-lock.json ]; then npm ci; else npm install; fi

# Salin kod sumber aplikasi
COPY . .

# Bina frontend web aplikasi ke folder /app/dist
RUN npm run build

# -------------------------------------------------------------
# Fasa 2: Production Runtime (Imej Ringan & Pantas)
# -------------------------------------------------------------
FROM node:22-alpine AS runner

WORKDIR /app

# Tetapkan persekitaran produksi
ENV NODE_ENV=production
ENV PORT=3000

# Salin fail konfigurasi pakej
COPY package*.json ./

# Pasang dependencies yang diperlukan untuk production
RUN if [ -f package-lock.json ]; then npm ci --omit=dev; else npm install --omit=dev; fi && npm install -g tsx

# Salin hasil binaan frontend daripada builder
COPY --from=builder /app/dist ./dist

# Salin kod server Express dan fail konfigurasi yang diperlukan
COPY server.ts ./
COPY src/data ./src/data
COPY src/types.ts ./src/types.ts
COPY src/utils ./src/utils
COPY src/cloudflare ./src/cloudflare
COPY tsconfig.json ./

# Cipta pengguna bukan-root (non-root user) untuk keselamatan container
RUN addgroup -g 1001 -S nodejs && \
    adduser -S nodeuser -u 1001 && \
    chown -R nodeuser:nodejs /app

USER nodeuser

# Port default Cloud Run (Google Cloud Run menetapkan $PORT secara automatik)
EXPOSE 3000

# Kesihatan container
HEALTHCHECK --interval=30s --timeout=5s --start-period=5s --retries=3 \
  CMD wget --no-verbose --tries=1 --spider http://localhost:${PORT}/api/health || exit 1

# Arahan mula pelayan Express
CMD ["tsx", "server.ts"]
