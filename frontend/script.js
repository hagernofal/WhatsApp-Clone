const socket = io("http://localhost:3000");

let username = prompt("enter your name:") || "guest";

let currentRoom = "general"; 
let chatMode = "group"; 
let currentPrivateUser = null; 

const privateMessages = {};
const unreadCounts = {}; 
const messagesEl = document.getElementById("messages");
const messageForm = document.getElementById("messageForm");
const messageInput = document.getElementById("messageInput");
const currentRoomName = document.getElementById("currentRoomName");
const currentRoomStatus = document.getElementById("currentRoomStatus");
const dmList = document.getElementById("dmList");

socket.on("connect", () => {
  console.log("✅ Connected:", socket.id);
  joinRoom(currentRoom);
});

function joinRoom(room) {
  chatMode = "group";
  currentRoom = room;
  currentPrivateUser = null;

  currentRoomName.textContent = room === "general" ? " public group " : room;
  messagesEl.innerHTML = "";
  socket.emit("joinRoom", { username, room });
}

socket.on("message", (data) => {
  if (chatMode === "group") {
    renderGroupMessage(data);
  }
});

socket.on("roomUsers", (users) => {
  if (chatMode === "group") {
    if (users.length === 0) {
      currentRoomStatus.textContent = "no members";
    } else {
      currentRoomStatus.textContent = `connected: ${users.join("، ")}`;
    }
  }
});

function renderGroupMessage(data) {
  const div = document.createElement("div");

  if (data.system) {
    div.className = "message system";
    div.style.alignSelf = "center";
    div.style.background = "#d9fdd3";
    div.style.fontSize = "12px";
    div.style.color = "#555";
    div.textContent = data.text;
  } else {
    const isMe = data.username === username;
    div.className = "message " + (isMe ? "sent" : "received");
    div.innerHTML = `
      ${!isMe ? `<span class="sender">${data.username}</span>` : ""}
      ${data.text}
      <span class="time">${data.time}</span>
    `;
  }

  messagesEl.appendChild(div);
  messagesEl.scrollTop = messagesEl.scrollHeight;
}

socket.on("onlineUsers", (users) => {
  dmList.innerHTML = "";

  const otherUsers = users.filter((u) => u !== username);

  if (otherUsers.length === 0) {
    dmList.innerHTML = `<li class="no-users"> no one is online now</li>`;
    return;
  }

  otherUsers.forEach((otherUser) => {
    const li = document.createElement("li");
    li.className = "chat-item dm";
    li.dataset.user = otherUser;

    if (chatMode === "private" && currentPrivateUser === otherUser) {
      li.classList.add("active");
    }

    li.innerHTML = `
      <div class="avatar">${otherUser.charAt(0).toUpperCase()}</div>
      <div class="chat-info">
        <div class="chat-name">${otherUser}</div>
        <div class="chat-last-msg">enter to private chat</div>
      </div>
    `;

    li.addEventListener("click", () => openPrivateChat(otherUser));
    dmList.appendChild(li);
    updateDmBadge(otherUser);
  });
});

function openPrivateChat(otherUser) {
  chatMode = "private";
  currentPrivateUser = otherUser;

  document
    .querySelectorAll(".chat-item")
    .forEach((i) => i.classList.remove("active"));
  const dmItem = document.querySelector(
    `.chat-item.dm[data-user="${otherUser}"]`,
  );
  if (dmItem) dmItem.classList.add("active");

  currentRoomName.textContent = otherUser;
  currentRoomStatus.textContent = "private chat";

  messagesEl.innerHTML = "";

  const history = privateMessages[otherUser] || [];
  history.forEach((msg) => renderPrivateMessage(msg));

  unreadCounts[otherUser] = 0;
  updateDmBadge(otherUser);
}

socket.on("privateMessage", (data) => {
  const otherUser = data.from === username ? data.to : data.from;

  if (!privateMessages[otherUser]) privateMessages[otherUser] = [];
  privateMessages[otherUser].push(data);

  const isCurrentlyOpen =
    chatMode === "private" && currentPrivateUser === otherUser;

  if (isCurrentlyOpen) {
    renderPrivateMessage(data);
  } else if (data.from !== username) {
    unreadCounts[otherUser] = (unreadCounts[otherUser] || 0) + 1;
    updateDmBadge(otherUser);
  }
});

function renderPrivateMessage(data) {
  const div = document.createElement("div");
  const isMe = data.from === username;

  div.className = "message " + (isMe ? "sent" : "received");
  div.innerHTML = `
    ${!isMe ? `<span class="sender">${data.from}</span>` : ""}
    ${data.text}
    <span class="time">${data.time}</span>
  `;

  messagesEl.appendChild(div);
  messagesEl.scrollTop = messagesEl.scrollHeight;
}

messageForm.addEventListener("submit", (e) => {
  e.preventDefault();
  const text = messageInput.value.trim();
  if (text === "") return;

  if (chatMode === "group") {
    socket.emit("chatMessage", text);
  } else if (chatMode === "private" && currentPrivateUser) {
    socket.emit("privateMessage", { to: currentPrivateUser, text });
  }

  messageInput.value = "";
});

const chatItems = document.querySelectorAll(".chat-item:not(.dm)");

chatItems.forEach((item) => {
  item.addEventListener("click", () => {
    document
      .querySelectorAll(".chat-item")
      .forEach((i) => i.classList.remove("active"));
    item.classList.add("active");

    const room = item.dataset.room;
    joinRoom(room);
  });
});

const newGroupBtn = document.getElementById("newGroupBtn");
const chatList = document.getElementById("chatList");

newGroupBtn.addEventListener("click", () => {
  const groupName = prompt("enter name of new group:");
  if (!groupName || groupName.trim() === "") return;

  const roomId = groupName.trim().toLowerCase().replace(/\s+/g, "-");

  const li = document.createElement("li");
  li.className = "chat-item";
  li.dataset.room = roomId;
  li.innerHTML = `
    <div class="avatar">#</div>
    <div class="chat-info">
      <div class="chat-name">${groupName}</div>
      <div class="chat-last-msg">new group</div>
    </div>
  `;

  li.addEventListener("click", () => {
    document
      .querySelectorAll(".chat-item")
      .forEach((i) => i.classList.remove("active"));
    li.classList.add("active");
    joinRoom(roomId);
  });

  chatList.appendChild(li);

  document
    .querySelectorAll(".chat-item")
    .forEach((i) => i.classList.remove("active"));
  li.classList.add("active");
  joinRoom(roomId);
});

function updateDmBadge(otherUser) {
  const dmItem = document.querySelector(
    `.chat-item.dm[data-user="${otherUser}"]`,
  );
  if (!dmItem) return;

  let badge = dmItem.querySelector(".unread-badge");
  const count = unreadCounts[otherUser] || 0;

  if (count > 0) {
    if (!badge) {
      badge = document.createElement("span");
      badge.className = "unread-badge";
      dmItem.appendChild(badge);
    }
    badge.textContent = count;

    const lastMsgEl = dmItem.querySelector(".chat-last-msg");
    if (lastMsgEl) lastMsgEl.textContent = "new message";
  } else if (badge) {
    badge.remove();
  }
}
