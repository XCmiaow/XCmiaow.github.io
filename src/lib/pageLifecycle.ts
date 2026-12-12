/** Mount page-local behavior once per body; dispose global listeners before a client swap. */
export function mountOnPage(setup: (_signal: AbortSignal) => void) {
  let body: HTMLElement | undefined;
  let controller: AbortController | undefined;
  const mount = () => {
    if (body === document.body && controller && !controller.signal.aborted) return;
    controller?.abort();
    body = document.body;
    controller = new AbortController();
    setup(controller.signal);
  };
  document.addEventListener('astro:before-swap', () => controller?.abort());
  document.addEventListener('astro:page-load', mount);
  mount();
}
