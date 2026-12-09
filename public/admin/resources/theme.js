(() => {
  const key = 'resume-theme';
  const root = document.documentElement;
  function apply(value, persist = false) {
    const dark = value !== 'light';
    if (dark) root.setAttribute('data-theme', 'dark');
    else root.removeAttribute('data-theme');
    document.querySelector('meta[name="theme-color"]')?.setAttribute('content', dark ? '#080a0b' : '#f4efe5');
    const toggle = document.getElementById('theme-toggle');
    if (toggle) toggle.setAttribute('aria-pressed', String(dark));
    if (persist) {
      try { localStorage.setItem(key, dark ? 'dark' : 'light'); } catch {}
    }
  }
  try { apply(localStorage.getItem(key)); } catch { apply('dark'); }
  document.addEventListener('DOMContentLoaded', () => {
    apply(root.hasAttribute('data-theme') ? 'dark' : 'light');
    document.getElementById('theme-toggle')?.addEventListener('click', () => {
      apply(root.hasAttribute('data-theme') ? 'light' : 'dark', true);
    });
  });
  window.addEventListener('storage', (event) => {
    if (event.key === key) apply(event.newValue);
  });
})();
