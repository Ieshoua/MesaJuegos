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

  const STEP_MS = 360;
  const LADDER_MS = 1900;
  const SNAKE_MS = 1900;

  let ctx = null;
  let roomListener = null;
  let roomData = null;
  let state = null;
  let initInFlight = false;

  let isAnimating = false;
  let animQueue = [];
  let lastQueuedKey = null;
  let animRaf = null;
  let animToken = 0;

  let visualPositions = {};
  let activeAnim = null;
  let pendingStateAfterAnim = null;

  function clearAnim() {
    animToken += 1;
    isAnimating = false;
    animQueue = [];
    pendingStateAfterAnim = null;
    if (animRaf) {
      cancelAnimationFrame(animRaf);
      animRaf = null;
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
      lastRoller: null,
      liveRoll: null,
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

  function getCellCoords(cellNum) {
    const idx = Math.max(0, Math.min(99, cellNum - 1));
    const rowFromBottom = Math.floor(idx / 10);
    const posInRow = idx % 10;
    const col = rowFromBottom % 2 === 0 ? posInRow : 9 - posInRow;
    const rowFromTop = 9 - rowFromBottom;
    return { col, rowFromTop };
  }

  function getCellCenter1000(cellNum) {
    const { col, rowFromTop } = getCellCoords(cellNum);
    return { x: col * 100 + 50, y: rowFromTop * 100 + 50 };
  }

  function getCellPercent(cellNum) {
    const { col, rowFromTop } = getCellCoords(cellNum);
    return {
      left: ((col + 0.5) / 10) * 100,
      top: ((rowFromTop + 0.5) / 10) * 100
    };
  }

  function getSnakeControlPoint(headCell, tailCell) {
    const a = getCellPercent(headCell);
    const b = getCellPercent(tailCell);
    const dx = b.left - a.left;
    const dy = b.top - a.top;
    const len = Math.hypot(dx, dy) || 1;
    const bend = Math.min(14, Math.max(6, len * 0.22));
    return {
      cx: (a.left + b.left) / 2 + (-dy / len) * bend,
      cy: (a.top + b.top) / 2 + (dx / len) * bend
    };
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
      const a = getCellCenter1000(Number(from));
      const b = getCellCenter1000(Number(to));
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
      buildModularSnakeSvg(getCellCenter1000(Number(hNum)), getCellCenter1000(Number(tNum)))
    ).join("");

    return `<svg class="se-overlay-svg" viewBox="0 0 1000 1000" preserveAspectRatio="none">${laddersSvg}${snakesSvg}</svg>`;
  }

  function getPlayerColor(name) {
    const players = (roomData && roomData.players) || {};
    return (players[name] && players[name].color) || (name === ctx?.playerName ? ctx.playerColor : "white");
  }

  function syncDiceState() {
    if (!ctx || !state || !window.MesaDado) return;
    const order = state.turnOrder || [];
    const turnName = order[state.turnIndex % Math.max(order.length, 1)] || ctx.playerName;
    const activeRoll = state.liveRoll || null;

    if (isAnimating) return;

    if (activeRoll) {
      window.MesaDado.configurarTurno({
        activeTurn: false,
        color: "gray",
        label: `${activeRoll.roller} tirando...`,
        disabled: true
      });
      return;
    }

    const isMyTurn = turnName === ctx.playerName && !state.winner;
    window.MesaDado.configurarTurno({
      activeTurn: isMyTurn,
      color: getPlayerColor(turnName),
      label: isMyTurn ? "Tu turno · Toca el dado" : `Turno de ${turnName}`,
      disabled: !isMyTurn
    });
  }

  function syncMoverDom() {
    if (!ctx) return;
    const stage = ctx.container.querySelector(".se-board-stage");
    if (!stage) return;

    let el = stage.querySelector(".se-mover-pawn");
    if (!activeAnim) {
      if (el) el.remove();
      return;
    }

    if (!el) {
      el = document.createElement("div");
      el.className = "se-mover-pawn";
      const color = getPlayerColor(activeAnim.player);
      const bg = COLOR_HEX[color] || "#3b82f6";
      const textColor = (color === "white" || color === "yellow") ? "#0f172a" : "#ffffff";
      el.style.background = bg;
      el.style.color = textColor;
      el.textContent = activeAnim.player.slice(0, 2).toUpperCase();
      stage.appendChild(el);
    }

    el.style.left = `${activeAnim.left}%`;
    el.style.top = `${activeAnim.top}%`;
    el.style.transform = `translate(-50%, -50%) rotate(${activeAnim.rotate}deg) scale(${activeAnim.scale})`;
  }

  function animateSegment(player, fromCell, toCell, duration, mode, token) {
    return new Promise((resolve) => {
      const a = getCellPercent(fromCell);
      const b = getCellPercent(toCell);
      const dx = b.left - a.left;
      const dy = b.top - a.top;
      const ctrl = mode === "slide" ? getSnakeControlPoint(fromCell, toCell) : null;
      const start = performance.now();

      function frame(now) {
        if (token !== animToken || !ctx) {
          resolve();
          return;
        }
        const rawT = Math.min(1, (now - start) / duration);
        let left = a.left;
        let top = a.top;
        let scale = 1.18;
        let rotate = 0;

        if (mode === "hop") {
          const ease = 1 - Math.pow(1 - rawT, 2);
          left = a.left + dx * ease;
          top = a.top + dy * ease - Math.sin(rawT * Math.PI) * 2.4;
          scale = 1.15 + Math.sin(rawT * Math.PI) * 0.18;
        } else if (mode === "climb") {
          const rungs = 8;
          left = a.left + dx * rawT;
          top = a.top + dy * rawT - Math.max(0, Math.sin(rawT * Math.PI * rungs)) * 0.85;
          scale = 1.25 + Math.sin(rawT * Math.PI) * 0.12;
          rotate = Math.sin(rawT * Math.PI * rungs) * 6;
        } else if (mode === "slide") {
          const t = rawT * rawT;
          const inv = 1 - t;
          left = inv * inv * a.left + 2 * inv * t * ctrl.cx + t * t * b.left;
          top = inv * inv * a.top + 2 * inv * t * ctrl.cy + t * t * b.top;
          scale = 1.26 - t * 0.28;
          rotate = -22 * t + Math.sin(rawT * Math.PI * 4) * 14;
        }

        activeAnim = { player, left, top, scale, rotate };
        syncMoverDom();

        if (rawT < 1) {
          animRaf = requestAnimationFrame(frame);
        } else {
          animRaf = null;
          resolve();
        }
      }

      animRaf = requestAnimationFrame(frame);
    });
  }

  async function drainAnimQueue() {
    if (isAnimating || !ctx) return;
    const roll = animQueue.shift();
    if (!roll) return;

    const myToken = ++animToken;
    isAnimating = true;
    setStatus(`${roll.roller} está tirando el dado...`);

    const roller = roll.roller;
    const color = roll.color || getPlayerColor(roller);
    const steps = Array.isArray(roll.steps) ? roll.steps : [];
    const special = roll.special || null;

    // Mantener a todos los peones en su posición previa mientras gira el dado
    visualPositions = { ...(state?.positions || visualPositions || {}) };
    activeAnim = null;
    render();

    if (window.MesaDado) {
      await window.MesaDado.girar({
        value: roll.dice || 1,
        color,
        caption: `${roller} sacó`,
        duration: 1300,
        holdMs: 900
      });
    }
    if (myToken !== animToken || !ctx) return;

    // Ocultar el peón estático de quien se mueve y mostrar el peón animado
    let cursor = roll.startPos || 1;
    const startPct = getCellPercent(cursor);
    activeAnim = { player: roller, left: startPct.left, top: startPct.top, scale: 1.18, rotate: 0 };
    render();

    for (const cell of steps) {
      if (myToken !== animToken || !ctx) return;
      await animateSegment(roller, cursor, cell, STEP_MS, "hop", myToken);
      cursor = cell;
    }

    if (special && special.from && special.to && myToken === animToken && ctx) {
      const isLadder = special.type === "ladder";
      await animateSegment(
        roller,
        special.from,
        special.to,
        isLadder ? LADDER_MS : SNAKE_MS,
        isLadder ? "climb" : "slide",
        myToken
      );
    }

    if (myToken !== animToken || !ctx) return;

    activeAnim = null;
    visualPositions = { ...(visualPositions || {}), ...(roll.nextPositions || {}) };

    // Solo el jugador que tiró consolida el turno y limpia liveRoll en Firebase
    if (roller === ctx.playerName && state) {
      await ctx.roomRef.update({
        status: roll.winner ? "waiting" : "playing",
        serpientesState: {
          ...state,
          positions: roll.nextPositions,
          lastDice: roll.dice,
          lastRoller: roller,
          liveRoll: null,
          winner: roll.winner,
          turnIndex: roll.nextTurnIndex,
          lastMove: roll.note
        }
      });
    }

    isAnimating = false;

    if (pendingStateAfterAnim) {
      state = pendingStateAfterAnim;
      pendingStateAfterAnim = null;
      visualPositions = { ...(state.positions || {}) };
    }

    render();

    if (animQueue.length > 0) {
      drainAnimQueue();
    }
  }

  function enqueueRoll(roll) {
    if (!roll || !roll.seq || !roll.roller) return;
    const key = `${roll.roller}:${roll.seq}`;
    if (key === lastQueuedKey) return;
    lastQueuedKey = key;
    animQueue.push(roll);
    drainAnimQueue();
  }

  async function handleRollDice() {
    if (!ctx || !state || state.winner || state.liveRoll || isAnimating || animQueue.length > 0) return;
    const order = state.turnOrder || [];
    const currentTurnName = order[state.turnIndex % Math.max(order.length, 1)];
    if (currentTurnName !== ctx.playerName) {
      setStatus(`Turno de ${currentTurnName}.`);
      return;
    }

    const dice = Math.floor(Math.random() * 6) + 1;
    const seq = Date.now();
    const myColor = getPlayerColor(ctx.playerName);
    const positions = { ...(state.positions || {}) };
    const startPos = positions[ctx.playerName] || 1;
    let pos = startPos;
    let note = `${ctx.playerName} sacó ${dice}.`;
    const steps = [];
    let special = null;

    const candidate = startPos + dice;
    if (candidate === 100) {
      for (let c = startPos + 1; c <= 100; c++) steps.push(c);
      pos = 100;
    } else if (candidate > 100) {
      if (state.exactFinish) {
        note += ` Necesitaba llegar exacto a 100 y se queda en ${startPos}.`;
      } else {
        for (let c = startPos + 1; c <= 100; c++) steps.push(c);
        pos = 100;
        note += " Alcanzó la meta 100.";
      }
    } else {
      for (let c = startPos + 1; c <= candidate; c++) steps.push(c);
      pos = candidate;
      if (LADDERS[pos]) {
        const dest = LADDERS[pos];
        special = { type: "ladder", from: pos, to: dest };
        note += ` ¡Escalera de ${pos} a ${dest}!`;
        pos = dest;
      } else if (SNAKES[pos]) {
        const dest = SNAKES[pos];
        special = { type: "snake", from: pos, to: dest };
        note += ` ¡Serpiente de ${pos} a ${dest}!`;
        pos = dest;
      }
    }

    const nextPositions = { ...positions, [ctx.playerName]: pos };
    const winner = pos >= 100 ? ctx.playerName : null;
    const nextTurnIndex = winner ? state.turnIndex : (state.turnIndex + 1) % Math.max(order.length, 1);

    const liveRoll = {
      seq,
      roller: ctx.playerName,
      color: myColor,
      dice,
      startPos,
      steps,
      special,
      nextPositions,
      nextTurnIndex,
      winner,
      note: winner ? `¡${ctx.playerName} ganó llegando a 100!` : note
    };

    lastQueuedKey = `${ctx.playerName}:${seq}`;
    await ctx.roomRef.child("serpientesState/liveRoll").set(liveRoll);
    animQueue.push(liveRoll);
    drainAnimQueue();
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
    clearAnim();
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
    const positions = visualPositions || state.positions || {};
    const hiddenPawn = activeAnim ? activeAnim.player : null;

    let cellsHtml = "";
    for (let r = 0; r < 10; r++) {
      for (let c = 0; c < 10; c++) {
        const num = getCellNumber(r, c);
        const isSnake = Boolean(SNAKES[num]);
        const isLadder = Boolean(LADDERS[num]);

        const tokens = order
          .filter(name => name !== hiddenPawn && (positions[name] || 1) === num)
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

    const scoreboard = order.map(name => {
      const bg = COLOR_HEX[getPlayerColor(name)] || "#3b82f6";
      return `
        <span class="se-score ${name === turnName && !state.winner ? "is-active" : ""}">
          <i style="background:${bg};"></i>
          ${name}: <strong>${positions[name] || 1}</strong>
        </span>
      `;
    }).join("");

    let boardContainer = ctx.container.querySelector(".se-panel");
    if (!boardContainer) {
      ctx.container.innerHTML = `
        <div class="se-panel">
          <div class="se-header">
            <div>
              <strong>Serpientes y Escaleras</strong>
              <span class="se-muted"> · Último dado: <strong class="se-last-dice">${state.lastDice ?? "-"}</strong></span>
            </div>
            <div class="se-turn-label">Turno: <strong>${state.winner ? `Ganó ${state.winner}` : turnName}</strong></div>
          </div>
          <div class="se-scoreboard">${scoreboard}</div>
          <div class="se-layout">
            <div class="se-board-wrap">
              <div class="se-board-stage">
                <div class="se-board">${cellsHtml}</div>
                ${buildBoardOverlaySvg()}
              </div>
            </div>
            <div class="se-side">
              <div id="se-dado-slot"></div>
              ${ctx.isAdmin ? `
                <button id="btn-exacto" type="button" class="btn btn-secondary btn-sm">100 exacto: ${state.exactFinish ? "ON" : "OFF"}</button>
                <button id="btn-reiniciar-se" type="button" class="btn btn-secondary btn-sm">Reiniciar (Admin)</button>
              ` : ""}
            </div>
          </div>
        </div>
      `;

      const slot = ctx.container.querySelector("#se-dado-slot");
      if (window.MesaDado && slot) {
        window.MesaDado.montar(slot, { onRoll: handleRollDice });
      }
      ctx.container.querySelector("#btn-exacto")?.addEventListener("click", handleToggleExactFinish);
      ctx.container.querySelector("#btn-reiniciar-se")?.addEventListener("click", handleRestart);
      boardContainer = ctx.container.querySelector(".se-panel");
    } else {
      boardContainer.querySelector(".se-last-dice").textContent = state.lastDice ?? "-";
      boardContainer.querySelector(".se-turn-label").innerHTML = `Turno: <strong>${state.winner ? `Ganó ${state.winner}` : turnName}</strong>`;
      boardContainer.querySelector(".se-scoreboard").innerHTML = scoreboard;

      const stage = boardContainer.querySelector(".se-board-stage");
      if (stage) {
        let boardEl = stage.querySelector(".se-board");
        let svgEl = stage.querySelector(".se-overlay-svg");
        if (!boardEl || !svgEl) {
          stage.innerHTML = `<div class="se-board">${cellsHtml}</div>${buildBoardOverlaySvg()}`;
        } else {
          boardEl.innerHTML = cellsHtml;
        }
      }

      const exactBtn = boardContainer.querySelector("#btn-exacto");
      if (exactBtn) exactBtn.textContent = `100 exacto: ${state.exactFinish ? "ON" : "OFF"}`;
    }

    syncMoverDom();
    syncDiceState();
    setStatus(state.liveRoll ? `${state.liveRoll.roller} está tirando el dado...` : (state.lastMove || "Esperando jugada."));
  }

  function mount(context) {
    ctx = context;
    initInFlight = false;
    lastQueuedKey = null;
    visualPositions = {};
    clearAnim();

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

      const nextState = {
        ...raw,
        turnOrder: Array.isArray(raw.turnOrder) && raw.turnOrder.length ? raw.turnOrder : players,
        positions
      };

      const liveRoll = nextState.liveRoll;
      if (liveRoll && liveRoll.seq && liveRoll.roller) {
        enqueueRoll(liveRoll);
      }

      if (isAnimating) {
        pendingStateAfterAnim = nextState;
        return;
      }

      state = nextState;
      visualPositions = { ...positions };
      render();
    });
  }

  function destroy() {
    clearAnim();
    if (window.MesaDado && typeof window.MesaDado.desmontar === "function") {
      window.MesaDado.desmontar();
    }
    if (ctx && roomListener) ctx.roomRef.off("value", roomListener);
    roomListener = null;
    roomData = null;
    state = null;
    visualPositions = {};
    lastQueuedKey = null;
    initInFlight = false;
    ctx = null;
  }

  return { mount, destroy };
})();