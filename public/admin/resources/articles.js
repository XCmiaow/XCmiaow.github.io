const key = 'fluxian-article-drafts-v1';
const node = (tag, text = '') => {
  const el = document.createElement(tag);
  el.textContent = text;
  return el;
};
const button = (label, action) => {
  const el = node('button', label);
  el.type = 'button';
  el.onclick = action;
  return el;
};

export function renderArticles(host, ctx) {
  const articles = ctx.data['src/data/articles.json'];
  let drafts;
  try {
    drafts = JSON.parse(localStorage.getItem(key) || '[]');
    if (!Array.isArray(drafts)) throw Error();
  } catch {
    host.replaceChildren(node('p', '无法读取文章草稿，请检查浏览器存储设置。'));
    return;
  }

  function edit(draft) {
    const { article } = draft;
    const toolbar = node('div');
    toolbar.className = 'tools';
    const picker = node('select');
    picker.setAttribute('aria-label', '切换文章');
    const selected = draft.source ? 'public:' + draft.source : 'draft:' + draft.id;
    const syncOptions = () => {
      picker.replaceChildren();
      for (const item of drafts) {
        picker.add(new Option('本机草稿 · ' + (item.article.title || '未命名'), 'draft:' + item.id));
      }
      for (const item of articles) picker.add(new Option('发布清单 · ' + item.title, 'public:' + item.slug));
      if (!draft.source && !drafts.includes(draft)) picker.add(new Option('新文章',selected));
      picker.value = selected;
    };
    syncOptions();
    picker.onchange = () => {
      const [kind, id] = picker.value.split(':');
      if (kind === 'draft') edit(drafts.find(item => item.id === id));
      else {
        const existing = drafts.find(item => item.id === id);
        if (existing) edit(existing);
        else edit({ id, source: id, article: { ...articles.find(item => item.slug === id) } });
      }
    };
    toolbar.append(picker, button('新建文章', fresh));
    const note = node('p', '草稿只存在当前浏览器。加入发布清单后，点击全站「发布更新」才会公开。');
    note.className = 'muted';
    const status = node('p');
    status.setAttribute('role','status');
    const preview = node('section');
    preview.className = 'article-preview';
    const title = node('h3');
    const rendered = node('div');
    preview.append(title, rendered);
    let timer, controller;
    function showPreview() {
      clearTimeout(timer);
      controller?.abort();
      title.textContent = article.title || '正文预览';
      if (!article.body.trim()) {
        rendered.textContent = '在上方输入 Markdown 查看预览。';
        return;
      }
      timer = setTimeout(async () => {
        const request = new AbortController();
        controller = request;
        if (!preview.isConnected) return;
        try {
          const response = await fetch('/api/markdown', {
            method: 'POST', signal: request.signal,
            headers: { 'Content-Type': 'application/json', 'X-Fluxian': '1' },
            body: JSON.stringify({ body: article.body }),
          });
          if (!response.ok) throw Error();
          const {html} = await response.json();
          if (request.signal.aborted) return;
          const doc = new DOMParser().parseFromString(html, 'text/html');
          for (const link of doc.links) {
            link.target = '_blank';
            link.rel = 'noopener noreferrer';
          }
          rendered.replaceChildren(...doc.body.childNodes);
        } catch {
          if (!request.signal.aborted) rendered.textContent = '预览暂不可用，草稿可继续编辑。';
        }
      }, 240);
    }
    function saveLocal() {
      try {
        localStorage.setItem(key, JSON.stringify(drafts));
        return true;
      } catch {
        status.textContent = '草稿保存失败，请先复制正文，检查浏览器剩余空间。';
        return false;
      }
    }
    function field(label, name, type = 'text') {
      const wrap = node('label', label);
      const control = node(name === 'body' ? 'textarea' : 'input');
      if (name === 'body') control.rows = 12;
      else control.type = type;
      control.value = article[name];
      if (name === 'slug') {
        control.readOnly = articles.some(item => item.slug === draft.id);
        control.maxLength = 80;
      }
      control.oninput = () => {
        article[name] = control.value;
        if (!drafts.includes(draft)) {
          delete draft.source;
          drafts.unshift(draft);
        }
        if (saveLocal()) status.textContent = '已保存本机草稿。修改后需重新加入发布清单。';
        syncOptions();
        picker.value = 'draft:' + draft.id;
        if (name === 'body' || name === 'title') showPreview();
      };
      wrap.append(control);
      return wrap;
    }
    const actions = node('div');
    actions.className = 'tools';
    const add = button('加入发布清单', () => {
      if (!article.title.trim() || !article.body.trim() || !article.date || !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(article.slug)) {
        status.textContent = '请填写标题、日期和正文，网址标识限小写字母、数字和连接符。';
        return;
      }
      const index = articles.findIndex(item => item.slug === article.slug);
      if (index !== -1 && draft.id !== article.slug) {
        status.textContent = '网址标识已被其他文章使用，请更换。';
        return;
      }
      const published = { ...article };
      if (index < 0) articles.unshift(published);
      else articles[index] = published;
      ctx.changed();
      drafts = drafts.filter(item => item !== draft);
      if (saveLocal()) edit({ id: article.slug, source: article.slug, article: { ...article } });
    });
    add.className = 'primary';
    actions.append(add, button('放弃本机草稿', () => {
      if (!drafts.includes(draft) || !confirm('放弃这篇文章的本机草稿？已加入发布清单的内容会保留。')) return;
      drafts = drafts.filter(item => item !== draft);
      if (saveLocal()) fresh();
    }));
    if (articles.some(item => item.slug === draft.id)) actions.append(button('转回草稿', () => {
      if (!confirm('转回本机草稿？下次发布时将从网站移除这篇文章。')) return;
      delete draft.source;
      if (!drafts.includes(draft)) drafts.unshift(draft);
      if (!saveLocal()) return;
      articles.splice(articles.findIndex(item => item.slug === draft.id), 1);
      ctx.changed();
      edit(draft);
    }));
    if (draft.source) status.textContent = '当前版本已在发布清单中。';
    host.replaceChildren(toolbar, note, field('标题','title'), field('网址标识','slug'), field('日期','date','date'), field('正文 · Markdown','body'), actions, status, preview);
    showPreview();
  }
  function fresh() {
    const now = new Date();
    const date = new Date(now.getTime() - now.getTimezoneOffset() * 60000).toISOString().slice(0,10);
    const id = 'post-' + crypto.randomUUID().slice(0,8);
    edit({ id, article: { slug: id, title: '', date, body: '' } });
  }
  if (drafts.length) edit(drafts[0]);
  else fresh();
}
