# Frontend Dockerfile (separate service)
# Run the Vite dev server so that /api proxy works to backend:3000

FROM node:24-bookworm

WORKDIR /app

# Install deps
COPY package*.json ./

RUN npm install --no-audit --no-fund

# Copy source
COPY . ./

EXPOSE 5173

# Run Vite dev server bound to 0.0.0.0 so it's accessible from the host/container network
CMD ["npm", "run", "dev", "--", "--host", "0.0.0.0", "--port", "5173"]
