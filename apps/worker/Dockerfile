# Debian slim (glibc) is required by Cloudflare workerd inside Wrangler
FROM node:20-bookworm-slim

WORKDIR /app

# Copy workspace manifests first for layer caching
COPY package.json package-lock.json ./
COPY apps/worker/package.json ./apps/worker/package.json
COPY apps/web/package.json ./apps/web/package.json

RUN npm ci --workspace=apps/worker

# Copy worker source and D1 migrations
COPY apps/worker ./apps/worker

WORKDIR /app/apps/worker

EXPOSE 8787

CMD ["sh", "-c", "npx wrangler d1 migrations apply pulsewatch-db --local && npx wrangler dev --ip 0.0.0.0 --port 8787"]
