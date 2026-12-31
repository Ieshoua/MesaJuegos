window.MesaDado = (() => {
  const PALETTES = {
    gray:   { bg: "#475569", pip: "#cbd5e1", ring: "#475569", glow: "none" },
    white:  { bg: "#f8fafc", pip: "#0f172a", ring: "#f8fafc", glow: "0 0 22px rgba(248, 250, 252, 0.35)" },
    black:  { bg: "#1e293b", pip: "#f8fafc", ring: "#94a3b8", glow: "0 0 22px rgba(148, 163, 184, 0.35)" },
    red:    { bg: "#ef4444", pip: "#ffffff", ring: "#ef4444", glow: "0 0 24px rgba(239, 68, 68, 0.45)" },
    blue:   { bg: "#3b82f6", pip: "#ffffff", ring: "#3b82f6", glow: "0 0 24px rgba(59, 130, 246, 0.45)" },
    green:  { bg: "#22c55e", pip: "#0f172a", ring: "#22c55e", glow: "0 0 24px rgba(34, 197, 94, 0.45)" },
    yellow: { bg: "#eab308", pip: "#0f172a", ring: "#eab308", glow: "0 0 24px rgba(234, 179, 8, 0.45)" },
    purple: { bg: "#a855f7", pip: "#ffffff", ring: "#a855f7", glow: "0 0 24px rgba(168, 85, 247, 0.45)" },
    orange: { bg: "#f97316", pip: "#ffffff", ring: "#f97316", glow: "0 0 24px rgba(249, 115, 22, 0.45)" }
  };

  const PIP_MAPS = {
    1: [4],
    2: [2, 6],
    3: [2, 4, 6],
    4: [0, 2, 6, 8],
    5: [0, 2, 4, 6, 8],
    6: [0, 2, 3, 5, 6, 8]
  };

  const FACE_ROTATIONS = {
    1: [0, 0],
    6: [0, 180],
    3: [0, -90],
    4: [0, 90],
    5: [-90, 0],
    2: [90, 0]
  };

  let hostEl = null;
  let boxEl = null;
  let sceneEl = null;
  let cubeEl = null;
  let labelEl = null;
  let btnEl = null;
  let currentSpin = { x: 0, y: 0 };
  let activeTimer = null;
  let cancelPending = null;
  let onRollCallback = null;
  let isSpinning = false;

  function buildFaces() {
    const order = [1, 6, 3, 4, 5, 2];
    return order
      .map((faceNum) => {
        const active = new Set(PIP_MAPS[faceNum]);
        const pips = Array.from({ length: 9 }, (_, i) =>
          `<span class="mesa-dado-pip ${active.has(i) ? "is-on" : ""}"></span>`
        ).join("");
        return `<div class="mesa-dado-face face-${faceNum}">${pips}</div>`;
      })
      .join("");
  }

  function resolvePalette(color, activeTurn) {
    if (!activeTurn) return PALETTES.gray;
    const key = String(color || "white").toLowerCase();
    return PALETTES[key] || PALETTES.white;
  }

  function montar(container, { onRoll } = {}) {
    desmontar();
    hostEl = container;
    onRollCallback = typeof onRoll === "function" ? onRoll : null;
    if (!hostEl) return;

    hostEl.innerHTML = `
      <div class="mesa-dado-inline is-idle">
        <div class="mesa-dado-scene is-disabled" aria-label="Dado 3D">
          <div class="mesa-dado-cube">${buildFaces()}</div>
        </div>
        <div class="mesa-dado-label">Esperando turno...</div>
        <button type="button" class="mesa-dado-btn" disabled>Tirar dado</button>
      </div>
    `;

    boxEl = hostEl.querySelector(".mesa-dado-inline");
    sceneEl = hostEl.querySelector(".mesa-dado-scene");
    cubeEl = hostEl.querySelector(".mesa-dado-cube");
    labelEl = hostEl.querySelector(".mesa-dado-label");
    btnEl = hostEl.querySelector(".mesa-dado-btn");

    const trigger = () => {
      if (isSpinning || !onRollCallback) return;
      onRollCallback();
    };
    sceneEl.onclick = trigger;
    btnEl.onclick = trigger;

    configurarTurno({ activeTurn: false, color: "gray", label: "Esperando turno...", disabled: true });
  }

  function configurarTurno({ activeTurn = false, color = "white", label = "", disabled = true } = {}) {
    if (!boxEl || !cubeEl || !labelEl || !btnEl || !sceneEl) return;
    const palette = resolvePalette(color, activeTurn);

    boxEl.classList.toggle("is-idle", !activeTurn);
    boxEl.style.setProperty("--dado-ring", palette.ring);
    boxEl.style.setProperty("--dado-glow", palette.glow);
    cubeEl.style.setProperty("--dado-bg", palette.bg);
    cubeEl.style.setProperty("--dado-pip", palette.pip);

    if (label) labelEl.textContent = label;
    const lock = disabled || isSpinning;
    btnEl.disabled = lock;
    sceneEl.classList.toggle("is-disabled", lock);
  }

  function girar({ value = 1, color = "white", caption = "Resultado", duration = 1400, holdMs = 1500 } = {}) {
    if (!cubeEl || !labelEl) return Promise.resolve(value);
    cancelarGiro();

    isSpinning = true;
    configurarTurno({ activeTurn: true, color, label: "Girando...", disabled: true });

    const safeValue = Math.min(6, Math.max(1, Number(value) || 1));
    const [tx, ty] = FACE_ROTATIONS[safeValue];
    currentSpin.x += 360 * 3;
    currentSpin.y += 360 * 3;
    const finalX = Math.round(currentSpin.x / 360) * 360 + tx;
    const finalY = Math.round(currentSpin.y / 360) * 360 + ty;
    currentSpin = { x: finalX, y: finalY };

    cubeEl.style.transition = `transform ${duration}ms cubic-bezier(0.16, 1, 0.3, 1)`;
    requestAnimationFrame(() => {
      requestAnimationFrame(() => {
        if (cubeEl) cubeEl.style.transform = `rotateX(${finalX}deg) rotateY(${finalY}deg)`;
      });
    });

    return new Promise((resolve) => {
      let done = false;
      const finish = (res) => {
        if (done) return;
        done = true;
        isSpinning = false;
        cancelPending = null;
        resolve(res);
      };
      cancelPending = () => finish(null);

      activeTimer = setTimeout(() => {
        if (labelEl) labelEl.textContent = `${caption}: ${safeValue}`;
        activeTimer = setTimeout(() => {
          activeTimer = null;
          finish(safeValue);
        }, holdMs);
      }, duration);
    });
  }

  function cancelarGiro() {
    if (activeTimer) {
      clearTimeout(activeTimer);
      activeTimer = null;
    }
    isSpinning = false;
    if (typeof cancelPending === "function") {
      const fn = cancelPending;
      cancelPending = null;
      fn();
    }
  }

  function cerrar() {
    cancelarGiro();
  }

  function desmontar() {
    cancelarGiro();
    onRollCallback = null;
    hostEl = boxEl = sceneEl = cubeEl = labelEl = btnEl = null;
  }

  return { montar, configurarTurno, girar, cerrar, desmontar, palettes: Object.keys(PALETTES) };
})();