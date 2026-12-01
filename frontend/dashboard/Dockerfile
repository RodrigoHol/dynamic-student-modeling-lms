FROM node:22-alpine AS builder

WORKDIR /app

COPY frontend/dashboard/package.json frontend/dashboard/package-lock.json ./
RUN --mount=type=cache,target=/root/.npm \
    npm ci --no-audit --no-fund

COPY frontend/dashboard/index.html frontend/dashboard/tsconfig.json frontend/dashboard/vite.config.ts ./
COPY frontend/dashboard/src ./src
RUN npm run build

FROM nginx:1.27-alpine AS runtime
COPY frontend/dashboard/nginx.conf /etc/nginx/conf.d/default.conf
COPY --from=builder /app/dist /usr/share/nginx/html

EXPOSE 80
CMD ["nginx", "-g", "daemon off;"]
