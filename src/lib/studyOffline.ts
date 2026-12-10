import { mountOnPage } from './pageLifecycle';

const SAVED = 'fluxian-saved-study-v1';

function requestWorker(worker: ServiceWorker, type: string, href?: string, timeout = 120000) {
  return new Promise<boolean>((resolve) => {
    const channel = new MessageChannel();
    const finish = (ok: boolean) => {
      window.clearTimeout(timer);
      channel.port1.close();
      resolve(ok);
    };
    const timer = window.setTimeout(() => finish(false), timeout);
    channel.port1.onmessage = (event) => finish(event.data?.ok === true);
    try {
      worker.postMessage({ type, href }, [channel.port2]);
    } catch {
      finish(false);
    }
  });
}

mountOnPage((signal) => {
  const panel = document.querySelector<HTMLElement>('[data-offline-study]');
  if (!panel || !('serviceWorker' in navigator) || !('caches' in window)) return;
  const zh = panel.dataset.lang === 'zh';
  const count = panel.querySelector<HTMLElement>('[data-offline-count]');
  const list = panel.querySelector<HTMLUListElement>('[data-offline-list]');
  const status = panel.querySelector<HTMLElement>('[data-offline-status]');
  if (!count || !list || !status) return;
  const buttons = [...document.querySelectorAll<HTMLButtonElement>('[data-study-save]')];

  const init = async () => {
    const registration = await navigator.serviceWorker.ready;
    const worker = registration.active;
    if (!worker || signal.aborted || !(await requestWorker(worker, 'FLUXIAN_OFFLINE_STATUS', undefined, 1500))) return;
    if (signal.aborted) return;
    panel.hidden = false;
    if (location.hash === '#offline-study' && panel instanceof HTMLDetailsElement) {
      panel.open = true;
      panel.scrollIntoView({ block: 'start' });
    }
    let busy = false;

    const refresh = async () => {
      const cache = await caches.open(SAVED);
      const keys = await cache.keys();
      const urls = new Set(keys.map((key) => key.url));
      count.textContent = zh ? `已保存 ${keys.length} 份资料` : `${keys.length} saved files`;
      list.replaceChildren();
      for (const request of keys) {
        const row = document.createElement('li');
        const link = document.createElement('a');
        const url = new URL(request.url);
        link.href = url.href;
        link.target = '_blank';
        link.rel = 'noopener noreferrer';
        link.textContent = decodeURIComponent(url.pathname.split('/').at(-1) ?? url.pathname);
        const remove = document.createElement('button');
        remove.type = 'button';
        remove.textContent = zh ? '删除离线副本' : 'Remove offline copy';
        remove.addEventListener('click', () => void change(url.href, false), { signal });
        row.append(link, remove);
        list.append(row);
      }
      for (const button of buttons) {
        const saved = urls.has(new URL(button.dataset.studySave ?? '', location.href).href);
        button.hidden = false;
        button.disabled = busy;
        button.textContent = saved ? (zh ? '已离线保存' : 'Saved offline') : zh ? '离线保存' : 'Save offline';
        button.setAttribute('aria-pressed', String(saved));
      }
    };

    const change = async (href: string, save: boolean) => {
      if (busy || signal.aborted) return;
      busy = true;
      buttons.forEach((button) => (button.disabled = true));
      panel.setAttribute('open', '');
      status.textContent = zh ? (save ? '正在保存…' : '正在删除…') : save ? 'Saving…' : 'Removing…';
      try {
        const ok = await requestWorker(worker, save ? 'FLUXIAN_SAVE_STUDY' : 'FLUXIAN_REMOVE_STUDY', href);
        status.textContent = ok
          ? zh
            ? save
              ? '已保存到此设备。'
              : '已删除离线副本。'
            : save
              ? 'Saved on this device.'
              : 'Offline copy removed.'
          : zh
            ? '操作未完成，请检查网络与存储空间后重试。'
            : 'Could not complete. Check connection and storage, then retry.';
      } finally {
        busy = false;
        await refresh();
      }
    };

    for (const button of buttons) {
      button.addEventListener(
        'click',
        () => {
          const href = button.dataset.studySave;
          if (href && button.getAttribute('aria-pressed') !== 'true') void change(href, true);
        },
        { signal },
      );
    }
    await refresh();
  };
  void init().catch(() => {
    panel.hidden = true;
    buttons.forEach((button) => (button.hidden = true));
  });
});
