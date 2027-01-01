const express = require('express');
const { randomBytes, scrypt, timingSafeEqual, createHash } = require('node:crypto');
const derive = require('node:util').promisify(scrypt);
const path = require('node:path');
const routes = require('./routes');
const { database } = require('./db');

function check(ok, message = 'Invalid input', status = 400) {
  if (!ok) throw Object.assign(new Error(message), { publicStatus: status });
}
function field(value, min, max) {
  check(typeof value === 'string' && !value.includes('\0'), 'Enter valid text.');
  value = value.trim();
  check(value.length >= min && value.length <= max, `Use ` + min + ' to ' + max + ' characters.');
  return value;
}
function integer(value, min = 1, max = 2147483647) {
  check(
    /^\d+$/.test(String(value)) &&
      ['number', 'string'].includes(typeof value) &&
      Number(value) >= min &&
      Number(value) <= max,
    'Enter a whole number within range.',
  );
  return Number(value);
}
function choice(value, options) {
  check(options.includes(value), 'Invalid selection.');
  return value;
}
function found(result) {
  check(result.rowCount, 'Item not found.', 404);
  return result.rows[0];
}
function auth(req, res, next) {
  check(req.user, 'Please sign in.', 401);
  next();
}
const digest = (token) => createHash('sha256').update(token).digest('hex');
const lifetime = 7 * 86400000;
const cookieName = 'thiranex4';
const cookie = {
  httpOnly: true,
  sameSite: 'lax',
  secure: !!process.env.VERCEL || process.env.NODE_ENV === 'production',
  path: '/',
};

function configure(app, db) {
  app.disable('x-powered-by');
  app.use((req, res, next) => {
    res.set(
      'Content-Security-Policy',
      "default-src 'self'; object-src 'none'; base-uri 'none'; frame-ancestors 'none'",
    );
    res.set('X-Content-Type-Options', 'nosniff');
    next();
  });
  app.use(express.static(path.join(__dirname, '../public')));
  app.use(
    '/api',
    (req, res, next) => {
      res.set('Cache-Control', 'no-store');
      // No CORS. Cross-origin forms cannot supply this required non-simple header.
      if (!['GET', 'HEAD'].includes(req.method)) {
        check(
          req.get('X-Requested-With') === 'fetch' &&
            req.is('application/json') &&
            !['cross-site', 'same-site'].includes(req.get('Sec-Fetch-Site')),
          'Request blocked.',
          403,
        );
      }
      next();
    },
    express.json({ limit: '96kb' }),
  );

  app.get('/api/health', async (req, res) => {
    const { rows } = await db.query('SELECT current_database() AS name');
    check(rows[0].name === database, 'Unavailable', 503);
    res.json({ status: 'ok' });
  });

  app.use('/api', async (req, res, next) => {
    req.body ||= {};
    const token = (req.headers.cookie || '')
      .split(/;\s*/)
      .find((v) => v.startsWith(cookieName + '='))
      ?.split('=')[1];
    if (token && /^[a-f0-9]{64}$/.test(token)) {
      req.sid = digest(token);
      req.user = (
        await db.query(
          `SELECT u.id,u.name,u.email,u.role FROM sessions s
        JOIN users u ON u.id=s.user_id WHERE s.token_hash=$1 AND s.expires_at>now()`,
          [req.sid],
        )
      ).rows[0];
    }
    next();
  });
  app.get('/api/me', (req, res) => res.json(req.user || null));
  for (const action of ['register', 'login']) {
    app.post('/api/' + action, async (req, res) => {
      const email = field(req.body.email, 5, 254).toLowerCase();
      check(/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email), 'Enter a valid email.');
      const { password } = req.body;
      check(
        typeof password === 'string' && password.length >= 10 && password.length <= 128,
        'Password must have 10 to 128 characters.',
      );
      const signup = action === 'register';
      const name = signup ? field(req.body.name, 2, 60) : null;
      const existing = signup
        ? null
        : (await db.query('SELECT * FROM users WHERE email=$1', [email])).rows[0];
      const salt = existing?.salt || randomBytes(16).toString('hex');
      const hash = await derive(password, salt, 64, { N: 32768, r: 8, p: 3, maxmem: 67108864 });
      let user = existing;
      if (signup) {
        user = (
          await db.query(
            `INSERT INTO users(name,email,salt,password_hash) VALUES($1,$2,$3,$4)
          RETURNING id,name,email,role`,
            [name, email, salt, hash.toString('hex')],
          )
        ).rows[0];
      } else {
        check(
          user && timingSafeEqual(hash, Buffer.from(user.password_hash, 'hex')),
          'Invalid credentials.',
          401,
        );
      }
      const token = randomBytes(32).toString('hex');
      await db.query('DELETE FROM sessions WHERE token_hash=$1 OR expires_at<=now()', [req.sid]);
      await db.query("INSERT INTO sessions VALUES($1,$2,now()+interval '7 days')", [
        digest(token),
        user.id,
      ]);
      res.cookie(cookieName, token, { ...cookie, maxAge: lifetime });
      res.status(signup ? 201 : 200).json({ id: user.id, name: user.name, email, role: user.role });
    });
  }
  app.post('/api/logout', async (req, res) => {
    if (req.sid) await db.query('DELETE FROM sessions WHERE token_hash=$1', [req.sid]);
    res.clearCookie(cookieName, cookie).json({ ok: true });
  });
  routes(app, db, { check, field, integer, choice, found, auth });
  app.use((req, res) => res.status(404).json({ error: 'Not found.' }));
  app.use((err, req, res, next) => {
    if (err.publicStatus) return res.status(err.publicStatus).json({ error: err.message });
    if (err.code === '23505') return res.status(409).json({ error: 'That entry already exists.' });
    if (err.status === 413 || err.status === 400)
      return res.status(err.status).json({ error: 'Invalid request.' });
    res.status(503).json({ error: 'Service unavailable. Please retry.' });
  });
  return app;
}
module.exports = configure;
