import { mountOnPage } from './pageLifecycle';

type UpdateReply = { ok: boolean; reason?: string };

function activate(worker: ServiceWorker): Promise<UpdateReply> {
  return new Promise((resolve) => {
    const channel = new MessageChannel();
    const finish = (reply: UpdateReply) => {
      clearTimeout(timer);
      channel.port1.close();
      resolve(reply);
    };
    const timer = window.setTimeout(() => finish({ ok: false }), 5000);
    channel.port1.onmessage = (event) => finish(event.data as UpdateReply);
    try {
      worker.postMessage({ type: 'FLUXIAN_ACTIVATE_UPDATE' }, [channel.port2]);
    } catch {
      finish({ ok: false });
    }
  });
}

mountOnPage((signal) => {
  const panel = document.querySelector<HTMLElement>('[data-pwa-update]');
  if (!panel || !('serviceWorker' in navigator)) return;
  const check = panel.querySelector<HTMLButtonElement>('[data-update-check]');
  const apply = panel.querySelector<HTMLButtonElement>('[data-update-apply]');
  const indicator = panel.querySelector<HTMLElement>('[data-update-indicator]');
  const status = panel.querySelector<HTMLElement>('[data-update-status]');
  if (!check || !apply || !indicator || !status) return;
  const zh = panel.dataset.lang === 'zh';
  const init = async () => {
    const registration = await navigator.serviceWorker.ready;
    if (signal.aborted) return;
    panel.hidden = false;
    let requested = false;
    let busy = false;
    let observed: ServiceWorker | null = null;
    const sync = () => {
      const ready = Boolean(registration.waiting && navigator.serviceWorker.controller);
      indicator.hidden = !ready;
      apply.hidden = !ready;
      if (busy || requested) return;
      status.textContent = ready
        ? zh
          ? '新版本已准备就绪。更新由你决定，不会主动打断阅读。'
          : 'A new version is ready. Update when convenient; reading is not interrupted.'
        : zh
          ? '当前没有等待安装的更新。'
          : 'No update is currently waiting.';
    };
    const observe = () => {
      const worker = registration.installing;
      if (worker && worker !== observed) {
        observed = worker;
        worker.addEventListener('statechange', sync, { signal });
      }
      sync();
    };
    const checkNow = async (manual: boolean) => {
      if (busy || requested || signal.aborted || !navigator.onLine) return;
      busy = true;
      check.disabled = true;
      if (manual) status.textContent = zh ? '正在检查…' : 'Checking…';
      let failed = false;
      try {
        await registration.update();
      } catch {
        failed = true;
      } finally {
        busy = false;
        check.disabled = false;
        observe();
        if (failed && manual) {
          status.textContent = zh ? '检查失败，继续使用当前版本。' : 'Check failed. Continue using this version.';
        }
      }
    };
    registration.addEventListener('updatefound', observe, { signal });
    window.addEventListener('online', () => void checkNow(false), { signal });
    check.addEventListener(
      'click',
      () => {
        if (!navigator.onLine) {
          status.textContent = zh ? '当前离线，联网后重试。' : 'Offline. Reconnect and try again.';
        } else {
          void checkNow(true);
        }
      },
      { signal },
    );
    navigator.serviceWorker.addEventListener(
      'controllerchange',
      () => {
        if (requested) location.reload();
        else sync();
      },
      { signal },
    );
    apply.addEventListener(
      'click',
      async () => {
        const worker = registration.waiting;
        if (!worker || busy || requested) return;
        if (!navigator.onLine) {
          status.textContent = zh ? '请联网后更新。' : 'Reconnect before updating.';
          return;
        }
        requested = true;
        apply.disabled = true;
        status.textContent = zh ? '正在切换至新版本…' : 'Switching to the new version…';
        const result = await activate(worker);
        if (!result.ok && !signal.aborted) {
          requested = false;
          apply.disabled = false;
          sync();
          status.textContent =
            result.reason === 'other-windows'
              ? zh
                ? '请先关闭 FLUXIAN 的其他窗口，再点击更新。'
                : 'Close other FLUXIAN windows, then update.'
              : zh
                ? '未能切换，当前版本保持可用。'
                : 'Could not switch. Current version remains available.';
        }
        if (result.ok && !signal.aborted) {
          window.setTimeout(() => {
            if (!signal.aborted && requested) {
              requested = false;
              apply.disabled = false;
              status.textContent = zh ? '如更新尚未完成，请稍后重试。' : 'If the update is unfinished, try again.';
            }
          }, 15000);
        }
      },
      { signal },
    );
    observe();
    void checkNow(false);
  };
  void init().catch(() => {
    panel.hidden = true;
  });
});
