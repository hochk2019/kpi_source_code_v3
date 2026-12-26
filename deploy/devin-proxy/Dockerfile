# Cầu nối AI cho trợ lý KPI: devin-proxy biến tài khoản Devin thành API kiểu OpenAI
# (model SWE-2). Không mở cổng ra ngoài — chỉ container trong mạng kpi_prod_net gọi được.
# Khoá đăng nhập mount read-only từ .prod/secrets/devin-credentials.toml (không nằm trong image).
FROM node:22-alpine
RUN npm install -g devin-proxy@0.2.5
ENV DEVIN_PROXY_HOST=0.0.0.0 \
    DEVIN_PROXY_PORT=8390
EXPOSE 8390
CMD ["devin-proxy", "service", "run"]
