# ---------- Stage 1: install production dependencies ----------
FROM node:22-alpine AS deps
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --omit=dev && npm cache clean --force

# ---------- Stage 2: small runtime image ----------
FROM node:22-alpine
LABEL org.opencontainers.image.title="quizbattle-backend" \
      org.opencontainers.image.description="QuizBattle API + Socket.IO game server"
ENV NODE_ENV=production PORT=4000
WORKDIR /app

# Patch OS packages, and remove npm (not needed at runtime) — fewer CVEs for Trivy to find.
RUN apk upgrade --no-cache \
 && rm -rf /usr/local/lib/node_modules/npm /usr/local/bin/npm /usr/local/bin/npx /opt/yarn* /usr/local/bin/yarn*

COPY --from=deps --chown=node:node /app/node_modules ./node_modules
COPY --chown=node:node package.json ./
COPY --chown=node:node src ./src

# Never run as root inside the container
# "node" user — numeric so Kubernetes runAsNonRoot can verify it
USER 1000:1000
EXPOSE 4000
HEALTHCHECK --interval=15s --timeout=3s --start-period=20s \
  CMD wget -qO- http://127.0.0.1:4000/api/health || exit 1
CMD ["node", "src/server.js"]
