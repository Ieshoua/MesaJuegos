window.MesaDado = (() => {
  const PALETTES = {
    white:  { bg: "#f8fafc", pip: "#0f172a" },
    black:  { bg: "#1e293b", pip: "#f8fafc" },
    red:    { bg: "#ef4444", pip: "#ffffff" },
    blue:   { bg: "#3b82f6", pip: "#ffffff" },
    green:  { bg: "#22c55e", pip: "#0f172a" },
    yellow: { bg: "#eab308", pip: "#0f172a" },
    purple: { bg: "#a855f7", pip: "#ffffff" },
    orange: { bg: "#f97316", pip: "#ffffff" }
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

  let overlayEl = null;
  let sceneEl = null;
  let cubeEl = null;
  let labelEl = null;
  let rollBtnEl = null;
  let currentSpin = { x: 0, y: 0 };
  let activeTimer = null;
  let cancelPending = null;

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

  function ensureDom() {
    if (overlayEl) return;
    overlayEl = document.createElement("div");
    overlayEl.className = "mesa-dado-overlay";
    overlayEl.innerHTML = `
      <div class="mesa-dado-box">
        <div class="mesa-dado-scene">
          <div class="mesa-dado-cube">${buildFaces()}</div>
        </div>
        <div class="mesa-dado-label">Presiona el dado para girar</div>
        <button type="button" class="mesa-dado-btn">Girar dado</button>
      </div>
    `;
    document.body.appendChild(overlayEl);
    sceneEl = overlayEl.querySelector(".mesa-dado-scene");
    cubeEl = overlayEl.querySelector(".mesa-dado-cube");
    labelEl = overlayEl.querySelector(".mesa-dado-label");
    rollBtnEl = overlayEl.querySelector(".mesa-dado-btn");
  }

  function resolvePalette(color) {
    if (!color) return PALETTES.white;
    const key = String(color).toLowerCase();
    if (PALETTES[key]) return PALETTES[key];
    return { bg: color, pip: "#ffffff" };
  }

  function cerrar() {
    if (activeTimer) {
      clearTimeout(activeTimer);
      activeTimer = null;
    }
    if (rollBtnEl) {
      rollBtnEl.onclick = null;
      rollBtnEl.disabled = false;
    }
    if (sceneEl) {
      sceneEl.onclick = null;
    }
    if (overlayEl) {
      overlayEl.classList.remove("is-open");
    }
    if (typeof cancelPending === "function") {
      const fn = cancelPending;
      cancelPending = null;
      fn();
    }
  }

  function tirar({
    value = 1,
    color = "white",
    caption = "Resultado",
    duration = 1800,
    holdMs = 5000,
    requireClick = true
  } = {}) {
    ensureDom();
    cerrar();

    const safeValue = Math.min(6, Math.max(1, Number(value) || 1));
    const palette = resolvePalette(color);

    cubeEl.style.setProperty("--dado-bg", palette.bg);
    cubeEl.style.setProperty("--dado-pip", palette.pip);
    labelEl.textContent = requireClick
      ? `${caption} · Presiona el dado para iniciar`
      : caption;

    overlayEl.classList.add("is-open");

    return new Promise((resolve) => {
      let started = false;
      let finished = false;

      const finish = (res) => {
        if (finished) return;
        finished = true;
        cancelPending = null;
        resolve(res);
      };

      cancelPending = () => finish(null);

      const startSpin = () => {
        if (started || finished) return;
        started = true;
        rollBtnEl.onclick = null;
        sceneEl.onclick = null;
        rollBtnEl.disabled = true;
        labelEl.textContent = "Girando...";

        const [tx, ty] = FACE_ROTATIONS[safeValue];
        currentSpin.x += 360 * 4;
        currentSpin.y += 360 * 4;

        const finalX = Math.round(currentSpin.x / 360) * 360 + tx;
        const finalY = Math.round(currentSpin.y / 360) * 360 + ty;
        currentSpin = { x: finalX, y: finalY };

        cubeEl.style.transition = `transform ${duration}ms cubic-bezier(0.16, 1, 0.3, 1)`;
        requestAnimationFrame(() => {
          requestAnimationFrame(() => {
            cubeEl.style.transform = `rotateX(${finalX}deg) rotateY(${finalY}deg)`;
          });
        });

        activeTimer = setTimeout(() => {
          labelEl.textContent = `${caption}: ${safeValue}`;
          activeTimer = setTimeout(() => {
            activeTimer = null;
            if (overlayEl) overlayEl.classList.remove("is-open");
            rollBtnEl.disabled = false;
            finish(safeValue);
          }, holdMs);
        }, duration);
      };

      rollBtnEl.disabled = false;
      rollBtnEl.onclick = startSpin;
      sceneEl.onclick = startSpin;

      if (!requireClick) {
        startSpin();
      }
    });
  }

  return { tirar, cerrar, palettes: Object.keys(PALETTES) };
})();