window.MesaCatanPieces = window.MesaCatanPieces || { houses: [], cities: [] };
window.MesaCatanPieces.cities[6] = {
  id: 6,
  name: "Aguja",
  render: (fill, stroke = "#0f172a") => `<svg viewBox="0 0 48 48" width="40" height="40" fill="${fill}" stroke="${stroke}" stroke-width="1.5"><polygon points="16,4 24,40 8,40"/><polygon points="34,12 42,40 26,40"/></svg>`
};