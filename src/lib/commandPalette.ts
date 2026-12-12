import { mountOnPage } from './pageLifecycle';

type SearchItem = {
  lang: string;
  title: string;
  href: string;
  kind: string;
  description: string;
  action?: () => void;
};

const normalize = (value: string) => value.normalize('NFKC').toLowerCase().trim();

mountOnPage((signal) => {
  const dialog = document.querySelector<HTMLDialogElement>('#fluxian-command');
  if (dialog) initializePalette(dialog, signal);
});

function initializePalette(panel: HTMLDialogElement, signal: AbortSignal) {
  const input = panel.querySelector<HTMLInputElement>('input');
  const results = panel.querySelector<HTMLElement>('.command-results');
  const status = panel.querySelector<HTMLElement>('.command-status');
  if (!input || !results || !status) return;
  const lang = panel.dataset.lang ?? 'zh';
  const zh = lang === 'zh';
  const prefix = zh ? '' : '/en';
  const quick: SearchItem[] = [
    { lang, title: 'FLUXIAN-LAB', href: prefix + '/', kind: zh ? '首页' : 'Home', description: '浔川' },
    {
      lang,
      title: zh ? '复习资料库' : 'Study archive',
      href: prefix + '/resources/',
      kind: zh ? '资源' : 'Resource',
      description: zh ? '课程复习、PDF 预览与下载' : 'Course revision, PDF preview and download',
    },
    {
      lang,
      title: zh ? '科研与工程作品集' : 'Research & Engineering Portfolio',
      href: prefix + '/projects',
      kind: zh ? '作品' : 'Project',
      description: 'Chemistry · Engineering · Software',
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
  let loaded = false;
  let selected = 0;
  let trigger: HTMLElement | null = null;

  const render = () => {
    const tokens = normalize(input.value).split(/\s+/).filter(Boolean);
    const candidates = [...quick, ...entries.filter((item) => item.lang === lang)];
    const seen = new Set<string>();
    const pool = candidates.filter((item) => {
      const key = item.href || item.title;
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    });
    const items = pool
      .filter((item) =>
        tokens.every((token) =>
          normalize([item.title, item.description, item.kind, item.href].join(' ')).includes(token),
        ),
      )
      .sort((a, b) => {
        if (!tokens.length) return 0;
        const score = (item: SearchItem) =>
          tokens.reduce((sum, token) => sum + (normalize(item.title).includes(token) ? 2 : 0), 0);
        return score(b) - score(a);
      })
      .slice(0, 12);
    results.replaceChildren();
    selected = 0;
    const grouped = new Map<string, SearchItem[]>();
    for (const item of items) {
      const group = grouped.get(item.kind) ?? [];
      group.push(item);
      grouped.set(item.kind, group);
    }
    let index = 0;
    for (const [label, group] of grouped) {
      const section = document.createElement('section');
      const heading = document.createElement('h3');
      heading.className = 'command-group-title';
      heading.textContent = label;
      section.append(heading);
      for (const item of group) {
        const node = item.action ? document.createElement('button') : document.createElement('a');
        node.className = 'command-item';
        if (node instanceof HTMLAnchorElement) node.href = item.href;
        if (node instanceof HTMLButtonElement) node.type = 'button';
        const title = document.createElement('span');
        title.textContent = item.title;
        const copy = document.createElement('span');
        copy.className = 'command-copy';
        copy.append(title);
        if (item.description) {
          const description = document.createElement('small');
          description.className = 'command-description';
          description.textContent = item.description;
          copy.append(description);
        }
        node.append(copy);
        node.toggleAttribute('data-selected', index === 0);
        if (item.action) {
          node.addEventListener('click', () => {
            item.action?.();
            panel.close();
          });
        }
        section.append(node);
        index += 1;
      }
      results.append(section);
    }
    if (failed)
      status.textContent = zh ? '索引暂不可用，可使用快捷入口。' : 'Index unavailable. Quick links remain available.';
    else if (!loaded) status.textContent = zh ? '正在加载索引…' : 'Loading index…';
    else if (items.length) status.textContent = zh ? `显示 ${items.length} 项结果` : `${items.length} results`;
    else status.textContent = zh ? '未找到相关内容' : 'No matching results';
  };

  const load = () => {
    if (!loading) {
      failed = false;
      loading = fetch('/search-index.json', { credentials: 'same-origin', cache: 'no-cache' })
        .then((response) => {
          if (!response.ok) throw new Error('Index unavailable');
          return response.json() as Promise<SearchItem[]>;
        })
        .then((items) => {
          entries = items.filter((item) => item.href.startsWith('/') && !item.href.startsWith('//'));
          loaded = true;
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
  panel.addEventListener('click', (event) => {
    if (event.target !== panel) return;
    const bounds = panel.getBoundingClientRect();
    if (
      event.clientX < bounds.left ||
      event.clientX > bounds.right ||
      event.clientY < bounds.top ||
      event.clientY > bounds.bottom
    ) {
      panel.close();
    }
  });
  document.addEventListener(
    'keydown',
    (event) => {
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'k') {
        event.preventDefault();
        open();
      }
    },
    { signal },
  );
  panel.addEventListener('keydown', (event) => {
    if (event.key === 'Escape' && panel.open) {
      event.preventDefault();
      panel.close();
      return;
    }
    const nodes = Array.from(results.querySelectorAll<HTMLElement>('.command-item'));
    if (!nodes.length) return;
    if (!event.isComposing && (event.key === 'ArrowDown' || event.key === 'ArrowUp')) {
      event.preventDefault();
      selected = (selected + (event.key === 'ArrowDown' ? 1 : -1) + nodes.length) % nodes.length;
      nodes.forEach((node, index) => node.toggleAttribute('data-selected', index === selected));
      nodes[selected]?.scrollIntoView({ block: 'nearest' });
    } else if (!event.isComposing && event.key === 'Enter' && document.activeElement === input) {
      event.preventDefault();
      nodes[selected]?.click();
    }
  });
}
