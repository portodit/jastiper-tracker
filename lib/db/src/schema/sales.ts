import { pgTable, serial, integer, timestamp, date, text } from "drizzle-orm/pg-core";
import { createInsertSchema } from "drizzle-zod";

export const salesTable = pgTable("sales", {
  id: serial("id").primaryKey(),
  unitId: integer("unit_id").notNull(),
  sellerId: integer("seller_id").notNull(),
  sellingPrice: integer("selling_price").notNull().default(0),
  paidAmount: integer("paid_amount").notNull().default(0),
  paymentStatus: text("payment_status").notNull().default("lunas"), // lunas, dp
  profit: integer("profit"),
  saleDate: date("sale_date"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

export const insertSaleSchema = createInsertSchema(salesTable).omit({
  id: true,
  profit: true,
  createdAt: true,
});

export type Sale = typeof salesTable.$inferSelect;
export type InsertSale = typeof insertSaleSchema;