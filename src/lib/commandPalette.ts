type SearchItem = {
  lang: string;
  title: string;
  href: string;
  kind: string;
  description: string;
  action?: () => void;
};

const dialog = document.querySelector<HTMLDialogElement>('#fluxian-command');
if (dialog) initializePalette(dialog);

function initializePalette(panel: HTMLDialogElement) {
  const input = panel.querySelector<HTMLInputElement>('input');
  const results = panel.querySelector<HTMLElement>('.command-results');
  const status = panel.querySelector<HTMLElement>('.command-status');
  if (!input || !results || !status) return;
  const lang = panel.dataset.lang ?? 'zh';
  const zh = lang === 'zh';
  const prefix = zh ? '' : '/en';
  const quick: SearchItem[] = [
    { lang, title: 'FLUXIAN', href: prefix + '/', kind: zh ? '首页' : 'Home', description: '浔川' },
    {
      lang,
      title: zh ? '硅基余烬' : 'Silicon Embers',
      href: prefix + '/silicon-ashes/writing/',
      kind: zh ? '文章' : 'Writing',
      description: 'blog education',
    },
    {
      lang,
      title: zh ? '切换明暗主题' : 'Toggle color theme',
      href: '',
      kind: zh ? '操作' : 'Command',
      description: 'theme dark light',
      action: () => document.querySelector<HTMLButtonElement>('[data-theme-toggle], #themeToggle')?.click(),
    },
  ];
  let entries: SearchItem[] = [];
  let loading: Promise<void> | undefined;
  let failed = false;
  let selected = 0;
  let trigger: HTMLElement | null = null;

  const render = () => {
    const tokens = input.value.toLowerCase().trim().split(/\s+/).filter(Boolean);
    const pool = [...quick, ...entries.filter((item) => item.lang === lang)];
    const items = pool
      .filter((item) =>
        tokens.every((token) =>
          [item.title, item.description, item.kind, item.href].join(' ').toLowerCase().includes(token),
        ),
      )
      .sort((a, b) => {
        if (!tokens.length) return 0;
        const score = (item: SearchItem) =>
          tokens.reduce((sum, token) => sum + (item.title.toLowerCase().includes(token) ? 2 : 0), 0);
        return score(b) - score(a);
      })
      .slice(0, 12);
    results.replaceChildren();
    selected = 0;
    for (const [index, item] of items.entries()) {
      const node = item.action ? document.createElement('button') : document.createElement('a');
      node.className = 'command-item';
      if (node instanceof HTMLAnchorElement) node.href = item.href;
      if (node instanceof HTMLButtonElement) node.type = 'button';
      const title = document.createElement('span');
      title.textContent = item.title;
      const kind = document.createElement('span');
      kind.className = 'command-kind';
      kind.textContent = item.kind;
      node.append(title, kind);
      node.toggleAttribute('data-selected', index === 0);
      if (item.action) {
        node.addEventListener('click', () => {
          item.action?.();
          panel.close();
        });
      }
      results.append(node);
    }
    status.textContent = failed
      ? zh
        ? '索引暂不可用，可使用快捷入口。'
        : 'Index unavailable. Quick links remain available.'
      : items.length
        ? zh
          ? '搜索与快捷访问'
          : 'Search and quick access'
        : zh
          ? '未找到相关内容'
          : 'No matching results';
  };

  const load = () => {
    if (!loading) {
      loading = fetch('/search-index.json', { credentials: 'same-origin' })
        .then((response) => {
          if (!response.ok) throw new Error('Index unavailable');
          return response.json() as Promise<SearchItem[]>;
        })
        .then((items) => {
          entries = items.filter((item) => item.href.startsWith('/') && !item.href.startsWith('//'));
        })
        .catch(() => {
          failed = true;
          loading = undefined;
        })
        .finally(render);
    }
    return loading;
  };

  const open = () => {
    if (panel.open || document.querySelector('dialog[open]')) return;
    trigger = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    input.value = '';
    render();
    panel.showModal();
    input.focus();
    void load();
  };

  document.querySelectorAll<HTMLButtonElement>('[data-command-open]').forEach((button) => {
    button.hidden = false;
    button.addEventListener('click', open);
  });
  panel.querySelector('[data-command-close]')?.addEventListener('click', () => panel.close());
  panel.addEventListener('close', () => trigger?.focus());
  input.addEventListener('input', render);
  document.addEventListener('keydown', (event) => {
    if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'k') {
      event.preventDefault();
      open();
    }
  });
  panel.addEventListener('keydown', (event) => {
    if (event.key === 'Escape' && panel.open) {
      event.preventDefault();
      panel.close();
      return;
    }
    const nodes = Array.from(results.querySelectorAll<HTMLElement>('.command-item'));
    if (!nodes.length) return;
    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault();
      selected = (selected + (event.key === 'ArrowDown' ? 1 : -1) + nodes.length) % nodes.length;
      nodes.forEach((node, index) => node.toggleAttribute('data-selected', index === selected));
      nodes[selected]?.scrollIntoView({ block: 'nearest' });
    } else if (event.key === 'Enter' && document.activeElement === input) {
      event.preventDefault();
      nodes[selected]?.click();
    }
  });
}
