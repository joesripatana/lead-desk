# Lead Desk

Simple sales lead and KPI web app for staff, managers, admins, and superadmin.

## Local Run

```bash
npm start
```

Then open:

```text
http://localhost:4173
```

## Database

The app stores live records in:

```text
lead-desk-db.json
```

This file is intentionally ignored by git because it contains real lead data and user passwords. Keep it backed up separately. Pulling code updates from git should not overwrite live data.

## Deployment Workflow

1. Work locally.
2. Commit changes locally.
3. Push to git when ready.
4. On the live server, go to `/home/alphvctp/leaddesk`.
5. Pull from git.
6. Restart the Node.js app in cPanel.

## cPanel Node App

Live app root:

```text
/home/alphvctp/leaddesk
```

Startup file:

```text
server.js
```

Default local port:

```text
4173
```
