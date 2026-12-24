-- Migration script for Jastiper Tracker new schema v2
-- Run this manually with psql or any PostgreSQL client

-- iPhone Models (Master Data)
CREATE TABLE IF NOT EXISTS iphone_models (
  id SERIAL PRIMARY KEY,
  series TEXT NOT NULL,
  variant TEXT NOT NULL,
  storage TEXT NOT NULL,
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT NOW()
);

-- Suppliers
CREATE TABLE IF NOT EXISTS suppliers (
  id SERIAL PRIMARY KEY,
  name TEXT NOT NULL,
  location TEXT NOT NULL,
  country TEXT NOT NULL,
  notes TEXT,
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT NOW()
);

-- Offline Stores
CREATE TABLE IF NOT EXISTS offline_stores (
  id SERIAL PRIMARY KEY,
  name TEXT NOT NULL,
  location TEXT NOT NULL,
  country TEXT NOT NULL,
  notes TEXT,
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT NOW()
);

-- Seed iPhone Models
INSERT INTO iphone_models (series, variant, storage) VALUES
  ('iPhone 11', 'Basic', '64GB'),
  ('iPhone 11', 'Basic', '128GB'),
  ('iPhone 11', 'Basic', '256GB'),
  ('iPhone 11', 'Pro', '64GB'),
  ('iPhone 11', 'Pro', '256GB'),
  ('iPhone 11', 'Pro Max', '64GB'),
  ('iPhone 11', 'Pro Max', '256GB'),
  ('iPhone 12', 'Basic', '64GB'),
  ('iPhone 12', 'Basic', '128GB'),
  ('iPhone 12', 'Basic', '256GB'),
  ('iPhone 12', 'Mini', '64GB'),
  ('iPhone 12', 'Mini', '128GB'),
  ('iPhone 12', 'Pro', '128GB'),
  ('iPhone 12', 'Pro', '256GB'),
  ('iPhone 12', 'Pro Max', '128GB'),
  ('iPhone 12', 'Pro Max', '256GB'),
  ('iPhone 13', 'Basic', '128GB'),
  ('iPhone 13', 'Basic', '256GB'),
  ('iPhone 13', 'Basic', '512GB'),
  ('iPhone 13', 'Mini', '128GB'),
  ('iPhone 13', 'Mini', '256GB'),
  ('iPhone 13', 'Pro', '128GB'),
  ('iPhone 13', 'Pro', '256GB'),
  ('iPhone 13', 'Pro', '512GB'),
  ('iPhone 13', 'Pro Max', '128GB'),
  ('iPhone 13', 'Pro Max', '256GB'),
  ('iPhone 13', 'Pro Max', '512GB'),
  ('iPhone 14', 'Basic', '128GB'),
  ('iPhone 14', 'Basic', '256GB'),
  ('iPhone 14', 'Basic', '512GB'),
  ('iPhone 14', 'Plus', '128GB'),
  ('iPhone 14', 'Plus', '256GB'),
  ('iPhone 14', 'Plus', '512GB'),
  ('iPhone 14', 'Pro', '128GB'),
  ('iPhone 14', 'Pro', '256GB'),
  ('iPhone 14', 'Pro', '512GB'),
  ('iPhone 14', 'Pro Max', '128GB'),
  ('iPhone 14', 'Pro Max', '256GB'),
  ('iPhone 14', 'Pro Max', '512GB'),
  ('iPhone 15', 'Basic', '128GB'),
  ('iPhone 15', 'Basic', '256GB'),
  ('iPhone 15', 'Basic', '512GB'),
  ('iPhone 15', 'Plus', '128GB'),
  ('iPhone 15', 'Plus', '256GB'),
  ('iPhone 15', 'Plus', '512GB'),
  ('iPhone 15', 'Pro', '128GB'),
  ('iPhone 15', 'Pro', '256GB'),
  ('iPhone 15', 'Pro', '512GB'),
  ('iPhone 15', 'Pro', '1TB'),
  ('iPhone 15', 'Pro Max', '256GB'),
  ('iPhone 15', 'Pro Max', '512GB'),
  ('iPhone 15', 'Pro Max', '1TB');
