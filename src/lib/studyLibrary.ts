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
    const update = () => {
      const terms = query.value.trim().toLowerCase().split(/\s+/).filter(Boolean);
      let matches = 0;
      for (const row of rows) {
        const text = (row.dataset.keywords || '').toLowerCase();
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
    };

    for (const button of buttons) {
      button.addEventListener('click', () => {
        subject.value = button.dataset.subject ?? '*';
        update();
      });
    }
    query.addEventListener('input', update);
    subject.addEventListener('change', update);
    format.addEventListener('change', update);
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
    update();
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
