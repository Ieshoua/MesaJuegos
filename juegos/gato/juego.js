window.MesaGames = window.MesaGames || {};

window.MesaGames.gato = (() => {
  const LINES = [
    [0, 1, 2], [3, 4, 5], [6, 7, 8],
    [0, 3, 6], [1, 4, 7], [2, 5, 8],
    [0, 4, 8], [2, 4, 6]
  ];

  let ctx = null;
  let roomListener = null;
  let state = null;
  let players = {};

  function checkWinner(board) {
    for (const [a, b, c] of LINES) {
      if (board[a] && board[a] === board[b] && board[a] === board[c]) {
        return board[a];
      }
    }
    return board.every(Boolean) ? "EMPATE" : null;
  }

  async function playCell(index) {
    if (!ctx || !state) return;
    if (state.winner) return;
    if (state.turn !== ctx.playerName) {
      if (ctx.statusEl) ctx.statusEl.textContent = `Turno de ${state.turn}.`;
      return;
    }

    const board = [...(state.board || Array(9).fill(""))];
    if (board[index]) return;

    const symbols = state.symbols || {};
    const mySymbol = symbols[ctx.playerName] || "X";
    board[index] = mySymbol;

    const winnerSymbol = checkWinner(board);
    const names = Object.keys(players);
    const nextTurn = names.find(n => n !== ctx.playerName) || ctx.playerName;

    await ctx.roomRef.update({
      status: winnerSymbol ? "waiting" : "playing",
      gameState: {
        ...state,
        board,
        turn: nextTurn,
        winner: winnerSymbol
      }
    });
  }

  async function resetRound() {
    if (!ctx || !ctx.isAdmin || !state) return;
    const names = Object.keys(players);
    await ctx.roomRef.update({
      status: "waiting",
      matchStarted: false,
      gameState: {
        board: Array(9).fill(""),
        turn: names[0] || ctx.playerName,
        symbols: state.symbols || { [ctx.playerName]: "X" },
        winner: null
      }
    });
  }

  function render() {
    if (!ctx || !state) return;
    const board = state.board || Array(9).fill("");
    const symbols = state.symbols || {};
    const mySymbol = symbols[ctx.playerName] || "?";

    ctx.container.innerHTML = `
      <div class="gato-panel">
        <div style="margin-bottom:12px;font-size:0.95rem;">
          Tú eres <strong>${mySymbol}</strong> · Turno: <strong>${state.turn || "-"}</strong>
        </div>
        <div id="ttt-grid" style="display:grid;grid-template-columns:repeat(3,90px);gap:8px;justify-content:center;">
          ${board.map((val, idx) => `
            <button type="button" data-idx="${idx}"
              style="width:90px;height:90px;font-size:2.2rem;font-weight:700;border-radius:12px;
              border:2px solid #334155;background:#1e293b;color:${val === "X" ? "#38bdf8" : "#f43f5e"};cursor:pointer;">
              ${val}
            </button>`).join("")}
        </div>
        ${ctx.isAdmin ? `
          <button id="ttt-reset" type="button" class="btn btn-secondary" style="margin-top:14px;width:100%;">
            Reiniciar ronda (Admin)
          </button>
        ` : ""}
      </div>
    `;

    ctx.container.querySelectorAll("#ttt-grid button").forEach(btn => {
      btn.addEventListener("click", () => playCell(Number(btn.dataset.idx)));
    });
    const resetBtn = ctx.container.querySelector("#ttt-reset");
    if (resetBtn) resetBtn.addEventListener("click", resetRound);

    if (ctx.statusEl) {
      if (state.winner === "EMPATE") ctx.statusEl.textContent = "¡Empate!";
      else if (state.winner) ctx.statusEl.textContent = `¡Ganó ${state.winner}!`;
      else ctx.statusEl.textContent = state.turn === ctx.playerName ? "Te toca jugar." : `Esperando a ${state.turn}...`;
    }
  }

  function mount(context) {
    ctx = context;
    roomListener = ctx.roomRef.on("value", (snap) => {
      const data = snap.val() || {};
      players = data.players || {};
      const names = Object.keys(players);
      const defaultSymbols = {};
      names.forEach((n, i) => { defaultSymbols[n] = i === 0 ? "X" : "O"; });

      state = data.gameState || {
        board: Array(9).fill(""),
        turn: names[0] || ctx.playerName,
        symbols: defaultSymbols,
        winner: null
      };
      render();
    });
  }

  function destroy() {
    if (ctx && roomListener) ctx.roomRef.off("value", roomListener);
    roomListener = null;
    state = null;
    players = {};
    ctx = null;
  }

  return { mount, destroy };
})();