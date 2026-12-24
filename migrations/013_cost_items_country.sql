-- Kolom negara untuk biaya ongkir luar negeri (kategori ongkir_cina / "Ongkir Luar Negeri").
ALTER TABLE cost_items ADD COLUMN IF NOT EXISTS country text;
