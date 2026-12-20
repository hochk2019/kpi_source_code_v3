# Deploy KPI v4 bằng Docker trong mạng LAN

Hướng dẫn cũ của v3 (một container `kpi-app` đọc `server/data`, tên miền `kpi.golden` qua Nginx Proxy Manager) không còn dùng.

Bản chạy chính thức v4 (PostgreSQL + máy chủ v4 + nginx) và cách chuyển dữ liệu từ v3: xem **[deploy/README-docker.md](deploy/README-docker.md)**.

Muốn dùng lại tên miền `kpi.golden`: container `kpi-app` đã nối vào mạng `proxy_net`, chỉ cần thêm Proxy Host trong Nginx Proxy Manager trỏ tới `kpi-app` cổng `5000` và bản ghi DNS `kpi.golden → 192.168.1.114`.
