import { pgTable, serial, text, timestamp } from "drizzle-orm/pg-core";
import { createInsertSchema } from "drizzle-zod";

export const offlineStoresTable = pgTable("offline_stores", {
  id: serial("id").primaryKey(),
  name: text("name").notNull(),
  location: text("location").notNull(), // Chongqing, etc
  country: text("country").notNull(),
  notes: text("notes"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

export const insertOfflineStoreSchema = createInsertSchema(offlineStoresTable).omit({
  id: true,
  createdAt: true,
});

export type OfflineStore = typeof offlineStoresTable.$inferSelect;
export type InsertOfflineStore = typeof insertOfflineStoreSchema;
