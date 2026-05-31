import express from "express";
import path from "path";
import fs from "fs";
import crypto from "crypto";
import { createServer as createViteServer } from "vite";

const app = express();
const PORT = 3000;

app.use(express.json());

// Prepare directories
const dataDir = path.join(process.cwd(), "data");
if (!fs.existsSync(dataDir)) {
  fs.mkdirSync(dataDir, { recursive: true });
}

const usersFile = path.join(dataDir, "users.json");
const sessionsFile = path.join(dataDir, "sessions.json");
const messagesFile = path.join(dataDir, "messages.json");
const logFile = path.join(dataDir, "server.log");

// Helper to initialize files safely
const initFiles = () => {
  if (!fs.existsSync(usersFile)) fs.writeFileSync(usersFile, "[]");
  if (!fs.existsSync(sessionsFile)) fs.writeFileSync(sessionsFile, "[]");
  if (!fs.existsSync(messagesFile)) fs.writeFileSync(messagesFile, "[]");
  if (!fs.existsSync(logFile)) fs.writeFileSync(logFile, "");
};

initFiles();

// Thread-safe-ish synchronous helper operations to avoid race conditions and replicate Kotlin synchronization
const readJSON = (filePath: string): any => {
  try {
    if (!fs.existsSync(filePath)) return [];
    const content = fs.readFileSync(filePath, "utf-8");
    return content.trim() ? JSON.parse(content) : [];
  } catch (err) {
    return [];
  }
};

const writeJSON = (filePath: string, data: any): void => {
  fs.writeFileSync(filePath, JSON.stringify(data, null, 2), "utf-8");
};

const appendToLog = (method: string, reqPath: string, username: string | null) => {
  const timestamp = new Date().toISOString().substring(0, 19); // "2025-02-10T12:10:00" style
  const user = username || "guest";
  const logLine = `${timestamp} ${method} ${reqPath} ${user}\n`;
  fs.appendFileSync(logFile, logLine, "utf-8");
  console.log(`[SIMULATED KOTLIN LOG] ${logLine.trim()}`);
};

const extractUserFromHeader = (req: express.Request): string | null => {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith("Bearer ")) return null;
  const token = authHeader.substring(7).trim();
  const sessions = readJSON(sessionsFile);
  const session = sessions.find((s: any) => s.token === token);
  return session ? session.username : null;
};

// --- SIMULATED KOTLIN BACKEND HTTP ROUTES ---

// Middleware to automatically capture and log request metrics
app.use((req, res, next) => {
  // Allow system routes to bypass simulated logging to avoid polluting logs
  if (req.path.startsWith("/api/admin") || req.path.startsWith("/@") || req.path.startsWith("/src") || req.path.startsWith("/node_modules")) {
    return next();
  }
  next();
});

// Options route for CORS preflights
app.options("*", (req, res) => {
  res.header("Access-Control-Allow-Origin", "*");
  res.header("Access-Control-Allow-Methods", "GET, POST, DELETE, OPTIONS");
  res.header("Access-Control-Allow-Headers", "Content-Type, Authorization");
  res.sendStatus(200);
});

// 2.1. Регистрация пользователя (POST /api/register)
app.post("/api/register", (req, res) => {
  const { username, password } = req.body;
  
  if (!username || !password) {
    appendToLog("POST", "/register", null);
    res.status(400).json({ error: "Username and password are required" });
    return;
  }

  const users = readJSON(usersFile);
  const userExists = users.some(
    (u: any) => u.username.toLowerCase() === username.toLowerCase()
  );

  if (userExists) {
    appendToLog("POST", "/register", null);
    res.status(400).json({ error: "User already exists or inputs invalid" });
    return;
  }

  // Hash password simple representation
  const passwordHash = crypto.createHash("sha256").update(password).digest("hex");
  users.push({ username, passwordHash });
  writeJSON(usersFile, users);

  appendToLog("POST", "/register", null);
  // Returns HTTP 201 Created
  res.status(201).json({ success: true, message: "User registered successfully!" });
});

// 2.2. Авторизация пользователя (POST /api/login)
app.post("/api/login", (req, res) => {
  const { username, password } = req.body;

  if (!username || !password) {
    appendToLog("POST", "/login", null);
    res.status(400).json({ error: "Username and password are required" });
    return;
  }

  const users = readJSON(usersFile);
  const passwordHash = crypto.createHash("sha256").update(password).digest("hex");
  const user = users.find(
    (u: any) => u.username.toLowerCase() === username.toLowerCase() && u.passwordHash === passwordHash
  );

  if (!user) {
    appendToLog("POST", "/login", null);
    res.status(401).json({ error: "Invalid username or password credentials" });
    return;
  }

  // Issue random token value
  const token = crypto.randomBytes(16).toString("hex");
  const sessions = readJSON(sessionsFile);
  
  // Clear any existing sessions for this user
  const sanitizedSessions = sessions.filter((s: any) => s.username.toLowerCase() !== username.toLowerCase());
  
  const newSession = {
    token,
    username: user.username,
    createdAt: new Date().toISOString()
  };
  sanitizedSessions.push(newSession);
  writeJSON(sessionsFile, sanitizedSessions);

  appendToLog("POST", "/login", user.username);
  // Returns HTTP 200 OK
  res.status(200).json({ token });
});

// 2.4. Получение списка сообщений (GET /api/messages)
app.get("/api/messages", (req, res) => {
  const loggedInUser = extractUserFromHeader(req);
  const messages = readJSON(messagesFile);
  
  appendToLog("GET", "/messages", loggedInUser);
  res.status(200).json(messages);
});

// 2.3. Создание сообщения (POST /api/messages)
app.post("/api/messages", (req, res) => {
  const loggedInUser = extractUserFromHeader(req);
  if (!loggedInUser) {
    appendToLog("POST", "/messages", null);
    res.status(401).json({ error: "Authentication token required" });
    return;
  }

  const { text } = req.body;
  if (!text || text.trim() === "") {
    appendToLog("POST", "/messages", loggedInUser);
    res.status(400).json({ error: "Message text cannot be blank" });
    return;
  }

  const messages = readJSON(messagesFile);
  const nextId = messages.reduce((max: number, m: any) => m.id > max ? m.id : max, 0) + 1;
  const newMessage = {
    id: nextId,
    author: loggedInUser,
    text,
    createdAt: new Date().toISOString().substring(0, 19)
  };

  messages.push(newMessage);
  writeJSON(messagesFile, messages);

  appendToLog("POST", "/messages", loggedInUser);
  res.status(201).json(newMessage);
});

// 2.5. Удаление сообщения (DELETE /api/messages/:id)
app.delete("/api/messages/:id", (req, res) => {
  const loggedInUser = extractUserFromHeader(req);
  if (!loggedInUser) {
    appendToLog("DELETE", `/messages/${req.params.id}`, null);
    res.status(401).json({ error: "Authentication token required" });
    return;
  }

  const id = parseInt(req.params.id);
  if (isNaN(id)) {
    appendToLog("DELETE", `/messages/${req.params.id}`, loggedInUser);
    res.status(400).json({ error: "Invalid message ID format" });
    return;
  }

  const messages = readJSON(messagesFile);
  const message = messages.find((m: any) => m.id === id);

  if (!message) {
    appendToLog("DELETE", `/messages/${id}`, loggedInUser);
    res.status(404).json({ error: `Message not found with ID: ${id}` });
    return;
  }

  // Rules boundary: only creator can delete
  if (message.author.toLowerCase() !== loggedInUser.toLowerCase()) {
    appendToLog("DELETE", `/messages/${id}`, loggedInUser);
    res.status(403).json({ error: "You are not permitted to delete messages authored by other users" });
    return;
  }

  const updatedMessages = messages.filter((m: any) => m.id !== id);
  writeJSON(messagesFile, updatedMessages);

  appendToLog("DELETE", `/messages/${id}`, loggedInUser);
  res.status(200).json({ success: true, message: "Message deleted successfully" });
});

// --- ADMIN / DEV WORKSPACE CONTROLS ---

// Get contents of JSON and LOG files for the visual system IDE explorer
app.get("/api/admin/files", (req, res) => {
  initFiles();
  const users = fs.readFileSync(usersFile, "utf-8");
  const sessions = fs.readFileSync(sessionsFile, "utf-8");
  const messages = fs.readFileSync(messagesFile, "utf-8");
  const logs = fs.readFileSync(logFile, "utf-8");

  res.status(200).json({
    users: JSON.parse(users),
    sessions: JSON.parse(sessions),
    messages: JSON.parse(messages),
    logs: logs.split("\n").filter(Boolean)
  });
});

// Reset simulation files to allow dynamic play sandbox repeating
app.post("/api/admin/reset", (req, res) => {
  fs.writeFileSync(usersFile, "[]");
  fs.writeFileSync(sessionsFile, "[]");
  fs.writeFileSync(messagesFile, "[]");
  fs.writeFileSync(logFile, "");
  res.status(200).json({ success: true });
});

// Inject simulated logs to demonstrate multiple threads
app.post("/api/admin/simulate-log", (req, res) => {
  const methods = ["GET", "POST", "DELETE"];
  const paths = ["/messages", "/login", "/register", "/messages/1", "/messages/2"];
  const users = ["alex", "steve", "maria", "guest", "elena"];
  
  const m = methods[Math.floor(Math.random() * methods.length)];
  const p = paths[Math.floor(Math.random() * paths.length)];
  const u = users[Math.floor(Math.random() * users.length)];
  
  appendToLog(m, p, u === "guest" ? null : u);
  res.status(200).json({ success: true });
});


// Start custom Express + Vite layer serving
async function startServer() {
  if (process.env.NODE_ENV !== "production") {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.join(process.cwd(), "dist");
    app.use(express.static(distPath));
    app.get("*", (req, res) => {
      res.sendFile(path.join(distPath, "index.html"));
    });
  }

  app.listen(PORT, "0.0.0.0", () => {
    console.log(`[SYSTEM] Client running on http://localhost:${PORT}`);
    console.log(`[SYSTEM] Simulated Kotlin HTTP service active on http://localhost:${PORT}/api`);
  });
}

startServer();
