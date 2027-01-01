window.MesaCatanPieces = window.MesaCatanPieces || { houses: [], cities: [] };
window.MesaCatanPieces.houses[5] = {
  id: 5,
  name: "Búnker",
  render: (fill, stroke = "#0f172a") => `<svg viewBox="0 0 48 48" width="40" height="40" fill="${fill}" stroke="${stroke}" stroke-width="1.5"><polygon points="10,20 18,12 30,12 38,20 38,40 10,40"/></svg>`
};