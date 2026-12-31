window.MesaGames = window.MesaGames || {};

window.MesaGames.formas_y_colores = (() => {
  const SHAPES = ["circle", "triangle", "square", "diamond", "cross", "pentagon"];

  const COLORS = [
    { id: "red",    hex: "#ef4444", label: "Rojo" },
    { id: "blue",   hex: "#2563eb", label: "Azul" },
    { id: "green",  hex: "#16a34a", label: "Verde" },
    { id: "yellow", hex: "#eab308", label: "Amarillo" },
    { id: "orange", hex: "#f97316", label: "Naranja" },
    { id: "purple", hex: "#a855f7", label: "Morado" }
  ];

  const COLOR_MAP = Object.fromEntries(COLORS.map(c => [c.id, c.hex]));

  let ctx = null;
  let roomListener = null;
  let roomData = null;
  let state = null;
  let initInFlight = false;
  let selectedHandIndex = null;

  function setStatus(msg) {
    if (ctx && ctx.statusEl) ctx.statusEl.textContent = msg;
  }

  function shuffle(arr) {
    const a = arr.slice();
    for (let i = a.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [a[i], a[j]] = [a[j], a[i]];
    }
    return a;
  }

  function getDeckConfig(playerCount) {
    const n = Math.max(2, Number(playerCount) || 2);
    if (n <= 2) {
      return { copies: 1, colors: COLORS.slice(0, 5), shapes: SHAPES.slice(0, 5) };
    }
    if (n <= 4) {
      return { copies: 2, colors: COLORS, shapes: SHAPES };
    }
    return { copies: 3, colors: COLORS, shapes: SHAPES };
  }

  function buildDeck(playerCount) {
    const { copies, colors, shapes } = getDeckConfig(playerCount);
    const deck = [];
    for (let copy = 0; copy < copies; copy++) {
      for (const color of colors) {
        for (const shape of shapes) {
          deck.push({ shape, color: color.id });
        }
      }
    }
    return shuffle(deck);
  }

  function coordKey(r, c) {
    return `${r},${c}`;
  }

  function parseKey(k) {
    const parts = String(k).split(",");
    const r = Number(parts[0]);
    const c = Number(parts[1]);
    return {
      r: Number.isFinite(r) ? r : 0,
      c: Number.isFinite(c) ? c : 0
    };
  }

  function normalizeBoard(rawBoard) {
    if (!rawBoard || typeof rawBoard !== "object") {
      return { "0,0": { shape: "circle", color: "red" } };
    }
    const clean = {};
    Object.entries(rawBoard).forEach(([k, tile]) => {
      if (tile && tile.shape && tile.color) {
        clean[String(k)] = { shape: tile.shape, color: tile.color };
      }
    });
    if (Object.keys(clean).length === 0) {
      clean["0,0"] = { shape: "circle", color: "red" };
    }
    return clean;
  }

  function buildInitialState(playerNames) {
    const names = playerNames.length ? playerNames : ["Jugador 1", "Jugador 2"];
    const deck = buildDeck(names.length);
    const hands = {};
    const scores = {};
    const handSize = names.length <= 2 ? 5 : 6;

    names.forEach(name => {
      hands[name] = deck.splice(0, handSize);
      scores[name] = 0;
    });

    const firstTile = deck.pop() || { shape: "circle", color: "red" };
    const board = { [coordKey(0, 0)]: firstTile };

    return {
      turnOrder: names,
      turnIndex: 0,
      playerCount: names.length,
      assistEnabled: true,
      allowDuplicates: false,
      deck,
      hands,
      scores,
      board,
      winner: null,
      lastMove: `Partida iniciada (${names.length} jugadores · ${deck.length} en banco · Asistencia ON).`
    };
  }

  async function ensureState(data) {
    if (initInFlight || data.formasState) return;
    initInFlight = true;
    try {
      const snap = await ctx.roomRef.child("formasState").once("value");
      if (snap.exists()) return;
      const playerNames = Object.keys(data.players || {});
      await ctx.roomRef.update({ formasState: buildInitialState(playerNames) });
    } finally {
      initInFlight = false;
    }
  }

  function collectLine(board, r, c, dr, dc) {
    const tiles = [];
    if (!board[coordKey(r, c)]) return tiles;

    let sr = r;
    let sc = c;
    while (board[coordKey(sr - dr, sc - dc)]) {
      sr -= dr;
      sc -= dc;
    }

    let cr = sr;
    let cc = sc;
    while (board[coordKey(cr, cc)]) {
      tiles.push(board[coordKey(cr, cc)]);
      cr += dr;
      cc += dc;
    }
    return tiles;
  }

  function isValidLine(line, allowDuplicates = false) {
    if (!Array.isArray(line) || line.length <= 1) return true;

    const shapes = line.map(t => t.shape);
    const colors = line.map(t => t.color);
    const uniqueShapes = new Set(shapes);
    const uniqueColors = new Set(colors);

    const sameShape = uniqueShapes.size === 1;
    const sameColor = uniqueColors.size === 1;

    if (!allowDuplicates) {
      if (line.length > 6) return false;
      const sameShapeAllDiffColor = sameShape && uniqueColors.size === line.length;
      const sameColorAllDiffShape = sameColor && uniqueShapes.size === line.length;
      return sameShapeAllDiffColor || sameColorAllDiffShape;
    }

    // Modo difícil: permite repetir color con misma forma o forma con mismo color,
    // pero exige mantener un atributo común y no duplicar exactamente la misma ficha.
    if (!sameShape && !sameColor) return false;
    const exactPairs = new Set(line.map(t => `${t.shape}|${t.color}`));
    return exactPairs.size === line.length;
  }

  function canPlaceAt(board, r, c, tile, allowDuplicates = false) {
    const key = coordKey(r, c);
    if (!tile || !tile.shape || !tile.color) return { ok: false, reason: "Ficha inválida." };
    if (board[key]) return { ok: false, reason: "Casilla ocupada." };

    const keys = Object.keys(board);
    if (keys.length > 0) {
      const hasNeighbor =
        Boolean(board[coordKey(r - 1, c)]) ||
        Boolean(board[coordKey(r + 1, c)]) ||
        Boolean(board[coordKey(r, c - 1)]) ||
        Boolean(board[coordKey(r, c + 1)]);
      if (!hasNeighbor) {
        return { ok: false, reason: "Debe tocar al menos una ficha adyacente." };
      }
    }

    const nextBoard = { ...board, [key]: { shape: tile.shape, color: tile.color } };
    const rowLine = collectLine(nextBoard, r, c, 0, 1);
    const colLine = collectLine(nextBoard, r, c, 1, 0);

    if (!isValidLine(rowLine, allowDuplicates)) {
      return {
        ok: false,
        reason: allowDuplicates
          ? "Fila inválida en modo difícil: no repitas ficha idéntica y mantén forma o color común."
          : "Fila inválida: debe ser mismo color (figuras distintas) o misma figura (colores distintos)."
      };
    }
    if (!isValidLine(colLine, allowDuplicates)) {
      return {
        ok: false,
        reason: allowDuplicates
          ? "Columna inválida en modo difícil: no repitas ficha idéntica y mantén forma o color común."
          : "Columna inválida: debe ser mismo color (figuras distintas) o misma figura (colores distintos)."
      };
    }

    let points = 0;
    if (rowLine.length > 1) points += rowLine.length === 6 ? 12 : rowLine.length;
    if (colLine.length > 1) points += colLine.length === 6 ? 12 : colLine.length;
    if (points === 0) points = 1;

    return { ok: true, points };
  }

  function renderShapeSvg(shape, colorId) {
    const fill = COLOR_MAP[colorId] || "#38bdf8";
    const stroke = "#0f172a";
    switch (shape) {
      case "circle":
        return `<circle cx="18" cy="18" r="11" fill="${fill}" stroke="${stroke}" stroke-width="2" />`;
      case "triangle":
        return `<polygon points="18,6 30,28 6,28" fill="${fill}" stroke="${stroke}" stroke-width="2" />`;
      case "square":
        return `<rect x="7" y="7" width="22" height="22" rx="3" fill="${fill}" stroke="${stroke}" stroke-width="2" />`;
      case "diamond":
        return `<polygon points="18,4 32,18 18,32 4,18" fill="${fill}" stroke="${stroke}" stroke-width="2" />`;
      case "cross":
        return `<path d="M14 5h8v9h9v8h-9v9h-8v-9H5v-8h9z" fill="${fill}" stroke="${stroke}" stroke-width="1.6" />`;
      case "pentagon":
        return `<polygon points="18,5 30,14 25,29 11,29 6,14" fill="${fill}" stroke="${stroke}" stroke-width="2" />`;
      default:
        return `<circle cx="18" cy="18" r="11" fill="${fill}" />`;
    }
  }

  function getBounds(board) {
    const coords = Object.keys(board).map(parseKey);
    if (!coords.length) return { minR: -2, maxR: 2, minC: -2, maxC: 2 };
    let minR = coords[0].r, maxR = coords[0].r, minC = coords[0].c, maxC = coords[0].c;
    coords.forEach(({ r, c }) => {
      if (r < minR) minR = r;
      if (r > maxR) maxR = r;
      if (c < minC) minC = c;
      if (c > maxC) maxC = c;
    });
    return {
      minR: Math.max(-12, minR - 1),
      maxR: Math.min(12, maxR + 1),
      minC: Math.max(-12, minC - 1),
      maxC: Math.min(12, maxC + 1)
    };
  }

  async function placeTile(r, c) {
    if (!ctx || !state || state.winner) return;
    const order = state.turnOrder || [];
    const turnName = order[state.turnIndex % Math.max(order.length, 1)];
    if (turnName !== ctx.playerName) {
      setStatus(`Turno de ${turnName}.`);
      return;
    }

    const hand = [...(state.hands?.[ctx.playerName] || [])];
    if (selectedHandIndex === null || !hand[selectedHandIndex]) {
      setStatus("Selecciona primero una ficha de tu mano.");
      return;
    }

    const tile = hand[selectedHandIndex];
    const board = normalizeBoard(state.board);
    const allowDuplicates = Boolean(state.allowDuplicates);
    const check = canPlaceAt(board, r, c, tile, allowDuplicates);
    if (!check.ok) {
      setStatus(check.reason);
      return;
    }

    hand.splice(selectedHandIndex, 1);
    const deck = [...(state.deck || [])];
    const targetHandSize = order.length <= 2 ? 5 : 6;
    while (hand.length < targetHandSize && deck.length > 0) {
      hand.push(deck.pop());
    }

    const nextBoard = { ...board, [coordKey(r, c)]: tile };
    const hands = { ...(state.hands || {}), [ctx.playerName]: hand };
    const scores = { ...(state.scores || {}) };
    scores[ctx.playerName] = (scores[ctx.playerName] || 0) + check.points;

    const winner = hand.length === 0 && deck.length === 0 ? ctx.playerName : null;
    const nextTurnIndex = winner ? state.turnIndex : (state.turnIndex + 1) % Math.max(order.length, 1);

    selectedHandIndex = null;

    await ctx.roomRef.update({
      status: winner ? "waiting" : "playing",
      formasState: {
        ...state,
        board: nextBoard,
        deck,
        hands,
        scores,
        turnIndex: nextTurnIndex,
        winner,
        lastMove: winner
          ? `¡${ctx.playerName} ganó!`
          : `${ctx.playerName} colocó ${tile.shape} (${tile.color}) en (${r},${c}) +${check.points} pts.`
      }
    });
  }

  async function drawTile() {
    if (!ctx || !state || state.winner) return;
    const order = state.turnOrder || [];
    const turnName = order[state.turnIndex % Math.max(order.length, 1)];
    if (turnName !== ctx.playerName) return;

    const deck = [...(state.deck || [])];
    const hand = [...(state.hands?.[ctx.playerName] || [])];
    if (!deck.length) {
      await passTurn();
      return;
    }

    hand.push(deck.pop());
    const hands = { ...(state.hands || {}), [ctx.playerName]: hand };
    const nextTurnIndex = (state.turnIndex + 1) % Math.max(order.length, 1);
    selectedHandIndex = null;

    await ctx.roomRef.update({
      formasState: {
        ...state,
        deck,
        hands,
        turnIndex: nextTurnIndex,
        lastMove: `${ctx.playerName} tomó una ficha del banco.`
      }
    });
  }

  async function passTurn() {
    if (!ctx || !state || state.winner) return;
    const order = state.turnOrder || [];
    const turnName = order[state.turnIndex % Math.max(order.length, 1)];
    if (turnName !== ctx.playerName) return;

    const nextTurnIndex = (state.turnIndex + 1) % Math.max(order.length, 1);
    selectedHandIndex = null;

    await ctx.roomRef.update({
      formasState: {
        ...state,
        turnIndex: nextTurnIndex,
        lastMove: `${ctx.playerName} pasó turno.`
      }
    });
  }

  async function toggleAssist() {
    if (!ctx || !ctx.isAdmin || !state) return;
    const nextAssist = state.assistEnabled === undefined ? false : !Boolean(state.assistEnabled);
    await ctx.roomRef.update({
      formasState: {
        ...state,
        assistEnabled: nextAssist,
        lastMove: `Admin ${nextAssist ? "activó" : "desactivó"} la asistencia de casillas.`
      }
    });
  }

  async function toggleHardMode() {
    if (!ctx || !ctx.isAdmin || !state) return;
    const nextHard = !Boolean(state.allowDuplicates);
    await ctx.roomRef.update({
      formasState: {
        ...state,
        allowDuplicates: nextHard,
        lastMove: `Admin ${nextHard ? "activó" : "desactivó"} el modo difícil (repetir atributos en línea).`
      }
    });
  }

  async function restartGame() {
    if (!ctx || !ctx.isAdmin || !roomData) return;
    const playerNames = Object.keys(roomData.players || {});
    selectedHandIndex = null;
    await ctx.roomRef.update({
      formasState: buildInitialState(playerNames),
      matchStarted: false,
      status: "waiting"
    });
  }

  function render() {
    if (!ctx || !ctx.container || !state) return;
    const order = state.turnOrder || Object.keys(roomData?.players || {});
    const turnName = order[state.turnIndex % Math.max(order.length, 1)] || ctx.playerName;
    const isMyTurn = turnName === ctx.playerName && !state.winner;
    const board = normalizeBoard(state.board);
    const myHand = Array.isArray(state.hands?.[ctx.playerName]) ? state.hands[ctx.playerName] : [];
    const assistEnabled = state.assistEnabled === undefined ? true : Boolean(state.assistEnabled);
    const allowDuplicates = Boolean(state.allowDuplicates);
    const selectedTile = assistEnabled && isMyTurn && selectedHandIndex !== null ? myHand[selectedHandIndex] : null;
    const bounds = getBounds(board);
    const cols = bounds.maxC - bounds.minC + 1;

    const scoreboard = order.map(name => `
      <span class="fc-score ${name === turnName && !state.winner ? "is-active" : ""}" style="display:inline-flex;align-items:center;gap:6px;padding:4px 10px;border-radius:999px;background:#1e293b;border:1px solid #334155;font-size:0.85rem;">
        ${name}: <strong>${state.scores?.[name] || 0}</strong>
      </span>
    `).join("");

    let gridHtml = "";
    for (let r = bounds.minR; r <= bounds.maxR; r++) {
      for (let c = bounds.minC; c <= bounds.maxC; c++) {
        const tile = board[coordKey(r, c)];
        const valid = selectedTile ? canPlaceAt(board, r, c, selectedTile, allowDuplicates).ok : false;
        const validStyle = valid ? "border-color:#22c55e;background:rgba(34,197,94,0.18);" : "";
        gridHtml += `
          <button
            type="button"
            class="fc-cell ${tile ? "has-tile" : ""} ${valid ? "is-valid" : ""}"
            data-r="${r}"
            data-c="${c}"
            ${!isMyTurn || tile ? "disabled" : ""}
            title="(${r}, ${c})"
            style="width:44px;height:44px;border-radius:8px;border:1px solid #334155;background:${tile ? "#1e293b" : "rgba(30,41,59,0.75)"};display:flex;align-items:center;justify-content:center;padding:4px;${validStyle}"
          >
            ${tile ? `<svg viewBox="0 0 36 36" class="fc-svg" style="width:100%;height:100%;display:block;">${renderShapeSvg(tile.shape, tile.color)}</svg>` : ""}
          </button>
        `;
      }
    }

    const handHtml = myHand.map((tile, idx) => `
      <button
        type="button"
        class="fc-hand-tile ${selectedHandIndex === idx ? "is-selected" : ""}"
        data-idx="${idx}"
        ${!isMyTurn ? "disabled" : ""}
        style="width:52px;height:52px;border-radius:10px;border:2px solid ${selectedHandIndex === idx ? "#f59e0b" : "#334155"};background:#1e293b;padding:5px;"
      >
        <svg viewBox="0 0 36 36" class="fc-svg" style="width:100%;height:100%;display:block;">${renderShapeSvg(tile.shape, tile.color)}</svg>
      </button>
    `).join("");

    ctx.container.innerHTML = `
      <div class="fc-panel" style="background:#0f172a;border:1px solid #1e293b;border-radius:16px;padding:16px;color:#f8fafc;">
        <div class="fc-header" style="display:flex;flex-wrap:wrap;justify-content:space-between;align-items:center;gap:10px;margin-bottom:10px;">
          <div>
            <strong>Figuras y Colores</strong>
            <span class="fc-muted" style="color:#94a3b8;"> · Banco: <strong>${(state.deck || []).length}</strong> fichas · Asistencia: <strong>${assistEnabled ? "ON" : "OFF"}</strong> · Difícil: <strong>${allowDuplicates ? "ON" : "OFF"}</strong></span>
          </div>
          <div>Turno: <strong>${state.winner ? `Ganó ${state.winner}` : turnName}</strong></div>
        </div>
        <div class="fc-scoreboard" style="display:flex;flex-wrap:wrap;gap:8px;margin-bottom:12px;">${scoreboard}</div>
        <div class="fc-board-wrap" style="background:#020617;padding:10px;border-radius:12px;overflow:auto;max-height:62vh;">
          <div class="fc-board" style="display:grid;grid-template-columns:repeat(${cols},44px);gap:4px;width:max-content;min-width:100%;">
            ${gridHtml}
          </div>
        </div>
        <div class="fc-footer" style="display:flex;flex-wrap:wrap;justify-content:space-between;align-items:center;gap:10px;margin-top:14px;">
          <div class="fc-hand" style="display:flex;flex-wrap:wrap;gap:8px;">${handHtml}</div>
          <div class="fc-actions" style="display:flex;flex-wrap:wrap;gap:8px;">
            <button id="btn-comer-ficha" type="button" class="btn btn-secondary btn-sm" ${!isMyTurn ? "disabled" : ""}>Comer ficha</button>
            <button id="btn-pasar-turno" type="button" class="btn btn-secondary btn-sm" ${!isMyTurn ? "disabled" : ""}>Pasar turno</button>
            ${ctx.isAdmin ? `
              <button id="btn-asistencia-fc" type="button" class="btn btn-secondary btn-sm">Asistencia: ${assistEnabled ? "ON" : "OFF"}</button>
              <button id="btn-dificil-fc" type="button" class="btn btn-secondary btn-sm">Difícil: ${allowDuplicates ? "ON" : "OFF"}</button>
              <button id="btn-reiniciar-fc" type="button" class="btn btn-primary btn-sm">Reiniciar (Admin)</button>
            ` : ""}
          </div>
        </div>
      </div>
    `;

    ctx.container.querySelectorAll(".fc-hand-tile").forEach(btn => {
      btn.addEventListener("click", () => {
        const idx = Number(btn.dataset.idx);
        selectedHandIndex = selectedHandIndex === idx ? null : idx;
        render();
      });
    });

    ctx.container.querySelectorAll(".fc-cell").forEach(btn => {
      btn.addEventListener("click", () => {
        placeTile(Number(btn.dataset.r), Number(btn.dataset.c));
      });
    });

    ctx.container.querySelector("#btn-comer-ficha")?.addEventListener("click", drawTile);
    ctx.container.querySelector("#btn-pasar-turno")?.addEventListener("click", passTurn);
    ctx.container.querySelector("#btn-asistencia-fc")?.addEventListener("click", toggleAssist);
    ctx.container.querySelector("#btn-dificil-fc")?.addEventListener("click", toggleHardMode);
    ctx.container.querySelector("#btn-reiniciar-fc")?.addEventListener("click", restartGame);

    setStatus(state.lastMove || "Selecciona una ficha y una casilla válida.");
  }

  function mount(context) {
    ctx = context;
    initInFlight = false;
    selectedHandIndex = null;

    roomListener = ctx.roomRef.on("value", async (snap) => {
      const data = snap.val();
      if (!data) return;
      roomData = data;

      if (!data.formasState) {
        await ensureState(data);
        return;
      }

      const players = Object.keys(data.players || {});
      const raw = data.formasState;
      state = {
        ...raw,
        turnOrder: Array.isArray(raw.turnOrder) && raw.turnOrder.length ? raw.turnOrder : players,
        board: normalizeBoard(raw.board)
      };
      render();
    });
  }

  function destroy() {
    if (ctx && roomListener) ctx.roomRef.off("value", roomListener);
    roomListener = null;
    roomData = null;
    state = null;
    selectedHandIndex = null;
    initInFlight = false;
    ctx = null;
  }

  return { mount, destroy };
})();