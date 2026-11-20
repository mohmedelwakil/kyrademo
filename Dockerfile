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

# Install openssl for Prisma SQLite support on Alpine
RUN apk add --no-cache openssl

COPY server/package*.json ./server/
WORKDIR /app/server
RUN npm install

COPY server/ ./
RUN npx prisma generate
RUN npx prisma db push
RUN node prisma/seed.js

# Copy built frontend assets
COPY --from=client-builder /app/client/dist /app/client/dist

ENV PORT=5000
ENV NODE_ENV=production
ENV DATABASE_URL="file:./dev.db"

EXPOSE 5000

CMD ["node", "src/index.js"]
