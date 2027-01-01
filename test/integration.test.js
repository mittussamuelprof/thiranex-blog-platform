const test = require('node:test');
const assert = require('node:assert/strict');
const { randomBytes } = require('node:crypto');
const fs = require('node:fs');
const express = require('express');
const { once } = require('node:events');
const { pool, verify } = require('../src/db');
const configure = require('../src/configure');

test('Neon integration in a rollback-only schema', async (t) => {
  const client = await pool.connect();
  t.after(async () => {
    try {
      await client.query('ROLLBACK');
    } finally {
      client.release();
      await pool.end();
    }
  });
  await verify(client);
  const schema = 'test_' + randomBytes(12).toString('hex');
  await client.query('BEGIN');
  await client.query('CREATE SCHEMA ' + schema);
  await client.query('SET LOCAL search_path TO ' + schema);
  await client.query(fs.readFileSync('sql/schema.sql', 'utf8'));
  // Keep all test writes in this transaction, including checkout and expected SQL failures.
  const db = {
    async query(sql, params) {
      await client.query('SAVEPOINT request_query');
      try {
        return await client.query(sql, params);
      } catch (err) {
        await client.query('ROLLBACK TO request_query');
        throw err;
      } finally {
        await client.query('RELEASE SAVEPOINT request_query');
      }
    },
    async connect() {
      return {
        release() {},
        query(sql, params) {
          const nested = {
            BEGIN: 'SAVEPOINT checkout',
            COMMIT: 'RELEASE SAVEPOINT checkout',
            ROLLBACK: 'ROLLBACK TO checkout',
          };
          return client.query(nested[sql] || sql, params);
        },
      };
    },
  };
  const server = configure(express(), db).listen(0, '127.0.0.1');
  await once(server, 'listening');
  t.after(() => new Promise((resolve) => server.close(resolve)));
  function browser() {
    let cookie = '';
    return async (path, method = 'GET', data = {}, status = 200, csrf = true) => {
      const headers = { cookie, 'Content-Type': 'application/json' };
      if (csrf) headers['X-Requested-With'] = 'fetch';
      const response = await fetch('http://127.0.0.1:' + server.address().port + '/api' + path, {
        method,
        headers,
        body: method === 'GET' ? undefined : JSON.stringify(data),
      });
      assert.equal(response.status, status, method + ' ' + path + ' received ' + response.status);
      const set = response.headers.get('set-cookie');
      if (set) {
        assert.match(set, /HttpOnly/);
        assert.match(set, /SameSite=Lax/);
        cookie = set.split(';')[0];
      }
      const json = await response.json();
      assert.doesNotMatch(JSON.stringify(json), /password_hash|token_hash|DATABASE_URL|"salt"/);
      return json;
    };
  }
  const a = browser(),
    b = browser();
  const account = {
    name: 'Test writer',
    email: 'first@example.invalid',
    password: randomBytes(20).toString('hex'),
    role: 'admin',
  };
  let user;
  await t.test('health, validation, CSRF, login, logout, expiration and role protection', async () => {
    assert.equal((await a('/health')).status, 'ok');
    await a('/register', 'POST', account, 403, false);
    await a('/register', 'POST', { ...account, password: 'short' }, 400);
    user = await a('/register', 'POST', account, 201);
    assert.notEqual(user.role, 'admin');
    await b('/register', 'POST', account, 409);
    assert.equal((await a('/me')).id, user.id);
    await a('/logout', 'POST');
    assert.equal(await a('/me'), null);
    await a('/login', 'POST', { ...account, password: 'wrongpassword' }, 401);
    await a('/login', 'POST', account);
    await db.query("UPDATE sessions SET expires_at=now()-interval '1 second'");
    assert.equal(await a('/me'), null);
    await a('/login', 'POST', account);
    await b('/register', 'POST', { ...account, email: 'second@example.invalid' }, 201);
  });
  await t.test('article CRUD, public search, comments and ownership', async () => {
    const data = { title: 'Neon', body: 'A little story.', category: 'Life' };
    const guest = browser();
    await guest('/posts', 'POST', data, 401);
    await a('/posts', 'POST', { ...data, title: ' ' }, 400);
    const { id } = await a('/posts', 'POST', data, 201);
    const path = '/posts/' + id;
    assert.equal((await guest('/posts?q=story&category=Life')).length, 1);
    assert.deepEqual(await guest('/posts?category=Culture'), []);
    await b(path, 'PUT', data, 404);
    await b(path, 'DELETE', {}, 404);
    await a(path, 'PUT', { ...data, title: 'New' });
    assert.equal((await guest(path)).title, 'New');
    await b(path + '/comments', 'POST', { body: '' }, 400);
    const comment = await b(path + '/comments', 'POST', { body: 'Hi!' }, 201);
    assert.equal((await guest(path)).comments.length, 1);
    await a('/comments/' + comment.id, 'DELETE', {}, 404);
    await b('/comments/' + comment.id, 'DELETE');
    assert.deepEqual((await guest(path)).comments, []);
    await a(path, 'DELETE');
    await guest(path, 'GET', {}, 404);
  });
});
