const paths = {
  articles: 'src/data/articles.json',
  settings: 'src/data/admin-settings.json',
  profile: 'src/data/common.json',
};
const titles = { articles: '文章管理', settings: '站点设置', profile: '个人档案' };
const labels = { articles: '文章', settings: '站点设置', profile: '个人档案' };
const profileFields = [
  ['email', '邮箱'],
  ['githubUser', 'GitHub 用户名'],
  ['avatar', '头像路径'],
  ['wechatPublicName', '公众号名称'],
  ['wechatPublicQr', '公众号二维码路径'],
  ['wecomQr', '企业微信二维码路径'],
];

export function createDataModules({ api, route, adminApi, level = () => 'L1', say, onPublished }) {
  const $ = (id) => document.getElementById(id);
  const state = {};
  let current = '';
  let generation = 0;

  let loaded = null;

  async function load(path) {
    if (!loaded) loaded = adminApi('data').then((result) => result.data);
    const data = await loaded;
    if (!Object.hasOwn(data, path)) throw Error('远端缺少 ' + path + '，请先发布数据文件。');
    const text = JSON.stringify(data[path], null, 2) + '\n';
    state[path] = { text, original: text };
  }

  function field(host, label, value, onChange, type = 'text') {
    const wrap = document.createElement('label');
    wrap.textContent = label;
    const input = document.createElement(type === 'textarea' ? 'textarea' : 'input');
    if (type === 'textarea') input.rows = 4;
    else input.type = type;
    input.value = value;
    input.oninput = () => onChange(input.value);
    wrap.append(input);
    host.append(wrap);
    return input;
  }

  function parse(path) {
    try {
      return JSON.parse(state[path].text);
    } catch {
      return null;
    }
  }

  function sync(path, value) {
    state[path].text = JSON.stringify(value, null, 2) + '\n';
    update();
  }

  function renderArticles(host, path, ticket) {
    import('./articles.js').then(({ renderArticles: render }) => {
      if (ticket !== generation) return;
      const data = parse(path);
      if (!Array.isArray(data)) {
        host.textContent = '文章清单格式错误，请先修复 src/data/articles.json。';
        return;
      }
      render(host, {
        data: { [path]: data },
        changed: () => sync(path, data),
      });
    });
  }

  function renderSettings(host, path) {
    const data = parse(path);
    if (!data || !data.focus || !Array.isArray(data.nav)) {
      host.textContent = '站点设置格式错误，请先修复 src/data/admin-settings.json。';
      return;
    }
    field(host, '中文聚焦文案', data.focus.zh, (value) => {
      data.focus.zh = value;
      sync(path, data);
    });
    field(host, '英文聚焦文案', data.focus.en, (value) => {
      data.focus.en = value;
      sync(path, data);
    });
    const themeWrap = document.createElement('label');
    themeWrap.textContent = '默认主题';
    const theme = document.createElement('select');
    for (const value of ['dark', 'light']) theme.add(new Option(value, value));
    theme.value = data.theme;
    theme.onchange = () => {
      data.theme = theme.value;
      sync(path, data);
    };
    themeWrap.append(theme);
    host.append(themeWrap);
    const list = document.createElement('div');
    list.className = 'data-nav';
    data.nav.forEach((item) => {
      const row = document.createElement('fieldset');
      row.append(Object.assign(document.createElement('legend'), { textContent: item.id }));
      field(row, '中文', item.zh, (value) => {
        item.zh = value;
        sync(path, data);
      });
      field(row, 'English', item.en, (value) => {
        item.en = value;
        sync(path, data);
      });
      list.append(row);
    });
    host.append(list);
  }

  function renderProfile(host, path) {
    const data = parse(path);
    if (!data || !data.person) {
      host.textContent = '公共资料格式错误，请先修复 src/data/common.json。';
      return;
    }
    for (const [key, label] of profileFields) {
      field(host, label, data.person[key] || '', (value) => {
        data.person[key] = value;
        sync(path, data);
      });
    }
  }

  async function show(kind) {
    const ticket = ++generation;
    current = kind;
    const path = paths[kind];
    $('data-title').textContent = titles[kind];
    const host = $('data-host');
    host.replaceChildren();
    $('data-status').textContent = '正在读取…';
    try {
      if (!state[path]) await load(path);
    } catch (error) {
      if (ticket === generation) $('data-status').textContent = error.message;
      return;
    }
    if (ticket !== generation) return;
    if (kind === 'articles') renderArticles(host, path, ticket);
    else if (kind === 'settings') renderSettings(host, path);
    else renderProfile(host, path);
    update();
  }

  function update() {
    const dirty = Object.entries(state).filter(([, value]) => value.text !== value.original);
    $('data-publish').disabled = !dirty.length;
    $('data-status').textContent = dirty.length ? labels[current] + '有未发布修改' : '没有未发布修改';
  }

  async function publish() {
    const dirty = Object.entries(state).filter(([, value]) => value.text !== value.original);
    if (!dirty.length) return;
    for (const [path, value] of dirty) {
      try {
        JSON.parse(value.text);
      } catch {
        $('data-status').textContent = path + ' 不是有效 JSON，已暂停发布。';
        return;
      }
    }
    $('data-publish').disabled = true;
    $('data-status').textContent = '正在发布…';
    try {
      const ref = await api(route('/git/ref/heads/main'));
      const commit = await api(route('/git/commits/' + ref.object.sha));
      const entries = dirty.map(([path, value]) => ({ path, mode: '100644', type: 'blob', content: value.text }));
      const tree = await api(route('/git/trees'), 'POST', { base_tree: commit.tree.sha, tree: entries });
      const created = await api(route('/git/commits'), 'POST', {
        message: 'Update content\n\n[FLUXIAN:' + level() + ']',
        tree: tree.sha,
        parents: [ref.object.sha],
      });
      await api(route('/git/refs/heads/main'), 'PATCH', { sha: created.sha, force: false });
      for (const [, value] of dirty) value.original = value.text;
      onPublished(created.sha);
      $('data-status').textContent = '已提交，等待部署检查。';
      update();
    } catch (error) {
      $('data-status').textContent = error.message;
      say(error.message);
    }
  }

  $('data-publish').onclick = publish;
  return { show };
}
