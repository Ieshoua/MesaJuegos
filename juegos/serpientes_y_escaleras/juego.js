window.MesaGames = window.MesaGames || {};

window.MesaGames.serpientes_y_escaleras = (() => {
  const SNAKES = {
    16: 6, 47: 26, 49: 11, 56: 53, 62: 19,
    64: 60, 87: 24, 93: 73, 95: 75, 98: 78
  };

  const LADDERS = {
    1: 38, 4: 14, 9: 31, 21: 42, 28: 84,
    36: 44, 51: 67, 71: 91, 80: 100
  };

  const COLOR_HEX = {
    white:  "#f8fafc",
    black:  "#334155",
    red:    "#ef4444",
    blue:   "#3b82f6",
    green:  "#22c55e",
    yellow: "#eab308",
    purple: "#a855f7",
    orange: "#f97316"
  };

  const SNAKE_PARTS = {
    segmentLength: 26,
    headSvg: (fill = "#dc2626") => `
      <ellipse cx="0" cy="0" rx="14" ry="11" fill="${fill}" stroke="#450a0a" stroke-width="2" />
      <circle cx="5" cy="-4" r="2.3" fill="#fef08a" />
      <circle cx="5" cy="4" r="2.3" fill="#fef08a" />
    `,
    bodySegmentSvg: (fill = "#ef4444", stripe = "#fde047", idx = 0) => `
      <rect x="-14" y="${idx % 2 === 0 ? -10 : -8}" width="28" height="${idx % 2 === 0 ? 20 : 16}" rx="8" fill="${fill}" />
      <circle cx="0" cy="0" r="4.5" fill="${stripe}" opacity="0.9" />
    `,
    tailSvg: (fill = "#b91c1c") => `
      <polygon points="12,0 -14,-7 -10,0 -14,7" fill="${fill}" />
    `
  };

  let ctx = null;
  let roomListener = null;
  let roomData = null;
  let state = null;
  let initInFlight = false;
  let lastSeenRollId = null;
  let animTimer = null;
  let animToken = 0;
  let visualPositions = {};
  let activeAnim = null; // { player, cell, mode: 'hop'|'climb'|'slide' }

  const sleep = (ms) => new Promise((r) => { animTimer = setTimeout(r, ms); });

  function clearAnim() {
    animToken += 1;
    if (animTimer) {
      clearTimeout(animTimer);
      animTimer = null;
    }
    activeAnim = null;
  }

  function setStatus(msg) {
    if (ctx && ctx.statusEl) ctx.statusEl.textContent = msg;
  }

  function buildInitialState(playerNames) {
    const positions = {};
    playerNames.forEach(name => { positions[name] = 1; });
    return {
      turnOrder: playerNames,
      turnIndex: 0,
      positions,
      lastDice: null,
      rollId: null,
      lastRoller: null,
      lastRollerColor: "white",
      moveSteps: null,
      specialEvent: null,
      winner: null,
      exactFinish: true,
      lastMove: "Partida iniciada. Todos comienzan en la casilla 1."
    };
  }

  async function ensureState(data) {
    if (initInFlight || data.serpientesState) return;
    initInFlight = true;
    try {
      const snap = await ctx.roomRef.child("serpientesState").once("value");
      if (snap.exists()) return;
      const playerNames = Object.keys(data.players || {});
      await ctx.roomRef.update({ serpientesState: buildInitialState(playerNames) });
    } finally {
      initInFlight = false;
    }
  }

  function getCellNumber(rowFromTop, col) {
    const rowFromBottom = 9 - rowFromTop;
    const base = rowFromBottom * 10;
    return rowFromBottom % 2 === 0 ? base + col + 1 : base + (10 - col);
  }

  function getCellCenter(cellNum) {
    const idx = Math.max(0, Math.min(99, cellNum - 1));
    const rowFromBottom = Math.floor(idx / 10);
    const posInRow = idx % 10;
    const col = rowFromBottom % 2 === 0 ? posInRow : 9 - posInRow;
    const rowFromTop = 9 - rowFromBottom;
    return { x: col * 100 + 50, y: rowFromTop * 100 + 50 };
  }

  function getCellPercent(cellNum) {
    const c = getCellCenter(cellNum);
    return { left: (c.x / 1000) * 100, top: (c.y / 1000) * 100 };
  }

  function buildModularSnakeSvg(head, tail) {
    const dx = tail.x - head.x;
    const dy = tail.y - head.y;
    const dist = Math.hypot(dx, dy) || 1;
    const angleDeg = (Math.atan2(dy, dx) * 180) / Math.PI;
    const perpX = -dy / dist;
    const perpY = dx / dist;
    const segmentsCount = Math.max(1, Math.floor((dist - 36) / SNAKE_PARTS.segmentLength));

    let bodyParts = "";
    for (let i = 1; i <= segmentsCount; i++) {
      const t = i / (segmentsCount + 1);
      const px = head.x + dx * t + perpX * Math.sin(i * 1.15) * 14;
      const py = head.y + dy * t + perpY * Math.sin(i * 1.15) * 14;
      const segAngle = angleDeg + Math.cos(i * 1.15) * 24;
      bodyParts += `<g transform="translate(${px.toFixed(1)},${py.toFixed(1)}) rotate(${segAngle.toFixed(1)})">${SNAKE_PARTS.bodySegmentSvg("#ef4444", "#fde047", i)}</g>`;
    }

    const headPart = `<g transform="translate(${head.x},${head.y}) rotate(${angleDeg.toFixed(1)})">${SNAKE_PARTS.headSvg("#dc2626")}</g>`;
    const tailPart = `<g transform="translate(${tail.x},${tail.y}) rotate(${angleDeg.toFixed(1)})">${SNAKE_PARTS.tailSvg("#b91c1c")}</g>`;
    return `<g opacity="0.92">${tailPart}${bodyParts}${headPart}</g>`;
  }

  function buildBoardOverlaySvg() {
    const laddersSvg = Object.entries(LADDERS).map(([from, to]) => {
      const a = getCellCenter(Number(from));
      const b = getCellCenter(Number(to));
      const dx = b.x - a.x;
      const dy = b.y - a.y;
      const len = Math.hypot(dx, dy) || 1;
      const nx = (-dy / len) * 14;
      const ny = (dx / len) * 14;
      const steps = Math.max(3, Math.floor(len / 48));
      let rungs = "";
      for (let i = 1; i < steps; i++) {
        const t = i / steps;
        rungs += `<line x1="${a.x + dx * t - nx}" y1="${a.y + dy * t - ny}" x2="${a.x + dx * t + nx}" y2="${a.y + dy * t + ny}" stroke="#86efac" stroke-width="5" stroke-linecap="round" />`;
      }
      return `<g opacity="0.85"><line x1="${a.x - nx}" y1="${a.y - ny}" x2="${b.x - nx}" y2="${b.y - ny}" stroke="#22c55e" stroke-width="7" stroke-linecap="round" /><line x1="${a.x + nx}" y1="${a.y + ny}" x2="${b.x + nx}" y2="${b.y + ny}" stroke="#22c55e" stroke-width="7" stroke-linecap="round" />${rungs}</g>`;
    }).join("");

    const snakesSvg = Object.entries(SNAKES).map(([hNum, tNum]) =>
      buildModularSnakeSvg(getCellCenter(Number(hNum)), getCellCenter(Number(tNum)))
    ).join("");

    return `<svg class="se-overlay-svg" viewBox="0 0 1000 1000" preserveAspectRatio="none">${laddersSvg}${snakesSvg}</svg>`;
  }

  function getPlayerColor(name) {
    const players = (roomData && roomData.players) || {};
    return (players[name] && players[name].color) || (name === ctx?.playerName ? ctx.playerColor : "white");
  }

  async function playTurnSequence(currentState) {
    const myToken = ++animToken;
    const roller = currentState.lastRoller;
    const dice = currentState.lastDice || 1;
    const steps = Array.isArray(currentState.moveSteps) ? currentState.moveSteps : [];
    const special = currentState.specialEvent || null;

    if (window.MesaDado) {
      await window.MesaDado.tirar({
        value: dice,
        color: currentState.lastRollerColor || getPlayerColor(roller),
        caption: `${roller || "Jugador"} tiró`,
        duration: 1500,
        holdMs: 2000,
        requireClick: roller === ctx.playerName
      });
    }
    if (myToken !== animToken || !ctx) return;

    for (const cell of steps) {
      if (myToken !== animToken || !ctx) return;
      activeAnim = { player: roller, cell, mode: "hop" };
      render();
      await sleep(270);
    }

    if (special && special.from && special.to && myToken === animToken && ctx) {
      activeAnim = {
        player: roller,
        cell: special.to,
        mode: special.type === "ladder" ? "climb" : "slide"
      };
      render();
      await sleep(special.type === "ladder" ? 980 : 1080);
    }

    if (myToken !== animToken || !ctx) return;
    activeAnim = null;
    visualPositions = { ...(currentState.positions || {}) };
    render();
  }

  async function handleRollDice() {
    if (!ctx || !state || state.winner || activeAnim) return;
    const order = state.turnOrder || [];
    const currentTurnName = order[state.turnIndex % Math.max(order.length, 1)];
    if (currentTurnName !== ctx.playerName) {
      setStatus(`Turno de ${currentTurnName}.`);
      return;
    }

    const dice = Math.floor(Math.random() * 6) + 1;
    const rollId = Date.now();
    const myColor = getPlayerColor(ctx.playerName);
    const positions = { ...(state.positions || {}) };
    const startPos = positions[ctx.playerName] || 1;
    let pos = startPos;
    let note = `${ctx.playerName} sacó ${dice}.`;
    const moveSteps = [];
    let specialEvent = null;

    const candidate = startPos + dice;
    if (candidate === 100) {
      for (let c = startPos + 1; c <= 100; c++) moveSteps.push(c);
      pos = 100;
    } else if (candidate > 100) {
      if (state.exactFinish) {
        note += ` Necesitaba llegar exacto a 100 y se queda en ${startPos}.`;
      } else {
        for (let c = startPos + 1; c <= 100; c++) moveSteps.push(c);
        pos = 100;
        note += " Alcanzó la meta 100.";
      }
    } else {
      for (let c = startPos + 1; c <= candidate; c++) moveSteps.push(c);
      pos = candidate;
      if (LADDERS[pos]) {
        const dest = LADDERS[pos];
        specialEvent = { type: "ladder", from: pos, to: dest };
        note += ` ¡Escalera de ${pos} a ${dest}!`;
        pos = dest;
      } else if (SNAKES[pos]) {
        const dest = SNAKES[pos];
        specialEvent = { type: "snake", from: pos, to: dest };
        note += ` ¡Serpiente de ${pos} a ${dest}!`;
        pos = dest;
      }
    }

    positions[ctx.playerName] = pos;
    const winner = pos >= 100 ? ctx.playerName : null;
    const nextTurnIndex = winner ? state.turnIndex : (state.turnIndex + 1) % Math.max(order.length, 1);

    await ctx.roomRef.update({
      status: winner ? "waiting" : "playing",
      serpientesState: {
        ...state,
        positions,
        lastDice: dice,
        rollId,
        lastRoller: ctx.playerName,
        lastRollerColor: myColor,
        moveSteps,
        specialEvent,
        winner,
        turnIndex: nextTurnIndex,
        lastMove: winner ? `¡${ctx.playerName} ganó llegando a 100!` : note
      }
    });
  }

  async function handleToggleExactFinish() {
    if (!ctx || !ctx.isAdmin || !state) return;
    await ctx.roomRef.update({
      serpientesState: {
        ...state,
        exactFinish: !state.exactFinish,
        lastMove: `Admin cambió "100 exacto" a ${!state.exactFinish ? "activado" : "desactivado"}.`
      }
    });
  }

  async function handleRestart() {
    if (!ctx || !ctx.isAdmin || !roomData) return;
    const playerNames = Object.keys(roomData.players || {});
    const exactFinish = state ? Boolean(state.exactFinish) : true;
    const fresh = { ...buildInitialState(playerNames), exactFinish };
    await ctx.roomRef.update({
      serpientesState: fresh,
      matchStarted: false,
      status: "waiting"
    });
  }

  function render() {
    if (!ctx || !state) return;
    const order = state.turnOrder || Object.keys(roomData?.players || {});
    const turnName = order[state.turnIndex % Math.max(order.length, 1)] || ctx.playerName;
    const isMyTurn = turnName === ctx.playerName && !state.winner && !activeAnim;
    const positions = visualPositions || state.positions || {};

    let cellsHtml = "";
    for (let r = 0; r < 10; r++) {
      for (let c = 0; c < 10; c++) {
        const num = getCellNumber(r, c);
        const isSnake = Boolean(SNAKES[num]);
        const isLadder = Boolean(LADDERS[num]);

        const tokens = order
          .filter(name => !(activeAnim && activeAnim.player === name) && (positions[name] || 1) === num)
          .map(name => ({ name, color: getPlayerColor(name) }));

        const badge = isLadder
          ? `<span class="se-tag se-ladder">↑${LADDERS[num]}</span>`
          : isSnake
            ? `<span class="se-tag se-snake">↓${SNAKES[num]}</span>`
            : "";

        const tokensHtml = tokens.map(t => {
          const bg = COLOR_HEX[t.color] || "#3b82f6";
          const textColor = (t.color === "white" || t.color === "yellow") ? "#0f172a" : "#ffffff";
          return `<span class="se-token" title="${t.name}" style="background:${bg};color:${textColor};">${t.name.slice(0, 2).toUpperCase()}</span>`;
        }).join("");

        cellsHtml += `
          <div class="se-cell ${isLadder ? "is-ladder" : ""} ${isSnake ? "is-snake" : ""}">
            <div class="se-cell-top"><span>${num}</span>${badge}</div>
            <div class="se-tokens">${tokensHtml}</div>
          </div>
        `;
      }
    }

    let moverHtml = "";
    if (activeAnim) {
      const pct = getCellPercent(activeAnim.cell);
      const color = getPlayerColor(activeAnim.player);
      const bg = COLOR_HEX[color] || "#3b82f6";
      const textColor = (color === "white" || color === "yellow") ? "#0f172a" : "#ffffff";
      const cls = activeAnim.mode === "climb" ? "is-climbing" : activeAnim.mode === "slide" ? "is-sliding" : "is-hop";
      moverHtml = `
        <div class="se-mover-pawn ${cls}" style="left:${pct.left}%;top:${pct.top}%;background:${bg};color:${textColor};">
          ${activeAnim.player.slice(0, 2).toUpperCase()}
        </div>
      `;
    }

    const scoreboard = order.map(name => {
      const bg = COLOR_HEX[getPlayerColor(name)] || "#3b82f6";
      return `
        <span class="se-score ${name === turnName && !state.winner ? "is-active" : ""}">
          <i style="background:${bg};"></i>
          ${name}: <strong>${state.positions[name] || 1}</strong>
        </span>
      `;
    }).join("");

    ctx.container.innerHTML = `
      <div class="se-panel">
        <div class="se-header">
          <div>
            <strong>Serpientes y Escaleras</strong>
            <span class="se-muted"> · Último dado: <strong>${state.lastDice ?? "-"}</strong></span>
          </div>
          <div>Turno: <strong>${state.winner ? `Ganó ${state.winner}` : turnName}</strong></div>
        </div>

        <div class="se-scoreboard">${scoreboard}</div>

        <div class="se-board-wrap">
          <div class="se-board">${cellsHtml}</div>
          ${buildBoardOverlaySvg()}
          ${moverHtml}
        </div>

        <div class="se-controls">
          <button id="btn-tirar-dado" type="button" class="btn btn-primary" ${!isMyTurn ? "disabled" : ""}>
            Tirar dado
          </button>
          ${ctx.isAdmin ? `
            <button id="btn-exacto" type="button" class="btn btn-secondary">
              100 exacto: ${state.exactFinish ? "ON" : "OFF"}
            </button>
            <button id="btn-reiniciar-se" type="button" class="btn btn-secondary">
              Reiniciar (Admin)
            </button>
          ` : ""}
        </div>
      </div>
    `;

    ctx.container.querySelector("#btn-tirar-dado")?.addEventListener("click", handleRollDice);
    ctx.container.querySelector("#btn-exacto")?.addEventListener("click", handleToggleExactFinish);
    ctx.container.querySelector("#btn-reiniciar-se")?.addEventListener("click", handleRestart);
    setStatus(state.lastMove || "Esperando jugada.");
  }

  function mount(context) {
    ctx = context;
    initInFlight = false;
    lastSeenRollId = null;
    visualPositions = {};

    roomListener = ctx.roomRef.on("value", async (snap) => {
      const data = snap.val();
      if (!data) return;
      roomData = data;

      if (!data.serpientesState) {
        await ensureState(data);
        return;
      }

      const players = Object.keys(data.players || {});
      const raw = data.serpientesState;
      const positions = { ...(raw.positions || {}) };
      players.forEach(p => { if (typeof positions[p] !== "number") positions[p] = 1; });

      const prevState = state;
      state = {
        ...raw,
        turnOrder: Array.isArray(raw.turnOrder) && raw.turnOrder.length ? raw.turnOrder : players,
        positions
      };

      if (!prevState) {
        visualPositions = { ...positions };
        render();
        return;
      }

      if (state.rollId && state.rollId !== lastSeenRollId) {
        lastSeenRollId = state.rollId;
        const roller = state.lastRoller;
        const steps = Array.isArray(state.moveSteps) ? state.moveSteps : [];
        const special = state.specialEvent;
        const startPos = steps.length
          ? Math.max(1, steps[0] - 1)
          : (special?.from ?? positions[roller] ?? 1);
        visualPositions = { ...positions, [roller]: startPos };
        render();
        playTurnSequence(state);
      } else if (!activeAnim) {
        visualPositions = { ...positions };
        render();
      }
    });
  }

  function destroy() {
    clearAnim();
    if (window.MesaDado && typeof window.MesaDado.cerrar === "function") {
      window.MesaDado.cerrar();
    }
    if (ctx && roomListener) ctx.roomRef.off("value", roomListener);
    roomListener = null;
    roomData = null;
    state = null;
    visualPositions = {};
    initInFlight = false;
    lastSeenRollId = null;
    ctx = null;
  }

  return { mount, destroy };
})();