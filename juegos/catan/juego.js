window.MesaGames = window.MesaGames || {};

window.MesaGames.catan = (() => {
  const COLOR_HEX = {
    white: "#f8fafc",
    black: "#475569",
    red: "#ef4444",
    blue: "#3b82f6",
    green: "#22c55e",
    yellow: "#eab308",
    purple: "#a855f7",
    orange: "#f97316"
  };

  const DICE_ROTATIONS = {
    1: "rotateX(0deg) rotateY(0deg)",
    2: "rotateY(-90deg)",
    3: "rotateX(90deg)",
    4: "rotateX(-90deg)",
    5: "rotateY(90deg)",
    6: "rotateY(180deg)"
  };

  const TERRAIN_META = {
    wood: { label: "Bosque", fill: "#2f9d41", stroke: "#247731", text: "#ffffff", count: 4 },
    wool: { label: "Lana", fill: "#57ff62", stroke: "#42c24a", text: "#0f172a", count: 4 },
    wheat: { label: "Paja", fill: "#fff700", stroke: "#c2bc00", text: "#0f172a", count: 4 },
    clay: { label: "Arcilla", fill: "#d68905", stroke: "#a36804", text: "#ffffff", count: 3 },
    ore: { label: "Piedra", fill: "#adadad", stroke: "#838383", text: "#0f172a", count: 3 },
    desert: { label: "Desierto", fill: "#000000", stroke: "#000000", text: "#f8fafc", count: 1 }
  };

  const HEX_SLOTS = [
    { id: 0, cx: -83.1, cy: 0.0, beginner: "wool" },
    { id: 1, cx: -62.4, cy: 36.0, beginner: "wood" },
    { id: 2, cx: -41.6, cy: 72.0, beginner: "wheat" },
    { id: 3, cx: -62.4, cy: -36.0, beginner: "clay" },
    { id: 4, cx: -41.6, cy: 0.0, beginner: "clay" },
    { id: 5, cx: -20.8, cy: 36.0, beginner: "ore" },
    { id: 6, cx: 0.0, cy: 72.0, beginner: "wheat" },
    { id: 7, cx: -41.6, cy: -72.0, beginner: "wheat" },
    { id: 8, cx: -20.8, cy: -36.0, beginner: "wood" },
    { id: 9, cx: 0.0, cy: 0.0, beginner: "desert" },
    { id: 10, cx: 20.8, cy: 36.0, beginner: "clay" },
    { id: 11, cx: 41.6, cy: 72.0, beginner: "ore" },
    { id: 12, cx: 0.0, cy: -72.0, beginner: "wood" },
    { id: 13, cx: 20.8, cy: -36.0, beginner: "wool" },
    { id: 14, cx: 41.6, cy: 0.0, beginner: "ore" },
    { id: 15, cx: 62.4, cy: 36.0, beginner: "wood" },
    { id: 16, cx: 41.6, cy: -72.0, beginner: "wheat" },
    { id: 17, cx: 62.4, cy: -36.0, beginner: "wool" },
    { id: 18, cx: 83.1, cy: 0.0, beginner: "wool" }
  ];

  const PIECE_FILES = {
    houses: [
      "juegos/catan/piezas/casas/0_clasica.js",
      "juegos/catan/piezas/casas/1_torre.js",
      "juegos/catan/piezas/casas/2_cabana.js",
      "juegos/catan/piezas/casas/3_pilar.js",
      "juegos/catan/piezas/casas/4_capilla.js",
      "juegos/catan/piezas/casas/5_bunker.js",
      "juegos/catan/piezas/casas/6_pagoda.js",
      "juegos/catan/piezas/casas/7_cristal.js"
    ],
    cities: [
      "juegos/catan/piezas/ciudades/0_clasica.js",
      "juegos/catan/piezas/ciudades/1_ciudadela.js",
      "juegos/catan/piezas/ciudades/2_doble_torre.js",
      "juegos/catan/piezas/ciudades/3_cupula.js",
      "juegos/catan/piezas/ciudades/4_bastion.js",
      "juegos/catan/piezas/ciudades/5_escalonada.js",
      "juegos/catan/piezas/ciudades/6_aguja.js",
      "juegos/catan/piezas/ciudades/7_corona.js"
    ]
  };

  const FALLBACK_HOUSE = {
    id: 0,
    name: "Clásica",
    render: (fill, stroke = "#0f172a") =>
      `<svg viewBox="0 0 48 48" width="40" height="40" fill="${fill}" stroke="${stroke}" stroke-width="1.5"><polygon points="24,8 40,22 36,22 36,40 12,40 12,22 8,22"/></svg>`
  };

  const FALLBACK_CITY = {
    id: 0,
    name: "Clásica",
    render: (fill, stroke = "#0f172a") =>
      `<svg viewBox="0 0 48 48" width="40" height="40" fill="${fill}" stroke="${stroke}" stroke-width="1.5"><path d="M6 40V22l12-10 10 8v20H6zm24 0V14l6-6 6 6v26H30z"/></svg>`
  };

  let ctx = null;
  let roomListener = null;
  let roomData = null;
  let state = null;
  let initInFlight = false;
  let piecesReady = false;
  let openPicker = null;
  let selectedBrush = "wood";
  let rollingLocal = false;
  let localDiceValue = 1;
  let listenersBound = false;
  let placingSlot = false;

  function setStatus(msg) {
    if (ctx && ctx.statusEl) ctx.statusEl.textContent = msg;
  }

  function normalizeTiles(raw) {
    const out = Array(19).fill(null);
    if (!raw) return out;
    if (Array.isArray(raw)) {
      for (let i = 0; i < 19; i++) out[i] = raw[i] || null;
      return out;
    }
    if (typeof raw === "object") {
      Object.entries(raw).forEach(([k, v]) => {
        const idx = Number(k);
        if (idx >= 0 && idx < 19) out[idx] = v || null;
      });
    }
    return out;
  }

  function hexPoints(cx, cy, r = 22.9) {
    const pts = [];
    for (let i = 0; i < 6; i++) {
      const ang = (Math.PI / 180) * (60 * i - 90);
      pts.push(`${(cx + r * Math.cos(ang)).toFixed(1)},${(cy + r * Math.sin(ang)).toFixed(1)}`);
    }
    return pts.join(" ");
  }

  function buildBeginnersTiles() {
    return HEX_SLOTS.map((s) => s.beginner);
  }

  function buildRandomTiles() {
    const pool = [];
    Object.entries(TERRAIN_META).forEach(([key, meta]) => {
      for (let i = 0; i < meta.count; i++) pool.push(key);
    });
    for (let i = pool.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [pool[i], pool[j]] = [pool[j], pool[i]];
    }
    return pool;
  }

  function loadScriptOnce(src) {
    return new Promise((resolve, reject) => {
      const existing = document.querySelector(`script[data-catan-piece="${src}"]`);
      if (existing) {
        if (existing.dataset.loaded === "1") return resolve();
        existing.addEventListener("load", () => resolve(), { once: true });
        existing.addEventListener("error", () => reject(new Error(`No se pudo cargar ${src}`)), { once: true });
        return;
      }
      const script = document.createElement("script");
      script.src = src;
      script.dataset.catanPiece = src;
      script.onload = () => {
        script.dataset.loaded = "1";
        resolve();
      };
      script.onerror = () => reject(new Error(`No se pudo cargar ${src}`));
      document.body.appendChild(script);
    });
  }

  async function ensurePiecesLoaded() {
    if (piecesReady) return;
    window.MesaCatanPieces = window.MesaCatanPieces || { houses: [], cities: [] };
    await Promise.all([
      ...PIECE_FILES.houses.map(loadScriptOnce),
      ...PIECE_FILES.cities.map(loadScriptOnce)
    ]);
    piecesReady = true;
  }

  function getVariants(kind) {
    const store = window.MesaCatanPieces || { houses: [], cities: [] };
    const isCity = kind === "city";
    const fallback = isCity ? FALLBACK_CITY : FALLBACK_HOUSE;
    const rawList = isCity ? store.cities : store.houses;
    return Array.from({ length: 8 }, (_, idx) => (rawList && rawList[idx]) || { ...fallback, id: idx });
  }

  function getPieceVariant(kind, variantId) {
    const list = getVariants(kind);
    return list[Number(variantId)] || list[0];
  }

  function renderPieceSvg(kind, variantId, colorHex) {
    const item = getPieceVariant(kind, variantId);
    return typeof item.render === "function" ? item.render(colorHex, "#0f172a") : FALLBACK_HOUSE.render(colorHex, "#0f172a");
  }

  function getPlayerColor(name) {
    const p = roomData && roomData.players ? roomData.players[name] : null;
    return (p && COLOR_HEX[p.color]) || "#38bdf8";
  }

  function allPlayersReady(players, customizations) {
    if (!players.length) return false;
    return players.every((name) => Boolean(customizations && customizations[name] && customizations[name].ready));
  }

  function defaultSetupState(playersObj) {
    const names = Object.keys(playersObj || {});
    const customizations = {};
    names.forEach((name) => {
      customizations[name] = { house: 0, city: 0, ready: false };
    });
    return {
      phase: "mode",
      mode: "normal",
      boardType: "beginners",
      createMode: "solo_admin",
      customizations,
      board: {
        tiles: Array(19).fill(null),
        completed: false,
        turnDraft: {
          status: "rolls",
          rolls: {},
          contenders: names,
          turnOrder: [],
          turnIndex: 0,
          selectedTile: "wood",
          remaining: { wood: 4, wool: 4, wheat: 4, clay: 3, ore: 3, desert: 1 }
        }
      }
    };
  }

  async function ensureState(data) {
    if (initInFlight || data.catanState) return;
    initInFlight = true;
    try {
      const snap = await ctx.roomRef.child("catanState").once("value");
      if (snap.exists()) return;
      await ctx.roomRef.update({ catanState: defaultSetupState(data.players || {}) });
    } catch (err) {
      console.error(err);
      setStatus("Error inicializando el estado de Catán.");
    } finally {
      initInFlight = false;
    }
  }

  async function patchState(partial) {
    if (!ctx || !ctx.isAdmin) return;
    try {
      await ctx.roomRef.child("catanState").update(partial);
    } catch (err) {
      console.error(err);
      setStatus("Error guardando cambios.");
    }
  }

  async function enterBoardPhase() {
    if (!ctx || !ctx.isAdmin || !state) return;
    const players = Object.keys((roomData && roomData.players) || {});
    const boardType = state.boardType || "beginners";
    const createMode = state.createMode || "solo_admin";

    if (boardType === "beginners") {
      await patchState({
        phase: "board_build",
        board: { tiles: buildBeginnersTiles(), completed: true, turnDraft: null }
      });
      return;
    }

    if (boardType === "random") {
      await patchState({
        phase: "board_build",
        board: { tiles: buildRandomTiles(), completed: true, turnDraft: null }
      });
      return;
    }

    if (createMode === "turns") {
      await patchState({
        phase: "board_build",
        board: {
          tiles: Array(19).fill(null),
          completed: false,
          turnDraft: {
            status: "rolls",
            rolls: {},
            contenders: players,
            turnOrder: [],
            turnIndex: 0,
            selectedTile: "wood",
            remaining: { wood: 4, wool: 4, wheat: 4, clay: 3, ore: 3, desert: 1 }
          }
        }
      });
      return;
    }

    await patchState({
      phase: "board_build",
      board: { tiles: Array(19).fill(null), completed: false, turnDraft: null }
    });
  }

  async function handleRollIndependentDice() {
    if (!ctx || !state || !state.board || !state.board.turnDraft || rollingLocal) return;
    const draft = state.board.turnDraft;
    if (draft.status !== "rolls") return;

    const players = Object.keys((roomData && roomData.players) || {});
    const contenders = Array.isArray(draft.contenders) && draft.contenders.length ? draft.contenders : players;
    const rolls = draft.rolls || {};
    if (!contenders.includes(ctx.playerName) || typeof rolls[ctx.playerName] === "number") return;

    rollingLocal = true;
    const finalValue = Math.floor(Math.random() * 6) + 1;
    localDiceValue = finalValue;
    render();

    await new Promise((r) => setTimeout(r, 900));

    try {
      const draftRef = ctx.roomRef.child("catanState/board/turnDraft");
      await draftRef.transaction((curr) => {
        if (!curr || curr.status !== "rolls") return curr;
        const activeContenders = Array.isArray(curr.contenders) && curr.contenders.length ? curr.contenders : players;
        const nextRolls = Object.assign({}, curr.rolls || {});
        if (typeof nextRolls[ctx.playerName] !== "number") {
          nextRolls[ctx.playerName] = finalValue;
        }

        const allRolled = activeContenders.every((name) => typeof nextRolls[name] === "number");
        if (!allRolled) {
          return Object.assign({}, curr, { rolls: nextRolls });
        }

        const entries = activeContenders.map((name) => ({ name, roll: nextRolls[name] }));
        const maxRoll = Math.max.apply(null, entries.map((e) => e.roll));
        const topPlayers = entries.filter((e) => e.roll === maxRoll).map((e) => e.name);

        if (topPlayers.length > 1) {
          const resetRolls = {};
          players.forEach((name) => {
            if (!topPlayers.includes(name) && typeof nextRolls[name] === "number") {
              resetRolls[name] = nextRolls[name];
            }
          });
          return Object.assign({}, curr, {
            rolls: resetRolls,
            contenders: topPlayers,
            tieNotice: `Empate en ${maxRoll}. Desempatan: ${topPlayers.join(", ")}.`
          });
        }

        const sortedOrder = players
          .slice()
          .sort((a, b) => (nextRolls[b] || 0) - (nextRolls[a] || 0));

        return Object.assign({}, curr, {
          rolls: nextRolls,
          contenders: players,
          turnOrder: sortedOrder,
          turnIndex: 0,
          status: "drafting",
          tieNotice: null
        });
      });
    } catch (err) {
      console.error(err);
      setStatus("Error registrando tu tirada.");
    } finally {
      rollingLocal = false;
      render();
    }
  }

  async function placeTileAtSlot(slotIdx) {
    if (!ctx || !state || !state.board || placingSlot) return;
    if (slotIdx < 0 || slotIdx >= 19) return;
    const boardType = state.boardType;
    const createMode = state.createMode;
    if (boardType !== "custom") return;
    if (createMode === "solo_admin" && !ctx.isAdmin) return;

    placingSlot = true;
    try {
      const boardRef = ctx.roomRef.child("catanState/board");
      const snap = await boardRef.once("value");
      const curr = snap.val() || state.board;
      const tiles = normalizeTiles(curr.tiles);

      if (createMode === "turns") {
        const draft = curr.turnDraft;
        if (!draft || draft.status !== "drafting") return;
        const order = Array.isArray(draft.turnOrder) ? draft.turnOrder : [];
        const currentTurnName = order[draft.turnIndex % Math.max(order.length, 1)];
        if (currentTurnName !== ctx.playerName) return;
        if (tiles[slotIdx]) return;

        const tileKey = draft.selectedTile || "wood";
        const remaining = Object.assign({}, draft.remaining || {});
        if ((remaining[tileKey] || 0) <= 0) return;

        tiles[slotIdx] = tileKey;
        remaining[tileKey] -= 1;
        const completed = tiles.every(Boolean);
        const nextIndex = (draft.turnIndex + 1) % Math.max(order.length, 1);

        await boardRef.update({
          tiles,
          completed,
          turnDraft: Object.assign({}, draft, {
            remaining,
            turnIndex: nextIndex,
            status: completed ? "done" : "drafting"
          })
        });
        return;
      }

      tiles[slotIdx] = tiles[slotIdx] === selectedBrush ? null : selectedBrush;
      await boardRef.update({
        tiles,
        completed: tiles.every(Boolean)
      });
    } catch (err) {
      console.error(err);
      setStatus("Error colocando la loseta.");
    } finally {
      placingSlot = false;
    }
  }

  function renderBoardSvg(tiles, canClickSlot) {
    const polys = HEX_SLOTS.map((slot) => {
      const terrain = tiles[slot.id];
      const meta = terrain ? TERRAIN_META[terrain] : null;
      const fill = meta ? meta.fill : "#1e293b";
      const stroke = meta ? meta.stroke : "#475569";
      const label = meta ? meta.label.slice(0, 3).toUpperCase() : "+";
      const textColor = meta ? meta.text : "#94a3b8";

      return `
        <g>
          <polygon
            class="ct-hex-poly ${canClickSlot ? "" : "is-locked"}"
            data-slot="${slot.id}"
            points="${hexPoints(slot.cx, slot.cy)}"
            fill="${fill}"
            stroke="${stroke}"
            stroke-width="1.5"
            stroke-linejoin="round"
          />
          <text
            x="${slot.cx}"
            y="${slot.cy + 2.5}"
            text-anchor="middle"
            font-size="6.8"
            font-weight="700"
            fill="${textColor}"
            pointer-events="none"
          >${label}</text>
        </g>
      `;
    }).join("");

    return `
      <svg class="ct-hex-svg" viewBox="-115.1 -104.0 230.3 208.0" xmlns="http://www.w3.org/2000/svg">
        ${polys}
      </svg>
    `;
  }

  function renderPieceModal(customizations) {
    if (!openPicker || openPicker.playerName !== ctx.playerName) return "";
    const myCfg = customizations[ctx.playerName] || { house: 0, city: 0, ready: false };
    if (myCfg.ready) return "";

    const isCity = openPicker.kind === "city";
    const variants = getVariants(openPicker.kind);
    const currentVal = isCity ? (myCfg.city || 0) : (myCfg.house || 0);
    const hex = getPlayerColor(ctx.playerName);

    return `
      <div class="ct-modal-backdrop" data-modal-backdrop="1" role="dialog" aria-modal="true">
        <div class="ct-modal-card">
          <div class="ct-modal-head">
            <strong>Elige tu ${isCity ? "ciudad" : "casa"} (8 opciones)</strong>
            <button type="button" class="btn btn-secondary btn-sm" data-modal-close="1">✕</button>
          </div>
          <div class="ct-variants-grid">
            ${variants.map((v, idx) => `
              <button type="button" class="ct-variant-btn ${idx === currentVal ? "is-active" : ""}" data-action="pick-variant" data-kind="${openPicker.kind}" data-variant="${idx}">
                ${renderPieceSvg(openPicker.kind, idx, hex)}
                <span>${v.name}</span>
              </button>
            `).join("")}
          </div>
        </div>
      </div>
    `;
  }

  function render() {
    if (!ctx || !state || !roomData) return;
    const isAdmin = Boolean(ctx.isAdmin);
    const players = Object.keys(roomData.players || {});
    const customizations = state.customizations || {};
    const phase = state.phase || "mode";

    const steps = [
      { id: "mode", label: "1. Modo" },
      { id: "board", label: "2. Tablero" },
      { id: "pieces", label: "3. Casas y Ciudades" },
      { id: "ready", label: "4. Resumen" },
      { id: "board_build", label: "5. Mapa" }
    ];

    const activeIdx = Math.max(0, steps.findIndex((s) => s.id === phase));
    const stepperHtml = steps.map((s, idx) => {
      const cls = idx === activeIdx ? "is-active" : idx < activeIdx ? "is-done" : "";
      return `<span class="ct-step ${cls}">${s.label}</span>`;
    }).join("");

    let bodyHtml = "";

    if (phase === "mode") {
      bodyHtml = `
        <h3>Paso 1: Modo de juego</h3>
        <p class="ct-muted">${isAdmin ? "Elige cómo preparar la partida." : "Solo el administrador puede cambiar el modo."}</p>
        <div class="ct-card-grid">
          <button type="button" class="ct-option ${state.mode === "normal" ? "is-selected" : ""}" data-action="set-mode" data-mode="normal" ${!isAdmin ? "disabled" : ""}>
            <strong>Modo Normal</strong>
            <div class="ct-muted">Configuración estándar, tablero y personalización de piezas.</div>
          </button>
          <button type="button" class="ct-option" disabled title="Disponible en la siguiente etapa">
            <strong>Modo Personalizado</strong>
            <div class="ct-muted">Próximamente (se verá después).</div>
          </button>
        </div>
        <div class="ct-actions">
          <span></span>
          ${isAdmin
            ? `<button type="button" class="btn btn-primary btn-sm" data-action="go-phase" data-phase="board">Siguiente: Tablero</button>`
            : `<span class="ct-muted">Esperando al administrador...</span>`}
        </div>
      `;
    } else if (phase === "board") {
      const showCreateOptions = state.boardType === "custom";
      bodyHtml = `
        <h3>Paso 2: Selección de tablero (Modo Normal)</h3>
        <div class="ct-card-grid">
          <button type="button" class="ct-option ${state.boardType === "beginners" ? "is-selected" : ""}" data-action="set-board" data-board="beginners" ${!isAdmin ? "disabled" : ""}><strong>Tablero de principiantes</strong></button>
          <button type="button" class="ct-option ${state.boardType === "random" ? "is-selected" : ""}" data-action="set-board" data-board="random" ${!isAdmin ? "disabled" : ""}><strong>Tablero al azar</strong></button>
          <button type="button" class="ct-option ${state.boardType === "custom" ? "is-selected" : ""}" data-action="set-board" data-board="custom" ${!isAdmin ? "disabled" : ""}><strong>Crear tablero</strong></button>
        </div>
        ${showCreateOptions ? `
          <div class="ct-subbox">
            <strong>Modo de creación de tablero</strong>
            <div class="ct-card-grid">
              <button type="button" class="ct-option ${state.createMode === "solo_admin" ? "is-selected" : ""}" data-action="set-create-mode" data-create="solo_admin" ${!isAdmin ? "disabled" : ""}><strong>El admin lo crea solo</strong></button>
              <button type="button" class="ct-option ${state.createMode === "together" ? "is-selected" : ""}" data-action="set-create-mode" data-create="together" ${!isAdmin ? "disabled" : ""}><strong>Todos juntos</strong></button>
              <button type="button" class="ct-option ${state.createMode === "turns" ? "is-selected" : ""}" data-action="set-create-mode" data-create="turns" ${!isAdmin ? "disabled" : ""}><strong>Por turnos</strong></button>
            </div>
          </div>
        ` : ""}
        <div class="ct-actions">
          ${isAdmin
            ? `<button type="button" class="btn btn-secondary btn-sm" data-action="go-phase" data-phase="mode">Atrás</button>
               <button type="button" class="btn btn-primary btn-sm" data-action="go-phase" data-phase="pieces">Siguiente: Casas y ciudades</button>`
            : `<span class="ct-muted">Esperando al administrador...</span>`}
        </div>
      `;
    } else if (phase === "pieces") {
      const readyCount = players.filter((n) => customizations[n] && customizations[n].ready).length;
      const everyoneReady = allPlayersReady(players, customizations);

      const cardsHtml = players.map((name) => {
        const hex = getPlayerColor(name);
        const cfg = customizations[name] || { house: 0, city: 0, ready: false };
        const canEdit = name === ctx.playerName && !cfg.ready;
        const houseVariant = getPieceVariant("house", cfg.house || 0);
        const cityVariant = getPieceVariant("city", cfg.city || 0);

        return `
          <div class="ct-player-card" style="--p-color:${hex};">
            <div class="ct-player-head">
              <strong>${name}${name === roomData.admin ? " (Admin)" : ""}</strong>
              <span class="${cfg.ready ? "ct-badge-ready" : "ct-badge-wait"}">${cfg.ready ? "Listo" : "Eligiendo"}</span>
            </div>
            <div class="ct-piece-pair">
              <button type="button" class="ct-piece-box" data-action="open-picker" data-player="${name}" data-kind="house" ${!canEdit ? "disabled" : ""}>
                <span class="ct-muted">Casa</span>
                ${renderPieceSvg("house", cfg.house || 0, hex)}
                <small>${houseVariant.name}</small>
              </button>
              <button type="button" class="ct-piece-box" data-action="open-picker" data-player="${name}" data-kind="city" ${!canEdit ? "disabled" : ""}>
                <span class="ct-muted">Ciudad</span>
                ${renderPieceSvg("city", cfg.city || 0, hex)}
                <small>${cityVariant.name}</small>
              </button>
            </div>
            ${name === ctx.playerName ? `
              <button type="button" class="btn ${cfg.ready ? "btn-secondary" : "btn-primary"} btn-sm" data-action="toggle-ready" data-player="${name}">
                ${cfg.ready ? "Cambiar selección" : "Confirmar casa y ciudad"}
              </button>
            ` : ""}
          </div>
        `;
      }).join("");

      bodyHtml = `
        <h3>Paso 3: Personalización de casas y ciudades</h3>
        <p class="ct-muted">Confirmados: <strong>${readyCount} / ${players.length}</strong>.</p>
        <div class="ct-players-grid">${cardsHtml}</div>
        <div class="ct-actions">
          ${isAdmin
            ? `<button type="button" class="btn btn-secondary btn-sm" data-action="go-phase" data-phase="board">Atrás</button>
               <button type="button" class="btn btn-primary btn-sm" data-action="go-phase" data-phase="ready" ${!everyoneReady ? "disabled" : ""}>
                 ${everyoneReady ? "Continuar" : `Esperando (${readyCount}/${players.length})`}
               </button>`
            : `<span class="ct-muted">Confirma tu casa y ciudad para continuar.</span>`}
        </div>
      `;
    } else if (phase === "ready") {
      const boardLabel =
        state.boardType === "beginners" ? "Principiantes" : state.boardType === "random" ? "Al azar" : `Crear tablero (${state.createMode})`;

      bodyHtml = `
        <h3>Preparación completada</h3>
        <p class="ct-muted">Modo: <strong>Normal</strong> · Tablero: <strong>${boardLabel}</strong>.</p>
        <div class="ct-actions">
          ${isAdmin
            ? `<button type="button" class="btn btn-secondary btn-sm" data-action="go-phase" data-phase="pieces">Volver a piezas</button>
               <button type="button" class="btn btn-primary btn-sm" data-action="enter-board">Ir al tablero</button>`
            : `<span class="ct-muted">Esperando a que el admin abra el tablero...</span>`}
        </div>
      `;
    } else {
      const board = state.board || { tiles: Array(19).fill(null), completed: false, turnDraft: null };
      const tiles = normalizeTiles(board.tiles);
      const draft = board.turnDraft;
      const isTurnDraft = state.boardType === "custom" && state.createMode === "turns" && draft;

      let canClickSlot = false;
      let sideHtml = "";

      if (state.boardType === "custom" && state.createMode === "solo_admin") {
        canClickSlot = isAdmin;
        sideHtml = `
          <strong>Losetas (Solo Admin)</strong>
          <div class="ct-palette-grid">
            ${Object.entries(TERRAIN_META).map(([k, m]) => `
              <button type="button" class="ct-palette-btn ${selectedBrush === k ? "is-active" : ""}" data-action="select-brush" data-tile="${k}" ${!isAdmin ? "disabled" : ""}>
                <span class="ct-swatch" style="background:${m.fill};"></span>${m.label}
              </button>
            `).join("")}
          </div>
        `;
      } else if (state.boardType === "custom" && state.createMode === "together") {
        canClickSlot = true;
        sideHtml = `
          <strong>Losetas (Todos juntos)</strong>
          <div class="ct-palette-grid">
            ${Object.entries(TERRAIN_META).map(([k, m]) => `
              <button type="button" class="ct-palette-btn ${selectedBrush === k ? "is-active" : ""}" data-action="select-brush" data-tile="${k}">
                <span class="ct-swatch" style="background:${m.fill};"></span>${m.label}
              </button>
            `).join("")}
          </div>
        `;
      } else if (isTurnDraft) {
        const rolls = draft.rolls || {};
        const contenders = Array.isArray(draft.contenders) && draft.contenders.length ? draft.contenders : players;
        const activeTile = draft.selectedTile || "wood";
        const remaining = draft.remaining || {};
        const order = Array.isArray(draft.turnOrder) ? draft.turnOrder : [];
        const currentTurnName = order[draft.turnIndex % Math.max(order.length, 1)];
        const myRoll = rolls[ctx.playerName];
        const canRoll = draft.status === "rolls" && contenders.includes(ctx.playerName) && typeof myRoll !== "number" && !rollingLocal;
        canClickSlot = draft.status === "drafting" && currentTurnName === ctx.playerName;
        const diceFace = typeof myRoll === "number" ? myRoll : localDiceValue;
        const diceColor = getPlayerColor(ctx.playerName);

        const rollsRows = players.map((name) => {
          const rVal = rolls[name];
          const isTurn = draft.status === "drafting" && name === currentTurnName;
          const isContender = draft.status === "rolls" && contenders.includes(name);
          return `
            <div class="ct-roll-row ${isTurn ? "is-winner" : ""}">
              <span>${name}${isContender ? " (pendiente)" : isTurn ? " (turno)" : ""}</span>
              <strong>${typeof rVal === "number" ? rVal : "-"}</strong>
            </div>
          `;
        }).join("");

        sideHtml = `
          <strong>Dados y orden (independiente)</strong>
          ${draft.tieNotice ? `<div class="ct-muted">${draft.tieNotice}</div>` : ""}
          <div class="ct-roll-list">${rollsRows}</div>
          ${draft.status === "rolls" ? `
            <div class="ct-my-dice-box">
              <div class="ct-dice-scene" aria-hidden="true">
                <div class="ct-dice-cube ${rollingLocal ? "is-rolling" : ""}" style="transform:${DICE_ROTATIONS[diceFace] || DICE_ROTATIONS[1]};--dice-bg:${diceColor};">
                  <div class="ct-dice-face ct-face-1">1</div>
                  <div class="ct-dice-face ct-face-2">2</div>
                  <div class="ct-dice-face ct-face-3">3</div>
                  <div class="ct-dice-face ct-face-4">4</div>
                  <div class="ct-dice-face ct-face-5">5</div>
                  <div class="ct-dice-face ct-face-6">6</div>
                </div>
              </div>
              <button type="button" class="btn btn-primary btn-sm" data-action="roll-order-dice" ${!canRoll ? "disabled" : ""}>
                ${typeof myRoll === "number" ? `Ya tiraste (${myRoll})` : (rollingLocal ? "Lanzando..." : "Lanzar mi dado")}
              </button>
            </div>
          ` : `
            <div class="ct-muted">Orden: <strong>${order.join(" → ")}</strong></div>
            <div class="ct-muted">Turno de: <strong>${currentTurnName}</strong></div>
            <div class="ct-palette-grid">
              ${Object.entries(TERRAIN_META).map(([k, m]) => {
                const rem = remaining[k] != null ? remaining[k] : 0;
                return `
                  <button type="button" class="ct-palette-btn ${activeTile === k ? "is-active" : ""}" data-action="draft-tile" data-tile="${k}" ${currentTurnName !== ctx.playerName || rem <= 0 ? "disabled" : ""}>
                    <span class="ct-swatch" style="background:${m.fill};"></span>${m.label} (${rem})
                  </button>
                `;
              }).join("")}
            </div>
          `}
        `;
      } else {
        sideHtml = `
          <strong>Tablero listo</strong>
          <p class="ct-muted">Modo: ${state.boardType === "beginners" ? "Principiantes" : "Al azar"}.</p>
        `;
      }

      bodyHtml = `
        <h3>Tablero (${tiles.filter(Boolean).length} / 19 losetas)</h3>
        <div class="ct-board-layout">
          <div class="ct-hex-stage">${renderBoardSvg(tiles, canClickSlot)}</div>
          <div class="ct-side-panel">
            ${sideHtml}
            ${isAdmin ? `<button type="button" class="btn btn-secondary btn-sm" data-action="go-phase" data-phase="board">Cambiar opción de tablero</button>` : ""}
          </div>
        </div>
      `;
    }

    const modalHtml = renderPieceModal(customizations);
    document.body.style.overflow = modalHtml ? "hidden" : "";

    ctx.container.innerHTML = `
      <div class="ct-panel">
        <div class="ct-top">
          <div>
            <strong>Catán</strong>
            <div class="ct-muted">Admin: <strong>${roomData.admin}</strong></div>
          </div>
          <span class="ct-badge-ready">${isAdmin ? "Control de admin" : "Vista de jugador"}</span>
        </div>
        <div class="ct-stepper">${stepperHtml}</div>
        ${bodyHtml}
      </div>
      ${modalHtml}
    `;

    bindDelegatedEvents();
    setStatus(`Catán · ${steps[activeIdx] ? steps[activeIdx].label : phase}`);
  }

  function bindDelegatedEvents() {
    if (!ctx || !ctx.container || listenersBound) return;
    listenersBound = true;

    ctx.container.addEventListener("click", async (e) => {
      if (e.target.closest("[data-modal-close]")) {
        openPicker = null;
        render();
        return;
      }

      const backdrop = e.target.closest("[data-modal-backdrop]");
      if (backdrop && e.target === backdrop) {
        openPicker = null;
        render();
        return;
      }

      const actionEl = e.target.closest("[data-action]");
      if (actionEl) {
        const action = actionEl.dataset.action;

        if (action === "set-mode" && ctx.isAdmin) {
          await patchState({ mode: actionEl.dataset.mode });
        } else if (action === "set-board" && ctx.isAdmin) {
          await patchState({ boardType: actionEl.dataset.board });
        } else if (action === "set-create-mode" && ctx.isAdmin) {
          await patchState({ createMode: actionEl.dataset.create });
        } else if (action === "go-phase" && ctx.isAdmin) {
          const nextPhase = actionEl.dataset.phase;
          if (nextPhase === "ready") {
            const players = Object.keys((roomData && roomData.players) || {});
            if (!allPlayersReady(players, state && state.customizations)) return;
          }
          await patchState({ phase: nextPhase });
        } else if (action === "enter-board" && ctx.isAdmin) {
          await enterBoardPhase();
        } else if (action === "open-picker") {
          if (actionEl.dataset.player !== ctx.playerName) return;
          openPicker = { playerName: ctx.playerName, kind: actionEl.dataset.kind };
          render();
        } else if (action === "pick-variant") {
          const kind = actionEl.dataset.kind;
          const variant = Number(actionEl.dataset.variant) || 0;
          if (state && state.customizations && state.customizations[ctx.playerName]) {
            state.customizations[ctx.playerName][kind] = variant;
            state.customizations[ctx.playerName].ready = false;
          }
          render();
          try {
            await ctx.roomRef.child(`catanState/customizations/${ctx.playerName}`).update({
              [kind]: variant,
              ready: false
            });
          } catch (err) {
            console.error(err);
            setStatus("Error guardando pieza.");
          }
        } else if (action === "toggle-ready") {
          const pName = actionEl.dataset.player;
          if (pName !== ctx.playerName) return;
          const current = Boolean(state && state.customizations && state.customizations[pName] && state.customizations[pName].ready);
          if (!current) openPicker = null;
          try {
            await ctx.roomRef.child(`catanState/customizations/${pName}/ready`).set(!current);
          } catch (err) {
            console.error(err);
            setStatus("Error confirmando piezas.");
          }
        } else if (action === "select-brush") {
          selectedBrush = actionEl.dataset.tile;
          render();
        } else if (action === "draft-tile") {
          try {
            await ctx.roomRef.child("catanState/board/turnDraft/selectedTile").set(actionEl.dataset.tile);
          } catch (err) {
            console.error(err);
            setStatus("Error seleccionando loseta.");
          }
        } else if (action === "roll-order-dice") {
          await handleRollIndependentDice();
        }
        return;
      }

      const poly = e.target.closest(".ct-hex-poly[data-slot]");
      if (poly) {
        await placeTileAtSlot(Number(poly.dataset.slot));
      }
    });
  }

  function mount(context) {
    ctx = context;
    initInFlight = false;
    openPicker = null;
    rollingLocal = false;
    localDiceValue = 1;
    listenersBound = false;
    placingSlot = false;

    ensurePiecesLoaded().catch((err) => {
      console.error(err);
      setStatus("Aviso: usando piezas de respaldo.");
    });

    roomListener = ctx.roomRef.on("value", async (snap) => {
      const data = snap.val();
      if (!data) return;
      roomData = data;

      if (!data.catanState) {
        await ensureState(data);
        return;
      }

      const players = Object.keys(data.players || {});
      const customizations = Object.assign({}, data.catanState.customizations || {});
      players.forEach((name) => {
        if (!customizations[name]) customizations[name] = { house: 0, city: 0, ready: false };
      });

      state = Object.assign({}, data.catanState, { customizations });
      render();
    });
  }

  function destroy() {
    document.body.style.overflow = "";
    if (ctx && roomListener) ctx.roomRef.off("value", roomListener);
    roomListener = null;
    roomData = null;
    state = null;
    openPicker = null;
    rollingLocal = false;
    localDiceValue = 1;
    listenersBound = false;
    placingSlot = false;
    initInFlight = false;
    ctx = null;
  }

  return { mount, destroy };
})();