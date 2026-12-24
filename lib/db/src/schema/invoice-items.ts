import { pgTable, serial, integer, text, boolean } from "drizzle-orm/pg-core";
import { createInsertSchema } from "drizzle-zod";

export const invoiceItemsTable = pgTable("invoice_items", {
  id: serial("id").primaryKey(),
  invoiceId: integer("invoice_id").notNull().references(() => import("./invoices").then(m => m.invoicesTable.id), { onDelete: "cascade" }),
  // Link to existing unit (cost item) - nullable for accessories
  unitId: integer("unit_id").references(() => import("./cost-items").then(m => m.costItemsTable.id), { onDelete: "set null" }),
  saleId: integer("sale_id").references(() => import("./sales").then(m => m.salesTable.id), { onDelete: "set null" }),
  // Item details (for accessories / backup display)
  itemName: text("item_name").notNull(),
  imei: text("imei"),
  color: text("color"),
  storage: text("storage"),
  // Pricing
  quantity: integer("quantity").notNull().default(1),
  unitPrice: integer("unit_price").notNull().default(0),
  isAccessory: boolean("is_accessory").notNull().default(false),
});

export const insertInvoiceItemSchema = createInsertSchema(invoiceItemsTable).omit({
  id: true,
});

export type InvoiceItem = typeof invoiceItemsTable.$inferSelect;
export type InsertInvoiceItem = typeof insertInvoiceItemSchema;
