# Hima API image. Build from the repo root:  docker compose build api
FROM node:24-bookworm-slim

# OpenSSL is used by Prisma's migration engine.
RUN apt-get update \
 && apt-get install -y --no-install-recommends openssl ca-certificates \
 && rm -rf /var/lib/apt/lists/*

WORKDIR /app

# Install dependencies first (cached unless package files change).
COPY package.json package-lock.json ./
COPY services/api/package.json services/api/
COPY services/mocks/package.json services/mocks/
RUN npm ci --workspace services/api --no-audit --no-fund

# Copy the source and build.
COPY services/api services/api
WORKDIR /app/services/api
RUN npm run build && chown -R node:node /app

USER node
EXPOSE 3000

# Apply any new database migrations, then start the API.
CMD ["sh", "-c", "npx prisma migrate deploy && node dist/src/main.js"]
