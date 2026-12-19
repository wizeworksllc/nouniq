(() => {
  const key = 'nouniq.appearance';
  const system = window.matchMedia('(prefers-color-scheme: dark)');
  let choice = 'light';
  function apply(value) {
    choice = value === 'dark' || value === 'auto' ? value : 'light';
    const root = document.documentElement;
    root.dataset.appearance = choice;
    root.dataset.theme = choice === 'auto' ? (system.matches ? 'dark' : 'light') : choice;
  }
  try { apply(localStorage.getItem(key)); } catch { apply('light'); }
  document.addEventListener('nouniq-appearance', event => {
    apply(event.detail);
    try { localStorage.setItem(key, choice); } catch { /* This tab still uses the chosen look. */ }
  });
  system.addEventListener('change', () => apply(choice));
  window.addEventListener('storage', event => {
    if (event.storageArea === localStorage && (event.key === key || event.key === null)) apply(event.newValue);
  });
})();
