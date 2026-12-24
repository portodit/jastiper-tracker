import { pgTable, text, serial, timestamp, date, integer } from "drizzle-orm/pg-core";
import { createInsertSchema } from "drizzle-zod";
import { z } from "zod/v4";

export const jastipersTable = pgTable("jastipers", {
  id: serial("id").primaryKey(),
  name: text("name").notNull(),
  destination: text("destination").notNull(),
  departureDate: date("departure_date").notNull(),
  purchaseDate: date("purchase_date"),
  shippingDate: date("shipping_date"),
  returnDate: date("return_date"),
  trackingNumber: text("tracking_number"),
  notes: text("notes"),
  status: text("status").notNull().default("deal"),
  iPhoneModel: text("iphone_model"),
  iPhoneQuantity: integer("iphone_quantity").notNull().default(1),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

export const insertJastiperSchema = createInsertSchema(jastipersTable).omit({
  id: true,
  createdAt: true,
});

export type InsertJastiper = z.infer<typeof insertJastiperSchema>;
export type Jastiper = typeof jastipersTable.$inferSelect;
