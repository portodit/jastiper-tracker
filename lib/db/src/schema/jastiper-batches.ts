import { pgTable, serial, text, date, integer, timestamp, jsonb } from "drizzle-orm/pg-core";
import { createInsertSchema } from "drizzle-zod";

export const jastiperBatchesTable = pgTable("jastiper_batches", {
  id: serial("id").primaryKey(),
  profileId: integer("profile_id").notNull(),
  batchName: text("batch_name").notNull(),
  batchOrder: integer("batch_order").notNull().default(1),
  batchCode: text("batch_code"), // JSG-001 format: [INITIALS]-[COUNTRY]-[SEQ]
  country: text("country"), // China, Jepang, dll
  city: text("city"), // Chongqing, Tokyo, dll
  departureDate: date("departure_date").notNull(),
  returnDate: date("return_date").notNull(),
  totalDays: integer("total_days"),
  totalUnit: integer("total_unit").notNull().default(0),
  procurementMethod: text("procurement_method"), // kirim hp, offline store, online store
  status: text("status").notNull().default("deal"),
  notes: text("notes"),
  // Optional events: array of {type, date, notes, isCompleted}
  // types: "kirim_hp", "hp_diterima", "pesan_hp", "sampai_indonesia", "lainnya"
  // type "pulang_pax" = jadwal kepulangan per orang (tanggal + kota/rute sendiri)
  optionalEvents: jsonb("optional_events").$type<Array<{
    type: string;
    date: string;
    notes?: string;
    isCompleted?: boolean;
    companionId?: number | null;
    travelerName?: string;
    hpDeadline?: string;
    isDeparted?: boolean;
  }>>(),
  closeReason: text("close_reason"),
  storeName: text("store_name"),
  createdBy: text("created_by"), // email akun yang membuat batch
  updatedBy: text("updated_by"), // email akun yang terakhir mengubah batch
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

export const insertJastiperBatchSchema = createInsertSchema(jastiperBatchesTable).omit({
  id: true,
  createdAt: true,
  batchCode: true, // auto-generated
});

export type JastiperBatch = typeof jastiperBatchesTable.$inferSelect;
export type InsertJastiperBatch = typeof insertJastiperBatchSchema;
