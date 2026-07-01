const express = require('express');
const http = require('http');
const { Server } = require('socket.io');

const app = express();
const server = http.createServer(app);
const io = new Server(server);

// سرو فایل‌های استاتیک از پوشه public
app.use(express.static('public'));

// لیست کاربران آنلاین
const onlineUsers = new Map(); // key: socket.id, value: { name, room }

io.on('connection', (socket) => {
  console.log('کاربر متصل شد:', socket.id);

  // ثبت‌نام با اسم
  socket.on('register', (name) => {
    onlineUsers.set(socket.id, { name, room: null });
    // ارسال لیست کاربران آنلاین در لابی (کسانی که توی اتاق نیستند)
    io.emit('onlineUsers', Array.from(onlineUsers.values()).filter(u => u.room === null).map(u => u.name));
  });

  // ساخت اتاق
  socket.on('createRoom', () => {
    const roomId = Math.random().toString(36).substring(2, 7).toUpperCase();
    socket.join(roomId);
    const user = onlineUsers.get(socket.id);
    if (user) {
      user.room = roomId;
      socket.emit('roomCreated', roomId);
      io.to(roomId).emit('playerJoined', user.name);
      // به‌روزرسانی لیست آنلاین (کسانی که توی لابی هستند)
      io.emit('onlineUsers', Array.from(onlineUsers.values()).filter(u => u.room === null).map(u => u.name));
    }
  });

  // پیوستن به اتاق
  socket.on('joinRoom', (roomId) => {
    const room = io.sockets.adapter.rooms.get(roomId);
    if (room && room.size === 1) {
      socket.join(roomId);
      const user = onlineUsers.get(socket.id);
      if (user) {
        user.room = roomId;
        socket.emit('roomJoined', roomId);
        io.to(roomId).emit('playerJoined', user.name);
        io.emit('onlineUsers', Array.from(onlineUsers.values()).filter(u => u.room === null).map(u => u.name));
        // شروع بازی
        const players = Array.from(io.sockets.adapter.rooms.get(roomId)).map(id => onlineUsers.get(id)?.name);
        io.to(roomId).emit('startGame', {
          board: ['','','','','','','','',''],
          turn: 'X',
          players: players
        });
      }
    } else {
      socket.emit('error', 'اتاق معتبر نیست یا پر است.');
    }
  });

  // حرکت در بازی
  socket.on('makeMove', ({ roomId, index, player }) => {
    io.to(roomId).emit('moveMade', { index, player });
  });

  // ترک اتاق
  socket.on('leaveRoom', () => {
    const user = onlineUsers.get(socket.id);
    if (user && user.room) {
      const roomId = user.room;
      socket.leave(roomId);
      io.to(roomId).emit('playerLeft', user.name);
      user.room = null;
      io.emit('onlineUsers', Array.from(onlineUsers.values()).filter(u => u.room === null).map(u => u.name));
    }
  });

  // قطع اتصال
  socket.on('disconnect', () => {
    const user = onlineUsers.get(socket.id);
    if (user) {
      if (user.room) {
        io.to(user.room).emit('playerLeft', user.name);
      }
      onlineUsers.delete(socket.id);
      io.emit('onlineUsers', Array.from(onlineUsers.values()).filter(u => u.room === null).map(u => u.name));
    }
  });
});

// پورت پیش‌فرض Render یا 10000
const PORT = process.env.PORT || 10000;
server.listen(PORT, () => {
  console.log(`Server running on port ${PORT}`);
});