const http = require("node:http");
const fs = require("node:fs");
const path = require("node:path");
const crypto = require("node:crypto");

const PORT = Number(process.env.PORT || 4173);
const ROOT = __dirname;
const DB_FILE = path.join(ROOT, "lead-desk-db.json");
const sessions = new Map();

const starter = {
  users: [
    { username: "admin", password: "admin123", role: "superadmin" },
    { username: "Bolt", password: "sales123", role: "sales" },
    { username: "Joe", password: "sales123", role: "sales" },
    { username: "Gib", password: "sales123", role: "sales" }
  ],
  archivedUsers: [],
  leads: [
    { id: crypto.randomUUID(), sales: "Bolt", name: "Seenspace", location: "Seenspace Thonglor", status: "New", chase: "", stop: "", start: "", end: "", note: "" },
    { id: crypto.randomUUID(), sales: "Bolt", name: "Hot Tuna Bar", location: "Pattaya City, Bang Lamung District, Chon Buri", status: "New", chase: "", stop: "", start: "", end: "", note: "" },
    { id: crypto.randomUUID(), sales: "Joe", name: "The Office", location: "", status: "Follow up", chase: "2026-05-04", stop: "2026-06-03", start: "", end: "", note: "waiting for confirm meeting" },
    { id: crypto.randomUUID(), sales: "Joe", name: "void", location: "rca", status: "Negotiating", chase: "2026-05-09", stop: "2026-06-08", start: "", end: "", note: "negotiating" },
    { id: crypto.randomUUID(), sales: "Gib", name: "British council", location: "Siam", status: "Negotiating", chase: "2026-05-09", stop: "2026-06-08", start: "", end: "", note: "negotiating" },
    { id: crypto.randomUUID(), sales: "Gib", name: "Ohh juice", location: "", status: "Not suitable", chase: "2026-05-19", stop: "2026-06-18", start: "", end: "", note: "not suitable" },
    { id: crypto.randomUUID(), sales: "Gib", name: "La Villa (Ari)", location: "Ari", status: "On hold", chase: "2026-05-04", stop: "2026-06-03", start: "", end: "", note: "rental 10,000 a month + electric" }
  ]
};

function ensureDb() {
  if (!fs.existsSync(DB_FILE)) {
    fs.writeFileSync(DB_FILE, JSON.stringify(starter, null, 2));
  }
}

function readDb() {
  ensureDb();
  const db = JSON.parse(fs.readFileSync(DB_FILE, "utf8"));
  let changed = false;
  if (!Array.isArray(db.archivedUsers)) {
    db.archivedUsers = [];
    changed = true;
  }
  const starterAdmin = db.users.find((item) => item.username === "admin" && item.role === "admin");
  if (starterAdmin) {
    starterAdmin.role = "superadmin";
    changed = true;
  }
  if (changed) writeDb(db);
  return db;
}

function writeDb(db) {
  fs.writeFileSync(DB_FILE, JSON.stringify(db, null, 2));
}

function sendJson(res, status, body, headers = {}) {
  res.writeHead(status, {
    "Content-Type": "application/json; charset=utf-8",
    ...headers
  });
  res.end(JSON.stringify(body));
}

function parseCookies(req) {
  const raw = req.headers.cookie || "";
  return Object.fromEntries(raw.split(";").filter(Boolean).map((part) => {
    const [key, ...value] = part.trim().split("=");
    return [key, decodeURIComponent(value.join("="))];
  }));
}

function currentUser(req) {
  const token = parseCookies(req).leadDeskSession;
  return token ? sessions.get(token) : null;
}

function canManageAll(user) {
  return user && ["superadmin", "admin", "manager"].includes(user.role);
}

function canEditAnyLead(user) {
  return user && user.role === "manager";
}

function canViewStaff(user) {
  return user && ["superadmin", "admin", "manager"].includes(user.role);
}

function canManageUsers(user) {
  return user && ["superadmin", "admin"].includes(user.role);
}

function canArchiveUsers(user) {
  return user && user.role === "superadmin";
}

function addOneMonth(dateValue) {
  if (!dateValue) return "";
  const [year, month, day] = dateValue.split("-").map(Number);
  const date = new Date(year, month - 1, day);
  date.setMonth(date.getMonth() + 1);
  const yyyy = date.getFullYear();
  const mm = String(date.getMonth() + 1).padStart(2, "0");
  const dd = String(date.getDate()).padStart(2, "0");
  return `${yyyy}-${mm}-${dd}`;
}

function publicUser(user) {
  return user ? { username: user.username, role: user.role } : null;
}

function staffUser(user) {
  return user ? { username: user.username, password: user.password, role: user.role } : null;
}

function readBody(req) {
  return new Promise((resolve, reject) => {
    let body = "";
    req.on("data", (chunk) => {
      body += chunk;
      if (body.length > 1_000_000) req.destroy();
    });
    req.on("end", () => {
      try {
        resolve(body ? JSON.parse(body) : {});
      } catch (error) {
        reject(error);
      }
    });
    req.on("error", reject);
  });
}

function routeStatic(req, res) {
  const url = new URL(req.url, `http://${req.headers.host}`);
  const requested = url.pathname === "/" ? "/index.html" : url.pathname;
  const filePath = path.normalize(path.join(ROOT, requested));
  if (!filePath.startsWith(ROOT)) {
    res.writeHead(403);
    res.end("Forbidden");
    return;
  }
  fs.readFile(filePath, (error, content) => {
    if (error) {
      res.writeHead(404);
      res.end("Not found");
      return;
    }
    res.writeHead(200, { "Content-Type": filePath.endsWith(".html") ? "text/html; charset=utf-8" : "text/plain; charset=utf-8" });
    res.end(content);
  });
}

async function routeApi(req, res) {
  const url = new URL(req.url, `http://${req.headers.host}`);
  const user = currentUser(req);

  if (url.pathname === "/api/login" && req.method === "POST") {
    const body = await readBody(req);
    const db = readDb();
    const found = db.users.find((item) => item.username === body.username && item.password === body.password);
    if (!found) return sendJson(res, 401, { error: "Username or password is incorrect." });
    const token = crypto.randomUUID();
    sessions.set(token, publicUser(found));
    return sendJson(res, 200, { user: publicUser(found) }, {
      "Set-Cookie": `leadDeskSession=${encodeURIComponent(token)}; HttpOnly; SameSite=Lax; Path=/`
    });
  }

  if (url.pathname === "/api/logout" && req.method === "POST") {
    const token = parseCookies(req).leadDeskSession;
    if (token) sessions.delete(token);
    return sendJson(res, 200, { ok: true }, {
      "Set-Cookie": "leadDeskSession=; HttpOnly; SameSite=Lax; Path=/; Max-Age=0"
    });
  }

  if (url.pathname === "/api/me" && req.method === "GET") {
    return sendJson(res, 200, { user: publicUser(user) });
  }

  if (!user) return sendJson(res, 401, { error: "Please log in." });

  if (url.pathname === "/api/data" && req.method === "GET") {
    const db = readDb();
    const leads = db.leads;
    const users = canViewStaff(user) ? db.users.map(staffUser) : db.users.map(publicUser);
    const archivedUsers = canViewStaff(user) ? db.archivedUsers.map(staffUser) : [];
    return sendJson(res, 200, { user, users, archivedUsers, leads });
  }

  if (url.pathname === "/api/impersonate" && req.method === "POST") {
    if (!canViewStaff(user)) return sendJson(res, 403, { error: "Only managers can log in as staff." });
    const body = await readBody(req);
    const db = readDb();
    const target = db.users.find((item) => item.username === body.username);
    if (!target) return sendJson(res, 404, { error: "User not found." });
    const token = parseCookies(req).leadDeskSession;
    if (token) sessions.set(token, publicUser(target));
    return sendJson(res, 200, { user: publicUser(target) });
  }

  if (url.pathname === "/api/leads" && req.method === "POST") {
    const body = await readBody(req);
    const db = readDb();
    const lead = {
      id: body.id || crypto.randomUUID(),
      sales: canEditAnyLead(user) ? body.sales : user.username,
      name: String(body.name || "").trim(),
      location: String(body.location || "").trim(),
      status: body.status || "New",
      chase: body.chase || "",
      stop: canEditAnyLead(user) ? (body.stop || addOneMonth(body.chase)) : addOneMonth(body.chase),
      start: body.start || "",
      end: body.end || "",
      note: String(body.note || "").trim()
    };
    if (!lead.name) return sendJson(res, 400, { error: "Lead name is required." });
    const index = db.leads.findIndex((item) => item.id === lead.id);
    if (index >= 0) {
      if (!canEditAnyLead(user) && db.leads[index].sales !== user.username) return sendJson(res, 403, { error: "Cannot edit another sales rep's lead." });
      db.leads[index] = lead;
    } else {
      db.leads.push(lead);
    }
    writeDb(db);
    return sendJson(res, 200, { lead });
  }

  if (url.pathname.startsWith("/api/leads/") && req.method === "DELETE") {
    return sendJson(res, 403, { error: "Leads cannot be deleted." });
  }

  if (url.pathname === "/api/users" && req.method === "POST") {
    if (!canManageUsers(user)) return sendJson(res, 403, { error: "Only admin can add users." });
    const body = await readBody(req);
    const db = readDb();
    const username = String(body.username || "").trim();
    if (!username || !body.password) return sendJson(res, 400, { error: "Username and password are required." });
    if (db.users.some((item) => item.username.toLowerCase() === username.toLowerCase()) || db.archivedUsers.some((item) => item.username.toLowerCase() === username.toLowerCase())) return sendJson(res, 409, { error: "That username already exists." });
    db.users.push({ username, password: String(body.password), role: body.role || "sales" });
    writeDb(db);
    return sendJson(res, 200, { ok: true });
  }

  if (url.pathname.startsWith("/api/users/") && url.pathname.endsWith("/archive") && req.method === "POST") {
    if (!canArchiveUsers(user)) return sendJson(res, 403, { error: "Only superadmin can archive users." });
    const username = decodeURIComponent(url.pathname.split("/")[3]);
    if (username === "admin") return sendJson(res, 400, { error: "The starter superadmin cannot be archived." });
    const db = readDb();
    const target = db.users.find((item) => item.username === username);
    if (!target) return sendJson(res, 404, { error: "User not found." });
    db.users = db.users.filter((item) => item.username !== username);
    db.archivedUsers.push({ ...target, archivedAt: new Date().toISOString() });
    writeDb(db);
    return sendJson(res, 200, { ok: true });
  }

  if (url.pathname.startsWith("/api/users/") && url.pathname.endsWith("/retrieve") && req.method === "POST") {
    if (!canArchiveUsers(user)) return sendJson(res, 403, { error: "Only superadmin can retrieve users." });
    const username = decodeURIComponent(url.pathname.split("/")[3]);
    const db = readDb();
    const target = db.archivedUsers.find((item) => item.username === username);
    if (!target) return sendJson(res, 404, { error: "Archived user not found." });
    db.archivedUsers = db.archivedUsers.filter((item) => item.username !== username);
    const { archivedAt, ...restored } = target;
    db.users.push(restored);
    writeDb(db);
    return sendJson(res, 200, { ok: true });
  }

  sendJson(res, 404, { error: "Not found." });
}

const server = http.createServer((req, res) => {
  if (req.url.startsWith("/api/")) {
    routeApi(req, res).catch((error) => sendJson(res, 500, { error: error.message }));
    return;
  }
  routeStatic(req, res);
});

server.listen(PORT, () => {
  ensureDb();
  console.log(`Lead Desk running at http://localhost:${PORT}`);
});
