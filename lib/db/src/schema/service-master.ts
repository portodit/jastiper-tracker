import { pgTable, serial, text, integer, timestamp } from "drizzle-orm/pg-core";
import { createInsertSchema } from "drizzle-zod";

export const serviceMasterTable = pgTable("service_master", {
  id: serial("id").primaryKey(),
  serviceName: text("service_name").notNull(), // "Suntik Tagon", "Housing", etc
  seriesGroup: text("series_group").notNull(), // "13 Ke Bawah", "14 Ke Atas", etc
  price: integer("price").notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

export const insertServiceMasterSchema = createInsertSchema(serviceMasterTable).omit({
  id: true,
  createdAt: true,
});

export type ServiceMaster = typeof serviceMasterTable.$inferSelect;
export type InsertServiceMaster = typeof insertServiceMasterSchema;
