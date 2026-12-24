import { pgTable, text, serial, integer, timestamp } from "drizzle-orm/pg-core";

export const targetsTable = pgTable("targets", {
  id: serial("id").primaryKey(),
  month: text("month").notNull().unique(), // "YYYY-MM"
  monthlyTarget: integer("monthly_target").notNull().default(30),
  weeklyTarget: integer("weekly_target").notNull().default(8),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
});

export type Target = typeof targetsTable.$inferSelect;
