window.MesaCatanPieces = window.MesaCatanPieces || { houses: [], cities: [] };
window.MesaCatanPieces.cities[1] = {
  id: 1,
  name: "Ciudadela",
  render: (fill, stroke = "#0f172a") => `<svg viewBox="0 0 48 48" width="40" height="40" fill="${fill}" stroke="${stroke}" stroke-width="1.5"><path d="M8 40V14h6v5h6v-5h8v5h6v-5h6v26H8z"/></svg>`
};