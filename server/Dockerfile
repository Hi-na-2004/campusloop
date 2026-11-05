# ---- deps: compile native modules (bcrypt) and install production deps only ----
FROM node:20-alpine AS deps
WORKDIR /app
RUN apk add --no-cache python3 make g++
COPY package.json package-lock.json ./
RUN npm ci --omit=dev

# ---- runtime ----
FROM node:20-alpine
ENV NODE_ENV=production
WORKDIR /app
RUN addgroup -S app && adduser -S app -G app
COPY --from=deps /app/node_modules ./node_modules
COPY package.json ./
COPY src ./src
COPY scripts ./scripts
# Uploaded chat attachments live here (a named volume is mounted over it in docker-compose).
RUN mkdir -p /app/uploads && chown app:app /app/uploads
USER app
EXPOSE 5000
CMD ["node", "src/index.js"]
