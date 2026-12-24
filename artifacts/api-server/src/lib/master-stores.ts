import { db, masterStoresTable } from "@workspace/db";
import { and, eq, sql } from "drizzle-orm";

export type StoreType = "offline" | "online" | "sent_hp";

export const STORE_TYPES: StoreType[] = ["offline", "online", "sent_hp"];

/**
 * Normalisasi nama seller: tanpa spasi/terminal yang excess dan tanpa tanda baca
 * di akhir. "UNITECH SDN BHD." dan "unitech sdn bhd" dianggap seller yang sama.
 */
const normalizedName = sql`lower(regexp_replace(btrim(${masterStoresTable.name}), '[.,\\- ]+$', ''))`;

/**
 * Simpan nama store/seller ke master data tanpa membuat duplikat.
 * Uniqueness per tipe dan case-insensitive, jadi "unitech sdn bhd" dan
 * "UNITECH SDN BHD." untuk seller yang sama tidak jadi dua baris.
 */
export async function ensureStore(name: string, type: StoreType, country?: string | null) {
  const cleanName = name.trim();
  if (!cleanName) return null;

  const match = and(
    eq(masterStoresTable.type, type),
    sql`${normalizedName} = lower(regexp_replace(btrim(${cleanName}), '[.,\\- ]+$', ''))`,
  );

  const existing = await db.select().from(masterStoresTable).where(match).limit(1);
  if (existing.length > 0) return { store: existing[0], created: false };

  try {
    const [row] = await db
      .insert(masterStoresTable)
      .values({ name: cleanName, type, country: country ?? null })
      .returning();
    return { store: row, created: true };
  } catch (err) {
    // Insert paralel bentrok dengan unique index — ambil baris yang sudah ada.
    const again = await db.select().from(masterStoresTable).where(match).limit(1);
    if (again.length > 0) return { store: again[0], created: false };
    throw err;
  }
}
