window.MesaCatanPieces = window.MesaCatanPieces || { houses: [], cities: [] };
window.MesaCatanPieces.houses[1] = {
  id: 1,
  name: "Torre",
  render: (fill, stroke = "#0f172a") => `<svg viewBox="0 0 48 48" width="40" height="40" fill="${fill}" stroke="${stroke}" stroke-width="1.5"><rect x="15" y="12" width="18" height="28" rx="2"/><polygon points="12,14 24,5 36,14"/></svg>`
};