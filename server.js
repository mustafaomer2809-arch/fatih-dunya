// Fatih Dünya çok oyunculu sunucu — Socket.IO, oda başına en fazla 100 kişi
const express = require("express");
const http = require("http");
const path = require("path");
const { Server } = require("socket.io");

const MAX_ROOM_PLAYERS = 100;
const PORT = process.env.PORT || 3000;

const app = express();
const fs = require("fs");
const GAME_FILE = [path.join(__dirname, "index.html"), path.join(__dirname, "public", "index.html")].find((p) => fs.existsSync(p));
app.get(["/", "/index.html"], (_req, res) => {
  if (!GAME_FILE) return res.status(500).send("index.html bulunamadı. index.html dosyasını server.js ile aynı yere yükle.");
  res.sendFile(GAME_FILE);
});
app.get("/health", (_req, res) => res.send("ok"));

const server = http.createServer(app);
const io = new Server(server, { maxHttpBufferSize: 1e5, cors: { origin: "*" } });

const cleanRoom = (c) => String(c || "").toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 8);

io.on("connection", (socket) => {
  let room = null;
  let clientId = null;
  let lastMsg = 0;
  let burst = 0;

  const leave = () => {
    if (!room) return;
    socket.to(room).emit("msg", { type: "leave", clientId, server: "TR-EU-GLOBAL-1" });
    socket.leave(room);
    room = null;
  };

  socket.on("join", (data, ack) => {
    const code = cleanRoom(data && data.room);
    if (!code) return ack && ack({ ok: false, error: "Geçersiz oda kodu." });
    if (room === code) return ack && ack({ ok: true, count: io.sockets.adapter.rooms.get(code)?.size || 1 });
    const current = io.sockets.adapter.rooms.get(code)?.size || 0;
    if (current >= MAX_ROOM_PLAYERS) {
      return ack && ack({ ok: false, error: "Oda dolu (" + MAX_ROOM_PLAYERS + "/" + MAX_ROOM_PLAYERS + ")." });
    }
    leave();
    room = code;
    clientId = String((data && data.clientId) || socket.id).slice(0, 32);
    socket.join(room);
    ack && ack({ ok: true, count: current + 1 });
  });

  socket.on("msg", (m) => {
    if (!room || !m || typeof m !== "object") return;
    const now = Date.now();
    if (now - lastMsg < 1000) { if (++burst > 30) return; } else { burst = 0; }
    lastMsg = now;
    m.clientId = clientId; // sahte kimliği engelle
    socket.to(room).emit("msg", m);
  });

  socket.on("disconnect", leave);
});

server.listen(PORT, () => console.log("Fatih Dünya sunucusu port " + PORT + " üzerinde çalışıyor"));
