const categories = ['Technology', 'Design', 'Life', 'Culture', 'Learning'];
let current,
  request = 0;
function byline(post) {
  return `<p class="byline">${esc(post.author)} &nbsp; / &nbsp; ${date(post.created_at)}</p>`;
}
function cards(posts) {
  if (!posts.length)
    return empty(
      'No stories found',
      'Try another topic or publish the first story.',
      button('Write a story', 'new', '', 'primary'),
    );
  return posts
    .map(
      (p, i) => `<article class="entry"><a href="#read/${p.id}">
    ${!i ? '<img src="/cover.svg" alt="Abstract sunset over layered hills">' : ''}
    <div><p class="kicker">${esc(p.category)} &nbsp; · &nbsp; ${p.responses} comments</p>
    <h2>${esc(p.title)}</h2><p>${esc(p.excerpt)}${p.excerpt.length === 240 ? '…' : ''}</p>
    ${byline(p)}<strong>Read story ↗</strong></div></a></article>`,
    )
    .join('');
}
function article(p) {
  return `<article class="story">${link('← All stories', '')}<p class="kicker">${esc(p.category)}</p>
    <h1>${esc(p.title)}</h1>${byline(p)}
    ${me?.id === p.author_id ? button('Edit', 'edit') + button('Delete', 'remove', '', 'danger') : ''}
    <div class="copy">${esc(p.body)}</div>
    <h2>Conversation (${p.comments.length})</h2>
    ${
      me
        ? form('comment', area('Your comment', 'body', '', 'required maxlength="2000"'), 'Add comment')
        : button('Sign in to comment', 'login', '', 'primary')
    }
    ${p.comments
      .map(
        (c) => `<div class="comment">${byline(c)}<p class="copy">${esc(c.body)}</p>
    ${c.author_id === me?.id ? button('Delete comment', 'deleteComment', c.id, 'danger') : ''}</div>`,
      )
      .join('')}
    </article>`;
}
async function render(hash) {
  request++;
  let page;
  if (hash.startsWith('read/')) {
    current = await api('/posts/' + Number(hash.split('/')[1]));
    page = article(current);
  } else {
    page = `<div class="mast"><p class="kicker">An open journal &nbsp; / &nbsp; Essays &amp; ideas</p>
      <h1>Fieldnotes<span>.</span></h1></div><div class="tools"><h2>Latest stories</h2>
      <input id="search" type="search" placeholder="Search stories…" aria-label="Search stories">
      <select id="category" aria-label="Category">${options(['All topics', ...categories])}</select></div>
      <section id="feed">${cards(await api('/posts'))}</section>`;
  }
  return `<header>${link('Fieldnotes<span>.</span>', '', 'brand')}<nav>${button('✎ Write', 'new', '', 'quiet')}${account()}</nav></header>
    <main>${page}</main>`;
}
function hydrate() {
  if (!$('#feed')) return;
  $('.tools').oninput = () => {
    const next = ++request;
    const feed = $('#feed');
    const params = new URLSearchParams({
      q: $('#search').value,
      category: $('#category').selectedIndex ? $('#category').value : '',
    });
    feed.innerHTML = '<p class="loading">Searching…</p>';
    setTimeout(async () => {
      if (next !== request) return;
      try {
        const posts = await api('/posts?' + params);
        if (next === request) feed.innerHTML = cards(posts);
      } catch (error) {
        if (next === request)
          feed.innerHTML = empty('Search unavailable', esc(error.message), button('Reset', 'retry'));
      }
    }, 300);
  };
}
async function action(act, id) {
  if (!me) return signIn();
  if (act === 'new' || act === 'edit') {
    const p = act === 'edit' ? current : {};
    return modal(
      act === 'edit' ? 'Edit story' : 'New story',
      form(
        'post',
        input('Title', 'title', 'text', p.title, 'required maxlength="160"') +
          select('Topic', 'category', categories, p.category) +
          area('Story', 'body', p.body, 'required maxlength="30000"'),
        p.id ? 'Save changes' : 'Publish story',
        p.id,
      ),
    );
  }
  if (act === 'remove' && confirm('Delete this story and its comments?')) {
    await api('/posts/' + current.id, 'DELETE');
    return go('');
  }
  if (act === 'deleteComment' && confirm('Delete your comment?')) {
    await api('/comments/' + id, 'DELETE');
    return refresh();
  }
}
async function submit(name, id, data) {
  if (name === 'comment') {
    await api('/posts/' + current.id + '/comments', 'POST', data);
    await refresh();
    $('.story h2').scrollIntoView();
    return;
  }
  const post = await api('/posts' + (id ? '/' + id : ''), id ? 'PUT' : 'POST', data);
  return go('read/' + post.id);
}
start();
