import express from "express";
import { createServer as createViteServer } from "vite";
import path from "path";
import { fileURLToPath } from "url";
import Database from "better-sqlite3";
import cors from "cors";
import multer from "multer";
import fs from "fs";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// Ensure upload directory exists
const uploadDir = path.join(process.cwd(), "uploads");
if (!fs.existsSync(uploadDir)) {
  fs.mkdirSync(uploadDir);
}

// Multer Config
const storage = multer.diskStorage({
  destination: (req, file, cb) => cb(null, "uploads/"),
  filename: (req, file, cb) => {
    const uniqueSuffix = Date.now() + "-" + Math.round(Math.random() * 1e9);
    cb(null, uniqueSuffix + path.extname(file.originalname));
  }
});
const upload = multer({ storage });

const app = express();
const PORT = 3000;

// Initialize Database
const db = new Database("psht_members.db");
db.exec(`
  CREATE TABLE IF NOT EXISTS members (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    nama TEXT NOT NULL,
    no_wa TEXT,
    rayon TEXT,
    ranting TEXT,
    tahun_disahkan INTEGER,
    ttl TEXT,
    alamat TEXT,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP
  )
`);

// Migration: Add foto_url if it doesn't exist
try {
  db.exec("ALTER TABLE members ADD COLUMN foto_url TEXT");
  console.log("Added foto_url column to members table");
} catch (e) {
  // Column probably already exists
}

app.use(cors());
app.use(express.json());
app.use("/uploads", express.static(path.join(process.cwd(), "uploads")));

// Upload Route
app.post("/api/upload", upload.single("foto"), (req, res) => {
  if (!req.file) return res.status(400).json({ error: "No file uploaded" });
  res.json({ url: `/uploads/${req.file.filename}` });
});

// API Routes
app.get("/api/members", (req, res) => {
  try {
    const { search, rayon, tahun, ranting } = req.query;
    let query = "SELECT * FROM members WHERE 1=1";
    const params: any[] = [];

    if (search) {
      query += " AND (nama LIKE ? OR no_wa LIKE ? OR alamat LIKE ?)";
      params.push(`%${search}%`, `%${search}%`, `%${search}%`);
    }

    if (rayon) {
      query += " AND rayon = ?";
      params.push(rayon);
    }

    if (tahun) {
      query += " AND tahun_disahkan = ?";
      params.push(tahun);
    }

    if (ranting) {
      query += " AND ranting = ?";
      params.push(ranting);
    }

    query += " ORDER BY created_at DESC";
    
    const members = db.prepare(query).all(...params);
    res.json(members);
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
});

app.post("/api/members", (req, res) => {
  console.log("POST /api/members received body:", req.body);
  try {
    const { nama, no_wa, rayon, ranting, tahun_disahkan, ttl, alamat, foto_url } = req.body;
    
    if (!nama || !rayon || !tahun_disahkan) {
      return res.status(400).json({ error: "Nama, Rayon, and Tahun Disahkan are required" });
    }

    const stmt = db.prepare(`
      INSERT INTO members (nama, no_wa, rayon, ranting, tahun_disahkan, ttl, alamat, foto_url)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?)
    `);
    const info = stmt.run(nama, no_wa || "", rayon, ranting || "", tahun_disahkan, ttl || "", alamat || "", foto_url || "");
    console.log("Member created with ID:", info.lastInsertRowid);
    res.status(201).json({ id: info.lastInsertRowid });
  } catch (error: any) {
    console.error("Error creating member:", error);
    res.status(500).json({ error: error.message });
  }
});

app.put("/api/members/:id", (req, res) => {
  console.log("PUT /api/members/:id received body:", req.body);
  try {
    const id = parseInt(req.params.id);
    if (isNaN(id)) return res.status(400).json({ error: "Invalid ID" });
    
    const { nama, no_wa, rayon, ranting, tahun_disahkan, ttl, alamat, foto_url } = req.body;
    
    if (!nama || !rayon || !tahun_disahkan) {
      return res.status(400).json({ error: "Nama, Rayon, and Tahun Disahkan are required" });
    }

    const stmt = db.prepare(`
      UPDATE members 
      SET nama = ?, no_wa = ?, rayon = ?, ranting = ?, tahun_disahkan = ?, ttl = ?, alamat = ?, foto_url = ?
      WHERE id = ?
    `);
    stmt.run(nama, no_wa || "", rayon, ranting || "", tahun_disahkan, ttl || "", alamat || "", foto_url || "", id);
    res.json({ success: true });
  } catch (error: any) {
    console.error("Error updating member:", error);
    res.status(500).json({ error: error.message });
  }
});

app.delete("/api/members/:id", (req, res) => {
  try {
    const id = parseInt(req.params.id);
    if (isNaN(id)) return res.status(400).json({ error: "Invalid ID" });
    db.prepare("DELETE FROM members WHERE id = ?").run(id);
    res.json({ success: true });
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
});

// Vite Integration
async function setupVite() {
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
    console.log(`Server running on http://localhost:${PORT}`);
  });
}

setupVite();
