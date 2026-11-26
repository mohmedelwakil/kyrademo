# Step 1: Build the React Client
FROM node:20-alpine AS client-builder
WORKDIR /app/client
COPY client/package*.json ./
RUN npm install
COPY client/ ./
RUN npm run build

# Step 2: Setup Server & Final Runtime
FROM node:20-alpine
WORKDIR /app

# openssl is required by the Prisma query engine on Alpine
RUN apk add --no-cache openssl

COPY server/package*.json ./server/
WORKDIR /app/server
RUN npm install

COPY server/ ./
RUN npx prisma generate
RUN chmod +x docker-entrypoint.sh
# Migrations run at container start (docker-entrypoint.sh), once PostgreSQL is reachable.

# Copy built frontend assets
COPY --from=client-builder /app/client/dist /app/client/dist

ENV PORT=5000
ENV NODE_ENV=production
# DATABASE_URL is supplied at run time (see docker-compose.yml).

EXPOSE 5000

ENTRYPOINT ["./docker-entrypoint.sh"]
CMD ["node", "src/index.js"]
