import { mountOnPage } from './pageLifecycle';
import { isFavorite, setFavorite } from './localLibrary';

mountOnPage((signal) => {
  const tools = document.querySelector<HTMLElement>('[data-reading-tools]');
  const content = document.querySelector<HTMLElement>('.article-page .prose, .course-prose');
  const project = document.querySelector<HTMLElement>('.project-detail-content, .case-sections');
  if (tools && (content || project)) initializeReading(tools, (content || project)!, signal, !content);
});

function initializeReading(panel: HTMLElement, prose: HTMLElement, signal: AbortSignal, project: boolean) {
  const progress = panel.querySelector<HTMLProgressElement>('progress');
  const resume = panel.querySelector<HTMLButtonElement>('[data-reading-resume]');
  const trace = panel.querySelector<HTMLElement>('[data-reading-trace]');
  if (!progress || !resume || !trace) return;
  const key = 'fluxian-reading:' + location.pathname.replace(/\/$/, '');
  let saved = 0;
  try {
    const value = Number(localStorage.getItem(key));
    saved = Number.isFinite(value) ? Math.max(0, Math.min(1, value)) : 0;
  } catch {}
  if (!project) prose.before(panel);
  panel.hidden = false;
  const save = panel.querySelector<HTMLButtonElement>('[data-reading-save]');
  if (save && !project) {
    const href = location.pathname;
    const title = document.querySelector('main h1')?.textContent?.trim() || document.title;
    let bookmarked = isFavorite(href);
    const syncSave = () => {
      save.setAttribute('aria-pressed', String(bookmarked));
      save.textContent = bookmarked ? (save.dataset.savedLabel ?? '') : (save.dataset.saveLabel ?? '');
    };
    save.hidden = false;
    syncSave();
    save.addEventListener(
      'click',
      () => {
        if (setFavorite(href, title, !bookmarked)) bookmarked = isFavorite(href);
        syncSave();
      },
      { signal },
    );
    const refreshBookmark = () => {
      bookmarked = isFavorite(href);
      syncSave();
    };
    window.addEventListener('fluxian:library-change', refreshBookmark, { signal });
    window.addEventListener('storage', refreshBookmark, { signal });
  }
  const indicator = panel.querySelector<HTMLElement>('[data-reading-percent]');
  const outline = panel.querySelector<HTMLDetailsElement>('[data-reading-outline]');
  const headings = Array.from(prose.querySelectorAll<HTMLElement>('h2, h3'));
  headings.forEach((heading, index) => {
    if (heading.id) return;
    let id = `reading-section-${index + 1}`;
    while (document.getElementById(id)) id += '-section';
    heading.id = id;
  });
  const outlineLinks: HTMLAnchorElement[] = [];
  if (!project && outline && headings.length >= 2) {
    const list = outline.querySelector('nav');
    for (const heading of headings) {
      const link = document.createElement('a');
      link.href = '#' + encodeURIComponent(heading.id);
      link.textContent = heading.textContent?.trim() || heading.id;
      if (heading.tagName === 'H3') link.classList.add('subheading');
      list?.append(link);
      outlineLinks.push(link);
    }
    outline.hidden = false;
    list?.addEventListener('click', () => {
      outline.open = false;
    });
  }
  resume.hidden = project || saved < 0.05 || saved >= 0.98 || Boolean(location.hash);
  let started = false;
  let frame = 0;
  let timer = 0;

  const geometry = () => {
    const rect = prose.getBoundingClientRect();
    const top = Math.max(0, rect.top + scrollY - 80);
    const end = Math.min(document.documentElement.scrollHeight - innerHeight, rect.bottom + scrollY - innerHeight + 24);
    return { top, length: Math.max(1, end - top) };
  };

  const current = () => {
    const { top, length } = geometry();
    return Math.max(0, Math.min(1, (scrollY - top) / length));
  };

  const persist = () => {
    if (!started || project) return;
    try {
      localStorage.setItem(key, String(current()));
    } catch {}
  };

  const update = () => {
    frame = 0;
    const value = current() * 100;
    trace.hidden = prose.scrollHeight <= innerHeight * 1.15;
    trace.style.setProperty('--trace-progress', `${value.toFixed(3)}%`);
    trace.dataset.edge = value <= 0.01 ? 'start' : value >= 99.99 ? 'end' : 'middle';
    progress.value = value;
    if (project) return;
    if (indicator) indicator.textContent = `${Math.round(progress.value)}%`;
    let active = -1;
    headings.forEach((heading, index) => {
      if (heading.getBoundingClientRect().top <= 120) active = index;
    });
    outlineLinks.forEach((link, index) => {
      if (active === index) link.setAttribute('aria-current', 'location');
      else link.removeAttribute('aria-current');
    });
  };

  const scroll = () => {
    if (!frame) frame = requestAnimationFrame(update);
    if (project) return;
    if (current() > 0.01) started = true;
    if (started && !resume.hidden) resume.hidden = true;
    clearTimeout(timer);
    timer = window.setTimeout(persist, 300);
  };

  resume.addEventListener('click', () => {
    const { top, length } = geometry();
    window.scrollTo({ top: top + length * saved, behavior: 'instant' });
    resume.hidden = true;
    started = true;
    update();
    persist();
  });
  addEventListener('scroll', scroll, { passive: true, signal });
  addEventListener('resize', update, { signal });
  const observer = new ResizeObserver(() => {
    if (!frame) frame = requestAnimationFrame(update);
  });
  observer.observe(prose);
  addEventListener('pagehide', persist, { signal });
  signal.addEventListener(
    'abort',
    () => {
      persist();
      observer.disconnect();
      clearTimeout(timer);
      cancelAnimationFrame(frame);
    },
    { once: true },
  );
  update();
}
