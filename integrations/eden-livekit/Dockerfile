FROM node:24-bookworm-slim AS base
RUN apt-get update && apt-get install -y --no-install-recommends ca-certificates libstdc++6 libgomp1 && rm -rf /var/lib/apt/lists/*
WORKDIR /app
FROM base AS modules
RUN npm install -g pnpm@11.10.0 --no-audit --no-fund
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
RUN pnpm install --frozen-lockfile --prod
FROM base
COPY --from=modules /app/node_modules/ ./node_modules/
COPY package.json ./
COPY src/ ./src/
COPY examples/ ./examples/
USER node
ENV NODE_ENV=production EDEN_RUNTIME=livekit-cloud
RUN node -e "import('./src/worker.js').then(()=>console.log('Eden imports OK'))"
CMD ["node","src/worker.js","start"]
