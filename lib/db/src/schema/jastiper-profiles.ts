import { pgTable, serial, text, timestamp } from "drizzle-orm/pg-core";
import { createInsertSchema } from "drizzle-zod";

export const jastiperProfilesTable = pgTable("jastiper_profiles", {
  id: serial("id").primaryKey(),
  jastiperCode: text("jastiper_code").notNull().unique(),
  name: text("name").notNull(),
  whatsapp: text("whatsapp"),
  instagram: text("instagram"),
  threadsUsername: text("threads_username"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

export const insertJastiperProfileSchema = createInsertSchema(jastiperProfilesTable).omit({
  id: true,
  createdAt: true,
});

export type JastiperProfile = typeof jastiperProfilesTable.$inferSelect;
export type InsertJastiperProfile = typeof insertJastiperProfileSchema;