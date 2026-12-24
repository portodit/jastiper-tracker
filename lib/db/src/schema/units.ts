import { pgTable, serial, text, integer, timestamp } from "drizzle-orm/pg-core";
import { createInsertSchema } from "drizzle-zod";

export const unitsTable = pgTable("units", {
  id: serial("id").primaryKey(),
  batchId: integer("batch_id").notNull(),
  model: text("model").notNull(),
  region: text("region"),
  imei: text("imei"),
  color: text("color"),
  purchasePrice: integer("purchase_price").notNull().default(0),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

export const insertUnitSchema = createInsertSchema(unitsTable).omit({
  id: true,
  createdAt: true,
});

export type Unit = typeof unitsTable.$inferSelect;
export type InsertUnit = typeof insertUnitSchema;