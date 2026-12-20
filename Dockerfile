# Bản chạy chính thức v4 (deploy/README-docker.md): một lần build, hai image.
#   target api : máy chủ server-v4 (Node) — đọc/ghi PostgreSQL.
#   target web : nginx phục vụ giao diện đã build và chuyển /api sang api.
FROM node:22-bookworm-slim AS build

WORKDIR /app

# better-sqlite3 cần bộ build native khi cài.
RUN apt-get update && apt-get install -y --no-install-recommends \
    python3 make g++ \
    && rm -rf /var/lib/apt/lists/*

RUN corepack enable && corepack prepare pnpm@10.4.1 --activate

COPY . .
RUN pnpm install --frozen-lockfile

# Vite xoá sạch dist/ khi build nên build giao diện trước, máy chủ sau (dist/server-v4).
# Máy ảo Docker Desktop của máy này có 6 GB: giữ heap build ở 3 GB để không làm sập cả Docker.
ENV NODE_OPTIONS=--max-old-space-size=3072
RUN pnpm exec vite build && pnpm run build:server-v4

FROM build AS api
ENV NODE_ENV=production
ENV NODE_OPTIONS=--max-old-space-size=3072
EXPOSE 5000
CMD ["node", "apps/api/src/cli.js"]

FROM nginx:1.27-alpine AS web
COPY deploy/nginx/kpi.conf /etc/nginx/conf.d/default.conf
COPY --from=build /app/dist /usr/share/nginx/html
# Không phục vụ bản build máy chủ (dist/server-v4 nằm chung thư mục dist).
RUN rm -rf /usr/share/nginx/html/server-v4
EXPOSE 5000
