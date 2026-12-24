import bcrypt from 'bcryptjs';
const password = process.env.HASH_PASSWORD ?? '';
const hash = await bcrypt.hash(password, 10);
console.log(hash);
