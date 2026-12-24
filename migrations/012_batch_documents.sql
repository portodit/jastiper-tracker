-- Route /api/batches/:id/documents memakai tabel batch_documents, tapi tabel ini
-- belum ada di DB lokal (error: relation "batch_documents" does not exist).
CREATE TABLE IF NOT EXISTS batch_documents (
  id serial PRIMARY KEY,
  batch_id integer NOT NULL REFERENCES jastiper_batches(id) ON DELETE CASCADE,
  category text NOT NULL DEFAULT 'surat_pajak',
  file_name text NOT NULL,
  file_type text,
  file_url text NOT NULL,
  file_size integer,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_batch_documents_batch_id ON batch_documents (batch_id);
