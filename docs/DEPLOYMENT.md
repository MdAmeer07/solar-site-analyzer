# Deployment

## Single server (for example AWS EC2)

These are guidelines; no cloud deployment has been performed or tested.

1. Install Docker and Compose on a Linux host, then clone the repository.
2. Create `.env` with strong unique passwords, `APP_ENV=production` and a long random `API_KEY`
   (`openssl rand -hex 32`).
3. Run `docker compose up --build -d --wait`.
4. Ports are bound to `127.0.0.1`. Put an HTTPS reverse proxy or load balancer in front of port
   8080. Do not expose ports 8000 or 3307.
5. Run `python3 scripts/smoke_test.py http://localhost:8080`.

## Production checklist

- Terminate TLS and add HSTS; add request rate limiting, especially for `/api/analyze`.
- Use a managed database (for example Amazon RDS for MySQL) with backups, and require TLS
  (the current connection code needs SSL options added for this).
- Give the application a database user without schema-change rights, and run migrations
  separately with a privileged user.
- Store secrets in a secrets manager.
- Commit lock files, pin image digests and scan dependencies.
- Restrict `/api/docs` if the API is not public.
- Use a commercial or self-hosted map tile service if traffic is significant.
