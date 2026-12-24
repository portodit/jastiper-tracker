-- Proyeksi harga jual per model+storage (granularitas iphone_models: series + variant + storage).
-- Dipakai untuk kolom "Proyeksi Keuntungan" di tabel modal per unit.
ALTER TABLE iphone_models ADD COLUMN IF NOT EXISTS projected_price integer;

-- Seed harga jual proyeksi iPhone 13 Basic.
UPDATE iphone_models SET projected_price = 6400000 WHERE series = 'iPhone 13' AND variant = 'Basic' AND storage = '128GB';
UPDATE iphone_models SET projected_price = 6800000 WHERE series = 'iPhone 13' AND variant = 'Basic' AND storage = '256GB';
