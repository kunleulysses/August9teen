FROM node:20-bookworm-slim AS build
WORKDIR /src
COPY deploy/core/package*.json deploy/core/
RUN npm ci --prefix deploy/core --ignore-scripts --no-audit --no-fund
COPY FlappyJournal ./FlappyJournal
COPY .eslintrc-selfcoding.json ./
COPY deploy/core/*.mjs deploy/core/
RUN node deploy/core/build.mjs /out && npm prune --prefix deploy/core --omit=dev --ignore-scripts --no-audit --no-fund

FROM node:20-bookworm-slim
WORKDIR /opt/core
COPY --from=build /src/deploy/core/node_modules ./node_modules
COPY --from=build /out ./
ENV NODE_ENV=production CORE_HOST=0.0.0.0 CORE_ESLINT_CONFIG=/opt/core/.eslintrc-selfcoding.json
ENV CONSCIOUSNESS_CONVERSATIONS_PORT=5005 CONSCIOUSNESS_WEBSOCKET_PORT=3002
RUN mkdir -p /var/lib/featherweight && chown node:node /var/lib/featherweight
WORKDIR /var/lib/featherweight
USER node
EXPOSE 5005 3002
HEALTHCHECK --interval=30s --timeout=5s --start-period=60s --retries=3 CMD ["node","-e","fetch('http://127.0.0.1:'+process.env.CONSCIOUSNESS_CONVERSATIONS_PORT+'/health',{signal:AbortSignal.timeout(3000)}).then(r=>{if(!r.ok)process.exitCode=1}).catch(()=>process.exitCode=1)"]
CMD ["node","/opt/core/start.mjs"]
