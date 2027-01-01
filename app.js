// ====================== CONFIGURACIÓN FIREBASE ======================
const firebaseConfig = {
  apiKey: "AIzaSyBkiMJlP6c5yE3HNYin921mf5RiatBGXd0",
  authDomain: "mesajuego-dfb6d.firebaseapp.com",
  databaseURL: "https://mesajuego-dfb6d-default-rtdb.firebaseio.com",
  projectId: "mesajuego-dfb6d",
  storageBucket: "mesajuego-dfb6d.firebasestorage.app",
  messagingSenderId: "539432015838",
  appId: "1:539432015838:web:d99802ef2ca0c05ee36f4f"
};

firebase.initializeApp(firebaseConfig);
const db = firebase.database();

// ====================== CATÁLOGO DESDE juegos/catalogo.js ======================
const CATALOG_LIST = Array.isArray(window.MesaCatalogo) && window.MesaCatalogo.length
  ? window.MesaCatalogo
  : [
      {
        id: "formas_y_colores",
        name: "Formas y Colores",
        tagline: "128 fichas, filas y columnas por atributo",
        minPlayers: 2,
        maxPlayers: 8,
        script: "juegos/formas_y_colores/juego.js",
        style: "juegos/formas_y_colores/estilo.css",
        cardCss: "juegos/formas_y_colores/tarjeta.css"
      }
    ];

const GAMES_CATALOG = Object.fromEntries(CATALOG_LIST.map(g => [g.id, g]));

// ====================== ESTADO GLOBAL ======================
let currentRoom = null;
let currentPlayer = null;
let currentColor = null;
let playerPassword = null;
let currentGameKey = CATALOG_LIST[0].id;
let lastRoomData = null;
let latestPublicRooms = {};
let roomRef = null;
let roomWatchListener = null;
let roomsListRef = null;
let activeGameModule = null;
let activeGameStyleEl = null;

// ====================== CHAT DE SALA ======================
let chatRef = null;
let chatListener = null;
let chatUnread = 0;
let chatMinimized = false;

const CHAT_COLOR_HEX = {
  white: "#f8fafc",
  black: "#94a3b8",
  red: "#ef4444",
  blue: "#3b82f6",
  green: "#22c55e",
  yellow: "#eab308",
  purple: "#a855f7",
  orange: "#f97316"
};

function updateChatBadge() {
  const badge = document.getElementById("chat-badge");
  if (!badge) return;
  if (chatUnread > 0 && chatMinimized) {
    badge.textContent = String(chatUnread);
    badge.classList.remove("hidden");
  } else {
    badge.classList.add("hidden");
  }
}

function setChatMinimized(minimized) {
  chatMinimized = minimized;
  const panel = document.getElementById("room-chat-panel");
  const fab = document.getElementById("btn-abrir-chat");
  if (panel) panel.classList.toggle("hidden", minimized);
  if (fab) fab.classList.toggle("hidden", !minimized);
  if (!minimized) {
    chatUnread = 0;
    updateChatBadge();
    const list = document.getElementById("chat-messages");
    if (list) list.scrollTop = list.scrollHeight;
  }
}

function appendChatMessage(msg) {
  const list = document.getElementById("chat-messages");
  if (!list || !msg) return;

  const item = document.createElement("div");
  item.className = "chat-msg";
  item.style.setProperty("--msg-color", CHAT_COLOR_HEX[msg.color] || "#38bdf8");

  const meta = document.createElement("div");
  meta.className = "chat-msg-meta";
  const time = msg.ts
    ? new Date(msg.ts).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })
    : "";
  meta.textContent = `${msg.sender || "Jugador"}${time ? ` · ${time}` : ""}`;

  const text = document.createElement("div");
  text.className = "chat-msg-text";
  text.textContent = String(msg.text || "");

  item.append(meta, text);
  list.appendChild(item);
  list.scrollTop = list.scrollHeight;

  if (chatMinimized && msg.sender !== currentPlayer) {
    chatUnread += 1;
    updateChatBadge();
  }
}

function cleanupRoomChat() {
  if (chatRef && chatListener) {
    chatRef.off("child_added", chatListener);
  }
  chatRef = null;
  chatListener = null;
  chatUnread = 0;
  chatMinimized = false;

  const list = document.getElementById("chat-messages");
  if (list) list.innerHTML = "";
  document.getElementById("room-chat-panel")?.classList.add("hidden");
  document.getElementById("btn-abrir-chat")?.classList.add("hidden");
  updateChatBadge();
}

function mountRoomChat(roomId) {
  cleanupRoomChat();
  if (!roomId) return;

  setChatMinimized(false);
  chatRef = db.ref(`rooms/${roomId}/chat`).limitToLast(50);
  chatListener = chatRef.on("child_added", (snap) => {
    appendChatMessage(snap.val());
  });
}

document.getElementById("btn-toggle-chat")?.addEventListener("click", () => setChatMinimized(true));
document.getElementById("btn-abrir-chat")?.addEventListener("click", () => setChatMinimized(false));

document.getElementById("form-chat")?.addEventListener("submit", async (e) => {
  e.preventDefault();
  if (!currentRoom || !currentPlayer) return;

  const input = document.getElementById("chat-input");
  const text = (input?.value || "").trim();
  if (!text) return;

  input.value = "";
  await db.ref(`rooms/${currentRoom}/chat`).push({
    sender: currentPlayer,
    color: currentColor || "white",
    text: text.slice(0, 180),
    ts: Date.now()
  });
});

// ====================== UTILIDADES ======================
function isValidAscii(str) {
  return /^[\x20-\x7E]*$/.test(str);
}

function validateInput(str, fieldName) {
  if (!str || str.length === 0) return `${fieldName} no puede estar vacío`;
  if (str.length > 14) return `${fieldName} máximo 14 caracteres`;
  if (!isValidAscii(str)) return `${fieldName} solo permite caracteres ASCII`;
  return null;
}

function showScreen(id) {
  document.querySelectorAll(".screen").forEach(s => s.classList.remove("active"));
  document.getElementById(id).classList.add("active");
}

function clearErrors() {
  const crearErr = document.getElementById("crear-error");
  const unirseErr = document.getElementById("unirse-error");
  if (crearErr) crearErr.textContent = "";
  if (unirseErr) unirseErr.textContent = "";
}

function setJoinError(msg) {
  const el = document.getElementById("unirse-error");
  if (el) el.textContent = msg || "";
}

function showRoomNotFoundModal(roomId) {
  const modal = document.getElementById("sala-no-existe-modal");
  const text = document.getElementById("sala-no-existe-texto");
  if (text) {
    text.textContent = `No existe esa sala ("${roomId}"). Verifica el nombre o pídele al anfitrión que la cree.`;
  }
  modal?.classList.remove("hidden");
}

function hideRoomNotFoundModal() {
  document.getElementById("sala-no-existe-modal")?.classList.add("hidden");
}

function sessionKey(room) {
  return `mesajuego_sesion_${room}`;
}

function saveSession(room, player, color, pass) {
  localStorage.setItem(sessionKey(room), JSON.stringify({ player, color, pass }));
}

function loadSession(room) {
  try {
    return JSON.parse(localStorage.getItem(sessionKey(room)) || "null");
  } catch {
    return null;
  }
}

function clearSession(room) {
  localStorage.removeItem(sessionKey(room));
}

function loadStylesheetOnce(href, attr = "data-game-css") {
  if (!href) return;
  if (document.querySelector(`link[${attr}="${href}"]`)) return;
  const link = document.createElement("link");
  link.rel = "stylesheet";
  link.href = href;
  link.setAttribute(attr, href);
  document.head.appendChild(link);
}

function setActiveGameStylesheet(href) {
  clearActiveGameStylesheet();
  if (!href) return;
  const link = document.createElement("link");
  link.rel = "stylesheet";
  link.href = href;
  link.dataset.activeGameStyle = "1";
  document.head.appendChild(link);
  activeGameStyleEl = link;
}

function clearActiveGameStylesheet() {
  if (activeGameStyleEl && activeGameStyleEl.parentNode) {
    activeGameStyleEl.parentNode.removeChild(activeGameStyleEl);
  }
  activeGameStyleEl = null;
}

function loadScriptOnce(src) {
  return new Promise((resolve, reject) => {
    const existing = document.querySelector(`script[data-game-src="${src}"]`);
    if (existing) {
      resolve();
      return;
    }
    const script = document.createElement("script");
    script.src = src;
    script.dataset.gameSrc = src;
    script.onload = () => resolve();
    script.onerror = () => reject(new Error(`No se pudo cargar ${src}`));
    document.body.appendChild(script);
  });
}

// ====================== SELECTOR DE COLOR (CÍRCULOS) ======================
const COLOR_SWATCHES = [
  { value: "white",  label: "Blanco",   hex: "#f8fafc" },
  { value: "black",  label: "Negro",    hex: "#1e293b" },
  { value: "red",    label: "Rojo",     hex: "#ef4444" },
  { value: "blue",   label: "Azul",     hex: "#3b82f6" },
  { value: "green",  label: "Verde",    hex: "#22c55e" },
  { value: "yellow", label: "Amarillo", hex: "#eab308" },
  { value: "purple", label: "Morado",   hex: "#a855f7" },
  { value: "orange", label: "Naranja",  hex: "#f97316" }
];

function hydrateColorPickers() {
  document.querySelectorAll(".color-picker-dots").forEach((group) => {
    const targetId = group.dataset.target;
    if (!targetId) return;
    const input = document.getElementById(targetId);
    const currentVal = (input && input.value) || "white";

    group.innerHTML = COLOR_SWATCHES.map(
      (c) => `
        <button
          type="button"
          class="color-dot ${c.value === currentVal ? "is-selected" : ""}"
          data-color="${c.value}"
          title="${c.label}"
          aria-label="${c.label}"
          aria-pressed="${c.value === currentVal ? "true" : "false"}"
          style="background:${c.hex};"
        ></button>
      `
    ).join("");
  });
}

function setColorPickerValue(inputId, color, animate = true) {
  const valid = COLOR_SWATCHES.some(c => c.value === color) ? color : "white";
  const input = document.getElementById(inputId);
  if (input) input.value = valid;

  const group = document.querySelector(`.color-picker-dots[data-target="${inputId}"]`);
  if (!group) return;
  if (!group.querySelector(".color-dot")) hydrateColorPickers();

  group.querySelectorAll(".color-dot").forEach((dot) => {
    const active = dot.dataset.color === valid;
    dot.classList.remove("is-selected");
    dot.setAttribute("aria-pressed", active ? "true" : "false");
    if (active) {
      if (animate) void dot.offsetWidth;
      dot.classList.add("is-selected");
    }
  });
}

document.addEventListener("click", (e) => {
  const dot = e.target.closest(".color-picker-dots .color-dot");
  if (!dot) return;
  const group = dot.closest(".color-picker-dots");
  const targetId = group && group.dataset.target;
  if (!targetId) return;
  e.preventDefault();
  setColorPickerValue(targetId, dot.dataset.color, true);
});

// ====================== PREVIEW DE TARJETAS (DESDE CATÁLOGO) ======================
function getGamePreviewMarkup(game) {
  if (!game) return "";
  if (typeof game.renderPreview === "function") return game.renderPreview(game);
  if (typeof game.previewHtml === "string") return game.previewHtml;
  if (window.MesaCardPreviews && typeof window.MesaCardPreviews[game.id] === "function") {
    return window.MesaCardPreviews[game.id](game);
  }
  return "";
}

// ====================== TARJETAS DE JUEGOS ======================
function selectGameForRoom(gameId) {
  const cfg = GAMES_CATALOG[gameId] || CATALOG_LIST[0];
  document.getElementById("crear-juego").value = cfg.id;
  document.getElementById("crear-juego-nombre").textContent = cfg.name;
  document.getElementById("crear-juego-meta").textContent =
    cfg.minPlayers === cfg.maxPlayers
      ? `${cfg.maxPlayers} jugadores`
      : `${cfg.minPlayers} a ${cfg.maxPlayers} jugadores`;

  const selectMax = document.getElementById("crear-max-jugadores");
  selectMax.innerHTML = "";
  for (let n = cfg.minPlayers; n <= cfg.maxPlayers; n++) {
    const opt = document.createElement("option");
    opt.value = n;
    opt.textContent = `${n} jugadores`;
    selectMax.appendChild(opt);
  }
  selectMax.value = cfg.maxPlayers;
}

function buildGameCardElement(game, selectedId, onClick) {
  loadStylesheetOnce(game.cardCss, "data-card-css");
  const cardCfg = game.card || {};
  const accent = cardCfg.accent || "#38bdf8";
  const soft = cardCfg.accentSoft || "rgba(56, 189, 248, 0.18)";

  const card = document.createElement("button");
  card.type = "button";
  card.className = `game-pick-card game-card-${game.id}`;
  card.style.setProperty("--game-accent", accent);
  card.style.setProperty("--game-soft", soft);
  if (game.id === selectedId) {
    card.style.boxShadow = `0 0 0 2px ${accent}`;
  }

  card.innerHTML = `
    <div class="game-pick-top">
      <span class="game-pick-icon">${cardCfg.icon || "🎲"}</span>
      <span class="game-pick-badge">${cardCfg.badge || "Mesa"}</span>
    </div>
    ${getGamePreviewMarkup(game)}
    <div class="game-pick-title">${game.name}</div>
    <div class="game-pick-desc">${game.tagline || "Juego multijugador por turnos."}</div>
    <div class="game-pick-players">${game.minPlayers}–${game.maxPlayers} jugadores</div>
  `;

  if (typeof onClick === "function") {
    card.addEventListener("click", onClick);
  }
  return card;
}

function renderGamePickerCards() {
  const grid = document.getElementById("game-cards-grid");
  if (!grid) return;
  const currentId = document.getElementById("crear-juego").value;
  grid.innerHTML = "";

  CATALOG_LIST.forEach((game) => {
    const card = buildGameCardElement(game, currentId, () => {
      selectGameForRoom(game.id);
      showScreen("crear-screen");
    });
    grid.appendChild(card);
  });
}

function renderBiblioteca() {
  const grid = document.getElementById("biblioteca-grid");
  if (!grid) return;
  grid.innerHTML = "";

  CATALOG_LIST.forEach((game) => {
    const card = buildGameCardElement(game, null, () => {
      selectGameForRoom(game.id);
      showScreen("crear-screen");
    });
    grid.appendChild(card);
  });
}

// ====================== NAVEGACIÓN ======================
document.getElementById("btn-jugar").addEventListener("click", () => showScreen("lobby-screen"));
document.getElementById("btn-biblioteca").addEventListener("click", () => {
  renderBiblioteca();
  showScreen("biblioteca-screen");
});
document.getElementById("btn-volver-menu").addEventListener("click", () => showScreen("menu-screen"));
document.getElementById("btn-volver-lobby").addEventListener("click", () => showScreen("menu-screen"));

document.getElementById("btn-crear").addEventListener("click", () => {
  clearErrors();
  const currentId = document.getElementById("crear-juego").value || CATALOG_LIST[0].id;
  selectGameForRoom(currentId);
  hydrateColorPickers();
  setColorPickerValue("crear-color", document.getElementById("crear-color").value || "white", false);
  showScreen("crear-screen");
});

document.getElementById("btn-abrir-selector-juego").addEventListener("click", () => {
  renderGamePickerCards();
  showScreen("selector-juego-screen");
});

document.getElementById("btn-volver-crear").addEventListener("click", () => showScreen("crear-screen"));
document.getElementById("btn-cancelar-crear").addEventListener("click", () => showScreen("lobby-screen"));

document.getElementById("btn-cancelar-unirse").addEventListener("click", () => {
  if (roomsListRef) {
    roomsListRef.off();
    roomsListRef = null;
  }
  hideRoomNotFoundModal();
  showScreen("lobby-screen");
});

document.getElementById("btn-cerrar-join-box").addEventListener("click", () => {
  document.getElementById("join-form-box").classList.add("hidden");
  document.querySelectorAll(".room-card").forEach(c => c.classList.remove("selected"));
  setJoinError("");
});

document.getElementById("btn-cerrar-modal-sala")?.addEventListener("click", hideRoomNotFoundModal);
document.getElementById("sala-no-existe-modal")?.addEventListener("click", (e) => {
  if (e.target.id === "sala-no-existe-modal") hideRoomNotFoundModal();
});

document.getElementById("btn-salir").addEventListener("click", salirDePartida);

// ====================== TARJETAS Y BUSCADOR DE SALAS ======================
const searchInputEl = document.getElementById("buscar-sala-input");
const clearSearchBtnEl = document.getElementById("btn-limpiar-busqueda");

function syncSearchClearButton() {
  if (!searchInputEl || !clearSearchBtnEl) return;
  clearSearchBtnEl.classList.toggle("hidden", !searchInputEl.value.trim());
}

function openJoinBoxForRoom(roomId, roomData) {
  const players = (roomData && roomData.players) || {};
  const names = Object.keys(players);
  const gameCfg = GAMES_CATALOG[(roomData && roomData.game) || CATALOG_LIST[0].id] || CATALOG_LIST[0];
  const maxPlayers = Number(roomData && roomData.maxPlayers) || gameCfg.maxPlayers;
  const isFull = names.length >= maxPlayers;

  const joinBox = document.getElementById("join-form-box");
  document.getElementById("unirse-sala").value = roomId;
  document.getElementById("selected-room-name").textContent = roomId;
  document.getElementById("taken-names-list").innerHTML = names.length
    ? names.map(n => `<span>${n}</span>`).join("")
    : "Ninguno";

  hydrateColorPickers();
  const saved = loadSession(roomId);
  if (saved && players[saved.player] && players[saved.player].password === saved.pass) {
    document.getElementById("unirse-nombre").value = saved.player;
    document.getElementById("unirse-nombre-pass").value = saved.pass;
    setColorPickerValue("unirse-color", saved.color || "white", false);
  } else {
    setColorPickerValue("unirse-color", document.getElementById("unirse-color").value || "white", false);
  }

  clearErrors();
  joinBox.classList.remove("hidden");
  setJoinError(isFull ? "Esta sala está llena (puedes reentrar con tu nombre si ya estabas)." : "");
  document.getElementById("unirse-sala-pass")?.focus();
}

function renderRoomsList() {
  const listEl = document.getElementById("rooms-list");
  const emptyEl = document.getElementById("rooms-empty");
  if (!listEl || !emptyEl) return;

  const query = (searchInputEl?.value || "").trim().toLowerCase();
  const selectedRoom = document.getElementById("unirse-sala")?.value || "";

  const roomIds = Object.keys(latestPublicRooms)
    .filter((roomId) => {
      const room = latestPublicRooms[roomId] || {};
      if (room.hidden === true || room.reserved === true) return false;
      if (!query) return true;
      const gameName = String(room.gameName || room.game || "").toLowerCase();
      return roomId.toLowerCase().includes(query) || gameName.includes(query);
    });

  listEl.innerHTML = "";

  if (roomIds.length === 0) {
    emptyEl.textContent = query
      ? `No hay salas visibles que coincidan con "${query}". Usa Buscar para intentar entrar por nombre exacto.`
      : "No hay partidas creadas todavía.";
    return;
  }

  emptyEl.textContent = query
    ? `Resultados para "${query}" (o pulsa Buscar para sala exacta/oculta):`
    : "Selecciona una partida para entrar:";

  roomIds.forEach((roomId) => {
    const room = latestPublicRooms[roomId] || {};
    const players = room.players || {};
    const names = Object.keys(players);
    const gameKey = room.game || CATALOG_LIST[0].id;
    const gameCfg = GAMES_CATALOG[gameKey] || CATALOG_LIST[0];
    const gameName = room.gameName || gameCfg.name;
    const maxPlayers = room.maxPlayers || gameCfg.maxPlayers;
    const isPlaying = Boolean(room.jugando ?? room.matchStarted);

    const card = document.createElement("div");
    card.className = "room-card";
    if (selectedRoom === roomId) {
      card.classList.add("selected");
    }

    card.innerHTML = `
      <div class="room-card-title">${roomId}</div>
      <div class="room-card-game">${gameName}</div>
      <div class="room-card-footer">
        <span>${names.length}/${maxPlayers}</span>
        <span class="led-badge">
          <span class="led ${isPlaying ? "playing" : "waiting"}"></span>
          ${isPlaying ? "Jugando" : "En espera"}
        </span>
      </div>
    `;

    card.addEventListener("click", () => {
      document.querySelectorAll(".room-card").forEach(c => c.classList.remove("selected"));
      card.classList.add("selected");
      if (searchInputEl) {
        searchInputEl.value = roomId;
        syncSearchClearButton();
      }
      openJoinBoxForRoom(roomId, room);
    });

    listEl.appendChild(card);
  });
}

async function buscarSalaPorNombre() {
  const roomId = (searchInputEl?.value || "").trim();

  if (!roomId) {
    setJoinError("");
    renderRoomsList();
    searchInputEl?.focus();
    return;
  }

  const err = validateInput(roomId, "Nombre de sala");
  if (err) {
    showRoomNotFoundModal(roomId);
    return;
  }

  const searchBtn = document.getElementById("btn-buscar-sala");
  if (searchBtn) searchBtn.disabled = true;

  try {
    const snap = await db.ref("rooms/" + roomId).once("value");
    if (!snap.exists()) {
      document.getElementById("join-form-box")?.classList.add("hidden");
      showRoomNotFoundModal(roomId);
      return;
    }

    const roomData = snap.val() || {};
    openJoinBoxForRoom(roomId, roomData);
  } catch (error) {
    console.error("Error buscando sala:", error);
    showRoomNotFoundModal(roomId);
  } finally {
    if (searchBtn) searchBtn.disabled = false;
  }
}

searchInputEl?.addEventListener("input", () => {
  syncSearchClearButton();
  renderRoomsList();
});

searchInputEl?.addEventListener("keydown", (e) => {
  if (e.key === "Enter") {
    e.preventDefault();
    buscarSalaPorNombre();
  }
});

clearSearchBtnEl?.addEventListener("click", () => {
  if (!searchInputEl) return;
  searchInputEl.value = "";
  syncSearchClearButton();
  setJoinError("");
  renderRoomsList();
  searchInputEl.focus();
});

document.getElementById("btn-buscar-sala")?.addEventListener("click", buscarSalaPorNombre);

document.getElementById("btn-unirse").addEventListener("click", () => {
  clearErrors();
  hideRoomNotFoundModal();
  const joinBox = document.getElementById("join-form-box");
  joinBox.classList.add("hidden");
  if (searchInputEl) {
    searchInputEl.value = "";
    syncSearchClearButton();
  }
  hydrateColorPickers();
  showScreen("unirse-screen");

  if (roomsListRef) roomsListRef.off();
  roomsListRef = db.ref("rooms");

  roomsListRef.on("value", (snap) => {
    latestPublicRooms = snap.val() || {};
    renderRoomsList();
  }, (err) => {
    setJoinError("Error leyendo salas: " + err.message);
  });
});

// ====================== CREAR PARTIDA ======================
document.getElementById("form-crear").addEventListener("submit", async (e) => {
  e.preventDefault();
  clearErrors();

  const gameKey = document.getElementById("crear-juego").value || CATALOG_LIST[0].id;
  const gameCfg = GAMES_CATALOG[gameKey] || CATALOG_LIST[0];
  const maxPlayers = parseInt(document.getElementById("crear-max-jugadores").value || gameCfg.maxPlayers, 10);

  const sala = document.getElementById("crear-sala").value.trim();
  const salaPass = document.getElementById("crear-sala-pass").value;
  const nombre = document.getElementById("crear-nombre").value.trim();
  const nombrePass = document.getElementById("crear-nombre-pass").value;
  const color = document.getElementById("crear-color").value || "white";

  const err =
    validateInput(sala, "Nombre de sala") ||
    validateInput(salaPass, "Contraseña de sala") ||
    validateInput(nombre, "Nombre de jugador") ||
    validateInput(nombrePass, "Contraseña de jugador");

  if (err) {
    document.getElementById("crear-error").textContent = err;
    return;
  }

  try {
    const roomSnap = await db.ref("rooms/" + sala).once("value");
    if (roomSnap.exists()) {
      document.getElementById("crear-error").textContent = "Ya existe una sala con ese nombre";
      return;
    }

    const initialPayload = {
      password: salaPass,
      admin: nombre,
      game: gameKey,
      gameName: gameCfg.name,
      maxPlayers,
      matchStarted: false,
      jugando: false,
      createdAt: Date.now(),
      players: {
        [nombre]: { password: nombrePass, color }
      }
    };

    await db.ref("rooms/" + sala).set(initialPayload);

    currentRoom = sala;
    currentPlayer = nombre;
    currentColor = color;
    playerPassword = nombrePass;
    currentGameKey = gameKey;

    saveSession(sala, nombre, color, nombrePass);
    iniciarPartida();
  } catch (error) {
    console.error(error);
    document.getElementById("crear-error").textContent = "Error al crear la sala: " + error.message;
  }
});

// ====================== UNIRSE A PARTIDA ======================
document.getElementById("form-unirse").addEventListener("submit", async (e) => {
  e.preventDefault();
  clearErrors();

  const salaEl = document.getElementById("unirse-sala");
  const sala = ((salaEl && salaEl.value) || searchInputEl?.value || "").trim();
  const salaPass = document.getElementById("unirse-sala-pass").value;
  const nombre = (document.getElementById("unirse-nombre").value || "").trim();
  const nombrePass = document.getElementById("unirse-nombre-pass").value;
  const color = document.getElementById("unirse-color").value || "white";

  if (!sala) {
    setJoinError("Busca o selecciona primero una sala.");
    return;
  }

  const err =
    validateInput(sala, "Nombre de sala") ||
    validateInput(salaPass, "Contraseña de sala") ||
    validateInput(nombre, "Nombre de jugador") ||
    validateInput(nombrePass, "Contraseña de jugador");

  if (err) {
    setJoinError(err);
    return;
  }

  const submitBtn = e.target.querySelector('button[type="submit"]');
  if (submitBtn) submitBtn.disabled = true;

  try {
    setJoinError("Conectando con la sala...");
    const roomSnap = await db.ref("rooms/" + sala).once("value");
    if (!roomSnap.exists()) {
      document.getElementById("join-form-box")?.classList.add("hidden");
      showRoomNotFoundModal(sala);
      return;
    }

    const roomData = roomSnap.val() || {};
    if (String(roomData.password || "") !== salaPass) {
      setJoinError("Contraseña de sala incorrecta.");
      return;
    }

    const players = roomData.players || {};
    const playerNames = Object.keys(players);
    const maxPlayers = Number(roomData.maxPlayers) || 2;

    document.getElementById("selected-room-name").textContent = sala;
    document.getElementById("taken-names-list").innerHTML = playerNames.length
      ? playerNames.map(n => `<span>${n}</span>`).join("")
      : "Ninguno";

    if (players[nombre]) {
      if (String(players[nombre].password || "") !== nombrePass) {
        setJoinError("Ese nombre ya está en uso con otra contraseña.");
        return;
      }
      await db.ref(`rooms/${sala}/players/${nombre}/color`).set(color);
      currentColor = color;
    } else {
      if (playerNames.length >= maxPlayers) {
        setJoinError(`La sala alcanzó el límite de ${maxPlayers} jugadores.`);
        return;
      }
      await db.ref(`rooms/${sala}/players/${nombre}`).set({ password: nombrePass, color });
      currentColor = color;
    }

    currentRoom = sala;
    currentPlayer = nombre;
    playerPassword = nombrePass;
    currentGameKey = roomData.game || CATALOG_LIST[0].id;

    saveSession(sala, nombre, currentColor, nombrePass);
    setJoinError("");
    iniciarPartida();
  } catch (error) {
    console.error("Error en form-unirse:", error);
    const code = error && error.code ? ` [${error.code}]` : "";
    setJoinError(`No se pudo entrar${code}: ${error && error.message ? error.message : error}`);
  } finally {
    if (submitBtn) submitBtn.disabled = false;
  }
});

// ====================== CAMBIAR JUEGO EN SALA ======================
async function cambiarJuegoEnSala(nextGameId, nextMaxPlayers) {
  if (!roomRef || !currentRoom) return;
  const cfg = GAMES_CATALOG[nextGameId] || CATALOG_LIST[0];
  const playersCount = Object.keys(lastRoomData?.players || {}).length;
  const minAllowed = Number(cfg.minPlayers) || 1;
  const maxAllowed = Number(cfg.maxPlayers) || 12;
  const desiredMax = Number(nextMaxPlayers) || maxAllowed;
  const clampedMax = Math.max(minAllowed, Math.min(maxAllowed, desiredMax));

  if (playersCount > clampedMax) {
    const statusEl = document.getElementById("estado-movimiento");
    if (statusEl) {
      statusEl.textContent = `Hay ${playersCount} jugadores conectados; sube el límite a al menos ${playersCount} para ${cfg.name}.`;
    }
    return;
  }

  await roomRef.update({
    game: cfg.id,
    gameName: cfg.name,
    maxPlayers: clampedMax,
    matchStarted: false,
    jugando: false,
    formasState: null,
    serpientesState: null,
    catanXdState: null,
    gameState: null
  });
}

// ====================== SALA DE ESPERA Y CARGADOR ======================
function renderWaitingRoom(container, roomData, isAdmin, onStart, onChangeGame) {
  const players = Object.keys(roomData.players || {});
  const maxPlayers = roomData.maxPlayers || 2;
  const isFull = players.length >= maxPlayers;
  const activeGameId = roomData.game || CATALOG_LIST[0].id;
  const gameCfg = GAMES_CATALOG[activeGameId] || CATALOG_LIST[0];
  const gameName = roomData.gameName || gameCfg.name;

  const gameOptions = CATALOG_LIST.map((g) =>
    `<option value="${g.id}" ${g.id === activeGameId ? "selected" : ""}>${g.name} (${g.minPlayers}–${g.maxPlayers})</option>`
  ).join("");

  container.innerHTML = `
    <div style="background:#0f172a;border:1px solid #1e293b;border-radius:16px;padding:24px;max-width:520px;margin:0 auto;color:#f8fafc;text-align:center;">
      <h3 style="margin-bottom:6px;">Sala de espera · ${gameName}</h3>
      <p style="color:#94a3b8;margin-bottom:16px;">
        Jugadores conectados: <strong>${players.length} / ${maxPlayers}</strong>
        ${isFull ? " — ¡Cupo completo!" : " — Esperando a que entren todos..."}
      </p>

      <div style="display:flex;flex-wrap:wrap;gap:8px;justify-content:center;margin-bottom:20px;">
        ${players.map(p => `
          <span style="padding:6px 12px;border-radius:999px;background:#1e293b;border:1px solid ${p === roomData.admin ? "#f59e0b" : "#334155"};font-size:0.9rem;">
            ${p}${p === roomData.admin ? " (Admin)" : ""}
          </span>
        `).join("")}
      </div>

      ${isAdmin ? `
        <div style="background:#020617;border:1px solid #1e293b;border-radius:12px;padding:14px;margin-bottom:16px;text-align:left;">
          <div style="font-size:0.85rem;color:#cbd5e1;font-weight:600;margin-bottom:8px;">Cambiar juego de la sala</div>
          <div style="display:flex;flex-wrap:wrap;gap:8px;align-items:center;">
            <select id="select-sala-juego" style="flex:1;min-width:180px;padding:9px 10px;border-radius:8px;border:1px solid #334155;background:#0f172a;color:#f8fafc;">
              ${gameOptions}
            </select>
            <select id="select-sala-max" style="width:135px;padding:9px 10px;border-radius:8px;border:1px solid #334155;background:#0f172a;color:#f8fafc;"></select>
            <button id="btn-aplicar-juego" type="button" class="btn btn-secondary btn-sm">Aplicar</button>
          </div>
        </div>

        <div style="display:flex;flex-direction:column;gap:10px;align-items:center;">
          <button id="btn-admin-iniciar" type="button" class="btn btn-primary" ${!isFull ? "disabled" : ""}>
            ${isFull ? "Iniciar partida" : `Esperando (${players.length}/${maxPlayers})`}
          </button>
          <label style="font-size:0.82rem;color:#94a3b8;display:flex;align-items:center;gap:6px;cursor:pointer;">
            <input id="chk-forzar-inicio" type="checkbox">
            Forzar inicio con menos jugadores (solo admin)
          </label>
        </div>
      ` : `
        <p style="color:#38bdf8;font-weight:600;">Esperando a que el administrador inicie la partida...</p>
      `}
    </div>
  `;

  if (isAdmin) {
    const startBtn = container.querySelector("#btn-admin-iniciar");
    const forceChk = container.querySelector("#chk-forzar-inicio");
    const gameSelect = container.querySelector("#select-sala-juego");
    const maxSelect = container.querySelector("#select-sala-max");
    const applyBtn = container.querySelector("#btn-aplicar-juego");

    const syncMaxOptions = () => {
      if (!gameSelect || !maxSelect) return;
      const cfg = GAMES_CATALOG[gameSelect.value] || CATALOG_LIST[0];
      const minP = Number(cfg.minPlayers) || 1;
      const maxP = Number(cfg.maxPlayers) || 12;
      const currentMax = Number(roomData.maxPlayers) || maxP;
      maxSelect.innerHTML = "";
      for (let n = minP; n <= maxP; n++) {
        const opt = document.createElement("option");
        opt.value = n;
        opt.textContent = `${n} jugadores`;
        maxSelect.appendChild(opt);
      }
      maxSelect.value = String(Math.max(minP, Math.min(maxP, currentMax)));
    };

    if (gameSelect && maxSelect) {
      syncMaxOptions();
      gameSelect.onchange = syncMaxOptions;
    }

    if (applyBtn && gameSelect && maxSelect && typeof onChangeGame === "function") {
      applyBtn.onclick = () => onChangeGame(gameSelect.value, Number(maxSelect.value));
    }

    if (forceChk && startBtn) {
      forceChk.onchange = () => {
        startBtn.disabled = !isFull && !forceChk.checked;
        startBtn.textContent = startBtn.disabled
          ? `Esperando (${players.length}/${maxPlayers})`
          : "Iniciar partida";
      };
    }

    if (startBtn) {
      startBtn.onclick = onStart;
    }
  }
}

function cleanupRoomWatchers() {
  cleanupRoomChat();
  if (window.MesaDado && typeof window.MesaDado.desmontar === "function") {
    window.MesaDado.desmontar();
  } else if (window.MesaDado && typeof window.MesaDado.cerrar === "function") {
    window.MesaDado.cerrar();
  }
  if (activeGameModule && typeof activeGameModule.destroy === "function") {
    activeGameModule.destroy();
    activeGameModule = null;
  }
  if (roomRef && roomWatchListener) {
    roomRef.off("value", roomWatchListener);
  }
  roomWatchListener = null;
  roomRef = null;
  lastRoomData = null;
}

async function iniciarPartida() {
  if (roomsListRef) {
    roomsListRef.off();
    roomsListRef = null;
  }

  document.getElementById("info-sala").textContent = currentRoom;
  document.getElementById("info-jugador").textContent = ` | Tú: ${currentPlayer} (${currentColor})`;
  showScreen("juego-screen");

  const boardWrapper = document.querySelector(".board-wrapper");
  const gameInfo = document.querySelector(".game-info");
  const initialCfg = GAMES_CATALOG[currentGameKey] || CATALOG_LIST[0];

  cleanupRoomWatchers();
  mountRoomChat(currentRoom);

  setActiveGameStylesheet(initialCfg.style);
  boardWrapper.innerHTML = `<div id="custom-game-root" style="width:100%;"></div>`;
  gameInfo.innerHTML = `<p id="estado-movimiento" class="status">Sincronizando ${initialCfg.name}...</p>`;

  try {
    await loadScriptOnce(initialCfg.script);
    let mod = window.MesaGames && window.MesaGames[currentGameKey];
    if (!mod || typeof mod.mount !== "function") {
      throw new Error(`El módulo ${currentGameKey} no registró mount()`);
    }

    activeGameModule = mod;
    roomRef = db.ref(`rooms/${currentRoom}`);

    let mountedGame = false;
    let activeGameKey = currentGameKey;
    let switchingGame = false;
    const rootEl = document.getElementById("custom-game-root");
    const statusEl = document.getElementById("estado-movimiento");

    roomWatchListener = roomRef.on("value", async (snap) => {
      const data = snap.val();
      if (!data) return;
      lastRoomData = data;

      const myEntry = data.players && data.players[currentPlayer];
      if (myEntry && myEntry.color) {
        currentColor = myEntry.color;
        document.getElementById("info-jugador").textContent = ` | Tú: ${currentPlayer} (${currentColor})`;
      }

      const nextGameKey = data.game && GAMES_CATALOG[data.game] ? data.game : CATALOG_LIST[0].id;
      if (nextGameKey !== activeGameKey && !switchingGame) {
        switchingGame = true;
        try {
          if (mountedGame && activeGameModule && typeof activeGameModule.destroy === "function") {
            activeGameModule.destroy();
            mountedGame = false;
          }
          if (window.MesaDado && typeof window.MesaDado.desmontar === "function") {
            window.MesaDado.desmontar();
          } else if (window.MesaDado && typeof window.MesaDado.cerrar === "function") {
            window.MesaDado.cerrar();
          }

          const nextCfg = GAMES_CATALOG[nextGameKey] || CATALOG_LIST[0];
          currentGameKey = nextGameKey;
          activeGameKey = nextGameKey;
          setActiveGameStylesheet(nextCfg.style);
          await loadScriptOnce(nextCfg.script);
          mod = window.MesaGames && window.MesaGames[nextGameKey];
          if (!mod || typeof mod.mount !== "function") {
            throw new Error(`El módulo ${nextGameKey} no registró mount()`);
          }
          activeGameModule = mod;
          if (statusEl) statusEl.textContent = `Cambiado a ${nextCfg.name}.`;
        } catch (err) {
          console.error(err);
          if (statusEl) statusEl.textContent = "Error al cambiar de juego: " + err.message;
          return;
        } finally {
          switchingGame = false;
        }
      }

      const gameCfg = GAMES_CATALOG[activeGameKey] || CATALOG_LIST[0];
      const isAdmin = data.admin === currentPlayer;
      const matchStarted = Boolean(data.matchStarted);

      if (!matchStarted) {
        if (mountedGame && activeGameModule && typeof activeGameModule.destroy === "function") {
          activeGameModule.destroy();
          mountedGame = false;
        }
        if (window.MesaDado && typeof window.MesaDado.desmontar === "function") {
          window.MesaDado.desmontar();
        } else if (window.MesaDado && typeof window.MesaDado.cerrar === "function") {
          window.MesaDado.cerrar();
        }
        if (statusEl) statusEl.textContent = "Sala en espera de jugadores.";

        renderWaitingRoom(
          rootEl,
          data,
          isAdmin,
          async () => {
            if (!isAdmin) return;
            await roomRef.update({
              formasState: null,
              serpientesState: null,
              catanXdState: null,
              gameState: null,
              matchStarted: true,
              jugando: true
            });
          },
          cambiarJuegoEnSala
        );
        return;
      }

      if (!mountedGame && activeGameModule && typeof activeGameModule.mount === "function") {
        mountedGame = true;
        activeGameModule.mount({
          container: rootEl,
          statusEl,
          db,
          roomRef,
          roomId: currentRoom,
          playerName: currentPlayer,
          playerColor: currentColor,
          isAdmin,
          maxPlayers: data.maxPlayers || gameCfg.maxPlayers
        });
      }
    });
  } catch (err) {
    console.error(err);
    const statusEl = document.getElementById("estado-movimiento");
    if (statusEl) statusEl.textContent = "Error al cargar el juego: " + err.message;
  }
}

async function salirDePartida() {
  if (!currentRoom || !currentPlayer) return;

  try {
    const roomSnap = await db.ref(`rooms/${currentRoom}`).once("value");
    const roomData = roomSnap.val() || {};
    await db.ref(`rooms/${currentRoom}/players/${currentPlayer}`).remove();
    const snap = await db.ref(`rooms/${currentRoom}/players`).once("value");
    if (!roomData.reserved && (!snap.exists() || Object.keys(snap.val() || {}).length === 0)) {
      await db.ref(`rooms/${currentRoom}`).remove();
    }
  } catch (e) {
    console.error(e);
  }

  cleanupRoomWatchers();
  clearActiveGameStylesheet();

  clearSession(currentRoom);
  currentRoom = null;
  currentPlayer = null;
  currentColor = null;
  playerPassword = null;

  showScreen("menu-screen");
}

selectGameForRoom(CATALOG_LIST[0].id);
hydrateColorPickers();
setColorPickerValue("crear-color", "white", false);
setColorPickerValue("unirse-color", "white", false);