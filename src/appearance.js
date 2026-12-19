(() => {
  const key = 'nouniq.appearance';
  function apply(value) {
    const theme = value === 'dark' ? 'dark' : 'light';
    document.documentElement.dataset.theme = theme;
    const picker = document.querySelector('select[data-appearance]');
    if (picker) picker.value = theme;
  }
  try { apply(localStorage.getItem(key)); } catch { apply('light'); }
  document.addEventListener('change', event => {
    const picker = event.target;
    if (!(picker instanceof HTMLSelectElement) || !picker.hasAttribute('data-appearance')) return;
    apply(picker.value);
    try { localStorage.setItem(key, picker.value); } catch { /* This tab still uses the selected theme. */ }
  });
  window.addEventListener('storage', event => {
    if (event.storageArea === localStorage && (event.key === key || event.key === null)) {
      apply(event.newValue);
    }
  });
})();
