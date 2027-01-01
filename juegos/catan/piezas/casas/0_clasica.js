window.MesaCatanPieces = window.MesaCatanPieces || { houses: [], cities: [] };
window.MesaCatanPieces.houses[0] = {
  id: 0,
  name: "Clásica",
  render: (fill, stroke = "#0f172a") => `<svg viewBox="0 0 48 48" width="40" height="40" fill="${fill}" stroke="${stroke}" stroke-width="1.5"><polygon points="24,8 40,22 36,22 36,40 12,40 12,22 8,22"/></svg>`
};