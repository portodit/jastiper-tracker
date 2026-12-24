import { pgTable, serial, text, timestamp, boolean, integer } from "drizzle-orm/pg-core";
import { createInsertSchema } from "drizzle-zod";

export const iphoneModelsTable = pgTable("iphone_models", {
  id: serial("id").primaryKey(),
  series: text("series").notNull(), // "iPhone 13", "iPhone 14", etc
  variant: text("variant").notNull(), // "Basic", "Pro", "Pro Max", "Plus", "Mini"
  storage: text("storage").notNull(), // "128GB", "256GB", "512GB", "1TB"
  colors: text("colors").array(), // ["Black", "White", "Blue", "Green", "Pink", "Yellow", "Midnight", "Starlight", "Red", "Purple", "Natural Titanium", "Blue Titanium", "White Titanium", "Black Titanium"]
  projectedPrice: integer("projected_price"), // proyeksi harga jual ( rupiah) per model+storage
  isActive: boolean("is_active").notNull().default(true),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

export const insertIphoneModelSchema = createInsertSchema(iphoneModelsTable).omit({
  id: true,
  createdAt: true,
});

export type IphoneModel = typeof iphoneModelsTable.$inferSelect;
export type InsertIphoneModel = typeof insertIphoneModelSchema;

export const iphoneColorsTable = pgTable("iphone_colors", {
  id: serial("id").primaryKey(),
  name: text("name").notNull().unique(),
});

export const iphoneColorVariantsTable = pgTable("iphone_color_variants", {
  id: serial("id").primaryKey(),
  modelId: integer("model_id").references(() => iphoneModelsTable.id, { onDelete: "cascade" }),
  colorId: integer("color_id").references(() => iphoneColorsTable.id, { onDelete: "cascade" }),
  fullName: text("full_name").notNull(),
});
