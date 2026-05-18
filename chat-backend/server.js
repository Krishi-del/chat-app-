const express = require('express');
const http = require('http');
const socketio = require('socket.io');
const cors = require('cors');
const mongoose = require('mongoose');

const app = express();
app.use(cors());
app.use(express.json());

const server = http.createServer(app);
const io = socketio(server, { cors: { origin: '*' } });

// ✅ MongoDB connection
mongoose.connect('mongodb://127.0.0.1:27017/chat-app')
  .then(() => console.log("✅ MongoDB connected"))
  .catch((err) => console.error("❌ MongoDB error:", err));

// Schema
const messageSchema = new mongoose.Schema({
  from: String,
  to: String,
  message: String,
  timestamp: { type: Date, default: Date.now },
});

const Message = mongoose.model('Message', messageSchema);

// Users map
const users = {}; // { socketId: username }

// Socket connection
io.on('connection', (socket) => {
  console.log('User connected:', socket.id);

  // Join
  socket.on('join', async ({ username }) => {
    users[socket.id] = username;

    socket.emit('joined', {
      success: true,
      socketId: socket.id,
    });

    io.emit('onlineUsers', users);

    // Send previous messages
    const prevMessages = await Message.find({
      $or: [{ from: username }, { to: username }],
    }).sort({ timestamp: 1 });

    socket.emit('previousMessages', prevMessages);
  });

  // Send private message
  socket.on('sendPrivateMessage', async ({ toSocketId, message }) => {
    const fromUsername = users[socket.id];
    const toUsername = users[toSocketId];

    if (!toUsername) return;

    const newMessage = new Message({
      from: fromUsername,
      to: toUsername,
      message,
    });

    await newMessage.save();

    // Send to receiver
    io.to(toSocketId).emit('receiveMessage', {
      from: fromUsername,
      message,
    });

    // Send to sender
    socket.emit('receiveMessage', {
      from: fromUsername,
      message,
    });
  });

  // Disconnect
  socket.on('disconnect', () => {
    console.log('Disconnected:', socket.id);
    delete users[socket.id];
    io.emit('onlineUsers', users);
  });
});

const PORT = 5000;
server.listen(PORT, () => console.log(`Server running on port ${PORT}`));