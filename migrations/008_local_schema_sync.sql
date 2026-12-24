-- Migration: Sync local DB with drizzle schema (lib/db/src/schema)
-- Run this manually with psql or any PostgreSQL client
-- Adds tables/columns that the running app expects but the local DB lacked.

-- Batch store name (referenced by lib/db/src/schema/jastiper-batches.ts)
ALTER TABLE jastiper_batches ADD COLUMN IF NOT EXISTS store_name TEXT;

-- Master data: kota (kota/kabupaten per negara)
CREATE TABLE IF NOT EXISTS master_cities (
  id SERIAL PRIMARY KEY NOT NULL,
  name TEXT NOT NULL,
  country TEXT NOT NULL,
  created_at TIMESTAMP DEFAULT now() NOT NULL
);

-- iPhone color master + variant per model
CREATE TABLE IF NOT EXISTS iphone_colors (
  id SERIAL PRIMARY KEY NOT NULL,
  name TEXT NOT NULL UNIQUE
);

CREATE TABLE IF NOT EXISTS iphone_color_variants (
  id SERIAL PRIMARY KEY NOT NULL,
  model_id INTEGER REFERENCES iphone_models(id) ON DELETE cascade,
  color_id INTEGER REFERENCES iphone_colors(id) ON DELETE cascade,
  full_name TEXT NOT NULL
);

-- Link cost item to a specific iPhone color variant
ALTER TABLE cost_items ADD COLUMN IF NOT EXISTS iphone_id INTEGER;
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'cost_items_iphone_id_iphone_color_variants_id_fk') THEN
    ALTER TABLE cost_items ADD CONSTRAINT cost_items_iphone_id_iphone_color_variants_id_fk
      FOREIGN KEY (iphone_id) REFERENCES iphone_color_variants(id) ON DELETE set null;
  END IF;
END $$;

-- Faktur (invoice) + item fakur
CREATE TABLE IF NOT EXISTS invoices (
  id SERIAL PRIMARY KEY NOT NULL,
  invoice_number TEXT NOT NULL UNIQUE,
  profile_id INTEGER REFERENCES jastiper_profiles(id) ON DELETE set null,
  batch_id INTEGER REFERENCES jastiper_batches(id) ON DELETE set null,
  seller_id INTEGER REFERENCES sellers(id) ON DELETE set null,
  customer_name TEXT NOT NULL,
  customer_phone TEXT,
  customer_email TEXT,
  customer_address TEXT,
  subtotal INTEGER DEFAULT 0 NOT NULL,
  discount_amount INTEGER DEFAULT 0 NOT NULL,
  discount_code TEXT,
  shipping_cost INTEGER DEFAULT 0 NOT NULL,
  total INTEGER DEFAULT 0 NOT NULL,
  amount_paid INTEGER DEFAULT 0 NOT NULL,
  balance_due INTEGER DEFAULT 0 NOT NULL,
  payment_method TEXT,
  payment_reference TEXT,
  payment_status TEXT DEFAULT 'lunas' NOT NULL,
  channel TEXT DEFAULT 'pos',
  notes TEXT,
  payment_proof_url TEXT,
  documentation_urls TEXT,
  invoice_date DATE DEFAULT now() NOT NULL,
  due_date DATE,
  paid_at TIMESTAMP WITH TIME ZONE,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT now() NOT NULL
);

CREATE TABLE IF NOT EXISTS invoice_items (
  id SERIAL PRIMARY KEY NOT NULL,
  invoice_id INTEGER NOT NULL REFERENCES invoices(id) ON DELETE cascade,
  unit_id INTEGER REFERENCES cost_items(id) ON DELETE set null,
  sale_id INTEGER REFERENCES sales(id) ON DELETE set null,
  item_name TEXT NOT NULL,
  imei TEXT,
  color TEXT,
  storage TEXT,
  quantity INTEGER DEFAULT 1 NOT NULL,
  unit_price INTEGER DEFAULT 0 NOT NULL,
  is_accessory BOOLEAN DEFAULT false NOT NULL
);
