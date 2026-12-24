import { pgTable, serial, text, timestamp } from "drizzle-orm/pg-core";

export const citiesTable = pgTable("master_cities", {
  id: serial("id").primaryKey(),
  name: text("name").notNull(),
  country: text("country").notNull(),
  createdAt: timestamp("created_at").defaultNow().notNull(),
});
