const { pool, verify, database } = require('./db');
const fs = require('node:fs');
const path = require('node:path');
async function setup() {
  const client = await pool.connect();
  try {
    await verify(client);
    console.log('Verified', database);
    await client.query('BEGIN');
    await client.query('SET LOCAL search_path TO public');
    await client.query(fs.readFileSync(path.join(__dirname, '../sql/schema.sql'), 'utf8'));
    if (process.argv.includes('--examples')) {
      await client.query(fs.readFileSync(path.join(__dirname, '../sql/examples.sql'), 'utf8'));
    }
    await client.query('COMMIT');
    console.log('Schema ready.');
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
}
setup()
  .catch((err) => {
    console.error('Setup failed', /^[A-Z0-9]{5}$/.test(err.code) ? err.code : '');
    process.exitCode = 1;
  })
  .finally(() => pool.end());
