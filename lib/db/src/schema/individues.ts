import { pgTable, serial, text, integer, timestamp } from "drizzle-orm/pg-core";
import { createInsertSchema } from "drizzle-zod";

export const individuesTable = pgTable("individues", {
  id: serial("id").primaryKey(),
  batchId: integer("batch_id").notNull(),
  name: text("name").notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

export const insertIndividuSchema = createInsertSchema(individuesTable).omit({
  id: true,
  createdAt: true,
});

export type Individu = typeof individuesTable.$inferSelect;
export type InsertIndividu = typeof insertIndividuSchema;
