window.MesaCatanPieces = window.MesaCatanPieces || { houses: [], cities: [] };
window.MesaCatanPieces.cities[5] = {
  id: 5,
  name: "Escalonada",
  render: (fill, stroke = "#0f172a") => `<svg viewBox="0 0 48 48" width="40" height="40" fill="${fill}" stroke="${stroke}" stroke-width="1.5"><path d="M6 40v-9h10v-9h10v-9h16v27H6z"/></svg>`
};