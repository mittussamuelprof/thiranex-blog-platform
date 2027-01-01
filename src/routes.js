module.exports = function routes(app, db, { auth, integer, field, choice, found }) {
  const categories = ['Technology', 'Design', 'Life', 'Culture', 'Learning'];
  const values = (body) => [
    field(body.title, 1, 160),
    field(body.body, 1, 30000),
    choice(body.category, categories),
  ];
  app.get('/api/posts', async (req, res) => {
    const q = field(req.query.q ?? '', 0, 100);
    const category = choice(req.query.category || '', ['', ...categories]);
    const result = await db.query(
      `SELECT p.id,p.title,p.category,p.created_at,u.name AS author,
      left(p.body,240) AS excerpt,(SELECT count(*)::int FROM comments WHERE post_id=p.id) AS responses
      FROM posts p JOIN users u ON u.id=p.author_id
      WHERE ($1='' OR p.category=$1) AND strpos(lower(p.title||' '||p.body||' '||u.name),lower($2))>0
      ORDER BY p.id DESC`,
      [category, q],
    );
    res.json(result.rows);
  });
  app.get('/api/posts/:id', async (req, res) => {
    const id = integer(req.params.id);
    const post = found(
      await db.query(
        `SELECT p.*,u.name AS author FROM posts p
      JOIN users u ON u.id=p.author_id WHERE p.id=$1`,
        [id],
      ),
    );
    post.comments = (
      await db.query(
        `SELECT c.*,u.name AS author FROM comments c
      JOIN users u ON u.id=c.author_id WHERE post_id=$1 ORDER BY c.id`,
        [id],
      )
    ).rows;
    res.json(post);
  });
  app.post('/api/posts', auth, async (req, res) => {
    res.status(201).json(
      found(
        await db.query(
          `INSERT INTO posts(title,body,category,author_id)
      VALUES($1,$2,$3,$4) RETURNING id`,
          [...values(req.body), req.user.id],
        ),
      ),
    );
  });
  app.put('/api/posts/:id', auth, async (req, res) => {
    res.json(
      found(
        await db.query(
          `UPDATE posts SET title=$1,body=$2,category=$3
      WHERE id=$4 AND author_id=$5 RETURNING id`,
          [...values(req.body), integer(req.params.id), req.user.id],
        ),
      ),
    );
  });
  app.delete('/api/posts/:id', auth, async (req, res) => {
    res.json(
      found(
        await db.query('DELETE FROM posts WHERE id=$1 AND author_id=$2 RETURNING id', [
          integer(req.params.id),
          req.user.id,
        ]),
      ),
    );
  });
  app.post('/api/posts/:id/comments', auth, async (req, res) => {
    res.status(201).json(
      found(
        await db.query(
          `INSERT INTO comments(post_id,body,author_id)
      SELECT id,$1,$2 FROM posts WHERE id=$3 RETURNING id`,
          [field(req.body.body, 1, 2000), req.user.id, integer(req.params.id)],
        ),
      ),
    );
  });
  app.delete('/api/comments/:id', auth, async (req, res) => {
    res.json(
      found(
        await db.query('DELETE FROM comments WHERE id=$1 AND author_id=$2 RETURNING id', [
          integer(req.params.id),
          req.user.id,
        ]),
      ),
    );
  });
};
