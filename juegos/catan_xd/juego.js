window.MesaGames = window.MesaGames || {};

window.MesaGames.catan_xd = (() => {
  const HEX_SIZE = 54;
  const SQRT3 = Math.sqrt(3);
  const MAX_SHAPE_VARIANTS = 8;
  const EXPLORER_FULL_RADIUS = 35;
  const SVG_NS = "http://www.w3.org/2000/svg";

  const DIRS = [
    { q: 1, r: 0 }, { q: 1, r: -1 }, { q: 0, r: -1 },
    { q: -1, r: 0 }, { q: -1, r: 1 }, { q: 0, r: 1 },
  ];

  const SIZE_PRESETS = {
    classic:   { total: 19, deserts: 1, builderRadius: 5, counts: { wood: 4,  sheep: 4,  wheat: 4,  brick: 3,  ore: 3  } },
    hex6:      { total: 30, deserts: 2, builderRadius: 6, counts: { wood: 6,  sheep: 6,  wheat: 6,  brick: 5,  ore: 5  } },
    large:     { total: 40, deserts: 2, builderRadius: 7, counts: { wood: 8,  sheep: 8,  wheat: 8,  brick: 7,  ore: 7  } },
    verylarge: { total: 51, deserts: 3, builderRadius: 8, counts: { wood: 10, sheep: 10, wheat: 10, brick: 9,  ore: 9  } },
    extreme:   { total: 61, deserts: 3, builderRadius: 9, counts: { wood: 12, sheep: 12, wheat: 12, brick: 11, ore: 11 } },
  };

  const TERRAINS = {
    wood:   { name: "Bosque",   color: "#2e6f40", stroke: "#1f4e2c", icon: "🌲", res: "wood" },
    brick:  { name: "Colinas",  color: "#b85636", stroke: "#873c24", icon: "🧱", res: "brick" },
    sheep:  { name: "Pastos",   color: "#7fb347", stroke: "#5c8531", icon: "🐑", res: "sheep" },
    wheat:  { name: "Campos",   color: "#e2b53e", stroke: "#b38c26", icon: "🌾", res: "wheat" },
    ore:    { name: "Montañas", color: "#6d7885", stroke: "#4c545e", icon: "⛰️", res: "ore" },
    desert: { name: "Desierto", color: "#d6c096", stroke: "#a8936d", icon: "🏜️", res: null },
    water:  { name: "Agua",     color: "#166ba0", stroke: "#0f517d", icon: "",   res: null },
  };

  const FISH_COLORS = ["#e0f2fe", "#fb7185", "#fde047", "#6ee7b7", "#c4b5fd", "#fdba74", "#f8fafc", "#38bdf8", "#a7f3d0"];
  const SUGGESTED_BUILDING_NAMES = [
    "Puerto Dorado", "Villa Brisa", "Atalaya Real", "Roca Marina",
    "Faro Norte", "Valle Verde", "Bastión Sol", "Cala Perla",
    "Mirador", "Refugio", "Ciudadela", "Ensenada",
  ];
  const DIE_TERRAIN_MAP = ["", "wood", "wheat", "sheep", "brick", "ore", "desert"];
  const RES_KEYS = ["wood", "brick", "sheep", "wheat", "ore"];
  const RES_NAMES = { wood: "Madera", brick: "Arcilla", sheep: "Lana", wheat: "Trigo", ore: "Mineral" };
  const RES_ICONS = { wood: "🌲", brick: "🧱", sheep: "🐑", wheat: "🌾", ore: "⛰️" };
  const PRESET_COLORS = [
    "#ef4444", "#3b82f6", "#f1f5f9", "#f97316",
    "#22c55e", "#a855f7", "#06b6d4", "#eab308",
    "#ec4899", "#14b8a6", "#84cc16", "#f43f5e",
  ];
  const TOOL_LABELS = { pan: "Mover", settlement: "Poblado", city: "Ciudad", road: "Camino", ship: "Barco", robber: "Ladrón" };

  let ctx = null;
  let roomListener = null;
  let initInFlight = false;
  let applyingRemote = false;
  let modalHost = null;

  let rootEl = null;
  let containerEl = null;
  let svgEl = null;
  let svgDefs = null;
  let ambientSeaLayer = null;
  let viewportGroup = null;
  let actionsDropdown = null;

  const activePointers = new Map();
  let pinchStartDist = 0;
  let pinchStartZoom = 1;
  let pinchMidWorld = { x: 0, y: 0 };
  let pointerDownPos = { x: 0, y: 0 };

  const config = {
    size: "classic",
    deserts: 1,
    robbers: 1,
    robberColor: "#090d16",
    pureRandomResources: false,
    minPerResource: 0,
    randomNumbers: false,
    shape: "classic",
    allowIslands: false,
    visibility: "all",
    explorerMode: false,
    limitRun: true,
    maxRun: 4,
    mode: "normal",
    sandboxLimited: false,
    sandboxPlayable: true,
    prebuild: false,
    playerCount: 4,
    playerNames: Array.from({ length: 12 }, (_, i) => `Jugador ${i + 1}`),
    playerColors: PRESET_COLORS.slice(0, 12),
    selectedShapeVariant: 0,
    selectedCityAnim: "particles",
  };

  const state = {
    tiles: new Map(),
    oceanTiles: new Set(),
    revealedOceanTiles: new Set(),
    ambientFish: [],
    robberTiles: new Set(),
    ports: [],
    vertices: new Map(),
    edges: new Map(),
    bagTerrains: [],
    bagNumbers: [],
    bagCounts: { wood: 0, wheat: 0, sheep: 0, brick: 0, ore: 0, desert: 0 },
    targetTileCount: 19,
    discoveredCount: 0,
    boardFinalized: true,
    sandboxPlayActive: false,
    hasGameProgress: false,
    isPrebuilding: false,
    builderMode: "select",
    builderSelectedKeys: new Set(),
    builderTerrainInv: { wood: 0, brick: 0, sheep: 0, wheat: 0, ore: 0, desert: 0 },
    builderNumberBag: [],
    sandboxBrush: "random",
    tool: "pan",
    currentPlayer: 0,
    players: [],
    turnOrder: [],
    turnNumber: 1,
    cam: { x: 0, y: 0, zoom: 1 },
    isPanning: false,
    panStart: { x: 0, y: 0 },
    phase: "setup",
    setupSequence: [],
    setupStepIdx: 0,
    setupSubStep: "settlement",
    pendingSettlementKey: null,
    hasRolledThisTurn: false,
    pendingRobberMoves: 0,
    discardQueue: [],
    currentDiscard: null,
    pendingBuildingModal: null,
    customGridItems: new Map(),
    customGridTool: "cell",
    customGridAnchor: null,
    customGridHover: null,
    lastDiceText: "",
  };

  const keyQR = (q, r) => `${q},${r}`;
  const parseQR = (k) => { const [q, r] = k.split(",").map(Number); return { q, r }; };
  const hexToPixel = (q, r) => ({ x: HEX_SIZE * SQRT3 * (q + r / 2), y: HEX_SIZE * 1.5 * r });
  const hexCorners = (q, r) => {
    const c = hexToPixel(q, r);
    return Array.from({ length: 6 }, (_, i) => {
      const angle = (Math.PI / 180) * (60 * i - 30);
      return { x: c.x + HEX_SIZE * Math.cos(angle), y: c.y + HEX_SIZE * Math.sin(angle) };
    });
  };
  const roundCoord = (n) => Math.round(n * 10) / 10;
  const vKey = (x, y) => `${roundCoord(x)},${roundCoord(y)}`;
  const eKey = (k1, k2) => (k1 < k2 ? `${k1}|${k2}` : `${k2}|${k1}`);
  const el = (tag, attrs = {}) => {
    const node = document.createElementNS(SVG_NS, tag);
    for (const [k, val] of Object.entries(attrs)) node.setAttribute(k, val);
    return node;
  };
  const shuffle = (arr) => {
    const a = [...arr];
    for (let i = a.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [a[i], a[j]] = [a[j], a[i]];
    }
    return a;
  };
  const rollDie6 = () => 1 + Math.floor(Math.random() * 6);
  const probabilityDots = (num) => (num ? 6 - Math.abs(7 - num) : 0);
  const getMaxAllowedDeserts = (total) => Math.floor(total / 2);

  function setStatus(msg) {
    if (ctx && ctx.statusEl) ctx.statusEl.textContent = msg;
  }

  function serializeState() {
    const tilesObj = {};
    state.tiles.forEach((v, k) => { tilesObj[k] = v; });
    const vertsObj = {};
    state.vertices.forEach((v, k) => { if (v.building) vertsObj[k] = v.building; });
    const edgesObj = {};
    state.edges.forEach((e, k) => {
      if (e.road || e.ship) edgesObj[k] = { road: e.road || null, ship: e.ship || null };
    });
    return {
      config: { ...config, playerNames: config.playerNames.slice(0, 12), playerColors: config.playerColors.slice(0, 12) },
      tiles: tilesObj,
      oceanTiles: [...state.oceanTiles],
      revealedOceanTiles: [...state.revealedOceanTiles],
      robberTiles: [...state.robberTiles],
      ports: state.ports,
      buildings: vertsObj,
      routes: edgesObj,
      bagTerrains: state.bagTerrains,
      bagNumbers: state.bagNumbers,
      bagCounts: state.bagCounts,
      targetTileCount: state.targetTileCount,
      discoveredCount: state.discoveredCount,
      boardFinalized: state.boardFinalized,
      sandboxPlayActive: state.sandboxPlayActive,
      hasGameProgress: state.hasGameProgress,
      isPrebuilding: state.isPrebuilding,
      builderSelectedKeys: [...state.builderSelectedKeys],
      builderTerrainInv: state.builderTerrainInv,
      builderNumberBag: state.builderNumberBag,
      currentPlayer: state.currentPlayer,
      players: state.players,
      turnOrder: state.turnOrder,
      turnNumber: state.turnNumber,
      phase: state.phase,
      setupSequence: state.setupSequence,
      setupStepIdx: state.setupStepIdx,
      setupSubStep: state.setupSubStep,
      pendingSettlementKey: state.pendingSettlementKey,
      hasRolledThisTurn: state.hasRolledThisTurn,
      pendingRobberMoves: state.pendingRobberMoves,
      lastDiceText: state.lastDiceText,
    };
  }

  function hydrateState(raw) {
    if (!raw) return;
    Object.assign(config, raw.config || {});
    state.tiles = new Map(Object.entries(raw.tiles || {}));
    state.oceanTiles = new Set(raw.oceanTiles || []);
    state.revealedOceanTiles = new Set(raw.revealedOceanTiles || []);
    state.robberTiles = new Set(raw.robberTiles || []);
    state.ports = Array.isArray(raw.ports) ? raw.ports : [];
    state.bagTerrains = Array.isArray(raw.bagTerrains) ? raw.bagTerrains : [];
    state.bagNumbers = Array.isArray(raw.bagNumbers) ? raw.bagNumbers : [];
    state.bagCounts = raw.bagCounts || { wood: 0, wheat: 0, sheep: 0, brick: 0, ore: 0, desert: 0 };
    state.targetTileCount = raw.targetTileCount || 19;
    state.discoveredCount = raw.discoveredCount || 0;
    state.boardFinalized = Boolean(raw.boardFinalized);
    state.sandboxPlayActive = Boolean(raw.sandboxPlayActive);
    state.hasGameProgress = Boolean(raw.hasGameProgress);
    state.isPrebuilding = Boolean(raw.isPrebuilding);
    state.builderSelectedKeys = new Set(raw.builderSelectedKeys || []);
    state.builderTerrainInv = raw.builderTerrainInv || { wood: 0, brick: 0, sheep: 0, wheat: 0, ore: 0, desert: 0 };
    state.builderNumberBag = Array.isArray(raw.builderNumberBag) ? raw.builderNumberBag : [];
    state.currentPlayer = raw.currentPlayer || 0;
    state.players = Array.isArray(raw.players) ? raw.players : [];
    state.turnOrder = Array.isArray(raw.turnOrder) ? raw.turnOrder : [];
    state.turnNumber = raw.turnNumber || 1;
    state.phase = raw.phase || "setup";
    state.setupSequence = Array.isArray(raw.setupSequence) ? raw.setupSequence : [];
    state.setupStepIdx = raw.setupStepIdx || 0;
    state.setupSubStep = raw.setupSubStep || "settlement";
    state.pendingSettlementKey = raw.pendingSettlementKey || null;
    state.hasRolledThisTurn = Boolean(raw.hasRolledThisTurn);
    state.pendingRobberMoves = raw.pendingRobberMoves || 0;
    state.lastDiceText = raw.lastDiceText || "";

    rebuildGraph();
    const bMap = raw.buildings || {};
    state.vertices.forEach((v, k) => { v.building = bMap[k] || null; });
    const rMap = raw.routes || {};
    state.edges.forEach((e, k) => {
      e.road = rMap[k]?.road || null;
      e.ship = rMap[k]?.ship || null;
    });
  }

  async function syncRoom(statusMsg) {
    if (statusMsg) state.lastDiceText = statusMsg;
    if (!ctx || !ctx.roomRef || applyingRemote) return;
    await ctx.roomRef.update({
      catanXdState: serializeState(),
      lastMove: statusMsg || state.lastDiceText || "Jugada en Catan XD."
    });
  }

  function getEffectiveTileTotalForSize(sizeKey) {
    const preset = SIZE_PRESETS[sizeKey] || SIZE_PRESETS.classic;
    const maxDeserts = getMaxAllowedDeserts(preset.total);
    const clamped = Math.max(0, Math.min(maxDeserts, config.deserts));
    return Math.max(5, preset.total - Math.max(0, config.deserts - clamped));
  }
  const getEffectiveTileTotal = () => getEffectiveTileTotalForSize(config.size);

  function countRevealedLandTiles() {
    let cnt = 0;
    state.tiles.forEach((t) => {
      if (!t.isBuilderSlot && !t.isFogFrontier && !t.isInvisibleSetup && t.revealed && t.terrain && t.terrain !== "water") cnt++;
    });
    return cnt;
  }

  function buildResourceBags(totalTiles, desertCount) {
    const preset = SIZE_PRESETS[config.size] || SIZE_PRESETS.classic;
    const clamped = Math.max(0, Math.min(getMaxAllowedDeserts(preset.total), desertCount));
    const landNeeded = Math.max(0, totalTiles - clamped);
    const counts = { wood: 0, wheat: 0, sheep: 0, brick: 0, ore: 0, desert: clamped };
    const pool = [];
    for (const [res, cnt] of Object.entries(preset.counts)) for (let i = 0; i < cnt; i++) pool.push(res);
    const sp = shuffle(pool);
    for (let i = 0; i < landNeeded; i++) counts[sp[i % sp.length]]++;
    const terrains = [];
    Object.entries(counts).forEach(([t, cnt]) => { for (let i = 0; i < cnt; i++) terrains.push(t); });
    const baseNums = [2, 3, 3, 4, 4, 5, 5, 6, 6, 8, 8, 9, 9, 10, 10, 11, 11, 12];
    const numbers = Array.from({ length: landNeeded }, (_, i) => baseNums[i % baseNums.length]);
    return { terrains: shuffle(terrains), numbers: shuffle(numbers), counts };
  }

  function hexRing(radius) {
    const coords = [];
    for (let q = -radius; q <= radius; q++) {
      const r1 = Math.max(-radius, -q - radius), r2 = Math.min(radius, -q + radius);
      for (let r = r1; r <= r2; r++) coords.push({ q, r });
    }
    return coords;
  }

  function generateClassicCoords(targetCount) {
    let radius = 0;
    while (1 + 3 * radius * (radius + 1) < targetCount) radius++;
    return hexRing(radius).sort((a, b) => {
      const pa = hexToPixel(a.q, a.r), pb = hexToPixel(b.q, b.r);
      return (pa.x * pa.x + pa.y * pa.y) - (pb.x * pb.x + pb.y * pb.y);
    }).slice(0, targetCount);
  }

  function generateAmbientFish() {
    state.ambientFish = Array.from({ length: 12 }, (_, i) => ({
      id: i,
      xPct: 16 + Math.random() * 68,
      yPct: 16 + Math.random() * 68,
      dir: i % 2 === 0 ? "r" : "l",
      color: FISH_COLORS[i % FISH_COLORS.length],
      delay: -(Math.random() * 11).toFixed(2),
      scale: 0.8 + Math.random() * 0.6,
    }));
  }

  function initPlayersFromRoom(roomPlayers) {
    const names = Object.keys(roomPlayers || {});
    const list = names.length ? names : [ctx?.playerName || "Jugador 1", "Jugador 2"];
    config.playerCount = Math.min(12, list.length);
    state.players = list.slice(0, 12).map((name, i) => ({
      id: i,
      name,
      color: PRESET_COLORS[i % PRESET_COLORS.length],
      resources: { wood: 0, brick: 0, sheep: 0, wheat: 0, ore: 0 },
      vp: 0,
    }));
    state.turnOrder = state.players.map((_, i) => i);
    state.setupSequence = [...state.turnOrder, ...[...state.turnOrder].reverse()];
    state.setupStepIdx = 0;
    state.setupSubStep = "settlement";
    state.pendingSettlementKey = null;
    state.currentPlayer = 0;
    state.turnNumber = 1;
    state.hasRolledThisTurn = false;
    state.pendingRobberMoves = 0;
    state.phase = "setup";
  }

  function rebuildGraph() {
    const prevBuildings = new Map(), prevRoads = new Map(), prevShips = new Map();
    state.vertices.forEach((v, k) => { if (v.building) prevBuildings.set(k, v.building); });
    state.edges.forEach((e, k) => { if (e.road) prevRoads.set(k, e.road); if (e.ship) prevShips.set(k, e.ship); });
    state.vertices = new Map();
    state.edges = new Map();

    const registerHex = (q, r, tk, isOcean) => {
      const cKeys = hexCorners(q, r).map((c) => {
        const k = vKey(c.x, c.y);
        if (!state.vertices.has(k)) state.vertices.set(k, { key: k, x: c.x, y: c.y, hexKeys: [], oceanKeys: [], building: prevBuildings.get(k) || null });
        const v = state.vertices.get(k);
        if (isOcean) { if (!v.oceanKeys.includes(tk)) v.oceanKeys.push(tk); }
        else { if (!v.hexKeys.includes(tk)) v.hexKeys.push(tk); }
        return k;
      });
      for (let i = 0; i < 6; i++) {
        const k1 = cKeys[i], k2 = cKeys[(i + 1) % 6], ek = eKey(k1, k2);
        if (!state.edges.has(ek)) {
          const v1 = state.vertices.get(k1), v2 = state.vertices.get(k2);
          state.edges.set(ek, { key: ek, v1: k1, v2: k2, x1: v1.x, y1: v1.y, x2: v2.x, y2: v2.y, hexKeys: [], oceanKeys: [], road: prevRoads.get(ek) || null, ship: prevShips.get(ek) || null });
        }
        const e = state.edges.get(ek);
        if (isOcean) { if (!e.oceanKeys.includes(tk)) e.oceanKeys.push(tk); }
        else { if (!e.hexKeys.includes(tk)) e.hexKeys.push(tk); }
      }
    };

    state.tiles.forEach((tile, tk) => {
      if (tile.isBuilderSlot && !state.builderSelectedKeys.has(tk)) return;
      registerHex(tile.q, tile.r, tk, tile.terrain === "water");
    });
  }

  function computePorts() {
    state.ports = [];
    const coastalEdges = [];
    state.edges.forEach((e) => { if (e.hexKeys.length === 1) coastalEdges.push(e); });
    const step = Math.max(4, Math.floor(coastalEdges.length / Math.max(6, Math.round(state.targetTileCount * 0.35))));
    const portTypes = shuffle([
      { type: "3:1", label: "3:1 ?" }, { type: "3:1", label: "3:1 ?" }, { type: "3:1", label: "3:1 ?" },
      { type: "wood", label: "2:1 🌲" }, { type: "brick", label: "2:1 🧱" }, { type: "sheep", label: "2:1 🐑" },
      { type: "wheat", label: "2:1 🌾" }, { type: "ore", label: "2:1 ⛰️" },
    ]);
    let pIdx = 0;
    for (let i = 0; i < coastalEdges.length; i += step) {
      const e = coastalEdges[i];
      const landTile = state.tiles.get(e.hexKeys[0]);
      if (!landTile || landTile.terrain === "water") continue;
      const tc = hexToPixel(landTile.q, landTile.r);
      const mx = (e.x1 + e.x2) / 2, my = (e.y1 + e.y2) / 2;
      const dx = mx - tc.x, dy = my - tc.y, len = Math.hypot(dx, dy) || 1;
      const pt = portTypes[pIdx++ % portTypes.length];
      state.ports.push({ edgeKey: e.key, v1: e.v1, v2: e.v2, mx, my, px: mx + (dx / len) * 24, py: my + (dy / len) * 24, label: pt.label, type: pt.type });
    }
  }

  function newBoard(roomPlayers) {
    state.tiles = new Map();
    state.robberTiles = new Set();
    state.ports = [];
    state.vertices = new Map();
    state.edges = new Map();
    generateAmbientFish();
    state.targetTileCount = getEffectiveTileTotal();
    const bags = buildResourceBags(state.targetTileCount, config.deserts);
    state.bagTerrains = bags.terrains;
    state.bagNumbers = bags.numbers;
    state.bagCounts = { ...bags.counts };
    initPlayersFromRoom(roomPlayers);

    const coords = generateClassicCoords(state.targetTileCount);
    coords.forEach((c) => {
      const terrain = state.bagTerrains.pop() || "wood";
      const number = terrain === "desert" ? null : (state.bagNumbers.pop() ?? 6);
      state.tiles.set(keyQR(c.q, c.r), { q: c.q, r: c.r, terrain, number, revealed: true, justRevealed: true });
    });

    const desertEntry = [...state.tiles.entries()].find(([, t]) => t.terrain === "desert");
    if (desertEntry) state.robberTiles.add(desertEntry[0]);
    state.discoveredCount = countRevealedLandTiles();
    state.boardFinalized = true;
    rebuildGraph();
    computePorts();
  }

  function hasLandHex(v) {
    return v.hexKeys.some((hk) => {
      const t = state.tiles.get(hk);
      return t && t.revealed && t.terrain && t.terrain !== "water";
    });
  }

  function violatesDistanceRule(vKeyStr) {
    const adj = [];
    state.edges.forEach((e) => {
      if (e.v1 === vKeyStr) adj.push(e.v2);
      else if (e.v2 === vKeyStr) adj.push(e.v1);
    });
    return adj.some((nk) => state.vertices.get(nk)?.building !== null);
  }

  function hasPlayerRouteAtVertex(vKeyStr, playerIdx) {
    for (const e of state.edges.values()) {
      if ((e.v1 === vKeyStr || e.v2 === vKeyStr) && (e.road?.playerIdx === playerIdx || e.ship?.playerIdx === playerIdx)) return true;
    }
    return false;
  }

  function canPlaceRoadAtEdge(e, playerIdx) {
    if (e.hexKeys.length === 0) return false;
    const v1 = state.vertices.get(e.v1), v2 = state.vertices.get(e.v2);
    if (v1?.building?.playerIdx === playerIdx || v2?.building?.playerIdx === playerIdx) return true;
    for (const other of state.edges.values()) {
      if (other.key !== e.key && other.road?.playerIdx === playerIdx) {
        if (other.v1 === e.v1 || other.v1 === e.v2 || other.v2 === e.v1 || other.v2 === e.v2) return true;
      }
    }
    return false;
  }

  function canPlaceShipAtEdge(e, playerIdx) {
    if (e.hexKeys.length >= 2) return false;
    const v1 = state.vertices.get(e.v1), v2 = state.vertices.get(e.v2);
    if (v1?.building?.playerIdx === playerIdx || v2?.building?.playerIdx === playerIdx) return true;
    for (const other of state.edges.values()) {
      if (other.key !== e.key && other.ship?.playerIdx === playerIdx) {
        if (other.v1 === e.v1 || other.v1 === e.v2 || other.v2 === e.v1 || other.v2 === e.v2) return true;
      }
    }
    return false;
  }

  function isMyTurn() {
    const cur = state.players[state.currentPlayer];
    return cur && cur.name === ctx?.playerName;
  }

  function buildHouseShapeElement(color, x, y, variantIdx) {
    const v = ((variantIdx % MAX_SHAPE_VARIANTS) + MAX_SHAPE_VARIANTS) % MAX_SHAPE_VARIANTS;
    const g = el("g", { transform: `translate(${x}, ${y}) scale(1.25)` });
    const attrs = { fill: color, stroke: "#0f172a", "stroke-width": 2.2, "stroke-linejoin": "round" };
    switch (v) {
      case 0: g.appendChild(el("polygon", { ...attrs, points: "0,-12 11,-2 11,10 -11,10 -11,-2" })); break;
      case 1: g.appendChild(el("polygon", { ...attrs, points: "0,-12 11.5,8 -11.5,8" })); break;
      case 2: g.appendChild(el("rect", { ...attrs, x: -10, y: -10, width: 20, height: 20, rx: 2 })); break;
      case 3: g.appendChild(el("circle", { ...attrs, cx: 0, cy: 0, r: 10.5 })); break;
      case 4: g.appendChild(el("polygon", { ...attrs, points: "0,-12 12,0 0,12 -12,0" })); break;
      case 5: g.appendChild(el("polygon", { ...attrs, points: "0,-13 3.5,-3.5 13,0 3.5,3.5 0,13 -3.5,3.5 -13,0 -3.5,-3.5" })); break;
      case 6: g.appendChild(el("polygon", { ...attrs, points: "-11,8 0,-12 11,8 0,3.5" })); break;
      default:
        g.appendChild(el("path", {
          d: "M -8,10 L -8,-1 L 8,-1 L 8,10 Z M 0,-14 L 13,-1 L -13,-1 Z",
          "fill-rule": "evenodd", fill: color, stroke: "#0f172a", "stroke-width": 1.8
        }));
    }
    return g;
  }

  function buildCityShapeElement(color, x, y, variantIdx, animType = "particles") {
    const v = ((variantIdx % MAX_SHAPE_VARIANTS) + MAX_SHAPE_VARIANTS) % MAX_SHAPE_VARIANTS;
    const outerG = el("g", { transform: `translate(${x}, ${y}) scale(1.6)` });
    const g = el("g");
    const attrs = { fill: color, stroke: "#0f172a", "stroke-width": 2.2, "stroke-linejoin": "round" };
    if (v === 1) {
      g.appendChild(el("polygon", { ...attrs, points: "0,-17 6.5,-5 -6.5,-5" }));
      g.appendChild(el("polygon", { ...attrs, points: "-6.5,-4 0,8 -13,8" }));
      g.appendChild(el("polygon", { ...attrs, points: "6.5,-4 13,8 0,8" }));
    } else if (v === 3) {
      g.appendChild(el("circle", { ...attrs, cx: 0, cy: 0, r: 10.5 }));
    } else if (v === 5) {
      g.appendChild(el("polygon", { ...attrs, points: "0,-13 3.8,-4 13.5,-4 5.7,2 8.7,11.5 0,5.8 -8.7,11.5 -5.7,2 -13.5,-4 -3.8,-4" }));
    } else {
      g.appendChild(el("polygon", { ...attrs, points: "-12,11 -12,-7 -6,-15 0,-7 0,0 12,0 12,11" }));
    }
    if (animType === "pulse") {
      g.appendChild(el("animateTransform", { attributeName: "transform", type: "scale", values: "1;1.14;1", dur: "1.6s", repeatCount: "indefinite" }));
    }
    outerG.appendChild(g);
    return outerG;
  }

  function applyTransform() {
    if (!viewportGroup) return;
    viewportGroup.setAttribute("transform", `translate(${state.cam.x}, ${state.cam.y}) scale(${state.cam.zoom})`);
    renderAmbientSeaLayer();
  }

  function centerCamera() {
    if (!containerEl) return;
    const rect = containerEl.getBoundingClientRect();
    state.cam.x = (rect.width || 800) / 2;
    state.cam.y = (rect.height || 560) / 2;
    state.cam.zoom = 0.85;
    applyTransform();
  }

  function renderAmbientSeaLayer() {
    if (!ambientSeaLayer || !containerEl) return;
    ambientSeaLayer.innerHTML = "";
    const rect = containerEl.getBoundingClientRect();
    state.ambientFish.forEach((f) => {
      const x = (f.xPct / 100) * (rect.width || 800);
      const y = (f.yPct / 100) * (rect.height || 560);
      const g = el("g", { transform: `translate(${x}, ${y}) scale(${f.scale.toFixed(2)})` });
      const anim = el("g", { class: f.dir === "r" ? "cx-fish-r" : "cx-fish-l", style: `animation-delay:${f.delay}s;` });
      anim.appendChild(el("path", { d: "M 14 0 Q 2 -8 -8 0 Q 2 8 14 0 M -8 0 L -17 -7 L -13 0 L -17 7 Z", fill: f.color, opacity: 0.78 }));
      g.appendChild(anim);
      ambientSeaLayer.appendChild(g);
    });
  }

  function setActiveTool(toolName) {
    state.tool = toolName;
    if (!rootEl) return;
    rootEl.querySelectorAll("[data-tool]").forEach((b) => b.classList.toggle("active", b.dataset.tool === toolName));
    const badge = rootEl.querySelector("#cx-active-tool");
    if (badge) badge.textContent = `Herramienta: ${TOOL_LABELS[toolName] || toolName}`;
    rootEl.classList.toggle("is-tool", toolName !== "pan");
    if (actionsDropdown) actionsDropdown.classList.remove("open");
  }

  function openBuildingModal(vKeyStr, type) {
    const v = state.vertices.get(vKeyStr);
    const p = state.players[state.currentPlayer];
    if (!v || !p || !modalHost) return;
    state.pendingBuildingModal = { vKeyStr, type, variant: config.selectedShapeVariant, mode: "preset" };
    state.customGridItems = new Map();

    const defaultName = type === "city" && v.building?.name
      ? v.building.name
      : `${SUGGESTED_BUILDING_NAMES[(state.vertices.size + state.currentPlayer * 3) % SUGGESTED_BUILDING_NAMES.length]} #${Math.floor(Math.random() * 90 + 10)}`;

    modalHost.innerHTML = `
      <div class="cx-modal-overlay" id="cx-bmodal">
        <div class="cx-modal-box">
          <div style="display:flex;justify-content:space-between;align-items:center;">
            <h3 style="color:var(--cx-accent);">${type === "city" ? "🏰 Mejorar a Ciudad" : "🏠 Nuevo Poblado"} (${p.name})</h3>
            <button type="button" class="btn btn-sm" id="cx-bmodal-cancel">✕</button>
          </div>
          <div style="margin-top:10px;">
            <input type="text" id="cx-bname" class="form-input" value="${defaultName}" maxlength="24" />
            <div class="cx-error" id="cx-berr"></div>
          </div>
          <div style="display:flex;gap:8px;margin-top:10px;">
            <button type="button" class="btn btn-sm active" id="cx-tab-preset">8 Formas</button>
            <button type="button" class="btn btn-sm" id="cx-tab-grid">Cuadrícula</button>
          </div>
          <div id="cx-panel-preset" class="cx-variants-grid"></div>
          <div id="cx-panel-grid" style="display:none;">
            <div class="cx-custom-grid" id="cx-grid-cells"></div>
          </div>
          <div style="display:flex;justify-content:flex-end;gap:8px;margin-top:14px;">
            <button type="button" class="btn btn-sm" id="cx-bmodal-cancel-2">Cancelar</button>
            <button type="button" class="btn btn-primary btn-sm" id="cx-bmodal-ok">Confirmar</button>
          </div>
        </div>
      </div>
    `;

    const renderPresets = () => {
      const grid = modalHost.querySelector("#cx-panel-preset");
      grid.innerHTML = "";
      for (let i = 0; i < MAX_SHAPE_VARIANTS; i++) {
        const btn = document.createElement("button");
        btn.type = "button";
        btn.className = "cx-variant-card" + (state.pendingBuildingModal.variant === i ? " selected" : "");
        const s = el("svg", { width: 44, height: 40, viewBox: "-28 -30 56 58" });
        s.appendChild(type === "city" ? buildCityShapeElement(p.color, 0, 0, i, "particles") : buildHouseShapeElement(p.color, 0, 0, i));
        btn.appendChild(s);
        const span = document.createElement("span");
        span.textContent = `#${i + 1}`;
        btn.appendChild(span);
        btn.addEventListener("click", () => { state.pendingBuildingModal.variant = i; renderPresets(); });
        grid.appendChild(btn);
      }
    };

    const renderGrid = () => {
      const gEl = modalHost.querySelector("#cx-grid-cells");
      gEl.innerHTML = "";
      for (let y = 0; y < 8; y++) {
        for (let x = 0; x < 8; x++) {
          const ck = `${x},${y}`;
          const cell = document.createElement("button");
          cell.type = "button";
          cell.className = "cx-custom-cell";
          if (state.customGridItems.has(ck)) cell.style.background = p.color;
          cell.addEventListener("click", () => {
            if (state.customGridItems.has(ck)) state.customGridItems.delete(ck);
            else if (state.customGridItems.size < (type === "city" ? 50 : 20)) state.customGridItems.set(ck, "cell");
            renderGrid();
          });
          gEl.appendChild(cell);
        }
      }
    };

    renderPresets();
    renderGrid();

    const closeModal = () => { state.pendingBuildingModal = null; modalHost.innerHTML = ""; };
    modalHost.querySelector("#cx-bmodal-cancel").addEventListener("click", closeModal);
    modalHost.querySelector("#cx-bmodal-cancel-2").addEventListener("click", closeModal);
    modalHost.querySelector("#cx-tab-preset").addEventListener("click", () => {
      state.pendingBuildingModal.mode = "preset";
      modalHost.querySelector("#cx-panel-preset").style.display = "grid";
      modalHost.querySelector("#cx-panel-grid").style.display = "none";
    });
    modalHost.querySelector("#cx-tab-grid").addEventListener("click", () => {
      state.pendingBuildingModal.mode = "custom";
      modalHost.querySelector("#cx-panel-preset").style.display = "none";
      modalHost.querySelector("#cx-panel-grid").style.display = "block";
    });

    modalHost.querySelector("#cx-bmodal-ok").addEventListener("click", async () => {
      const name = (modalHost.querySelector("#cx-bname").value || "").trim();
      const errEl = modalHost.querySelector("#cx-berr");
      if (!name) { errEl.textContent = "Escribe un nombre."; errEl.style.display = "block"; return; }
      const customCells = state.pendingBuildingModal.mode === "custom" && state.customGridItems.size > 0
        ? [...state.customGridItems.entries()]
        : null;
      config.selectedShapeVariant = state.pendingBuildingModal.variant;
      state.hasGameProgress = true;

      if (type === "settlement") {
        if (state.phase === "playing") {
          p.resources.wood--; p.resources.brick--; p.resources.sheep--; p.resources.wheat--;
        }
        v.building = { playerIdx: state.currentPlayer, type: "settlement", variant: config.selectedShapeVariant, name, customCells, anim: "none" };
        p.vp += 1;
        if (state.phase === "setup") {
          state.pendingSettlementKey = vKeyStr;
          state.setupSubStep = "road";
          setActiveTool("road");
        }
      } else {
        p.resources.wheat -= 2; p.resources.ore -= 3;
        v.building.type = "city";
        v.building.variant = config.selectedShapeVariant;
        v.building.customCells = customCells;
        v.building.anim = config.selectedCityAnim;
        p.vp += 1;
      }
      closeModal();
      renderBoard();
      updateHUD();
      await syncRoom(`${p.name} construyó ${type === "city" ? "ciudad" : "poblado"} "${name}".`);
    });
  }

  async function onVertexClick(vKeyStr) {
    if (!isMyTurn()) { setStatus(`Turno de ${state.players[state.currentPlayer]?.name || "otro jugador"}.`); return; }
    const v = state.vertices.get(vKeyStr);
    const p = state.players[state.currentPlayer];
    if (!v || !p) return;

    if (state.tool === "settlement") {
      if (state.phase === "setup" && state.setupSubStep !== "settlement") return;
      if (!hasLandHex(v) || v.building) return;
      if (state.phase === "playing") {
        if (violatesDistanceRule(vKeyStr) || !hasPlayerRouteAtVertex(vKeyStr, state.currentPlayer)) return;
        if (p.resources.wood < 1 || p.resources.brick < 1 || p.resources.sheep < 1 || p.resources.wheat < 1) return;
      }
      openBuildingModal(vKeyStr, "settlement");
    } else if (state.tool === "city" && state.phase === "playing") {
      if (!v.building || v.building.type !== "settlement" || v.building.playerIdx !== state.currentPlayer) return;
      if (p.resources.wheat < 2 || p.resources.ore < 3) return;
      openBuildingModal(vKeyStr, "city");
    }
  }

  async function onEdgeClick(eKeyStr) {
    if (!isMyTurn()) return;
    const e = state.edges.get(eKeyStr);
    const p = state.players[state.currentPlayer];
    if (!e || e.road || e.ship || !p) return;

    if (state.tool === "road") {
      if (state.phase === "setup") {
        if (state.setupSubStep !== "road" || !state.pendingSettlementKey) return;
        if ((e.v1 !== state.pendingSettlementKey && e.v2 !== state.pendingSettlementKey) || e.hexKeys.length === 0) return;
        e.road = { playerIdx: state.currentPlayer };
      } else {
        if (!canPlaceRoadAtEdge(e, state.currentPlayer) || p.resources.wood < 1 || p.resources.brick < 1) return;
        p.resources.wood--; p.resources.brick--;
        e.road = { playerIdx: state.currentPlayer };
      }
    } else if (state.tool === "ship") {
      if (state.phase === "setup") {
        if (state.setupSubStep !== "road" || !state.pendingSettlementKey) return;
        if (e.v1 !== state.pendingSettlementKey && e.v2 !== state.pendingSettlementKey) return;
        e.ship = { playerIdx: state.currentPlayer };
      } else {
        if (!canPlaceShipAtEdge(e, state.currentPlayer) || p.resources.wood < 1 || p.resources.sheep < 1) return;
        p.resources.wood--; p.resources.sheep--;
        e.ship = { playerIdx: state.currentPlayer };
      }
    } else return;

    state.hasGameProgress = true;
    if (state.phase === "setup") {
      state.pendingSettlementKey = null;
      state.setupSubStep = "settlement";
      state.setupStepIdx++;
      if (state.setupStepIdx >= state.setupSequence.length) {
        state.phase = "playing";
        state.currentPlayer = 0;
        state.turnNumber = 1;
        setActiveTool("pan");
      } else {
        state.currentPlayer = state.setupSequence[state.setupStepIdx];
        setActiveTool("settlement");
      }
    }
    renderBoard();
    updateHUD();
    await syncRoom(`${p.name} colocó una ruta.`);
  }

  function renderBoard() {
    if (!viewportGroup || !svgDefs) return;
    renderAmbientSeaLayer();
    viewportGroup.innerHTML = "";
    viewportGroup.setAttribute("transform", `translate(${state.cam.x}, ${state.cam.y}) scale(${state.cam.zoom})`);
    svgDefs.querySelectorAll(".cx-clip").forEach((n) => n.remove());

    const gHexes = el("g"), gPorts = el("g"), gEdges = el("g"), gVerts = el("g");

    state.tiles.forEach((tile, k) => {
      const pts = hexCorners(tile.q, tile.r).map((p) => `${p.x},${p.y}`).join(" ");
      const c = hexToPixel(tile.q, tile.r);
      const g = el("g", { class: tile.justRevealed ? "cx-hex-reveal" : "" });
      tile.justRevealed = false;
      const tInfo = TERRAINS[tile.terrain] || TERRAINS.water;
      const clipId = `cx-clip-${tile.q}-${tile.r}`.replace(/-/g, "n");
      const clipPath = el("clipPath", { id: clipId, class: "cx-clip" });
      clipPath.appendChild(el("polygon", { points: pts }));
      svgDefs.appendChild(clipPath);

      const poly = el("polygon", {
        points: pts,
        fill: tile.terrain === "water" ? "url(#cx-ocean-grad)" : tInfo.color,
        stroke: tInfo.stroke,
        "stroke-width": 3,
        style: state.tool === "robber" ? "cursor:pointer;" : "",
      });
      if (state.tool === "robber") {
        poly.addEventListener("click", async (ev) => {
          ev.stopPropagation();
          if (!isMyTurn() || state.pendingRobberMoves <= 0) return;
          state.robberTiles.clear();
          state.robberTiles.add(k);
          state.pendingRobberMoves--;
          setActiveTool("pan");
          renderBoard();
          updateHUD();
          await syncRoom(`${ctx.playerName} movió al ladrón.`);
        });
      }
      g.appendChild(poly);

      if (tile.terrain === "water") {
        const fg = el("g", { "clip-path": `url(#${clipId})`, style: "pointer-events:none;" });
        const f1 = el("g", { transform: `translate(${c.x}, ${c.y - 8})` });
        const f1a = el("g", { class: "cx-tile-fish-r" });
        f1a.appendChild(el("path", { d: "M 9 0 Q 2 -5 -5 0 Q 2 5 9 0 M -5 0 L -11 -4 L -8 0 L -11 4 Z", fill: "#e0f2fe", opacity: 0.88 }));
        f1.appendChild(f1a);
        fg.appendChild(f1);
        g.appendChild(fg);
      }
      if (tInfo.icon) {
        const icon = el("text", { x: c.x, y: c.y - (tile.number ? 15 : -8), "text-anchor": "middle", "font-size": tile.number ? 20 : 26 });
        icon.textContent = tInfo.icon;
        g.appendChild(icon);
      }
      const hasRobber = state.robberTiles.has(k);
      if (tile.number !== null && !hasRobber) {
        const hot = tile.number === 6 || tile.number === 8;
        g.appendChild(el("circle", { cx: c.x, cy: c.y + 10, r: 16, fill: "#f8f1dc", stroke: "#7c6742", "stroke-width": 1.8 }));
        const num = el("text", { x: c.x, y: c.y + 15, "text-anchor": "middle", "font-size": hot ? 16 : 14, "font-weight": 800, fill: hot ? "#dc2626" : "#1e293b" });
        num.textContent = tile.number;
        g.appendChild(num);
      }
      if (hasRobber) {
        g.appendChild(el("circle", { cx: c.x, cy: c.y, r: 15, fill: config.robberColor || "#090d16", stroke: "#f8fafc", "stroke-width": 2 }));
        const xTxt = el("text", { x: c.x, y: c.y + 5, "text-anchor": "middle", "font-size": 14, "font-weight": 900, fill: "#fff" });
        xTxt.textContent = "✕";
        g.appendChild(xTxt);
      }
      gHexes.appendChild(g);
    });

    state.ports.forEach((p) => {
      gPorts.appendChild(el("line", { x1: p.mx, y1: p.my, x2: p.px, y2: p.py, stroke: "#e5b964", "stroke-width": 2.5, "stroke-dasharray": "4,2" }));
      gPorts.appendChild(el("rect", { x: p.px - 22, y: p.py - 10, width: 44, height: 20, rx: 6, fill: "#0f172a", stroke: "#e5b964", "stroke-width": 1.4 }));
      const lbl = el("text", { x: p.px, y: p.py + 4, "text-anchor": "middle", "font-size": 9.5, "font-weight": 700, fill: "#f8fafc" });
      lbl.textContent = p.label;
      gPorts.appendChild(lbl);
    });

    state.edges.forEach((e) => {
      if (e.road) {
        const col = state.players[e.road.playerIdx]?.color || "#fff";
        gEdges.appendChild(el("line", { x1: e.x1, y1: e.y1, x2: e.x2, y2: e.y2, stroke: "#0f172a", "stroke-width": 9, "stroke-linecap": "round" }));
        gEdges.appendChild(el("line", { x1: e.x1, y1: e.y1, x2: e.x2, y2: e.y2, stroke: col, "stroke-width": 5.5, "stroke-linecap": "round" }));
      } else if (e.ship) {
        const col = state.players[e.ship.playerIdx]?.color || "#fff";
        const mx = (e.x1 + e.x2) / 2, my = (e.y1 + e.y2) / 2, ang = (Math.atan2(e.y2 - e.y1, e.x2 - e.x1) * 180) / Math.PI;
        const sg = el("g", { transform: `translate(${mx}, ${my}) rotate(${ang})` });
        sg.appendChild(el("path", { d: "M -12 2 L 12 2 L 8 7 L -8 7 Z", fill: col, stroke: "#0f172a", "stroke-width": 1.5 }));
        gEdges.appendChild(sg);
      }
      if ((state.tool === "road" || state.tool === "ship") && !e.road && !e.ship && isMyTurn()) {
        const ok = state.tool === "road" ? canPlaceRoadAtEdge(e, state.currentPlayer) : canPlaceShipAtEdge(e, state.currentPlayer);
        if (ok || state.phase === "setup") {
          const hit = el("line", { x1: e.x1, y1: e.y1, x2: e.x2, y2: e.y2, stroke: "rgba(250,204,21,0.68)", "stroke-width": 14, "stroke-linecap": "round", class: "cx-edge-hit" });
          hit.addEventListener("click", (ev) => { ev.stopPropagation(); onEdgeClick(e.key); });
          gEdges.appendChild(hit);
        }
      }
    });

    state.vertices.forEach((v) => {
      if (v.building) {
        const col = state.players[v.building.playerIdx]?.color || "#fff";
        const isCity = v.building.type === "city";
        gVerts.appendChild(isCity ? buildCityShapeElement(col, v.x, v.y, v.building.variant ?? 0, v.building.anim ?? "particles") : buildHouseShapeElement(col, v.x, v.y, v.building.variant ?? 0));
        if (v.building.name) {
          const lbl = v.building.name.slice(0, 14), w = Math.max(46, lbl.length * 6 + 8);
          gVerts.appendChild(el("rect", { x: v.x - w / 2, y: v.y - 44, width: w, height: 14, rx: 4, class: "cx-building-label-bg" }));
          const t = el("text", { x: v.x, y: v.y - 34, class: "cx-building-label-txt" });
          t.textContent = lbl;
          gVerts.appendChild(t);
        }
      }
      if ((state.tool === "settlement" || state.tool === "city") && isMyTurn()) {
        const show = state.tool === "city"
          ? (v.building?.type === "settlement" && v.building.playerIdx === state.currentPlayer)
          : (!v.building && hasLandHex(v) && (state.phase === "setup" || (!violatesDistanceRule(v.key) && hasPlayerRouteAtVertex(v.key, state.currentPlayer))));
        if (show) {
          const hit = el("circle", { cx: v.x, cy: v.y, r: v.building ? 15 : 11, fill: v.building ? "transparent" : "rgba(255,255,255,0.35)", stroke: "#fff", "stroke-width": 1.3, class: "cx-vertex-hit" });
          hit.addEventListener("click", (ev) => { ev.stopPropagation(); onVertexClick(v.key); });
          gVerts.appendChild(hit);
        }
      }
    });

    viewportGroup.appendChild(gHexes);
    viewportGroup.appendChild(gPorts);
    viewportGroup.appendChild(gEdges);
    viewportGroup.appendChild(gVerts);
  }

  function updateHUD() {
    if (!rootEl) return;
    const p = state.players[state.currentPlayer] || { name: "—", color: "#e5b964", resources: { wood: 0, brick: 0, sheep: 0, wheat: 0, ore: 0 }, vp: 0 };
    rootEl.style.setProperty("--cx-accent", p.color);
    rootEl.querySelector("#cx-mode-badge").textContent = `${state.targetTileCount} losetas`;
    rootEl.querySelector("#cx-tile-counter").textContent = `${state.discoveredCount} / ${state.targetTileCount}`;
    rootEl.querySelector("#cx-turn").innerHTML = `<span class="cx-dot" style="background:${p.color};margin-right:5px;"></span>${p.name} (#${state.turnNumber})`;
    rootEl.querySelector("#cx-vp").textContent = `${p.vp} PV`;

    const resBar = rootEl.querySelector("#cx-res-bar");
    resBar.innerHTML = RES_KEYS.map((k) => `<span class="cx-res-pill">${RES_ICONS[k]} ${p.resources[k] || 0}</span>`).join("");

    const banner = rootEl.querySelector("#cx-banner");
    if (state.phase === "setup") {
      banner.style.display = "block";
      banner.textContent = `Colocación: ${p.name} — ${state.setupSubStep === "settlement" ? "coloca 🏠 poblado" : "coloca 🛣️ camino o ⛵ barco"}.`;
    } else if (state.pendingRobberMoves > 0) {
      banner.style.display = "block";
      banner.textContent = "¡Salió 7! Toca una loseta para mover al ladrón.";
    } else {
      banner.style.display = "none";
    }

    const mine = isMyTurn();
    const btnRoll = rootEl.querySelector("#cx-btn-roll");
    const btnEnd = rootEl.querySelector("#cx-btn-end");
    btnRoll.disabled = !mine || state.phase !== "playing" || state.hasRolledThisTurn || state.pendingRobberMoves > 0;
    btnEnd.disabled = !mine || state.phase !== "playing" || !state.hasRolledThisTurn || state.pendingRobberMoves > 0;
    if (state.lastDiceText) rootEl.querySelector("#cx-dice-txt").textContent = state.lastDiceText;
    setStatus(state.lastDiceText || `Turno de ${p.name}.`);
  }

  function renderShell() {
    ctx.container.innerHTML = `
      <div class="cx-root" id="cx-root">
        <svg class="cx-svg" id="cx-svg" xmlns="http://www.w3.org/2000/svg">
          <defs id="cx-defs">
            <radialGradient id="cx-ocean-grad" cx="50%" cy="50%" r="70%">
              <stop offset="0%" stop-color="#1c78b3"/>
              <stop offset="100%" stop-color="#0f517d"/>
            </radialGradient>
          </defs>
          <g id="cx-sea"></g>
          <g id="cx-vp"></g>
        </svg>

        <div class="cx-hud-tl">
          <div class="cx-card">
            <div class="cx-title">
              <span>⬢ Catan XD <span class="badge" id="cx-mode-badge">19 losetas</span></span>
            </div>
            <div class="cx-stat"><span>Losetas:</span><strong id="cx-tile-counter">19 / 19</strong></div>
            <div class="cx-stat"><span>Turno:</span><strong id="cx-turn">—</strong></div>
            <div class="cx-banner" id="cx-banner" style="display:none;"></div>
            <div style="display:flex;gap:6px;margin-top:8px;">
              ${ctx.isAdmin ? `<button type="button" class="btn btn-sm" id="cx-btn-regen">🎲 Regenerar</button>` : ""}
            </div>
          </div>

          <div class="cx-card">
            <div style="display:flex;justify-content:space-between;align-items:center;">
              <span style="font-size:12px;font-weight:700;color:var(--cx-accent);">Recursos</span>
              <span class="badge badge-green" id="cx-vp">0 PV</span>
            </div>
            <div class="cx-res-grid" id="cx-res-bar"></div>
            <div style="display:flex;gap:6px;margin-top:8px;">
              <button type="button" class="btn btn-sm btn-primary" id="cx-btn-roll" style="flex:1;justify-content:center;">🎲 Dados</button>
              <button type="button" class="btn btn-sm" id="cx-btn-end">Pasar</button>
            </div>
            <div id="cx-dice-txt" style="font-size:11px;color:var(--cx-muted);margin-top:5px;text-align:center;"></div>
          </div>
        </div>

        <div class="cx-hud-tr">
          <div class="cx-card" style="font-size:11px;color:var(--cx-muted);line-height:1.45;">
            <strong style="color:var(--cx-accent);">Catan XD</strong><br/>
            Arrastra para mover · Rueda/pinza para zoom · 8 formas de poblado y ciudad.
          </div>
        </div>

        <div class="cx-zoom">
          <button type="button" class="btn btn-sm" id="cx-zin">+</button>
          <button type="button" class="btn btn-sm" id="cx-zout">−</button>
          <button type="button" class="btn btn-sm" id="cx-zreset">⌖</button>
        </div>

        <div class="cx-hud-bottom">
          <button type="button" class="btn btn-sm active" data-tool="pan">✋ Mover</button>
          <div class="cx-menu-wrap">
            <button type="button" class="btn btn-primary btn-sm" id="cx-btn-actions">📋 Acciones ▾</button>
            <div class="cx-dropdown" id="cx-dropdown">
              <button type="button" class="btn btn-sm" data-tool="settlement"><span>🏠 Poblado</span><span>1🌲1🧱1🐑1🌾</span></button>
              <button type="button" class="btn btn-sm" data-tool="city"><span>🏰 Ciudad</span><span>2🌾3⛰️</span></button>
              <button type="button" class="btn btn-sm" data-tool="road"><span>🛣️ Camino</span><span>1🌲1🧱</span></button>
              <button type="button" class="btn btn-sm" data-tool="ship"><span>⛵ Barco</span><span>1🌲1🐑</span></button>
            </div>
          </div>
          <div class="cx-shapes-bar" id="cx-shapes-bar"></div>
          <span class="badge" id="cx-active-tool">Herramienta: Mover</span>
        </div>
      </div>
    `;

    rootEl = ctx.container.querySelector("#cx-root");
    containerEl = rootEl;
    svgEl = rootEl.querySelector("#cx-svg");
    svgDefs = rootEl.querySelector("#cx-defs");
    ambientSeaLayer = rootEl.querySelector("#cx-sea");
    viewportGroup = rootEl.querySelector("#cx-vp");
    actionsDropdown = rootEl.querySelector("#cx-dropdown");

    modalHost = document.createElement("div");
    modalHost.id = "cx-modal-host";
    document.body.appendChild(modalHost);

    const sBar = rootEl.querySelector("#cx-shapes-bar");
    for (let i = 0; i < MAX_SHAPE_VARIANTS; i++) {
      const b = document.createElement("button");
      b.type = "button";
      b.className = "cx-shape-btn" + (config.selectedShapeVariant === i ? " selected" : "");
      b.textContent = String(i + 1);
      b.addEventListener("click", () => {
        config.selectedShapeVariant = i;
        sBar.querySelectorAll(".cx-shape-btn").forEach((elBtn, idx) => elBtn.classList.toggle("selected", idx === i));
      });
      sBar.appendChild(b);
    }

    rootEl.querySelector("#cx-btn-actions").addEventListener("click", (ev) => {
      ev.stopPropagation();
      actionsDropdown.classList.toggle("open");
    });
    rootEl.querySelectorAll("[data-tool]").forEach((btn) => {
      btn.addEventListener("click", () => { setActiveTool(btn.dataset.tool); renderBoard(); });
    });

    rootEl.querySelector("#cx-btn-roll").addEventListener("click", async () => {
      if (!isMyTurn() || state.phase !== "playing" || state.hasRolledThisTurn) return;
      const d1 = rollDie6(), d2 = rollDie6(), total = d1 + d2;
      state.hasRolledThisTurn = true;
      state.hasGameProgress = true;
      state.lastDiceText = `Dados: ${d1} + ${d2} = ${total}`;
      if (total === 7) {
        state.pendingRobberMoves = Math.max(1, state.robberTiles.size);
        setActiveTool("robber");
      } else {
        state.vertices.forEach((v) => {
          if (!v.building) return;
          const amt = v.building.type === "city" ? 2 : 1;
          v.hexKeys.forEach((hk) => {
            if (state.robberTiles.has(hk)) return;
            const t = state.tiles.get(hk);
            if (t && t.revealed && t.number === total && TERRAINS[t.terrain]?.res) {
              state.players[v.building.playerIdx].resources[TERRAINS[t.terrain].res] += amt;
            }
          });
        });
      }
      renderBoard();
      updateHUD();
      await syncRoom(`${ctx.playerName} tiró ${total}.`);
    });

    rootEl.querySelector("#cx-btn-end").addEventListener("click", async () => {
      if (!isMyTurn() || state.phase !== "playing") return;
      state.currentPlayer = (state.currentPlayer + 1) % Math.max(state.players.length, 1);
      if (state.currentPlayer === 0) state.turnNumber++;
      state.hasRolledThisTurn = false;
      state.pendingRobberMoves = 0;
      setActiveTool("pan");
      renderBoard();
      updateHUD();
      await syncRoom(`Turno de ${state.players[state.currentPlayer]?.name}.`);
    });

    rootEl.querySelector("#cx-btn-regen")?.addEventListener("click", async () => {
      if (!ctx.isAdmin) return;
      const snap = await ctx.roomRef.child("players").once("value");
      newBoard(snap.val() || {});
      renderBoard();
      updateHUD();
      await syncRoom("Admin regeneró el mapa de Catan XD.");
    });

    rootEl.querySelector("#cx-zin").addEventListener("click", () => { state.cam.zoom = Math.min(2.4, state.cam.zoom * 1.18); applyTransform(); });
    rootEl.querySelector("#cx-zout").addEventListener("click", () => { state.cam.zoom = Math.max(0.25, state.cam.zoom / 1.18); applyTransform(); });
    rootEl.querySelector("#cx-zreset").addEventListener("click", centerCamera);

    containerEl.addEventListener("wheel", (e) => {
      e.preventDefault();
      state.cam.zoom = Math.max(0.25, Math.min(2.5, state.cam.zoom * (e.deltaY < 0 ? 1.1 : 0.9)));
      applyTransform();
    }, { passive: false });

    containerEl.addEventListener("pointerdown", (e) => {
      if (e.target.closest(".cx-vertex-hit") || e.target.closest(".cx-edge-hit") || e.target.closest(".cx-card") || e.target.closest(".cx-hud-bottom")) return;
      activePointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (activePointers.size === 2) {
        state.isPanning = false;
        const pts = [...activePointers.values()];
        pinchStartDist = Math.max(10, Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y));
        pinchStartZoom = state.cam.zoom;
        const rect = containerEl.getBoundingClientRect();
        const mid = { x: (pts[0].x + pts[1].x) / 2, y: (pts[0].y + pts[1].y) / 2 };
        pinchMidWorld = { x: (mid.x - rect.left - state.cam.x) / state.cam.zoom, y: (mid.y - rect.top - state.cam.y) / state.cam.zoom };
        return;
      }
      state.isPanning = true;
      pointerDownPos = { x: e.clientX, y: e.clientY };
      state.panStart = { x: e.clientX - state.cam.x, y: e.clientY - state.cam.y };
      containerEl.classList.add("is-panning");
    });

    window.addEventListener("pointermove", onPointerMove);
    window.addEventListener("pointerup", onPointerUp);
  }

  function onPointerMove(e) {
    if (!activePointers.has(e.pointerId) || !containerEl) return;
    activePointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (activePointers.size === 2) {
      const pts = [...activePointers.values()];
      const dist = Math.max(10, Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y));
      const nextZoom = Math.max(0.25, Math.min(2.5, pinchStartZoom * (dist / pinchStartDist)));
      const rect = containerEl.getBoundingClientRect();
      const mid = { x: (pts[0].x + pts[1].x) / 2, y: (pts[0].y + pts[1].y) / 2 };
      state.cam.zoom = nextZoom;
      state.cam.x = (mid.x - rect.left) - pinchMidWorld.x * nextZoom;
      state.cam.y = (mid.y - rect.top) - pinchMidWorld.y * nextZoom;
      applyTransform();
      return;
    }
    if (!state.isPanning) return;
    state.cam.x = e.clientX - state.panStart.x;
    state.cam.y = e.clientY - state.panStart.y;
    applyTransform();
  }

  function onPointerUp(e) {
    activePointers.delete(e.pointerId);
    state.isPanning = false;
    if (containerEl) containerEl.classList.remove("is-panning");
  }

  async function ensureInitialState(data) {
    if (initInFlight || data.catanXdState) return;
    initInFlight = true;
    try {
      const snap = await ctx.roomRef.child("catanXdState").once("value");
      if (snap.exists()) return;
      newBoard(data.players || {});
      await ctx.roomRef.update({ catanXdState: serializeState() });
    } finally {
      initInFlight = false;
    }
  }

  function mount(context) {
    ctx = context;
    initInFlight = false;
    renderShell();
    centerCamera();

    roomListener = ctx.roomRef.on("value", async (snap) => {
      const data = snap.val();
      if (!data) return;
      if (!data.catanXdState) {
        await ensureInitialState(data);
        return;
      }
      applyingRemote = true;
      try {
        hydrateState(data.catanXdState);
        if (!state.ambientFish.length) generateAmbientFish();
        renderBoard();
        updateHUD();
      } finally {
        applyingRemote = false;
      }
    });
  }

  function destroy() {
    if (ctx && roomListener) ctx.roomRef.off("value", roomListener);
    window.removeEventListener("pointermove", onPointerMove);
    window.removeEventListener("pointerup", onPointerUp);
    if (modalHost && modalHost.parentNode) modalHost.parentNode.removeChild(modalHost);
    modalHost = null;
    roomListener = null;
    initInFlight = false;
    activePointers.clear();
    ctx = null;
  }

  return { mount, destroy };
})();