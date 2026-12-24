const pg = require('pg');
const c = new pg.Client({ connectionString: 'postgresql://postgres:password@127.0.0.1:5432/jastiper_db' });

// Update all Standard to Basic
c.connect().then(() => c.query("UPDATE iphone_models SET variant = 'Basic' WHERE variant = 'Standard'")).then(r => {
  console.log('Updated', r.rowCount, 'rows to Basic');
  c.end();
}).catch(e => {
  console.log('err', e.message);
  c.end();
});
