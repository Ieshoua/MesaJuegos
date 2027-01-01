window.MesaCatanPieces = window.MesaCatanPieces || { houses: [], cities: [] };
window.MesaCatanPieces.cities[0] = {
  id: 0,
  name: "Clásica",
  render: (fill, stroke = "#0f172a") => `<svg viewBox="0 0 48 48" width="40" height="40" fill="${fill}" stroke="${stroke}" stroke-width="1.5"><path d="M6 40V22l12-10 10 8v20H6zm24 0V14l6-6 6 6v26H30z"/></svg>`
};