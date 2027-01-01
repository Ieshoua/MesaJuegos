window.MesaCatanPieces = window.MesaCatanPieces || { houses: [], cities: [] };
window.MesaCatanPieces.cities[7] = {
  id: 7,
  name: "Corona",
  render: (fill, stroke = "#0f172a") => `<svg viewBox="0 0 48 48" width="40" height="40" fill="${fill}" stroke="${stroke}" stroke-width="1.5"><path d="M6 38l4-22 10 10 4-18 4 18 10-10 4 22H6z"/></svg>`
};