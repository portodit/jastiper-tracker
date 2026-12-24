const { Client } = require('pg');
const client = new Client({ connectionString: 'postgresql://postgres:password@127.0.0.1:5432/jastiper_db' });
client.connect().then(async () => {
  // Delete all non-unit costs for batch 5
  await client.query('DELETE FROM cost_items WHERE batch_id = $1 AND category <> $2', [5, 'unit']);
  console.log('Deleted all non-unit costs for batch 5');

  const unit1Id = 48;
  const unit2Id = 49;

  // Fee Jastip: 400 RMB x 2670 + 250.000 = 1.318.000
  await client.query(
    'INSERT INTO cost_items (batch_id, category, item_name, amount, currency, exchange_rate, original_amount, is_paid, paid_amount, quantity, unit_ids) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11)',
    [5, 'fee_jastip', 'Fee Jastip', 1318000, 'IDR', '1', 1318000, true, 1318000, 2, JSON.stringify([unit1Id, unit2Id])]
  );
  console.log('Fee Jastip: 1.318.000 (LUNAS)');

  // Pajak & Bea: 133.000 + 400.000 = 533.000
  await client.query(
    'INSERT INTO cost_items (batch_id, category, item_name, amount, currency, is_paid, paid_amount, quantity, unit_ids, unit_amounts) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10)',
    [5, 'pajak', 'Pajak & Bea', 533000, 'IDR', true, 533000, 2, JSON.stringify([unit1Id, unit2Id]), JSON.stringify({48: 133000, 49: 400000})]
  );
  console.log('Pajak & Bea: 533.000 (133.000 + 400.000) (LUNAS)');

  // Ongkir Indo: 120.000
  await client.query(
    'INSERT INTO cost_items (batch_id, category, item_name, amount, currency, is_paid, paid_amount, quantity, unit_ids) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9)',
    [5, 'ongkir_indo', 'Ongkir Indo', 120000, 'IDR', true, 120000, 2, JSON.stringify([unit1Id, unit2Id])]
  );
  console.log('Ongkir Indo: 120.000 (LUNAS)');

  // Dus HP: 70.000
  await client.query(
    'INSERT INTO cost_items (batch_id, category, item_name, amount, currency, is_paid, paid_amount, quantity, unit_ids) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9)',
    [5, 'dus', 'Dus HP', 70000, 'IDR', true, 70000, 2, JSON.stringify([unit1Id, unit2Id])]
  );
  console.log('Dus HP: 70.000 (LUNAS)');

  // Verify
  const costs = await client.query('SELECT id, category, item_name, amount, paid_amount FROM cost_items WHERE batch_id = $1 AND category <> $2 ORDER BY id', [5, 'unit']);
  console.log('');
  console.log('Final costs:');
  costs.rows.forEach(c => console.log('  ID', c.id, '|', c.category, '|', c.item_name, '| amount:', c.amount, '| paid:', c.paid_amount));

  client.end();
}).catch(e => { console.error('ERROR:', e.message); client.end(); });
