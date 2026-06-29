const socket = io("http://localhost:3000");

const nameModal = document.getElementById("nameModal");
const nameInput = document.getElementById("nameInput");
const nameSubmitBtn = document.getElementById("nameSubmitBtn");
const app = document.querySelector(".app");

let username = "";
let currentRoom = "general";
let chatMode = "group";
let currentPrivateUser = null;

const privateMessages = {};
const unreadCounts = {};
const dmOrder = [];

const messagesEl = document.getElementById("messages");
const messageForm = document.getElementById("messageForm");
const messageInput = document.getElementById("messageInput");
const currentRoomName = document.getElementById("currentRoomName");
const currentRoomStatus = document.getElementById("currentRoomStatus");
const dmList = document.getElementById("dmList");
const userAvatar = document.getElementById("userAvatar");

function updateUserAvatar() {
  if (!userAvatar) return;
  userAvatar.textContent = username ? username.charAt(0).toUpperCase() : "A";
}

function startChat() {
  username = nameInput.value.trim() || "guest";
  updateUserAvatar();
  nameModal.classList.add("hidden");
  app.classList.add("is-ready");
  nameInput.value = "";

  if (socket.connected) {
    joinRoom(currentRoom);
  }
}

nameSubmitBtn.addEventListener("click", startChat);
nameInput.addEventListener("keydown", (e) => {
  if (e.key === "Enter") {
    e.preventDefault();
    startChat();
  }
});
nameInput.focus();

socket.on("connect", () => {
  console.log("Connected:", socket.id);
  if (username) {
    joinRoom(currentRoom);
  }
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
    moveGroupItemToTop(currentRoom);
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

function renderOnlineUsers(users) {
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
}

socket.on("onlineUsers", (users) => {
  const onlineOtherUsers = users.filter((u) => u !== username);
  const existingUsers = dmOrder.filter((u) => onlineOtherUsers.includes(u));
  const newUsers = onlineOtherUsers.filter((u) => !existingUsers.includes(u));
  dmOrder.length = 0;
  dmOrder.push(...existingUsers, ...newUsers);
  renderOnlineUsers(dmOrder);
});

function moveDmToTop(otherUser) {
  const index = dmOrder.indexOf(otherUser);
  if (index !== -1) dmOrder.splice(index, 1);
  dmOrder.unshift(otherUser);
}

function moveGroupItemToTop(room) {
  const chatList = document.getElementById("chatList");
  const item = chatList.querySelector(`.chat-item[data-room="${room}"]`);
  const header = chatList.querySelector(".dm-header");
  if (item && header && header.nextElementSibling !== item) {
    chatList.insertBefore(item, header.nextElementSibling);
  }
}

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
  currentRoomStatus.textContent = "online";

  messagesEl.innerHTML = "";

  const history = privateMessages[otherUser] || [];
  history.forEach((msg) => renderPrivateMessage(msg));

  unreadCounts[otherUser] = 0;
  updateDmBadge(otherUser);
  moveDmToTop(otherUser);
  renderOnlineUsers(dmOrder);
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

  moveDmToTop(otherUser);
  renderOnlineUsers(dmOrder);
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
    moveGroupItemToTop(currentRoom);
  } else if (chatMode === "private" && currentPrivateUser) {
    socket.emit("privateMessage", { to: currentPrivateUser, text });
    moveDmToTop(currentPrivateUser);
    renderOnlineUsers(dmOrder);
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
const newGroupModal = document.getElementById("newGroupModal");
const newGroupInput = document.getElementById("newGroupInput");
const createGroupBtn = document.getElementById("createGroupBtn");
const cancelNewGroupBtn = document.getElementById("cancelNewGroupBtn");
const closeNewGroupBtn = document.getElementById("closeNewGroupBtn");

function openNewGroupModal() {
  newGroupModal.classList.remove("hidden");
  newGroupInput.value = "";
  newGroupInput.focus();
}

function closeNewGroupModal() {
  newGroupModal.classList.add("hidden");
  newGroupInput.value = "";
}

function createNewGroup() {
  const groupName = newGroupInput.value.trim();
  if (!groupName) return;

  const roomId = groupName.toLowerCase().replace(/\s+/g, "-");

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
  closeNewGroupModal();
  joinRoom(roomId);
}

newGroupBtn.addEventListener("click", openNewGroupModal);
createGroupBtn.addEventListener("click", createNewGroup);
cancelNewGroupBtn.addEventListener("click", closeNewGroupModal);
closeNewGroupBtn.addEventListener("click", closeNewGroupModal);
newGroupInput.addEventListener("keydown", (e) => {
  if (e.key === "Enter") {
    e.preventDefault();
    createNewGroup();
  }
});
newGroupModal.addEventListener("click", (e) => {
  if (e.target === newGroupModal) closeNewGroupModal();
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
