const startedAt = performance.now();
let dismissed = false;

function dismissPageLoader() {
  if (dismissed) return;
  dismissed = true;

  const pageLoader = document.querySelector("#page-loader");
  if (!pageLoader) return;

  const remainingTime = Math.max(0, 450 - (performance.now() - startedAt));

  window.setTimeout(() => {
    pageLoader.classList.add("is-hidden");
    window.setTimeout(() => pageLoader.remove(), 380);
  }, remainingTime);
}

window.addEventListener("load", dismissPageLoader, { once: true });
window.setTimeout(dismissPageLoader, 8000);
