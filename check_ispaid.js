const {Client} = require('pg');
const c = new Client({connectionString: 'postgresql://postgres:password@127.0.0.1:5432/jastiper_db'});
c.connect().then(async () => {
  const r = await c.query('SELECT id, category, amount, paid_amount, is_paid FROM cost_items WHERE batch_id = 5 AND category != $1', ['unit']);
  r.rows.forEach(x => console.log(x.id, x.category, x.amount, x.paid_amount, x.is_paid));
  c.end();
}).catch(e => { console.error(e.message); c.end(); });
