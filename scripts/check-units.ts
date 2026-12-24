import { db, unitsTable } from './lib/db/src/index.ts';
import 'dotenv/config';

async function check() {
  const units = await db.select().from(unitsTable);
  console.log('Units in DB:', JSON.stringify(units, null, 2));
}

check().catch(console.error);
