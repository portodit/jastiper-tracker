import { pgTable, serial, text, integer } from "drizzle-orm/pg-core";
import { createInsertSchema } from "drizzle-zod";

export const servisTable = pgTable("servis", {
  id: serial("id").primaryKey(),
  unitId: integer("unit_id").notNull(),
  type: text("type").notNull(), // housing, suntik_tagon, lcd
  price: integer("price").notNull().default(0),
});

export const insertServisSchema = createInsertSchema(servisTable).omit({
  id: true,
});

export type Servis = typeof servisTable.$inferSelect;
export type InsertServis = typeof insertServisSchema;