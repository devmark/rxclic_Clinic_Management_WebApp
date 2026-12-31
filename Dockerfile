FROM docker.io/library/node:24-alpine AS dependencies
WORKDIR /app/backend
COPY backend/package*.json ./
RUN npm ci --omit=dev

FROM docker.io/library/alpine:3.24
RUN apk upgrade --no-cache && apk add --no-cache libstdc++ ca-certificates
COPY --from=dependencies /usr/local/bin/node /usr/local/bin/node
WORKDIR /app/backend
COPY --from=dependencies /app/backend/node_modules ./node_modules
COPY backend/src ./src
COPY frontend /app/frontend
USER 1000:1000
EXPOSE 5000
HEALTHCHECK CMD node -e "fetch('http://127.0.0.1:5000/api/health').then(r=>process.exit(r.ok?0:1))"
CMD ["node","src/server.js"]
