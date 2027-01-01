window.MesaCatanPieces = window.MesaCatanPieces || { houses: [], cities: [] };
window.MesaCatanPieces.cities[2] = {
  id: 2,
  name: "Doble Torre",
  render: (fill, stroke = "#0f172a") => `<svg viewBox="0 0 48 48" width="40" height="40" fill="${fill}" stroke="${stroke}" stroke-width="1.5"><rect x="8" y="10" width="12" height="30"/><rect x="28" y="10" width="12" height="30"/><rect x="18" y="24" width="12" height="16"/></svg>`
};