import { pgTable, serial, text, integer, boolean, date, numeric, jsonb } from "drizzle-orm/pg-core";
import { createInsertSchema } from "drizzle-zod";
import { iphoneColorVariantsTable } from "./iphone-models";

export const costItemsTable = pgTable("cost_items", {
  id: serial("id").primaryKey(),
  batchId: integer("batch_id").notNull(),
  unitId: integer("unit_id"),
  unitIds: jsonb("unit_ids").$type<number[]>(), // array of unit IDs for pajak items (up to 2)
  individuId: integer("individu_id"),
  category: text("category").notNull(),
  itemName: text("item_name").notNull(),
  amount: integer("amount").notNull().default(0),
  quantity: integer("quantity").notNull().default(1),
  paidAmount: integer("paid_amount").notNull().default(0),
  isPaid: boolean("is_paid").notNull().default(false),
  paidDate: date("paid_date"),
  currency: text("currency").notNull().default("IDR"),
  exchangeRate: numeric("exchange_rate", { precision: 10, scale: 2 }).notNull().default("1"),
  originalAmount: integer("original_amount"),
  imei: text("imei"),
  color: text("color"),
  series: text("series"),
  unitAmounts: jsonb("unit_amounts").$type<Record<number, number>>(), // per-unit amounts for custom division
  storeSource: text("store_source"), // which store the unit was purchased from (e.g. AIHUISHOU, DASHATOU)
  country: text("country"), // negara ongkir luar negeri (kategori ongkir_cina)
  note: text("note"), // catatan per item (mis. "tidak perlu ganti housing")
  iphoneId: integer("iphone_id").references(() => iphoneColorVariantsTable.id, { onDelete: "set null" }),
  companionId: integer("companion_id"), // pemilik unit: NULL = milik jastiper, isi = id kawan jastiper
});

export const insertCostItemSchema = createInsertSchema(costItemsTable).omit({
  id: true,
});

export type CostItem = typeof costItemsTable.$inferSelect;
export type InsertCostItem = typeof insertCostItemSchema;
