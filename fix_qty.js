const {Client}=require('pg');
const c=new Client({connectionString:'postgresql://postgres:password@127.0.0.1:5432/jastiper_db'});
c.connect().then(async()=>{
  const ids=[61,62,63,64];
  for(const id of ids){
    await c.query('UPDATE cost_items SET quantity=1 WHERE id=$1',[id]);
  }
  const r=await c.query('SELECT id,category,amount,quantity,paid_amount FROM cost_items WHERE batch_id=5 AND category!=$1 ORDER BY id',['unit']);
  console.log('=== BATCH 5 AFTER FIX ===');
  r.rows.forEach(x=>console.log(' ',x.id,x.category,'amount:',x.amount,'qty:',x.quantity,'paid:',x.paid_amount));
  c.end();
}).catch(e=>{console.error(e.message);c.end()});
