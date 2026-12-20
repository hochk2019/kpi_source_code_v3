-- Bản chính thức: chạy một lần khi khởi tạo thư mục dữ liệu rỗng. Tạo tài khoản chạy ứng dụng
-- quyền tối thiểu, tách khỏi tài khoản quản trị. Mật khẩu lấy từ biến môi trường của container.
\set runtime_user `echo "$KPI_PROD_PG_RUNTIME_USER"`
\set runtime_pass `echo "$KPI_PROD_PG_RUNTIME_PASS"`
\set app_db `echo "$POSTGRES_DB"`

SELECT 'CREATE ROLE ' || quote_ident(:'runtime_user') || ' LOGIN PASSWORD ' || quote_literal(:'runtime_pass')
WHERE NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = :'runtime_user')
\gexec

GRANT CONNECT ON DATABASE :"app_db" TO :"runtime_user";
\connect :"app_db"
GRANT USAGE, CREATE ON SCHEMA public TO :"runtime_user";
ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT SELECT, INSERT, UPDATE, DELETE ON TABLES TO :"runtime_user";
ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT USAGE, SELECT ON SEQUENCES TO :"runtime_user";
