const tools = document.querySelector<HTMLElement>('[data-reading-tools]');
const content = document.querySelector<HTMLElement>('.article-page .prose, .course-prose');
if (tools && content) initializeReading(tools, content);

function initializeReading(panel: HTMLElement, prose: HTMLElement) {
  const progress = panel.querySelector<HTMLProgressElement>('progress');
  const resume = panel.querySelector<HTMLButtonElement>('[data-reading-resume]');
  if (!progress || !resume) return;
  const key = 'fluxian-reading:' + location.pathname.replace(/\/$/, '');
  let saved = 0;
  try {
    saved = Number(localStorage.getItem(key)) || 0;
  } catch {}
  prose.before(panel);
  panel.hidden = false;
  resume.hidden = saved < 0.05 || saved >= 0.98 || Boolean(location.hash);
  let started = false;
  let frame = 0;
  let timer = 0;

  const geometry = () => {
    const top = prose.getBoundingClientRect().top + scrollY - 80;
    return { top, length: Math.max(1, prose.scrollHeight - innerHeight + 160) };
  };

  const current = () => {
    const { top, length } = geometry();
    return Math.max(0, Math.min(1, (scrollY - top) / length));
  };

  const persist = () => {
    if (!started) return;
    try {
      localStorage.setItem(key, String(current()));
    } catch {}
  };

  const update = () => {
    frame = 0;
    progress.value = Math.round(current() * 100);
  };

  const scroll = () => {
    if (!frame) frame = requestAnimationFrame(update);
    if (current() > 0.01) started = true;
    clearTimeout(timer);
    timer = window.setTimeout(persist, 300);
  };

  resume.addEventListener('click', () => {
    const { top, length } = geometry();
    window.scrollTo({ top: top + length * saved, behavior: 'instant' });
    resume.hidden = true;
    started = true;
    update();
  });
  addEventListener('scroll', scroll, { passive: true });
  addEventListener('resize', update);
  addEventListener('pagehide', persist);
  update();
}
