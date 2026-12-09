const library = document.querySelector<HTMLElement>('[data-study-library]');

if (library) {
  const query = library.querySelector<HTMLInputElement>('[data-study-query]');
  const subject = library.querySelector<HTMLSelectElement>('[data-study-subject]');
  const format = library.querySelector<HTMLSelectElement>('[data-study-format]');
  const count = library.querySelector<HTMLElement>('[data-study-count]');
  const empty = library.querySelector<HTMLElement>('[data-study-empty]');
  const rows = [...library.querySelectorAll<HTMLElement>('[data-study-file]')];
  const buttons = [...library.querySelectorAll<HTMLButtonElement>('[data-subject]')];
  const zh = library.dataset.lang === 'zh';

  if (query && subject && format && count) {
    const normalize = (value: string) => value.normalize('NFKC').trim().toLowerCase();
    const restoreFilters = () => {
      const params = new URLSearchParams(location.search);
      query.value = (params.get('q') ?? '').slice(0, 200);
      const requestedSubject = params.get('subject') ?? '*';
      const requestedFormat = params.get('format') ?? '*';
      subject.value = Array.from(subject.options).some((option) => option.value === requestedSubject)
        ? requestedSubject
        : '*';
      format.value = Array.from(format.options).some((option) => option.value === requestedFormat)
        ? requestedFormat
        : '*';
      if (location.hash) {
        const target = rows.find((row) => '#' + row.id === location.hash);
        if (target) {
          query.value = '';
          subject.value = target.dataset.subject ?? '*';
          format.value = '*';
        }
      }
    };
    const update = (sync = true) => {
      const terms = normalize(query.value).split(/\s+/).filter(Boolean);
      let matches = 0;
      for (const row of rows) {
        const text = normalize(row.dataset.keywords || '');
        const visible =
          terms.every((term) => text.includes(term)) &&
          (subject.value === '*' || row.dataset.subject === subject.value) &&
          (format.value === '*' || row.dataset.format === format.value);
        row.hidden = !visible;
        if (visible) matches++;
      }
      count.textContent = zh ? `显示 ${matches} / ${rows.length} 份资料` : `Showing ${matches} of ${rows.length} files`;
      if (empty) empty.hidden = matches > 0;
      for (const button of buttons) {
        button.setAttribute('aria-pressed', String(button.dataset.subject === subject.value));
      }
      if (sync) {
        const url = new URL(location.href);
        url.hash = '';
        const filters = [
          ['q', query.value.trim().slice(0, 200)],
          ['subject', subject.value === '*' ? '' : subject.value],
          ['format', format.value === '*' ? '' : format.value],
        ] as const;
        for (const [key, value] of filters) {
          if (value) url.searchParams.set(key, value);
          else url.searchParams.delete(key);
        }
        if (url.href !== location.href) history.replaceState(history.state, '', url);
      }
    };

    for (const button of buttons) {
      button.addEventListener('click', () => {
        subject.value = button.dataset.subject ?? '*';
        update();
      });
    }
    query.addEventListener('input', () => update());
    subject.addEventListener('change', () => update());
    format.addEventListener('change', () => update());
    const restore = () => {
      restoreFilters();
      update(false);
      const target = rows.find((row) => '#' + row.id === location.hash);
      target?.scrollIntoView({ block: 'nearest' });
    };
    addEventListener('popstate', restore);
    addEventListener('hashchange', restore);
    library.querySelector('[data-study-share]')?.addEventListener('click', async () => {
      const feedback = library.querySelector<HTMLElement>('[data-study-share-status]');
      try {
        await navigator.clipboard.writeText(location.href);
        if (feedback) feedback.textContent = zh ? '链接已复制' : 'Link copied';
      } catch {
        if (feedback) feedback.textContent = zh ? '请复制浏览器地址栏的链接' : 'Copy the URL from your address bar';
      }
    });
    library.querySelector('[data-study-reset]')?.addEventListener('click', () => {
      query.value = '';
      subject.value = '*';
      format.value = '*';
      update();
      query.focus();
    });
    library.querySelectorAll<HTMLElement>('[data-study-controls]').forEach((control) => {
      control.hidden = false;
    });
    restore();
  }
}

const metrics = document.querySelector<HTMLElement>('[data-study-metrics]');
if (metrics) {
  const zh = document.documentElement.lang.startsWith('zh');
  void fetch('/study-stats.json', { cache: 'no-cache' })
    .then((response) => {
      if (!response.ok) throw new Error('Statistics unavailable');
      return response.json() as Promise<{
        updatedAt: string | null;
        pageviews: number | null;
        downloads: number | null;
        files: Record<string, { views: number; downloads: number }>;
      }>;
    })
    .then((stats) => {
      if (!stats.updatedAt || stats.pageviews === null || stats.downloads === null) return;
      const day = stats.updatedAt.slice(0, 10);
      metrics.textContent = zh
        ? `近30天 · 页面访问 ${stats.pageviews} · 下载点击 ${stats.downloads} · 更新于 ${day}`
        : `Last 30 days · Page views ${stats.pageviews} · Download clicks ${stats.downloads} · Updated ${day}`;
      document.querySelectorAll<HTMLElement>('[data-file-metrics]').forEach((element) => {
        const item = stats.files[element.dataset.fileMetrics ?? ''];
        if (item) {
          element.textContent = zh
            ? `预览 ${item.views} · 下载 ${item.downloads}`
            : `Views ${item.views} · Downloads ${item.downloads}`;
        }
      });
    })
    .catch(() => {});
}
