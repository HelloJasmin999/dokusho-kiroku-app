const http = require("http");
const fs = require("fs");
const path = require("path");

const PORT = process.env.PORT || 3100;
const DATA_FILE = path.join(__dirname, "books.json");

function loadBooks(){
  try{
    return JSON.parse(fs.readFileSync(DATA_FILE, "utf8"));
  }catch(e){
    return [];
  }
}

function saveBooks(books){
  fs.writeFileSync(DATA_FILE, JSON.stringify(books, null, 2), "utf8");
}

const MAX_BODY_BYTES = 2_000_000; // 2MB
const LIMITS = { title: 200, author: 200, memo: 5000 };

function validateBooks(books){
  if (!Array.isArray(books)) return "データの形式が正しくありません";
  for (const b of books) {
    if (typeof b.title !== "string" || !b.title.trim()) return "タイトルが空の本があります";
    if (b.title.length > LIMITS.title) return `タイトルが長すぎる本があります(上限${LIMITS.title}文字)`;
    if (b.author && String(b.author).length > LIMITS.author) return `著者名が長すぎる本があります(上限${LIMITS.author}文字)`;
    if (b.memo && String(b.memo).length > LIMITS.memo) return `感想メモが長すぎる本があります(上限${LIMITS.memo}文字)`;
  }
  return null;
}

const MIME = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css" };

function serveStatic(req, res){
  const urlPath = req.url === "/" ? "/index.html" : req.url.split("?")[0];
  const filePath = path.join(__dirname, decodeURIComponent(urlPath));
  if (!filePath.startsWith(__dirname)) {
    res.writeHead(403);
    return res.end();
  }
  fs.readFile(filePath, (err, data) => {
    if (err) {
      res.writeHead(404);
      return res.end("Not found");
    }
    const type = MIME[path.extname(filePath)] || "application/octet-stream";
    res.writeHead(200, { "Content-Type": `${type}; charset=utf-8` });
    res.end(data);
  });
}

function handleGetBooks(req, res){
  res.writeHead(200, { "Content-Type": "application/json; charset=utf-8" });
  res.end(JSON.stringify(loadBooks()));
}

function handleSaveBooks(req, res){
  let body = "";
  let tooLarge = false;
  req.on("data", (chunk) => {
    if (tooLarge) return;
    body += chunk;
    if (body.length > MAX_BODY_BYTES) {
      tooLarge = true;
      res.writeHead(413, { "Content-Type": "application/json; charset=utf-8" });
      res.end(JSON.stringify({ ok: false, error: "送信データが大きすぎます" }));
      req.destroy();
    }
  });
  req.on("end", () => {
    if (tooLarge) return;
    try{
      const books = JSON.parse(body);
      const error = validateBooks(books);
      if (error) {
        res.writeHead(400, { "Content-Type": "application/json; charset=utf-8" });
        return res.end(JSON.stringify({ ok: false, error }));
      }
      saveBooks(books);
      res.writeHead(200, { "Content-Type": "application/json; charset=utf-8" });
      res.end(JSON.stringify({ ok: true }));
    }catch(e){
      res.writeHead(400, { "Content-Type": "application/json; charset=utf-8" });
      res.end(JSON.stringify({ ok: false, error: "送信データを解釈できませんでした" }));
    }
  });
}

const server = http.createServer((req, res) => {
  if (req.url.startsWith("/api/books") && req.method === "GET") return handleGetBooks(req, res);
  if (req.url.startsWith("/api/books") && req.method === "POST") return handleSaveBooks(req, res);
  return serveStatic(req, res);
});

server.listen(PORT, () => {
  console.log(`読書記録アプリ起動中: http://localhost:${PORT}`);
});
