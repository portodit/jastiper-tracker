import { db, iphoneModelsTable, iphoneColorVariantsTable } from "@workspace/db";
import { isNotNull } from "drizzle-orm";

export interface ProjectedPriceResolver {
  /** Harga proyeksi jual untuk satu item unit (rupiah penuh). */
  priceOfItem(itemName: string | null | undefined, variantId: number | null | undefined): number | null;
}

const norm = (s: string | null | undefined) => (s || "").toLowerCase().replace(/\s+/g, " ").trim();

/**
 * Memetakan item unit ke harga proyeksi jual (iphone_models.projected_price).
 * Cocokkan lewat variant (iphone_id) dulu, lalu fallback ke nama item yang
 * sama persis dengan full_name varian warna.
 */
export async function buildProjectedPriceResolver(): Promise<ProjectedPriceResolver> {
  const models = await db
    .select({ id: iphoneModelsTable.id, projectedPrice: iphoneModelsTable.projectedPrice })
    .from(iphoneModelsTable)
    .where(isNotNull(iphoneModelsTable.projectedPrice));
  const priceByModel = new Map(models.map(m => [m.id, m.projectedPrice ?? null]));

  const variants = await db
    .select({ id: iphoneColorVariantsTable.id, modelId: iphoneColorVariantsTable.modelId, fullName: iphoneColorVariantsTable.fullName })
    .from(iphoneColorVariantsTable);
  const modelByVariant = new Map(variants.map(v => [v.id, v.modelId ?? null]));
  const modelByName = new Map<string, number | null>();
  for (const v of variants) {
    const key = norm(v.fullName);
    if (!modelByName.has(key)) modelByName.set(key, v.modelId ?? null);
  }

  return {
    priceOfItem(itemName, variantId) {
      let modelId: number | null | undefined;
      if (variantId) {
        modelId = modelByVariant.get(variantId);
      }
      if (modelId == null) {
        const key = norm(itemName);
        if (!key) return null;
        modelId = modelByName.get(key);
        if (modelId == null) return null;
      }
      const price = priceByModel.get(modelId);
      return price ?? null;
    },
  };
}
