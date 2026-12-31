window.MesaGames = window.MesaGames || {};

window.MesaGames.formas_y_colores = (() => {
  const SHAPES = [
    "circle",
    "square",
    "triangle",
    "diamond",
    "pentagon",
    "hexagon",
    "star",
    "cross"
  ];

  const COLORS = [
    "#ef4444", // Rojo
    "#f97316", // Naranja
    "#eab308", // Amarillo
    "#22c55e", // Verde
    "#06b6d4", // Cian
    "#3b82f6", // Azul
    "#a855f7", // Morado
    "#ec4899"  // Rosa
  ];

  const SHAPE_LABELS = {
    circle: "Círculo",
    square: "Cuadrado",
    triangle: "Triángulo",
    diamond: "Rombo",
    pentagon: "Pentágono",
    hexagon: "Hexágono",
    star: "Estrella",
    cross: "Cruz"
  };

  const ORTHO_DIRS = [
    [-1, 0],
    [1, 0],
    [0, -1],
    [0, 1]
  ];

  let ctx = null;
  let roomListener = null;
  let roomData = null;
  let state = null;
  let selectedHandIndex = null;
  let initInFlight = false;

  function buildShuffledDeck() {
    const deck = [];
    for (let copy = 0; copy < 2; copy++) {
      for (const shape of SHAPES) {
        for (const color of COLORS) {
          deck.push({ shape, color });
        }
      }
    }
    for (let i = deck.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [deck[i], deck[j]] = [deck[j], deck[i]];
    }
    return deck;
  }

  function tileSvg(tile, size = 34) {
    if (!tile) return "";
    const c = size / 2;
    const r = size * 0.36;
    const color = tile.color || "#3b82f6";
    let shapeEl = `<circle cx="${c}" cy="${c}" r="${r}" fill="${color}" />`;

    switch (tile.shape) {
      case "square":
        shapeEl = `<rect x="${c - r * 0.85}" y="${c - r * 0.85}" width="${r * 1.7}" height="${r * 1.7}" rx="4" fill="${color}" />`;
        break;
      case "triangle":
        shapeEl = `<polygon points="${c},${c - r} ${c - r},${c + r * 0.88} ${c + r},${c + r * 0.88}" fill="${color}" />`;
        break;
      case "diamond":
        shapeEl = `<polygon points="${c},${c - r} ${c + r * 0.92},${c} ${c},${c + r} ${c - r * 0.92},${c}" fill="${color}" />`;
        break;
      case "pentagon":
      case "hexagon": {
        const sides = tile.shape === "pentagon" ? 5 : 6;
        const pts = [];
        for (let i = 0; i < sides; i++) {
          const a = (i * 2 * Math.PI) / sides - Math.PI / 2;
          pts.push(`${c + r * Math.cos(a)},${c + r * Math.sin(a)}`);
        }
        shapeEl = `<polygon points="${pts.join(" ")}" fill="${color}" />`;
        break;
      }
      case "star": {
        const pts = [];
        for (let i = 0; i < 10; i++) {
          const rad = i % 2 === 0 ? r * 1.08 : r * 0.48;
          const a = (i * Math.PI) / 5 - Math.PI / 2;
          pts.push(`${c + rad * Math.cos(a)},${c + rad * Math.sin(a)}`);
        }
        shapeEl = `<polygon points="${pts.join(" ")}" fill="${color}" />`;
        break;
      }
      case "cross": {
        const w = r * 0.48;
        shapeEl = `
          <rect x="${c - w / 2}" y="${c - r}" width="${w}" height="${r * 2}" rx="2" fill="${color}" />
          <rect x="${c - r}" y="${c - w / 2}" width="${r * 2}" height="${w}" rx="2" fill="${color}" />
        `;
        break;
      }
    }

    return `<svg width="${size}" height="${size}" viewBox="0 0 ${size} ${size}">${shapeEl}</svg>`;
  }

  function getOrthogonalNeighbors(board, r, c) {
    const neighbors = [];
    for (const [dr, dc] of ORTHO_DIRS) {
      const tile = board[`${r + dr},${c + dc}`];
      if (tile) neighbors.push(tile);
    }
    return neighbors;
  }

  function getLineTiles(board, r, c, dr, dc, candidateTile) {
    const tiles = [candidateTile];

    let nr = r - dr;
    let nc = c - dc;
    while (board[`${nr},${nc}`]) {
      tiles.unshift(board[`${nr},${nc}`]);
      nr -= dr;
      nc -= dc;
    }

    nr = r + dr;
    nc = c + dc;
    while (board[`${nr},${nc}`]) {
      tiles.push(board[`${nr},${nc}`]);
      nr += dr;
      nc += dc;
    }

    return tiles;
  }

  function lineMatchesRule(line) {
    if (!Array.isArray(line) || line.length <= 1) return true;
    const sameShape = line.every(t => t.shape === line[0].shape);
    const sameColor = line.every(t => t.color === line[0].color);
    return sameShape || sameColor;
  }

  function validatePlacement(board, r, c, tile) {
    const key = `${r},${c}`;
    if (board[key]) {
      return { ok: false, reason: "Esa casilla ya está ocupada." };
    }

    const keys = Object.keys(board);
    if (keys.length === 0) {
      return { ok: true };
    }

    const neighbors = getOrthogonalNeighbors(board, r, c);
    if (neighbors.length === 0) {
      return {
        ok: false,
        reason: "Debe colocarse junto a una ficha de forma ortogonal (sin diagonales)."
      };
    }

    const matchesAnyNeighbor = neighbors.some(
      n => n.shape === tile.shape || n.color === tile.color
    );
    if (!matchesAnyNeighbor) {
      return {
        ok: false,
        reason: "Debe coincidir en forma o color con al menos una ficha adyacente."
      };
    }

    const hLine = getLineTiles(board, r, c, 0, 1, tile);
    if (!lineMatchesRule(hLine)) {
      return {
        ok: false,
        reason: "Rompe la regla de la fila horizontal (deben compartir misma forma o mismo color)."
      };
    }

    const vLine = getLineTiles(board, r, c, 1, 0, tile);
    if (!lineMatchesRule(vLine)) {
      return {
        ok: false,
        reason: "Rompe la regla de la columna vertical (deben compartir misma forma o mismo color)."
      };
    }

    return { ok: true };
  }

  function hasAnyValidMove(board, hand) {
    if (!Array.isArray(hand) || hand.length === 0) return false;
    const keys = Object.keys(board);
    if (keys.length === 0) return true;

    const candidates = new Set();
    for (const k of keys) {
      const [r, c] = k.split(",").map(Number);
      for (const [dr, dc] of ORTHO_DIRS) {
        const nk = `${r + dr},${c + dc}`;
        if (!board[nk]) candidates.add(nk);
      }
    }

    for (const nk of candidates) {
      const [r, c] = nk.split(",").map(Number);
      for (const tile of hand) {
        if (validatePlacement(board, r, c, tile).ok) return true;
      }
    }
    return false;
  }

  async function ensureInitialState(data) {
    if (initInFlight || data.formasState) return;
    initInFlight = true;

    try {
      const snap = await ctx.roomRef.child("formasState").once("value");
      if (snap.exists()) return;

      const playerNames = Object.keys(data.players || {});
      const deck = buildShuffledDeck();
      const hands = {};

      for (const name of playerNames) {
        hands[name] = [];
        for (let i = 0; i < 7 && deck.length > 0; i++) {
          hands[name].push(deck.pop());
        }
      }

      const initialTile = deck.pop() || { shape: "circle", color: COLORS[0] };
      const initialState = {
        board: { "0,0": initialTile },
        deck,
        hands,
        turnOrder: playerNames,
        turnIndex: 0,
        hasDrawnThisTurn: false,
        drawnTileIndex: null,
        winner: null,
        lastMove: `Se repartieron 7 fichas a ${playerNames.length} jugador(es).`
      };

      await ctx.roomRef.update({ formasState: initialState });
    } finally {
      initInFlight = false;
    }
  }

  function normalizeState(data) {
    const players = Object.keys(data.players || {});
    const raw = data.formasState || {};
    const hands = { ...(raw.hands || {}) };

    for (const name of players) {
      if (!Array.isArray(hands[name])) {
        hands[name] = [];
      }
    }

    const savedOrder = Array.isArray(raw.turnOrder) ? raw.turnOrder : [];
    const turnOrder = savedOrder
      .filter(n => players.includes(n))
      .concat(players.filter(n => !savedOrder.includes(n)));

    return {
      board: { ...(raw.board || { "0,0": { shape: "circle", color: COLORS[0] } }) },
      deck: Array.isArray(raw.deck) ? [...raw.deck] : [],
      hands,
      turnOrder: turnOrder.length > 0 ? turnOrder : [ctx.playerName],
      turnIndex: typeof raw.turnIndex === "number" ? raw.turnIndex : 0,
      hasDrawnThisTurn: Boolean(raw.hasDrawnThisTurn),
      drawnTileIndex: typeof raw.drawnTileIndex === "number" ? raw.drawnTileIndex : null,
      winner: raw.winner || null,
      lastMove: raw.lastMove || "Partida lista."
    };
  }

  function getCurrentTurnPlayer() {
    if (!state || !state.turnOrder.length) return ctx.playerName;
    return state.turnOrder[state.turnIndex % state.turnOrder.length];
  }

  function setStatus(msg) {
    if (ctx && ctx.statusEl) ctx.statusEl.textContent = msg;
  }

  async function handlePlaceTile(r, c) {
    if (!ctx || !state || state.winner) return;

    const turnPlayer = getCurrentTurnPlayer();
    if (turnPlayer !== ctx.playerName) {
      setStatus(`Turno de ${turnPlayer}. Espera tu turno.`);
      return;
    }

    if (selectedHandIndex === null) {
      setStatus("Selecciona una ficha de tu mano primero.");
      return;
    }

    const myHand = [...(state.hands[ctx.playerName] || [])];
    const tile = myHand[selectedHandIndex];
    if (!tile) return;

    const check = validatePlacement(state.board, r, c, tile);
    if (!check.ok) {
      setStatus(check.reason);
      return;
    }

    myHand.splice(selectedHandIndex, 1);
    const nextBoard = { ...state.board, [`${r},${c}`]: tile };
    const nextHands = { ...state.hands, [ctx.playerName]: myHand };
    const winner = myHand.length === 0 ? ctx.playerName : null;
    const nextTurnIndex = winner
      ? state.turnIndex
      : (state.turnIndex + 1) % state.turnOrder.length;

    selectedHandIndex = null;

    await ctx.roomRef.update({
      status: winner ? "waiting" : "playing",
      formasState: {
        ...state,
        board: nextBoard,
        hands: nextHands,
        turnIndex: nextTurnIndex,
        hasDrawnThisTurn: false,
        drawnTileIndex: null,
        winner,
        lastMove: winner
          ? `¡${ctx.playerName} se quedó sin fichas y ganó!`
          : `${ctx.playerName} colocó ${SHAPE_LABELS[tile.shape] || tile.shape} en (${r},${c}).`
      }
    });
  }

  async function handleDrawTile() {
    if (!ctx || !state || state.winner) return;

    const turnPlayer = getCurrentTurnPlayer();
    if (turnPlayer !== ctx.playerName) {
      setStatus(`Turno de ${turnPlayer}.`);
      return;
    }

    if (state.hasDrawnThisTurn) {
      setStatus("Ya comiste una ficha en este turno. Juégala si puedes o pasa turno.");
      return;
    }

    const deck = [...state.deck];
    if (deck.length === 0) {
      setStatus("El banco está vacío. Puedes pasar turno.");
      return;
    }

    const drawn = deck.pop();
    const myHand = [...(state.hands[ctx.playerName] || []), drawn];
    const drawnIdx = myHand.length - 1;
    const canPlayDrawn = hasAnyValidMove(state.board, [drawn]);

    selectedHandIndex = drawnIdx;

    await ctx.roomRef.update({
      status: "playing",
      formasState: {
        ...state,
        deck,
        hands: { ...state.hands, [ctx.playerName]: myHand },
        hasDrawnThisTurn: true,
        drawnTileIndex: drawnIdx,
        lastMove: canPlayDrawn
          ? `${ctx.playerName} comió una ficha y puede jugarla.`
          : `${ctx.playerName} comió una ficha (no jugable).`
      }
    });
  }

  async function handlePassTurn() {
    if (!ctx || !state || state.winner) return;

    const turnPlayer = getCurrentTurnPlayer();
    if (turnPlayer !== ctx.playerName) {
      setStatus(`Turno de ${turnPlayer}.`);
      return;
    }

    if (!state.hasDrawnThisTurn && state.deck.length > 0) {
      setStatus("Debes comer una ficha del banco antes de pasar turno.");
      return;
    }

    selectedHandIndex = null;
    const nextTurnIndex = (state.turnIndex + 1) % state.turnOrder.length;

    await ctx.roomRef.update({
      formasState: {
        ...state,
        turnIndex: nextTurnIndex,
        hasDrawnThisTurn: false,
        drawnTileIndex: null,
        lastMove: `${ctx.playerName} pasó turno.`
      }
    });
  }

  async function handleRestartMatch() {
    if (!ctx || !ctx.isAdmin || !roomData) return;
    selectedHandIndex = null;
    await ctx.roomRef.update({
      formasState: null,
      matchStarted: false,
      status: "waiting"
    });
  }

  function render() {
    if (!ctx || !state) return;

    const board = state.board;
    const keys = Object.keys(board);
    const turnPlayer = getCurrentTurnPlayer();
    const isMyTurn = turnPlayer === ctx.playerName && !state.winner;
    const myHand = state.hands[ctx.playerName] || [];

    if (selectedHandIndex !== null && selectedHandIndex >= myHand.length) {
      selectedHandIndex = null;
    }

    const visibleCells = new Set(keys);
    for (const k of keys) {
      const [r, c] = k.split(",").map(Number);
      for (const [dr, dc] of ORTHO_DIRS) {
        visibleCells.add(`${r + dr},${c + dc}`);
      }
    }

    let minR = 0, maxR = 0, minC = 0, maxC = 0;
    visibleCells.forEach(k => {
      const [r, c] = k.split(",").map(Number);
      if (r < minR) minR = r;
      if (r > maxR) maxR = r;
      if (c < minC) minC = c;
      if (c > maxC) maxC = c;
    });

    const cols = maxC - minC + 1;
    let boardHtml = "";
    for (let r = minR; r <= maxR; r++) {
      for (let c = minC; c <= maxC; c++) {
        const key = `${r},${c}`;
        const tile = board[key];
        const isEmptySlot = !tile && visibleCells.has(key);

        let hint = "";
        if (isEmptySlot && isMyTurn && selectedHandIndex !== null && myHand[selectedHandIndex]) {
          const ok = validatePlacement(board, r, c, myHand[selectedHandIndex]).ok;
          hint = ok ? "outline:2px solid #22c55e;" : "opacity:0.45;";
        }

        boardHtml += `
          <button type="button" data-r="${r}" data-c="${c}"
            title="${tile ? `${SHAPE_LABELS[tile.shape]} (${r},${c})` : `Casilla (${r},${c})`}"
            style="width:52px;height:52px;border-radius:10px;border:1px solid #334155;
            background:${tile ? "#1e293b" : isEmptySlot ? "#0f172a" : "transparent"};
            cursor:${isEmptySlot ? "pointer" : "default"};display:flex;align-items:center;justify-content:center;${hint}">
            ${tile ? tileSvg(tile, 36) : ""}
          </button>`;
      }
    }

    const playersSummary = state.turnOrder
      .map(name => {
        const count = (state.hands[name] || []).length;
        const active = name === turnPlayer && !state.winner;
        return `<span style="padding:4px 10px;border-radius:999px;font-size:0.8rem;border:1px solid ${active ? "#38bdf8" : "#334155"};background:${active ? "#0c4a6e" : "#1e293b"};color:#f8fafc;">${name}: ${count}</span>`;
      })
      .join(" ");

    const handHtml = myHand
      .map((tile, idx) => {
        const selected = selectedHandIndex === idx;
        const isDrawn = state.hasDrawnThisTurn && state.drawnTileIndex === idx;
        return `
          <button type="button" data-hand="${idx}"
            title="${SHAPE_LABELS[tile.shape] || tile.shape}"
            style="width:54px;height:54px;border-radius:12px;border:2px solid ${selected ? "#38bdf8" : isDrawn ? "#facc15" : "#334155"};
            background:#1e293b;display:flex;align-items:center;justify-content:center;cursor:pointer;transform:${selected ? "translateY(-4px)" : "none"};">
            ${tileSvg(tile, 36)}
          </button>`;
      })
      .join("");

    ctx.container.innerHTML = `
      <div class="formas_y_colores-panel">
        <div style="display:flex;justify-content:space-between;flex-wrap:wrap;gap:10px;margin-bottom:12px;">
          <div>
            <strong>Figuras y Colores</strong> · Banco: <strong>${state.deck.length}</strong> / 128 fichas
          </div>
          <div>Turno: <strong>${state.winner ? `Ganó ${state.winner}` : turnPlayer}</strong></div>
        </div>

        <div style="display:flex;flex-wrap:wrap;gap:6px;margin-bottom:14px;">${playersSummary}</div>

        <div class="formas_y_colores-board-wrap" style="margin-bottom:14px;">
          <div id="formas-board" style="display:grid;grid-template-columns:repeat(${cols},52px);gap:6px;justify-content:center;min-width:max-content;">
            ${boardHtml}
          </div>
        </div>

        <div style="display:flex;flex-wrap:wrap;gap:8px;align-items:center;justify-content:space-between;">
          <div style="display:flex;flex-wrap:wrap;gap:8px;">${handHtml || "<span>Sin fichas</span>"}</div>
          <div style="display:flex;gap:8px;">
            <button id="btn-comer" type="button" class="btn btn-secondary" ${!isMyTurn || state.hasDrawnThisTurn ? "disabled" : ""}>Comer ficha</button>
            <button id="btn-pasar" type="button" class="btn btn-primary" ${!isMyTurn || (!state.hasDrawnThisTurn && state.deck.length > 0) ? "disabled" : ""}>Pasar turno</button>
            ${ctx.isAdmin ? `<button id="btn-reiniciar-formas" type="button" class="btn btn-secondary">Reiniciar (Admin)</button>` : ""}
          </div>
        </div>
      </div>
    `;

    ctx.container.querySelectorAll("#formas-board button[data-r]").forEach(btn => {
      btn.addEventListener("click", () => {
        const r = Number(btn.dataset.r);
        const c = Number(btn.dataset.c);
        if (!state.board[`${r},${c}`]) {
          handlePlaceTile(r, c);
        }
      });
    });

    ctx.container.querySelectorAll("[data-hand]").forEach(btn => {
      btn.addEventListener("click", () => {
        const idx = Number(btn.dataset.hand);
        selectedHandIndex = selectedHandIndex === idx ? null : idx;
        render();
      });
    });

    const eatBtn = ctx.container.querySelector("#btn-comer");
    if (eatBtn) eatBtn.addEventListener("click", handleDrawTile);

    const passBtn = ctx.container.querySelector("#btn-pasar");
    if (passBtn) passBtn.addEventListener("click", handlePassTurn);

    const restartBtn = ctx.container.querySelector("#btn-reiniciar-formas");
    if (restartBtn) restartBtn.addEventListener("click", handleRestartMatch);

    if (state.winner) {
      setStatus(`¡Victoria de ${state.winner}!`);
    } else if (isMyTurn) {
      setStatus(`${state.lastMove} Tu turno: coloca una ficha o come del banco.`);
    } else {
      setStatus(`${state.lastMove} Esperando a ${turnPlayer}...`);
    }
  }

  function mount(context) {
    ctx = context;
    selectedHandIndex = null;
    initInFlight = false;

    roomListener = ctx.roomRef.on("value", async (snap) => {
      const data = snap.val();
      if (!data) return;
      roomData = data;

      if (!data.formasState) {
        await ensureInitialState(data);
        return;
      }

      state = normalizeState(data);
      render();
    });
  }

  function destroy() {
    if (ctx && roomListener) {
      ctx.roomRef.off("value", roomListener);
    }
    roomListener = null;
    roomData = null;
    state = null;
    selectedHandIndex = null;
    initInFlight = false;
    ctx = null;
  }

  return { mount, destroy };
})();