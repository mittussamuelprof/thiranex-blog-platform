DO $$
BEGIN
 IF current_database() <> 'blog_db' THEN RAISE EXCEPTION 'Wrong database'; END IF;
END $$;
CREATE TABLE IF NOT EXISTS users (
 id integer GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
 name text NOT NULL, email text UNIQUE NOT NULL,
 password_hash text NOT NULL, salt text NOT NULL,
 role text NOT NULL DEFAULT 'member' CHECK (role IN ('member','admin'))
);
CREATE TABLE IF NOT EXISTS sessions (
 token_hash text PRIMARY KEY, user_id integer NOT NULL REFERENCES users ON DELETE CASCADE,
 expires_at timestamptz NOT NULL
);
CREATE INDEX IF NOT EXISTS session_expiry ON sessions(expires_at);
CREATE TABLE IF NOT EXISTS posts (
 id integer GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
 author_id integer NOT NULL REFERENCES users, title text NOT NULL,
 category text NOT NULL, body text NOT NULL, created_at timestamptz DEFAULT now()
);
CREATE TABLE IF NOT EXISTS comments (
 id integer GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
 post_id integer NOT NULL REFERENCES posts ON DELETE CASCADE,
 author_id integer NOT NULL REFERENCES users, body text NOT NULL,
 created_at timestamptz DEFAULT now()
);
CREATE INDEX IF NOT EXISTS comments_post ON comments(post_id,id);
