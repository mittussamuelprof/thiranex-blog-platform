const { Pool } = require('pg');
const path = require('node:path');
const database = 'blog_db';
if (!process.env.VERCEL)
  require('dotenv').config({ path: path.join(__dirname, '../.env'), quiet: true });
const connectionString = process.env.DATABASE_URL;
if (!URL.canParse(connectionString) || new URL(connectionString).pathname !== '/' + database) {
  throw new Error('Check DATABASE_URL for ' + database);
}
const url = new URL(connectionString);
url.searchParams.set('sslmode', 'verify-full');
const pool = new Pool({
  connectionString: url.href,
  max: 4,
  connectionTimeoutMillis: 12000,
  idleTimeoutMillis: 5000,
});
pool.on('error', () => console.error('Idle connection interrupted.'));
async function verify(client) {
  const { rows } = await client.query('SELECT current_database() AS name');
  if (rows[0].name !== database) throw new Error('Wrong database');
}
module.exports = { pool, verify, database };
