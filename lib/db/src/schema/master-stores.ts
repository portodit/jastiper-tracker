import { pgTable, serial, text, timestamp, uniqueIndex } from "drizzle-orm/pg-core";
import { createInsertSchema } from "drizzle-zod";
import { sql } from "drizzle-orm";

export const masterStoresTable = pgTable(
  "master_stores",
  {
    id: serial("id").primaryKey(),
    name: text("name").notNull(),
    type: text("type").notNull().default("offline"), // offline | online | sent_hp
    country: text("country"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    uniqueIndex("master_stores_type_name_unique").on(
      t.type,
      sql`lower(regexp_replace(btrim(${t.name}), '[.,\\- ]+$', ''))`,
    ),
  ],
);

export const insertMasterStoreSchema = createInsertSchema(masterStoresTable).omit({
  id: true,
  createdAt: true,
});

export type MasterStore = typeof masterStoresTable.$inferSelect;
export type InsertMasterStore = typeof insertMasterStoreSchema;
