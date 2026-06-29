const express = require("express");
const http = require("http");
const { Server } = require("socket.io");
const cors = require("cors");

const app = express();
app.use(cors());
const server = http.createServer(app);
const io = new Server(server, {
  cors: {
    origin: "*",
  },
});

const roomUsers = {};
const onlineUsers = {};

function getRoomUsersList(room) {
  return roomUsers[room] ? Array.from(roomUsers[room]) : [];
}

io.on("connection", (socket) => {
  console.log("New client connected:", socket.id);

  socket.on("joinRoom", ({ username, room }) => {
    onlineUsers[username] = socket.id;
  io.emit("onlineUsers", Object.keys(onlineUsers)); 
  if (socket.room) {
    socket.leave(socket.room);

    if (roomUsers[socket.room]) {
      roomUsers[socket.room].delete(socket.username);
    }

    socket.to(socket.room).emit("message", {
      system: true,
      text: `${socket.username} leaved the group`,
      time: new Date().toLocaleTimeString("ar-EG", { hour: "2-digit", minute: "2-digit" }),
    });

    io.to(socket.room).emit("roomUsers", getRoomUsersList(socket.room));
  }

  socket.username = username;
  socket.room = room;
  socket.join(room);

  if (!roomUsers[room]) roomUsers[room] = new Set();
  roomUsers[room].add(username);

  console.log(`${username} joined room: ${room}`);

  socket.to(room).emit("message", {
    system: true,
    text: `${username}  joined the group`,
    time: new Date().toLocaleTimeString("ar-EG", { hour: "2-digit", minute: "2-digit" }),
  });

  socket.emit("message", {
    system: true,
    text: `welcome to group ${room}`,
    time: new Date().toLocaleTimeString("ar-EG", { hour: "2-digit", minute: "2-digit" }),
  });

  io.to(room).emit("roomUsers", getRoomUsersList(room));
});

  socket.on("chatMessage", (text) => {
    const payload = {
      username: socket.username,
      text,
      time: new Date().toLocaleTimeString("ar-EG", { hour: "2-digit", minute: "2-digit" }),
    };

    io.to(socket.room).emit("message", payload);
  });
  socket.on("privateMessage", ({ to, text }) => {
    const payload = {
      from: socket.username,
      to,
      text,
      time: new Date().toLocaleTimeString("ar-EG", { hour: "2-digit", minute: "2-digit" }),
    };

    const targetSocketId = onlineUsers[to];

    if (targetSocketId) {
      io.to(targetSocketId).emit("privateMessage", payload);
    }

    socket.emit("privateMessage", payload);
  });

  socket.on("disconnect", () => {
  console.log("Client disconnected:", socket.id);
  if (socket.username) {
    delete onlineUsers[socket.username];
    io.emit("onlineUsers", Object.keys(onlineUsers));
  }

  if (socket.room && socket.username) {
    if (roomUsers[socket.room]) {
      roomUsers[socket.room].delete(socket.username);
    }

    socket.to(socket.room).emit("message", {
      system: true,
      text: `${socket.username} leaved the group`,
      time: new Date().toLocaleTimeString("ar-EG", { hour: "2-digit", minute: "2-digit" }),
    });

    io.to(socket.room).emit("roomUsers", getRoomUsersList(socket.room));
  }
});
});

const PORT = 3000;
server.listen(PORT, () => {
  console.log(`Server running on http://localhost:${PORT}`);
});