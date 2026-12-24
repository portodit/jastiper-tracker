import { pgTable, serial, integer, timestamp, date, text, jsonb } from "drizzle-orm/pg-core";
import { createInsertSchema } from "drizzle-zod";

export const invoicesTable = pgTable("invoices", {
  id: serial("id").primaryKey(),
  invoiceNumber: text("invoice_number").notNull().unique(),
  profileId: integer("profile_id").references(() => import("./jastiper-profiles").then(m => m.jastiperProfilesTable.id), { onDelete: "set null" }),
  batchId: integer("batch_id").references(() => import("./jastiper-batches").then(m => m.jastiperBatchesTable.id), { onDelete: "set null" }),
  sellerId: integer("seller_id").references(() => import("./sellers").then(m => m.sellersTable.id), { onDelete: "set null" }),
  // Customer info
  customerName: text("customer_name").notNull(),
  customerPhone: text("customer_phone"),
  customerEmail: text("customer_email"),
  customerAddress: text("customer_address"),
  // Financials
  subtotal: integer("subtotal").notNull().default(0),
  discountAmount: integer("discount_amount").notNull().default(0),
  discountCode: text("discount_code"),
  shippingCost: integer("shipping_cost").notNull().default(0),
  total: integer("total").notNull().default(0),
  amountPaid: integer("amount_paid").notNull().default(0),
  balanceDue: integer("balance_due").notNull().default(0),
  // Payment
  paymentMethod: text("payment_method"),
  paymentReference: text("payment_reference"),
  paymentStatus: text("payment_status").notNull().default("lunas"), // lunas, piutang, void
  // Channel
  channel: text("channel").default("pos"), // pos, website, marketplace
  // Notes
  notes: text("notes"),
  // Photo URLs (JSON array of strings)
  paymentProofUrl: text("payment_proof_url"),
  documentationUrls: text("documentation_urls"), // JSON array
  // Metadata
  invoiceDate: date("invoice_date").notNull().defaultNow(),
  dueDate: date("due_date"),
  paidAt: timestamp("paid_at", { withTimezone: true }),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

export const insertInvoiceSchema = createInsertSchema(invoicesTable).omit({
  id: true,
  createdAt: true,
});

export type Invoice = typeof invoicesTable.$inferSelect;
export type InsertInvoice = typeof insertInvoiceSchema;
