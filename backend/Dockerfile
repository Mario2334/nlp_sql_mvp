# Backend Dockerfile (separate service)
# Build and run the TypeScript backend
FROM node:22-bookworm

WORKDIR /app

# Copy package files
COPY package*.json ./

# Clean install
RUN npm ci || npm install

# Copy source and build
COPY . ./
RUN npm run build

RUN touch data.sqlite

ENV NODE_ENV=production \
    PORT=3000

EXPOSE 3000

CMD ["node", "dist/index.js"]

