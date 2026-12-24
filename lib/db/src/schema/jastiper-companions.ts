import { pgTable, serial, text, integer, timestamp, primaryKey } from "drizzle-orm/pg-core";
import { createInsertSchema } from "drizzle-zod";
import { jastiperProfilesTable } from "./jastiper-profiles";
import { jastiperBatchesTable } from "./jastiper-batches";

// Kawan jastiper: milik satu jastiper (profile_id), tidak bisa dipakai jastiper lain
export const jastiperCompanionsTable = pgTable("jastiper_companions", {
  id: serial("id").primaryKey(),
  profileId: integer("profile_id")
    .notNull()
    .references(() => jastiperProfilesTable.id, { onDelete: "cascade" }),
  name: text("name").notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

// Companion yang ikut di batch tertentu
export const batchCompanionsTable = pgTable(
  "batch_companions",
  {
    batchId: integer("batch_id")
      .notNull()
      .references(() => jastiperBatchesTable.id, { onDelete: "cascade" }),
    companionId: integer("companion_id")
      .notNull()
      .references(() => jastiperCompanionsTable.id, { onDelete: "cascade" }),
  },
  (t) => [primaryKey({ columns: [t.batchId, t.companionId] })],
);

export const insertJastiperCompanionSchema = createInsertSchema(jastiperCompanionsTable).omit({
  id: true,
  createdAt: true,
});

export type JastiperCompanion = typeof jastiperCompanionsTable.$inferSelect;
export type InsertJastiperCompanion = typeof insertJastiperCompanionSchema;
