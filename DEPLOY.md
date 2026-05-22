# Lead Desk Deployment

## Files To Upload

- `index.html`
- `server.js`
- `package.json`
- `lead-desk-db.json` if you want to copy the current local data

## Run On Server

```bash
cd /var/www/lead-desk
npm start
```

The app listens on port `4173` by default. You can change it:

```bash
PORT=4173 npm start
```

## Reverse Proxy

Point your web server for `leaddesk.addtix.com` to:

```text
http://127.0.0.1:4173
```

## Default Login

```text
Username: admin
Password: admin123
Role: superadmin
```

Change this password after deploying live.
