export interface IphoneModelLite {
  id: number;
  series: string;
  variant: string;
  storage: string;
  projectedPrice: number | null;
}

export interface VariantLite {
  id: number;
  modelId: number | null;
  fullName: string;
}

const norm = (s: string) => (s || "").toLowerCase().replace(/\s+/g, " ").trim();

export function modelLabel(m: { series: string; variant: string; storage: string }): string {
  return `${m.series} ${m.variant} ${m.storage}`;
}

/**
 * Memetakan item unit ("iPhone 13 Basic 128Gb Pink") ke model+storage ("iPhone 13 Basic 128GB").
 * Varian warna lebih dulu karena fullName persis sama dengan nama item unit,
 * lalu fallback ke pencocokan awalan label model.
 */
export function buildProjectedPriceResolver(models: IphoneModelLite[], variants: VariantLite[]) {
  const modelById = new Map(models.map(m => [m.id, m]));
  const variantByName = new Map(variants.map(v => [norm(v.fullName), v.modelId]));
  const variantById = new Map(variants.map(v => [v.id, v.modelId]));
  const labelsByLength = models
    .map(m => ({ id: m.id, label: norm(modelLabel(m)) }))
    .filter(m => m.label.length > 0)
    .sort((a, b) => b.label.length - a.label.length);

  const resolveByName = (itemName: string): number | null => {
    const n = norm(itemName);
    if (!n) return null;
    const exact = variantByName.get(n);
    if (exact) return exact;
    const hit = labelsByLength.find(m => n.startsWith(m.label));
    if (hit) return hit.id;
    const loose = labelsByLength.find(m => m.label.startsWith(n));
    return loose ? loose.id : null;
  };

  const resolve = (itemName: string, variantId?: number | null): number | null => {
    if (variantId) {
      const viaVariant = variantById.get(variantId);
      if (viaVariant) return viaVariant;
    }
    return resolveByName(itemName);
  };

  const priceOf = (modelId: number | null): number | null =>
    modelId ? modelById.get(modelId)?.projectedPrice ?? null : null;

  return { resolve, priceOf, modelById };
}
