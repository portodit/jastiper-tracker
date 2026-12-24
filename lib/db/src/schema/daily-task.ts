import {
  pgTable,
  serial,
  text,
  integer,
  timestamp,
  boolean,
  date,
  jsonb,
  uniqueIndex,
} from "drizzle-orm/pg-core";
import { createInsertSchema } from "drizzle-zod";
import { usersTable } from "./users";

// Pengaturan modul Daily Task per user (URL video panduan YouTube)
export const dailyTaskSettingsTable = pgTable("daily_task_settings", {
  id: serial("id").primaryKey(),
  userId: integer("user_id")
    .notNull()
    .references(() => usersTable.id, { onDelete: "cascade" }),
  youtubeUrl: text("youtube_url").notNull().default(""),
  blockers: text("blockers").notNull().default(""),
  nextPlan: text("next_plan").notNull().default(""),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
});

// Template sub task per tahap (6 tahap alur bisnis)
export const dailyTaskTemplatesTable = pgTable("daily_task_templates", {
  id: serial("id").primaryKey(),
  stage: integer("stage").notNull(),
  stageTitle: text("stage_title").notNull().default(""),
  title: text("title").notNull(),
  detail: text("detail").notNull().default(""),
  steps: jsonb("steps").$type<string[]>().notNull().default([]),
  sortOrder: integer("sort_order").notNull().default(0),
  active: boolean("active").notNull().default(true),
});

// Task harian yang dikerjakan user
export const dailyTasksTable = pgTable("daily_tasks", {
  id: serial("id").primaryKey(),
  userId: integer("user_id")
    .notNull()
    .references(() => usersTable.id, { onDelete: "cascade" }),
  taskDate: date("task_date").notNull(),
  templateId: integer("template_id").references(() => dailyTaskTemplatesTable.id, {
    onDelete: "set null",
  }),
  stage: integer("stage").notNull().default(1),
  stageTitle: text("stage_title").notNull().default(""),
  title: text("title").notNull(),
  detail: text("detail").notNull().default(""),
  steps: jsonb("steps").$type<string[]>().notNull().default([]),
  status: text("status").notNull().default("todo"),
  resultNote: text("result_note").notNull().default(""),
  completedAt: timestamp("completed_at", { withTimezone: true }),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

// Hasil posting jastip (soft & hard) per hari: naskah yang sudah diposting + URL-nya
export const dailyTaskPostingsTable = pgTable(
  "daily_task_postings",
  {
    id: serial("id").primaryKey(),
    userId: integer("user_id")
      .notNull()
      .references(() => usersTable.id, { onDelete: "cascade" }),
    taskDate: date("task_date").notNull(),
    tone: text("tone").notNull().default("soft"),
    url: text("url").notNull().default(""),
    caption: text("caption").notNull().default(""),
    posted: boolean("posted").notNull().default(false),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => ({
    userDateToneIdx: uniqueIndex("daily_task_postings_user_date_tone_idx").on(
      t.userId,
      t.taskDate,
      t.tone
    ),
  })
);

export const insertDailyTaskSettingsSchema = createInsertSchema(
  dailyTaskSettingsTable
).omit({
  id: true,
  updatedAt: true,
});

export const insertDailyTaskTemplateSchema = createInsertSchema(
  dailyTaskTemplatesTable
).omit({
  id: true,
});

export const insertDailyTaskSchema = createInsertSchema(dailyTasksTable).omit({
  id: true,
  createdAt: true,
  completedAt: true,
});

export type DailyTaskSettings = typeof dailyTaskSettingsTable.$inferSelect;
export type DailyTaskTemplate = typeof dailyTaskTemplatesTable.$inferSelect;
export type DailyTask = typeof dailyTasksTable.$inferSelect;
export type DailyTaskPosting = typeof dailyTaskPostingsTable.$inferSelect;
export type InsertDailyTaskSettings = typeof insertDailyTaskSettingsSchema;
export type InsertDailyTaskTemplate = typeof insertDailyTaskTemplateSchema;
export type InsertDailyTask = typeof insertDailyTaskSchema;
export type DailyTaskStatus = "todo" | "done" | "skipped";
