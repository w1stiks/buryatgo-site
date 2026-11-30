/* BuryatGo — веб-версия для Safari / «На экран Домой»: офлайн-кэш и защита сохранения от автоочистки */
window.BG_PWA = (function () {
  const web = /^https?:$/.test(location.protocol);
  const ua = navigator.userAgent || '';
  const ios = /iPhone|iPad|iPod/.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1);
  const standalone = () => window.navigator.standalone === true ||
    (window.matchMedia && window.matchMedia('(display-mode: standalone)').matches);

  if (web && 'serviceWorker' in navigator) {
    let reloaded = false;
    const reloadOnce = () => { if (reloaded) return; reloaded = true; location.reload(); };
    navigator.serviceWorker.addEventListener('controllerchange', reloadOnce);
    navigator.serviceWorker.addEventListener('message', e => { if (e.data && e.data.type === 'reload') reloadOnce(); });
    window.addEventListener('load', () => {
      navigator.serviceWorker.register('sw.js').then(reg => {
        if (reg.waiting) reg.waiting.postMessage({ type: 'skip' });
        reg.addEventListener('updatefound', () => {
          const nw = reg.installing;
          if (!nw) return;
          nw.addEventListener('statechange', () => {
            if (nw.state === 'installed' && navigator.serviceWorker.controller) nw.postMessage({ type: 'skip' });
          });
        });
        reg.update().catch(() => {});
        const look = () => {
          reg.update().catch(() => {});
          fetch('version.json?t=' + Date.now(), { cache: 'no-store' }).then(r => r.ok ? r.json() : null).then(j => {
            const v = j && j.version, cur = window.BG_APP_VERSION || '';
            if (!v || !cur || v === cur) return;
            const key = 'bg_upd_' + v;
            try { if (sessionStorage.getItem(key)) return; sessionStorage.setItem(key, '1'); } catch (e) {}
            location.reload();
          }).catch(() => {});
        };
        look();
        setInterval(look, 20000);
      }).catch(() => {});
    });
  }
  /* Просим браузер не удалять сохранение при нехватке места */
  if (web && navigator.storage && navigator.storage.persist) {
    navigator.storage.persisted().then(p => { if (!p) return navigator.storage.persist(); }).catch(() => {});
  }

  return {
    web,
    ios,
    standalone,
    /* Подсказку «Добавьте на экран Домой» показываем в Safari на iPhone/iPad вне режима приложения */
    needsInstall: () => web && ios && !standalone()
  };
})();
