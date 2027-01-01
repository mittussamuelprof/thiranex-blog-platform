# Fieldnotes | Blog Platform

**Live demo:** [Open the deployed application](https://mittu-thiranex-folio.vercel.app/)

Fieldnotes is an editorial platform with public stories, category and text search, author editing and reader comments.

## Start locally

Use Node.js 22 or newer and an independent Neon PostgreSQL database named `blog_db`. This project uses HTML, CSS, vanilla JavaScript, Express, pg and dotenv.

1. In this folder run `npm.cmd ci` on a fresh checkout.
2. If missing, copy `.env.example` to `.env`. Set DATABASE_URL privately in your editor and leave PORT at 3004. Avoid exporting a different DATABASE_URL in your shell.
3. Run `npm.cmd run db:setup` once. The script checks current_database() and initializes missing objects in a transaction. It preserves existing data.
4. Run `npm.cmd start`. Open [the local site](http://127.0.0.1:3004). Use synthetic demo accounts and unique test passwords only.

## Application structure

- `public/` contains the browser interface. common.js handles requests, dialogs, authentication and escaped text. app.js contains the application views.
- `src/app.js` exports Express. local.js starts the development listener. configure.js provides session handling and common routes. routes.js implements the domain APIs. db.js owns a reusable TLS connection pool.
- `sql/schema.sql` defines PostgreSQL tables and constraints. The server never initializes the database during requests.

## REST API

GET /api/health checks the target database. GET /api/me returns the signed-in profile or null. POST /api/register takes name, email and password (10–128 characters). POST /api/login takes email and password. POST /api/logout revokes the session.

Send JSON, including {} on bodyless mutations, with the X-Requested-With header set to fetch. Requests are same-origin. The server requires this header and JSON on writes, blocks cross-site browser requests and grants no CORS access. Passwords use Node scrypt with random salts. Only token digests persist in the sessions table. Cookies are HttpOnly, SameSite=Lax and Secure in production. Sessions expire after seven days. Email addresses are login identifiers, with no verification or recovery service.

### Publishing and discussion

- GET /api/posts accepts q and category. GET /api/posts/:id returns an article and its comments. Both are public.
- POST /api/posts creates a post with title, body and category. PUT /api/posts/:id and DELETE /api/posts/:id require the original author. Deleting a post removes its comments too.
- POST /api/posts/:id/comments accepts body. DELETE /api/comments/:id requires the comment author.
- Optional `npm.cmd run db:setup -- --examples` adds three labeled original samples under a reserved byline that cannot sign in. The usual setup creates no posts.

### Demonstration

Browse the feed, search and filter by topic. Register and publish a story. Copy its #read/ID address, edit the story and comment. Use a second account to test the public page and ownership controls. Remove your test comment and story.

## Verification and hosting

Run `npm.cmd test` with Neon access. The suite requires permission to create a temporary schema. It checks the database name, starts an HTTP listener, tests multi-user behavior and rolls back the isolated transaction. No real accounts are required.

Use this repository as the Vercel project root. Keep automatic Express detection and configure DATABASE_URL privately as a production secret. The public directory supplies the static site and vercel.json routes the homepage and sets headers. Verify /api/health and the main workflow after publishing. No payment or paid service is needed to run this demo locally.

## Attribution

Developed with OpenAI Codex assistance for implementation, documentation and testing. Review the code and follow the internship's disclosure and submission requirements.
