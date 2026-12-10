import { mountOnPage } from './pageLifecycle';
import {
  getFavorites,
  getHistory,
  isFavorite,
  publicHref,
  removeHistory,
  setFavorite,
  visit,
  type Entry,
} from './localLibrary';

mountOnPage((signal) => {
  const panel = document.querySelector<HTMLElement>('[data-local-library]');
  if (!panel || !document.body.hasAttribute('data-site-gravity')) return;
  const zh = panel.dataset.lang === 'zh';
  const favorites = panel.querySelector<HTMLUListElement>('[data-library-favorites]');
  const history = panel.querySelector<HTMLUListElement>('[data-library-history]');
  const current = panel.querySelector<HTMLButtonElement>('[data-library-current]');
  const status = panel.querySelector<HTMLElement>('[data-library-status]');
  if (!favorites || !history || !current || !status) return;
  const href = publicHref(location.pathname);
  const title = document.querySelector('main h1, .a4-page h1')?.textContent?.trim() || document.title;
  if (href) {
    visit(href, title);
    if (isFavorite(href)) setFavorite(href, title, true);
    current.hidden = false;
  }

  const studyButtons = [...document.querySelectorAll<HTMLButtonElement>('[data-study-favorite]')];
  const feedback = (ok: boolean) => {
    status.textContent = ok
      ? zh
        ? '已更新本地记录。'
        : 'Local records updated.'
      : zh
        ? '无法保存，请检查本地存储或收藏数量。'
        : 'Could not save. Check storage or the favorites limit.';
  };

  const renderList = (list: HTMLUListElement, entries: Entry[], favorite: boolean) => {
    list.replaceChildren();
    if (!entries.length) {
      const empty = document.createElement('li');
      empty.textContent = zh ? '暂无记录' : 'No records yet';
      list.append(empty);
      return;
    }
    for (const item of entries) {
      const row = document.createElement('li');
      const link = document.createElement('a');
      link.href = item.href;
      link.textContent = item.title;
      if (item.href.startsWith('/study-materials/')) {
        link.target = '_blank';
        link.rel = 'noopener noreferrer';
      }
      const remove = document.createElement('button');
      remove.type = 'button';
      remove.textContent = zh ? '移除' : 'Remove';
      remove.setAttribute('aria-label', (zh ? '移除：' : 'Remove: ') + item.title);
      remove.addEventListener('click', () => {
        feedback(favorite ? setFavorite(item.href, item.title, false) : removeHistory(item.href));
        panel.querySelector<HTMLButtonElement>('[data-library-clear]')?.focus();
      });
      row.append(link, remove);
      list.append(row);
    }
  };

  const sync = () => {
    renderList(favorites, getFavorites(), true);
    renderList(history, getHistory(), false);
    const selected = Boolean(href && isFavorite(href));
    current.textContent = selected ? (zh ? '已收藏本页' : 'Page saved') : zh ? '收藏本页' : 'Save this page';
    current.setAttribute('aria-pressed', String(selected));
    for (const button of studyButtons) {
      const saved = isFavorite(button.dataset.studyFavorite ?? '');
      button.setAttribute('aria-pressed', String(saved));
      button.textContent = saved ? (zh ? '已收藏' : 'Saved') : zh ? '收藏' : 'Save';
      button.hidden = false;
    }
  };

  current.addEventListener(
    'click',
    () => {
      if (href) feedback(setFavorite(href, title, !isFavorite(href)));
    },
    { signal },
  );
  panel.querySelector('[data-library-clear]')?.addEventListener('click', () => feedback(removeHistory()), { signal });
  for (const button of studyButtons) {
    button.addEventListener(
      'click',
      () => {
        const url = button.dataset.studyFavorite ?? '';
        const name = button.closest('[data-study-file]')?.querySelector('h3')?.textContent?.trim() || url;
        const ok = setFavorite(url, name, !isFavorite(url));
        if (!ok) button.title = zh ? '本地保存失败' : 'Local save failed';
        else button.removeAttribute('title');
      },
      { signal },
    );
  }
  document.querySelectorAll<HTMLAnchorElement>('[data-study-file] a[href]').forEach((link) => {
    link.addEventListener(
      'click',
      () => {
        const name = link.closest('[data-study-file]')?.querySelector('h3')?.textContent?.trim() || link.pathname;
        visit(link.pathname, name);
      },
      { signal },
    );
  });
  panel.querySelector('.local-library-link')?.addEventListener(
    'click',
    () => {
      panel.closest('dialog')?.close();
    },
    { signal },
  );
  window.addEventListener('fluxian:library-change', sync, { signal });
  window.addEventListener('storage', sync, { signal });
  sync();
});
