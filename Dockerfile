# --- Bauen ---
FROM node:26.15.1-alpine@sha256:5f34ae846dc28d3666d2929d94301a3cf79ca946c36f467525ee869dfb171e33 AS build
WORKDIR /app
COPY package.json package-lock.json .npmrc ./
RUN npm ci
COPY . .
RUN npm run build && npm prune --omit=dev

# --- Laufen ---
FROM node:26.15.1-alpine@sha256:5f34ae846dc28d3666d2929d94301a3cf79ca946c36f467525ee869dfb171e33
LABEL org.opencontainers.image.source=https://github.com/extrempro/bestand \
	org.opencontainers.image.description="Bestand" \
	org.opencontainers.image.licenses=MIT
ENV NODE_ENV=production
WORKDIR /app
COPY --from=build --chown=node:node /app/build ./build
COPY --from=build --chown=node:node /app/node_modules ./node_modules
COPY --from=build --chown=node:node /app/package.json ./package.json
# Migrationen, werden beim Start eingespielt (src/hooks.server.ts)
COPY --from=build --chown=node:node /app/drizzle ./drizzle
# Worker und Notfall-Skript laufen ohne Build direkt aus TypeScript (Node entfernt die Typen):
#   node worker/index.ts
#   node scripts/notfall-admin.ts …
COPY --from=build --chown=node:node /app/worker ./worker
COPY --from=build --chown=node:node /app/scripts/notfall-admin.ts ./scripts/notfall-admin.ts
COPY --from=build --chown=node:node /app/src/lib ./src/lib
# npm wird zur Laufzeit nicht gebraucht: entfernen (weniger Angriffsfläche).
# apk upgrade: Sicherheitskorrekturen von Alpine, auch wenn das Basis-Image noch älter ist.
# /data/files: Dateiablage; ein neues Volume übernimmt Besitzer und Rechte dieses Ordners.
RUN apk upgrade --no-cache && rm -rf /usr/local/lib/node_modules/npm /usr/local/bin/npm /usr/local/bin/npx \
	&& find ./src/lib -name '*.test.ts' -delete \
	&& mkdir -p /data/files && chown node:node /data/files && chmod 0700 /data/files
USER node
EXPOSE 3000
HEALTHCHECK --interval=30s --timeout=5s --start-period=20s --retries=3 \
	CMD wget -qO- http://127.0.0.1:3000/health || exit 1
CMD ["node", "build"]
