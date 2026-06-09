// ─── Cálculo de aduana Chile ──────────────────────────────────────
// Base: valor CIF (Cost + Insurance + Freight) en CLP.
// TLC Chile-China (vigente desde oct 2006): Ad Valorem = 0% para la mayoría de productos.
// Tasa MFN general (sin TLC): 6% sobre CIF.
// IVA importación: 19% sobre (CIF + Ad Valorem) — siempre aplica.
// Nota: compras ≤ USD 41 CIF por courier/postal a personas naturales: exentas.
// Nota 2: la tasa de despacho aduanero (0.5% CIF) fue eliminada en 2013 — ya NO aplica.
export const calcAduana = ({ productoCLP, fleteCLP, seguroCLP, adValoremPct = 0 }) => {
  const cif       = (productoCLP || 0) + (fleteCLP || 0) + (seguroCLP || 0)
  const adValorem = Math.round(cif * (adValoremPct / 100))
  const ivaImp    = Math.round((cif + adValorem) * 0.19)
  const total     = adValorem + ivaImp
  return { cif, adValorem, ivaImp, total }
}
