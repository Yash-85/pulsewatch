FROM node:20-alpine

WORKDIR /app

# Copy workspace manifests first for layer caching
COPY package.json package-lock.json ./
COPY apps/web/package.json ./apps/web/package.json
COPY apps/worker/package.json ./apps/worker/package.json

RUN npm ci --workspace=apps/web

# Copy web source
COPY apps/web ./apps/web

EXPOSE 5173

CMD ["npm", "run", "dev", "--workspace=apps/web", "--", "--host", "0.0.0.0", "--port", "5173"]
