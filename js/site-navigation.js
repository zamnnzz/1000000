(() => {
  const path = location.pathname;
  const onStoreHome = path === '/';
  const onChallengeHome = path === '/baynana/';
  if (!onStoreHome && !onChallengeHome) return;

  const params = new URLSearchParams(location.search);
  const connection = navigator.connection;
  if (!['login', 'account', 'history'].some(key => params.has(key)) &&
      !connection?.saveData && !['slow-2g', '2g'].includes(connection?.effectiveType)) {
    const warmLanding = () => {
      const hint = document.createElement('link');
      if (!hint.relList.supports('prefetch')) return;
      hint.rel = 'prefetch';
      hint.href = onStoreHome ? '/baynana/' : '/';
      document.head.append(hint);
    };
    if (document.readyState === 'complete') warmLanding();
    else window.addEventListener('load', warmLanding, { once: true });
  }

  if (!onStoreHome) return;
  let version;
  let checkedAt = -Infinity;
  let checking = false;
  const onLanding = () => location.pathname === '/' && !document.body.classList.contains('player-open');

  async function checkVersion() {
    if (checking || document.hidden || !onLanding() || Date.now() - checkedAt < 30000) return;
    checkedAt = Date.now();
    checking = true;
    try {
      const response = await fetch('/version.json', { cache: 'no-store' });
      if (!response.ok || !onLanding()) return;
      const latest = String((await response.json()).version || '').trim();
      if (!latest) return;
      const updated = version && latest !== version;
      version = latest;
      localStorage.setItem('zamn_site_version', latest);
      if (updated && onLanding()) {
        const url = new URL(location.href);
        if (url.searchParams.get('v') === latest) return;
        url.searchParams.set('v', latest);
        location.replace(url.href);
      }
    } catch {
      // The current page remains available when the version check fails.
    } finally {
      checking = false;
    }
  }

  window.addEventListener('pageshow', checkVersion);
  window.addEventListener('focus', checkVersion);
  window.setInterval(checkVersion, 120000);
  checkVersion();
})();
