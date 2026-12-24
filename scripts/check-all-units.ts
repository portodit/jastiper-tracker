import pg from "pg";
import "dotenv/config";

const client = new pg.Client({
  connectionString: process.env.DATABASE_URL || "postgresql://postgres:password@127.0.0.1:5432/jastiper_db",
});

await client.connect();

const result = await client.query(`
  SELECT
    c.id,
    c.item_name as "itemName",
    c.unit_imei as "unitImei",
    c.color,
    c.amount,
    c.original_amount as "originalAmount",
    c.quantity,
    c.is_paid as "isPaid",
    c.paid_amount as "paidAmount",
    c.category
  FROM costs c
  WHERE c.category = 'unit'
  ORDER BY c.id
`);

console.log("\n=== DAFTAR UNIT ===");
console.log(`Total: ${result.rows.length} unit\n`);

result.rows.forEach((row, i) => {
  console.log(`${i + 1}. [#${row.id}] ${row.itemName}${row.color ? ` - ${row.color}` : ""}`);
  console.log(`   IMEI: ${row.unitImei || "-"}`);
  console.log(`   Qty: ${row.quantity} | Amount: Rp ${Number(row.amount).toLocaleString("id-ID")}`);
  console.log(`   Lunas: ${row.isPaid ? "Ya" : "Tidak"} | Terbayar: Rp ${Number(row.paidAmount || 0).toLocaleString("id-ID")}`);
  console.log("");
});

await client.end();
