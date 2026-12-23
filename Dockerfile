# The app is plain JavaScript, so it is built once, on the native platform, for every architecture.
FROM --platform=$BUILDPLATFORM node:24-alpine AS build
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci
COPY . .
RUN npm run build && npm prune --omit=dev && mkdir /data

FROM node:24-alpine
LABEL org.opencontainers.image.source=https://github.com/Orioko/vm-dashboard-demo
LABEL org.opencontainers.image.licenses=MIT
ENV NODE_ENV=production HOST=0.0.0.0 API_PORT=4000
WORKDIR /app
COPY --from=build /app/package.json /app/LICENSE ./
COPY --from=build /app/node_modules ./node_modules
COPY --from=build /app/server ./server
COPY --from=build /app/dist ./dist
# No RUN here: it would need emulation to build for another architecture.
COPY --from=build --chown=node:node /data /data
USER node
EXPOSE 4000
HEALTHCHECK --interval=30s --timeout=5s --start-period=30s --start-interval=1s \
  CMD wget -q -O /dev/null "http://127.0.0.1:$API_PORT/api/session"
CMD ["node", "server/index.js"]
