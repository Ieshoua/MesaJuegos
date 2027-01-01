// juegos/catalogo.js
window.MesaCatalogo = [
  //formas y colores
  {
    id: "formas_y_colores",
    name: "Formas y Colores",
    tagline: "128 fichas, filas y columnas por atributo",
    minPlayers: 2,
    maxPlayers: 8,
    script: "juegos/formas_y_colores/juego.js",
    style: "juegos/formas_y_colores/estilo.css",
    cardCss: "juegos/formas_y_colores/tarjeta.css",
    card: {
      badge: "2–8 Jug.",
      accent: "#38bdf8",
      accentSoft: "rgba(56, 189, 248, 0.18)",
      icon: "◈"
    },
    renderPreview: () => `
      <div class="game-card-anim formas-preview" aria-hidden="true">
        <div class="formas-mini-row">
          <svg class="f-pop f1" viewBox="0 0 24 24"><circle cx="12" cy="12" r="9" fill="#ef4444"/></svg>
          <svg class="f-pop f2" viewBox="0 0 24 24"><rect x="4" y="4" width="16" height="16" rx="3" fill="#f97316"/></svg>
          <svg class="f-pop f3" viewBox="0 0 24 24"><polygon points="12,3 21,20 3,20" fill="#eab308"/></svg>
          <svg class="f-pop f4" viewBox="0 0 24 24"><polygon points="12,2 22,12 12,22 2,12" fill="#22c55e"/></svg>
          <svg class="f-pop f5" viewBox="0 0 24 24"><polygon points="12,2 21,9 18,20 6,20 3,9" fill="#06b6d4"/></svg>
          <svg class="f-pop f6" viewBox="0 0 24 24"><polygon points="12,2 20,7 20,17 12,22 4,17 4,7" fill="#3b82f6"/></svg>
          <svg class="f-pop f7" viewBox="0 0 24 24"><polygon points="12,2 14.9,8.6 22,9.3 16.5,14 18.2,21 12,17.3 5.8,21 7.5,14 2,9.3 9.1,8.6" fill="#a855f7"/></svg>
          <svg class="f-pop f8" viewBox="0 0 24 24"><path d="M9 3h6v6h6v6h-6v6H9v-6H3V9h6z" fill="#ec4899"/></svg>
        </div>
      </div>
    `
  },
  //GATO
  {
    id: "gato",
    name: "3 en Raya",
    tagline: "Partidas rápidas X vs O por turnos",
    minPlayers: 2,
    maxPlayers: 2,
    script: "juegos/gato/juego.js",
    style: "juegos/gato/estilo.css",
    cardCss: "juegos/gato/tarjeta.css",
    card: {
      badge: "Rápido",
      accent: "#2ecc71",
      accentSoft: "rgba(46, 204, 113, 0.18)",
      icon: "✕"
    },
    renderPreview: () => `
      <div class="game-card-anim ttt-preview" aria-hidden="true">
        <div class="ttt-mini-grid">
          <span class="ttt-m m1">X</span>
          <span class="ttt-m m2">O</span>
          <span class="ttt-m"></span>
          <span class="ttt-m"></span>
          <span class="ttt-m m3">X</span>
          <span class="ttt-m m4">O</span>
          <span class="ttt-m"></span>
          <span class="ttt-m"></span>
          <span class="ttt-m m5">X</span>
        </div>
      </div>
    `
  },
  //SERPIENTES Y ESCALERAS
  {
    id: "serpientes_y_escaleras",
    name: "Serpientes y Escaleras",
    tagline: "Carrera de dados hasta la casilla 100",
    minPlayers: 2,
    maxPlayers: 8,
    script: "juegos/serpientes_y_escaleras/juego.js",
    style: "juegos/serpientes_y_escaleras/estilo.css",
    cardCss: "juegos/serpientes_y_escaleras/tarjeta.css",
    card: {
      badge: "2–8 Jug.",
      accent: "#f59e0b",
      accentSoft: "rgba(245, 158, 11, 0.18)",
      icon: "🐍"
    },
    renderPreview: () => `
      <div class="game-card-anim se-preview" aria-hidden="true">
        <svg class="se-card-svg" viewBox="0 0 220 76" preserveAspectRatio="none">
          <!-- Escalera subiendo -->
          <g class="se-ladder-group">
            <line x1="152" y1="66" x2="170" y2="10" stroke="#4ade80" stroke-width="4" stroke-linecap="round" />
            <line x1="176" y1="66" x2="194" y2="10" stroke="#4ade80" stroke-width="4" stroke-linecap="round" />
            <line x1="156" y1="54" x2="180" y2="54" stroke="#86efac" stroke-width="2.5" />
            <line x1="160" y1="40" x2="184" y2="40" stroke="#86efac" stroke-width="2.5" />
            <line x1="164" y1="26" x2="188" y2="26" stroke="#86efac" stroke-width="2.5" />
          </g>

          <!-- Cuerpo de serpiente ondulado bajando -->
          <path
            class="se-snake-body"
            d="M 34 8 C 66 18, 22 32, 58 44 C 86 53, 44 64, 78 70"
            fill="none"
            stroke="#ef4444"
            stroke-width="10"
            stroke-linecap="round"
          />
          <path
            class="se-snake-pattern"
            d="M 34 8 C 66 18, 22 32, 58 44 C 86 53, 44 64, 78 70"
            fill="none"
            stroke="#fde047"
            stroke-width="4"
            stroke-dasharray="6 10"
            stroke-linecap="round"
          />
          <circle class="se-snake-head" cx="78" cy="70" r="7" fill="#dc2626" />
        </svg>
      </div>
    `
  },
  {
  id: "catan",
  name: "Catan",
  tagline: "Colonos, dados y recursos en isla hexagonal",
  minPlayers: 2,
  maxPlayers: 6,
  script: "juegos/catan/juego.js",
  style: "juegos/catan/estilo.css",
  cardCss: "juegos/catan/tarjeta.css",
  card: {
    badge: "2–6 Jug.",
    accent: "#e5b964",
    accentSoft: "rgba(229, 185, 100, 0.18)",
    icon: "⬢"
  },
  renderPreview: () => `
      <div class="game-card-anim catan-preview" aria-hidden="true">
        <svg class="catan-card-svg" viewBox="0 0 220 76" preserveAspectRatio="none">
          <polygon class="catan-hex catan-hex-1" points="40,38 55,18 85,18 100,38 85,58 55,58" fill="#166534" stroke="#0f172a" stroke-width="1.5"/>
          <polygon class="catan-hex catan-hex-2" points="85,18 100,0 130,0 145,18 130,38 100,38" fill="#eab308" stroke="#0f172a" stroke-width="1.5"/>
          <polygon class="catan-hex catan-hex-3" points="100,38 115,18 145,18 160,38 145,58 115,58" fill="#64748b" stroke="#0f172a" stroke-width="1.5"/>
          <polygon class="catan-hex catan-hex-4" points="55,58 70,38 100,38 115,58 100,76 70,76" fill="#b45309" stroke="#0f172a" stroke-width="1.5"/>
          <line class="catan-road" x1="70" y1="48" x2="110" y2="28" stroke="#ef4444" stroke-width="4" stroke-linecap="round" stroke-dasharray="12 8"/>
          <circle cx="100" cy="38" r="6" fill="#3b82f6" stroke="#fff" stroke-width="1.5"/>
        </svg>
      </div>
    `
  }
];