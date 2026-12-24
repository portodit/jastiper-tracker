const {Client}=require('pg');
const c=new Client({connectionString:'postgresql://postgres:password@127.0.0.1:5432/jastiper_db'});
c.connect().then(async()=>{
  for(const bid of [1,5]){
    const r=await c.query('SELECT id,category,item_name,amount,paid_amount,is_paid,quantity FROM cost_items WHERE batch_id=$1 AND category!=$2 ORDER BY id',[String(bid),'unit']);
    console.log('=== BATCH '+bid+' ===');
    r.rows.forEach(x=>console.log('  ',x.id,x.category,x.item_name,'amount:',x.amount,'paid:',x.paid_amount,'is_paid:',x.is_paid,'qty:',x.quantity));
  }
  c.end();
}).catch(e=>{console.error(e.message);c.end()});
