const pageLoader = document.querySelector('#page-loader');

if (pageLoader) {
  const minimumDisplayTime = 450;
  const startedAt = performance.now();
  let dismissed = false;

  function dismissPageLoader() {
    if (dismissed) return;
    dismissed = true;

    const remainingTime = Math.max(
      0,
      minimumDisplayTime - (performance.now() - startedAt),
    );

    window.setTimeout(() => {
      pageLoader.classList.add('is-hidden');
      window.setTimeout(() => pageLoader.remove(), 380);
    }, remainingTime);
  }

  if (document.readyState === 'complete') {
    dismissPageLoader();
  } else {
    window.addEventListener('load', dismissPageLoader, { once: true });
  }

  window.setTimeout(dismissPageLoader, 8000);
}
