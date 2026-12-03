# Hima mock outside systems. Build from the repo root:  docker compose build mocks
FROM node:24-bookworm-slim

WORKDIR /app

COPY package.json package-lock.json ./
COPY services/api/package.json services/api/
COPY services/mocks/package.json services/mocks/
RUN npm ci --workspace services/mocks --no-audit --no-fund

COPY services/mocks services/mocks
WORKDIR /app/services/mocks
RUN npm run build && chown -R node:node /app

USER node
EXPOSE 4000
CMD ["node", "dist/src/main.js"]
