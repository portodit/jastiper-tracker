import { pgTable, serial, integer, timestamp, foreignKey } from "drizzle-orm/pg-core";
import { createInsertSchema } from "drizzle-zod";

export const salesTable = pgTable("sales", {
  id: serial("id").primaryKey(),
  unitId: integer("unit_id").notNull().references(() => unitsTable.id, { onDelete: "cascade" }),
  buyerId: integer("buyer_id").notNull().references(() => buyersTable.id),
  sellingPrice: integer("selling_price").notNull().default(0),
  profit: integer("profit"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

export const insertSaleSchema = createInsertSchema(salesTable).omit({
  id: true,
  profit: true,
  createdAt: true,
});

export type Sale = typeof salesTable.$inferSelect;
export type InsertSale = typeof insertSaleSchema;