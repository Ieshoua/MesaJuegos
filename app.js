// ====================== CONFIGURACIÓN FIREBASE ======================
const firebaseConfig = {
  apiKey: "AIzaSyADdlyS2xwu7PW64dg4jM-L_OHwcnzAv4M",
  authDomain: "base-intento-1.firebaseapp.com",
  databaseURL: "https://base-intento-1-default-rtdb.firebaseio.com",
  projectId: "base-intento-1",
  storageBucket: "base-intento-1.firebasestorage.app",
  messagingSenderId: "742472198405",
  appId: "1:742472198405:web:eebe6d5d78dc0c42916f6c"
};

firebase.initializeApp(firebaseConfig);
const db = firebase.database();

// ====================== ESTADO GLOBAL ======================
let currentRoom = null;
let currentPlayer = null;
let currentColor = null;
let playerPassword = null;
let boardState = {};          // { "r-c": { name, color } }
let selectedSquare = null;    // { r, c } o null
let roomRef = null;
let playersRef = null;

// ====================== UTILIDADES ======================
function isValidAscii(str) {
  // Solo caracteres ASCII imprimibles (32-126)
  return /^[\x20-\x7E]*$/.test(str);
}

function validateInput(str, fieldName) {
  if (!str || str.length === 0) {
    return `${fieldName} no puede estar vacío`;
  }
  if (str.length > 14) {
    return `${fieldName} máximo 14 caracteres`;
  }
  if (!isValidAscii(str)) {
    return `${fieldName} solo permite caracteres ASCII`;
  }
  return null;
}

function showScreen(id) {
  document.querySelectorAll(".screen").forEach(s => s.classList.remove("active"));
  document.getElementById(id).classList.add("active");
}

function clearErrors() {
  document.getElementById("crear-error").textContent = "";
  document.getElementById("unirse-error").textContent = "";
}

// ====================== NAVEGACIÓN ======================
document.getElementById("btn-jugar").addEventListener("click", () => {
  showScreen("lobby-screen");
});

document.getElementById("btn-biblioteca").addEventListener("click", () => {
  showScreen("biblioteca-screen");
});

document.getElementById("btn-volver-menu").addEventListener("click", () => {
  showScreen("menu-screen");
});

document.getElementById("btn-volver-lobby").addEventListener("click", () => {
  showScreen("menu-screen");
});

document.getElementById("btn-crear").addEventListener("click", () => {
  clearErrors();
  showScreen("crear-screen");
});

document.getElementById("btn-unirse").addEventListener("click", () => {
  clearErrors();
  showScreen("unirse-screen");
});

document.getElementById("btn-cancelar-crear").addEventListener("click", () => {
  showScreen("lobby-screen");
});

document.getElementById("btn-cancelar-unirse").addEventListener("click", () => {
  showScreen("lobby-screen");
});

document.getElementById("btn-salir").addEventListener("click", salirDePartida);

// ====================== CREAR PARTIDA ======================
document.getElementById("form-crear").addEventListener("submit", async (e) => {
  e.preventDefault();
  clearErrors();

  const sala = document.getElementById("crear-sala").value.trim();
  const salaPass = document.getElementById("crear-sala-pass").value;
  const nombre = document.getElementById("crear-nombre").value.trim();
  const nombrePass = document.getElementById("crear-nombre-pass").value;
  const color = document.getElementById("crear-color").value;

  // Validaciones
  let err = validateInput(sala, "Nombre de sala") ||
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

    // Crear la sala
    await db.ref("rooms/" + sala).set({
      password: salaPass,
      createdAt: Date.now(),
      players: {
        [nombre]: {
          password: nombrePass,
          color: color,
          position: null   // todavía no colocado
        }
      }
    });

    // Entrar a la partida
    currentRoom = sala;
    currentPlayer = nombre;
    currentColor = color;
    playerPassword = nombrePass;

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

  const sala = document.getElementById("unirse-sala").value.trim();
  const salaPass = document.getElementById("unirse-sala-pass").value;
  const nombre = document.getElementById("unirse-nombre").value.trim();
  const nombrePass = document.getElementById("unirse-nombre-pass").value;
  const color = document.getElementById("unirse-color").value;

  let err = validateInput(sala, "Nombre de sala") ||
            validateInput(salaPass, "Contraseña de sala") ||
            validateInput(nombre, "Nombre de jugador") ||
            validateInput(nombrePass, "Contraseña de jugador");
  if (err) {
    document.getElementById("unirse-error").textContent = err;
    return;
  }

  try {
    const roomSnap = await db.ref("rooms/" + sala).once("value");
    if (!roomSnap.exists()) {
      document.getElementById("unirse-error").textContent = "La sala no existe";
      return;
    }

    const roomData = roomSnap.val();

    if (roomData.password !== salaPass) {
      document.getElementById("unirse-error").textContent = "Contraseña de sala incorrecta";
      return;
    }

    if (roomData.players && roomData.players[nombre]) {
      document.getElementById("unirse-error").textContent = "Ya existe un jugador con ese nombre en la sala";
      return;
    }

    // Agregar jugador
    await db.ref("rooms/" + sala + "/players/" + nombre).set({
      password: nombrePass,
      color: color,
      position: null
    });

    currentRoom = sala;
    currentPlayer = nombre;
    currentColor = color;
    playerPassword = nombrePass;

    iniciarPartida();
  } catch (error) {
    console.error(error);
    document.getElementById("unirse-error").textContent = "Error al unirse: " + error.message;
  }
});

// ====================== LÓGICA DEL JUEGO ======================
function iniciarPartida() {
  document.getElementById("info-sala").textContent = currentRoom;
  document.getElementById("info-jugador").textContent = ` | Tú: ${currentPlayer} (${currentColor})`;

  crearTablero();
  showScreen("juego-screen");

  // Escuchar cambios de los jugadores en tiempo real
  playersRef = db.ref("rooms/" + currentRoom + "/players");
  playersRef.on("value", (snapshot) => {
    const players = snapshot.val() || {};
    actualizarTablero(players);
  });
}

function crearTablero() {
  const board = document.getElementById("board");
  board.innerHTML = "";

  for (let r = 0; r < 8; r++) {
    for (let c = 0; c < 8; c++) {
      const square = document.createElement("div");
      square.classList.add("square");
      square.classList.add((r + c) % 2 === 0 ? "light" : "dark");
      square.dataset.r = r;
      square.dataset.c = c;

      square.addEventListener("click", () => onSquareClick(r, c));
      board.appendChild(square);
    }
  }
}

function actualizarTablero(players) {
  boardState = {};

  // Limpiar peones actuales
  document.querySelectorAll(".pawn").forEach(p => p.remove());

  for (const [name, data] of Object.entries(players)) {
    if (data.position) {
      const key = `${data.position.r}-${data.position.c}`;
      boardState[key] = { name, color: data.color };

      const square = document.querySelector(`.square[data-r="${data.position.r}"][data-c="${data.position.c}"]`);
      if (square) {
        const pawn = document.createElement("div");
        pawn.classList.add("pawn", data.color);
        pawn.title = name;
        pawn.textContent = name.substring(0, 2).toUpperCase();
        square.appendChild(pawn);
      }
    }
  }
}

function onSquareClick(r, c) {
  const key = `${r}-${c}`;
  const myPos = getMyPosition();

  // Si todavía no tengo peón colocado
  if (!myPos) {
    if (boardState[key]) {
      document.getElementById("estado-movimiento").textContent = "Esa casilla ya está ocupada";
      return;
    }
    // Colocar peón
    moverPeon(r, c);
    return;
  }

  // Si ya tengo peón, solo puedo mover a una casilla adyacente (incluyendo diagonal)
  const dist = Math.max(Math.abs(r - myPos.r), Math.abs(c - myPos.c));

  if (dist === 0) {
    // Clic en mi propia casilla → deseleccionar
    selectedSquare = null;
    document.querySelectorAll(".square").forEach(s => s.classList.remove("selected", "valid-move"));
    document.getElementById("estado-movimiento").textContent = "";
    return;
  }

  if (dist > 1) {
    document.getElementById("estado-movimiento").textContent = "Solo puedes mover 1 casilla por turno";
    return;
  }

  if (boardState[key]) {
    document.getElementById("estado-movimiento").textContent = "Casilla ocupada";
    return;
  }

  // Movimiento válido
  moverPeon(r, c);
}

function getMyPosition() {
  // Buscamos en boardState
  for (const [key, data] of Object.entries(boardState)) {
    if (data.name === currentPlayer) {
      const [r, c] = key.split("-").map(Number);
      return { r, c };
    }
  }
  return null;
}

async function moverPeon(r, c) {
  try {
    await db.ref(`rooms/${currentRoom}/players/${currentPlayer}/position`).set({ r, c });
    document.getElementById("estado-movimiento").textContent = `Peón movido a (${r},${c})`;
    selectedSquare = null;
    document.querySelectorAll(".square").forEach(s => s.classList.remove("selected", "valid-move"));
  } catch (error) {
    console.error(error);
    document.getElementById("estado-movimiento").textContent = "Error al mover: " + error.message;
  }
}

async function salirDePartida() {
  if (!currentRoom || !currentPlayer) return;

  try {
    // Eliminar solo al jugador
    await db.ref(`rooms/${currentRoom}/players/${currentPlayer}`).remove();

    // Si ya no quedan jugadores, opcionalmente borrar la sala
    const snap = await db.ref(`rooms/${currentRoom}/players`).once("value");
    if (!snap.exists() || Object.keys(snap.val() || {}).length === 0) {
      await db.ref(`rooms/${currentRoom}`).remove();
    }
  } catch (e) {
    console.error(e);
  }

  // Limpiar listeners
  if (playersRef) {
    playersRef.off();
    playersRef = null;
  }

  currentRoom = null;
  currentPlayer = null;
  currentColor = null;
  playerPassword = null;
  boardState = {};
  selectedSquare = null;

  showScreen("menu-screen");
}

// Limpieza al cerrar la pestaña (intento)
window.addEventListener("beforeunload", () => {
  if (currentRoom && currentPlayer) {
    // Firebase no garantiza que se complete, pero intentamos
    db.ref(`rooms/${currentRoom}/players/${currentPlayer}`).remove();
  }
});