(() => {
  const app = document.querySelector('#app');
  const scripts = ['./model.js?v=106-preview-5', './core.js?v=106-preview-5', './screens.js?v=106-preview-5', './features.js?v=106-preview-5', './admin.js?v=106-preview-5', './workspace.js?v=106-preview-5', './documents.js?v=106-preview-5', './platform.js?v=106-preview-5', './dialogs.js?v=106-preview-5', './runtime.js?v=106-preview-5'];

  function showStatus(title, description) {
    const section = document.createElement('section');
    section.className = 'workspace-wait';
    section.setAttribute('role', 'status');
    const heading = document.createElement('h1');
    heading.textContent = title;
    const message = document.createElement('p');
    message.textContent = description;
    section.append(heading, message);
    app.replaceChildren(section);
  }

  if (!navigator.locks) {
    showStatus('Bezpečné ukládání není dostupné', 'Otevřete ukázku v aktuálním prohlížeči s podporou Web Locks. Původní data zůstala zachována.');
    return;
  }
  showStatus('Čekám na pracovní prostor', 'Pokud je DSO otevřené v jiné kartě, zavřete ji. Poté se zde načtou aktuální uložená data.');

  // Read the workspace only after obtaining its exclusive lock. Release it
  // when navigating away, including documents placed in the back/forward cache.
  const cancellation = new AbortController();
  const leaving = new Promise(resolve => {
    window.addEventListener('pagehide', () => {
      cancellation.abort();
      resolve();
    }, { once: true });
  });
  window.addEventListener('pageshow', event => {
    if (event.persisted) window.location.reload();
  });
  navigator.locks.request('dso-public-demo-workspace', { signal: cancellation.signal }, async () => {
    app.replaceChildren();
    for (const src of scripts) {
      await new Promise((resolve, reject) => {
        const script = document.createElement('script');
        script.src = src;
        script.onload = resolve;
        script.onerror = () => reject(new Error('Nepodařilo se načíst ' + src));
        document.head.appendChild(script);
      });
    }
    await leaving;
  }).catch(error => {
    if (cancellation.signal.aborted) return;
    showStatus('UI preview se nepodařilo načíst', error.message);
  });
})();
