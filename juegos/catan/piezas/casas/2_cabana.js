window.MesaCatanPieces = window.MesaCatanPieces || { houses: [], cities: [] };
window.MesaCatanPieces.houses[2] = {
  id: 2,
  name: "Cabaña",
  render: (fill, stroke = "#0f172a") => `<svg viewBox="0 0 48 48" width="40" height="40" fill="${fill}" stroke="${stroke}" stroke-width="1.5"><polygon points="24,10 42,38 6,38"/></svg>`
};