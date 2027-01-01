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

  const HOUSE_VARIANTS = [
    { id: 0, name: "Clásica", path: '<polygon points="24,8 40,22 36,22 36,40 12,40 12,22 8,22"/>' },
    { id: 1, name: "Torre", path: '<rect x="15" y="12" width="18" height="28" rx="2"/><polygon points="12,14 24,5 36,14"/>' },
    { id: 2, name: "Cabaña", path: '<polygon points="24,10 42,38 6,38"/>' },
    { id: 3, name: "Pilar", path: '<path d="M12 40V18l12-10 12 10v22h-8V27h-8v13z"/>' },
    { id: 4, name: "Capilla", path: '<path d="M24 5l6 9h6v26H12V14h6z"/>' },
    { id: 5, name: "Búnker", path: '<polygon points="10,20 18,12 30,12 38,20 38,40 10,40"/>' },
    { id: 6, name: "Pagoda", path: '<path d="M8 18h32l-6-7H14zm4 8h24l-4-6H16zm2 14V26h20v14z"/>' },
    { id: 7, name: "Cristal", path: '<polygon points="24,5 39,22 32,40 16,40 9,22"/>' }
  ];

  const CITY_VARIANTS = [
    { id: 0, name: "Clásica", path: '<path d="M6 40V22l12-10 10 8v20H6zm24 0V14l6-6 6 6v26H30z"/>' },
    { id: 1, name: "Ciudadela", path: '<path d="M8 40V14h6v5h6v-5h8v5h6v-5h6v26H8z"/>' },
    { id: 2, name: "Doble Torre", path: '<rect x="8" y="10" width="12" height="30"/><rect x="28" y="10" width="12" height="30"/><rect x="18" y="24" width="12" height="16"/>' },
    { id: 3, name: "Cúpula", path: '<path d="M8 40V26a16 16 0 0 1 32 0v14H8z"/>' },
    { id: 4, name: "Bastión", path: '<polygon points="6,40 12,16 24,22 36,12 42,40"/>' },
    { id: 5, name: "Escalonada", path: '<path d="M6 40v-9h10v-9h10v-9h16v27H6z"/>' },
    { id: 6, name: "Aguja", path: '<polygon points="16,4 24,40 8,40"/><polygon points="34,12 42,40 26,40"/>' },
    { id: 7, name: "Corona", path: '<path d="M6 38l4-22 10 10 4-18 4 18 10-10 4 22H6z"/>' }
  ];

  let ctx = null;
  let roomListener = null;
  let roomData = null;
  let state = null;
  let initInFlight = false;
  let openPicker = null; // { playerName, kind: 'house' | 'city' } | null

  function setStatus(msg) {
    if (ctx && ctx.statusEl) ctx.statusEl.textContent = msg;
  }

  function defaultSetupState(playersObj) {
    const names = Object.keys(playersObj || {});
    const customizations = {};
    names.forEach((name) => {
      customizations[name] = { house: 0, city: 0, ready: false };
    });
    return {
      phase: "mode", // "mode" | "board" | "pieces" | "ready"
      mode: "normal", // "normal" | "custom" (bloqueado por ahora)
      boardType: "beginners", // "beginners" | "random" | "custom"
      createMode: "solo_admin", // "solo_admin" | "together" | "turns"
      customizations
    };
  }

  async function ensureState(data) {
    if (initInFlight || data.catanState) return;
    initInFlight = true;
    try {
      const snap = await ctx.roomRef.child("catanState").once("value");
      if (snap.exists()) return;
      await ctx.roomRef.update({
        catanState: defaultSetupState(data.players || {})
      });
    } finally {
      initInFlight = false;
    }
  }

  function renderPieceSvg(kind, variantId, colorHex) {
    const list = kind === "city" ? CITY_VARIANTS : HOUSE_VARIANTS;
    const item = list[variantId] || list[0];
    return `<svg viewBox="0 0 48 48" width="40" height="40" fill="${colorHex}" stroke="#0f172a" stroke-width="1.5">${item.path}</svg>`;
  }

  function getPlayerColor(name) {
    const p = roomData?.players?.[name];
    return COLOR_HEX[p?.color] || "#38bdf8";
  }

  function allPlayersReady(players, customizations) {
    if (!players.length) return false;
    return players.every((name) => Boolean(customizations?.[name]?.ready));
  }

  async function patchState(partial) {
    if (!ctx || !ctx.isAdmin) return;
    await ctx.roomRef.child("catanState").update(partial);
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
      { id: "ready", label: "4. Resumen" }
    ];

    const stepOrder = steps.map((s) => s.id);
    const activeIdx = stepOrder.indexOf(phase);

    const stepperHtml = steps
      .map((s, idx) => {
        const cls = idx === activeIdx ? "is-active" : idx < activeIdx ? "is-done" : "";
        return `<span class="ct-step ${cls}">${s.label}</span>`;
      })
      .join("");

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
        <p class="ct-muted">${isAdmin ? "Selecciona el tipo de tablero." : "El administrador está eligiendo el tablero."}</p>
        <div class="ct-card-grid">
          <button type="button" class="ct-option ${state.boardType === "beginners" ? "is-selected" : ""}" data-action="set-board" data-board="beginners" ${!isAdmin ? "disabled" : ""}>
            <strong>Tablero de principiantes</strong>
            <div class="ct-muted">Distribución clásica recomendada.</div>
          </button>
          <button type="button" class="ct-option ${state.boardType === "random" ? "is-selected" : ""}" data-action="set-board" data-board="random" ${!isAdmin ? "disabled" : ""}>
            <strong>Tablero al azar</strong>
            <div class="ct-muted">Terrenos y fichas generadas aleatoriamente.</div>
          </button>
          <button type="button" class="ct-option ${state.boardType === "custom" ? "is-selected" : ""}" data-action="set-board" data-board="custom" ${!isAdmin ? "disabled" : ""}>
            <strong>Crear tablero</strong>
            <div class="ct-muted">Define quién construye el mapa.</div>
          </button>
        </div>

        ${showCreateOptions ? `
          <div class="ct-subbox">
            <strong>Modo de creación de tablero</strong>
            <div class="ct-card-grid">
              <button type="button" class="ct-option ${state.createMode === "solo_admin" ? "is-selected" : ""}" data-action="set-create-mode" data-create="solo_admin" ${!isAdmin ? "disabled" : ""}>
                <strong>El admin lo crea solo</strong>
              </button>
              <button type="button" class="ct-option ${state.createMode === "together" ? "is-selected" : ""}" data-action="set-create-mode" data-create="together" ${!isAdmin ? "disabled" : ""}>
                <strong>Todos juntos</strong>
              </button>
              <button type="button" class="ct-option ${state.createMode === "turns" ? "is-selected" : ""}" data-action="set-create-mode" data-create="turns" ${!isAdmin ? "disabled" : ""}>
                <strong>Por turnos</strong>
              </button>
            </div>
          </div>
        ` : ""}

        <div class="ct-actions">
          ${isAdmin
            ? `
              <button type="button" class="btn btn-secondary btn-sm" data-action="go-phase" data-phase="mode">Atrás</button>
              <button type="button" class="btn btn-primary btn-sm" data-action="go-phase" data-phase="pieces">Siguiente: Casas y ciudades</button>
            `
            : `<span class="ct-muted">Esperando al administrador...</span>`}
        </div>
      `;
    } else if (phase === "pieces") {
      const readyCount = players.filter((n) => customizations[n]?.ready).length;
      const everyoneReady = allPlayersReady(players, customizations);

      const cardsHtml = players
        .map((name) => {
          const hex = getPlayerColor(name);
          const cfg = customizations[name] || { house: 0, city: 0, ready: false };
          const canEditThisCard = name === ctx.playerName && !cfg.ready;

          return `
            <div class="ct-player-card" style="--p-color:${hex};">
              <div class="ct-player-head">
                <strong>${name}${name === roomData.admin ? " (Admin)" : ""}</strong>
                <span class="${cfg.ready ? "ct-badge-ready" : "ct-badge-wait"}">
                  ${cfg.ready ? "Listo" : "Eligiendo"}
                </span>
              </div>
              <div class="ct-piece-pair">
                <button type="button" class="ct-piece-box" data-action="open-picker" data-player="${name}" data-kind="house" ${!canEditThisCard ? "disabled" : ""}>
                  <span class="ct-muted">Casa</span>
                  ${renderPieceSvg("house", cfg.house || 0, hex)}
                  <small>${HOUSE_VARIANTS[cfg.house || 0].name}</small>
                </button>
                <button type="button" class="ct-piece-box" data-action="open-picker" data-player="${name}" data-kind="city" ${!canEditThisCard ? "disabled" : ""}>
                  <span class="ct-muted">Ciudad</span>
                  ${renderPieceSvg("city", cfg.city || 0, hex)}
                  <small>${CITY_VARIANTS[cfg.city || 0].name}</small>
                </button>
              </div>
              ${name === ctx.playerName ? `
                <button type="button" class="btn ${cfg.ready ? "btn-secondary" : "btn-primary"} btn-sm" data-action="toggle-ready" data-player="${name}">
                  ${cfg.ready ? "Cambiar selección" : "Confirmar casa y ciudad"}
                </button>
              ` : ""}
            </div>
          `;
        })
        .join("");

      let pickerHtml = "";
      if (openPicker && openPicker.playerName === ctx.playerName) {
        const myCfg = customizations[ctx.playerName] || { house: 0, city: 0, ready: false };
        if (!myCfg.ready) {
          const isCity = openPicker.kind === "city";
          const variants = isCity ? CITY_VARIANTS : HOUSE_VARIANTS;
          const currentVal = isCity ? (myCfg.city || 0) : (myCfg.house || 0);
          const hex = getPlayerColor(ctx.playerName);

          pickerHtml = `
            <div class="ct-variants-picker" style="margin-top:14px;">
              <div style="display:flex;justify-content:space-between;align-items:center;">
                <strong>Elige tu ${isCity ? "ciudad" : "casa"} (8 opciones)</strong>
                <button type="button" class="btn btn-secondary btn-sm" data-action="close-picker">Cerrar</button>
              </div>
              <div class="ct-variants-grid">
                ${variants.map((v) => `
                  <button type="button" class="ct-variant-btn ${v.id === currentVal ? "is-active" : ""}" data-action="pick-variant" data-kind="${openPicker.kind}" data-variant="${v.id}">
                    ${renderPieceSvg(openPicker.kind, v.id, hex)}
                    <span>${v.name}</span>
                  </button>
                `).join("")}
              </div>
            </div>
          `;
        }
      }

      bodyHtml = `
        <h3>Paso 3: Personalización de casas y ciudades</h3>
        <p class="ct-muted">Confirmados: <strong>${readyCount} / ${players.length}</strong>. Cada jugador toca su casa o ciudad para ver 8 opciones.</p>
        <div class="ct-players-grid">${cardsHtml}</div>
        ${pickerHtml}
        <div class="ct-actions">
          ${isAdmin
            ? `
              <button type="button" class="btn btn-secondary btn-sm" data-action="go-phase" data-phase="board">Atrás</button>
              <button type="button" class="btn btn-primary btn-sm" data-action="go-phase" data-phase="ready" ${!everyoneReady ? "disabled" : ""}>
                ${everyoneReady ? "Continuar" : `Esperando confirmaciones (${readyCount}/${players.length})`}
              </button>
            `
            : `<span class="ct-muted">${everyoneReady ? "Todos listos, esperando al admin..." : "Confirma tu casa y ciudad para continuar."}</span>`}
        </div>
      `;
    } else {
      const boardLabel =
        state.boardType === "beginners"
          ? "Principiantes"
          : state.boardType === "random"
            ? "Al azar"
            : `Crear tablero (${state.createMode})`;

      bodyHtml = `
        <h3>Preparación completada</h3>
        <p class="ct-muted">Modo: <strong>Normal</strong> · Tablero: <strong>${boardLabel}</strong> · Todos confirmaron sus piezas.</p>
        <div class="ct-players-grid">
          ${players.map((name) => {
            const hex = getPlayerColor(name);
            const cfg = customizations[name] || { house: 0, city: 0 };
            return `
              <div class="ct-player-card" style="--p-color:${hex};">
                <strong>${name}</strong>
                <div class="ct-piece-pair">
                  <div class="ct-piece-box">${renderPieceSvg("house", cfg.house || 0, hex)}<small>${HOUSE_VARIANTS[cfg.house || 0].name}</small></div>
                  <div class="ct-piece-box">${renderPieceSvg("city", cfg.city || 0, hex)}<small>${CITY_VARIANTS[cfg.city || 0].name}</small></div>
                </div>
              </div>
            `;
          }).join("")}
        </div>
        <div class="ct-actions">
          ${isAdmin
            ? `<button type="button" class="btn btn-secondary btn-sm" data-action="go-phase" data-phase="pieces">Volver a piezas</button>`
            : `<span class="ct-muted">Listo para la siguiente fase del tablero.</span>`}
        </div>
      `;
    }

    ctx.container.innerHTML = `
      <div class="ct-panel">
        <div class="ct-top">
          <div>
            <strong>Catán · Preparación de sala</strong>
            <div class="ct-muted">Admin: <strong>${roomData.admin}</strong></div>
          </div>
          <span class="ct-badge-ready">${isAdmin ? "Control de admin" : "Vista de jugador"}</span>
        </div>
        <div class="ct-stepper">${stepperHtml}</div>
        ${bodyHtml}
      </div>
    `;

    bindEvents();
    setStatus(`Catán · Paso: ${steps[activeIdx]?.label || phase}`);
  }

  function bindEvents() {
    if (!ctx || !ctx.container) return;

    ctx.container.querySelectorAll("[data-action]").forEach((el) => {
      el.addEventListener("click", async () => {
        const action = el.dataset.action;

        if (action === "set-mode" && ctx.isAdmin) {
          await patchState({ mode: el.dataset.mode });
        } else if (action === "set-board" && ctx.isAdmin) {
          await patchState({ boardType: el.dataset.board });
        } else if (action === "set-create-mode" && ctx.isAdmin) {
          await patchState({ createMode: el.dataset.create });
        } else if (action === "go-phase" && ctx.isAdmin) {
          const nextPhase = el.dataset.phase;
          if (nextPhase === "ready") {
            const players = Object.keys(roomData?.players || {});
            if (!allPlayersReady(players, state?.customizations)) return;
          }
          await patchState({ phase: nextPhase });
        } else if (action === "open-picker") {
          const pName = el.dataset.player;
          if (pName !== ctx.playerName) return;
          openPicker = { playerName: pName, kind: el.dataset.kind };
          render();
        } else if (action === "close-picker") {
          openPicker = null;
          render();
        } else if (action === "pick-variant") {
          const kind = el.dataset.kind;
          const variantId = Number(el.dataset.variant) || 0;
          const base = state?.customizations?.[ctx.playerName] || { house: 0, city: 0, ready: false };
          await ctx.roomRef.child(`catanState/customizations/${ctx.playerName}`).update({
            [kind]: variantId,
            ready: false
          });
        } else if (action === "toggle-ready") {
          const pName = el.dataset.player;
          if (pName !== ctx.playerName) return;
          const current = Boolean(state?.customizations?.[pName]?.ready);
          if (!current) openPicker = null;
          await ctx.roomRef.child(`catanState/customizations/${pName}/ready`).set(!current);
        }
      });
    });
  }

  function mount(context) {
    ctx = context;
    initInFlight = false;
    openPicker = null;

    roomListener = ctx.roomRef.on("value", async (snap) => {
      const data = snap.val();
      if (!data) return;
      roomData = data;

      if (!data.catanState) {
        await ensureState(data);
        return;
      }

      const players = Object.keys(data.players || {});
      const customizations = { ...(data.catanState.customizations || {}) };
      players.forEach((name) => {
        if (!customizations[name]) {
          customizations[name] = { house: 0, city: 0, ready: false };
        }
      });

      state = {
        ...data.catanState,
        customizations
      };

      render();
    });
  }

  function destroy() {
    if (ctx && roomListener) ctx.roomRef.off("value", roomListener);
    roomListener = null;
    roomData = null;
    state = null;
    openPicker = null;
    initInFlight = false;
    ctx = null;
  }

  return { mount, destroy };
})();