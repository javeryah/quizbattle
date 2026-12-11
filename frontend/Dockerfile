# ---------- Stage 1: build the React app ----------
FROM node:22-alpine AS build
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci
COPY . .
RUN npm run build

# ---------- Stage 2: serve static files with nginx (non-root image, port 8080) ----------
FROM nginxinc/nginx-unprivileged:alpine
LABEL org.opencontainers.image.title="quizbattle-frontend"
USER root
RUN apk upgrade --no-cache
# "nginx" user — numeric so Kubernetes runAsNonRoot can verify it
USER 101

# nginx proxies /api and /socket.io to the backend. BACKEND_URL is filled in at container start.
ENV BACKEND_URL=http://backend:4000
COPY nginx.conf.template /etc/nginx/templates/default.conf.template
COPY --from=build /app/dist /usr/share/nginx/html

EXPOSE 8080
HEALTHCHECK --interval=15s --timeout=3s CMD wget -qO- http://127.0.0.1:8080/healthz || exit 1
