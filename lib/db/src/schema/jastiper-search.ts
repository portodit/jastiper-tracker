import { pgTable, serial, text, integer, timestamp, boolean } from "drizzle-orm/pg-core";
import { createInsertSchema } from "drizzle-zod";
import { usersTable } from "./users";

// Pengaturan pencarian jastiper per user (nomor WA, jeda komentar, target jumlah post)
export const jastiperSearchSettingsTable = pgTable("jastiper_search_settings", {
  id: serial("id").primaryKey(),
  userId: integer("user_id")
    .notNull()
    .references(() => usersTable.id, { onDelete: "cascade" }),
  waNumber: text("wa_number").notNull().default(""),
  delayMinSec: integer("delay_min_sec").notNull().default(30),
  delayMaxSec: integer("delay_max_sec").notNull().default(60),
  targetComments: integer("target_comments").notNull().default(20),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
});

// Daftar posting target yang dikumpulkan (Threads / X) + status komentar
export const jastiperSearchPostsTable = pgTable("jastiper_search_posts", {
  id: serial("id").primaryKey(),
  userId: integer("user_id")
    .notNull()
    .references(() => usersTable.id, { onDelete: "cascade" }),
  platform: text("platform").notNull().default("threads"),
  url: text("url").notNull().default(""),
  author: text("author").notNull().default(""),
  note: text("note").notNull().default(""),
  saved: boolean("saved").notNull().default(false),
  commentText: text("comment_text").notNull().default(""),
  commentTone: text("comment_tone").notNull().default("soft"),
  commentedAt: timestamp("commented_at", { withTimezone: true }),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

export const insertJastiperSearchSettingsSchema = createInsertSchema(
  jastiperSearchSettingsTable
).omit({
  id: true,
  updatedAt: true,
});

export const insertJastiperSearchPostSchema = createInsertSchema(
  jastiperSearchPostsTable
).omit({
  id: true,
  createdAt: true,
  commentedAt: true,
});

export type JastiperSearchSettings = typeof jastiperSearchSettingsTable.$inferSelect;
export type JastiperSearchPost = typeof jastiperSearchPostsTable.$inferSelect;
export type InsertJastiperSearchSettings = typeof insertJastiperSearchSettingsSchema;
export type InsertJastiperSearchPost = typeof insertJastiperSearchPostSchema;
