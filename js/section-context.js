(() => {
  const params = new URLSearchParams(location.search);
  const isGame = location.pathname.startsWith('/baynana');
  if (!isGame && params.get('section') !== 'baynana') return;
  const accountKey = 'baynanaEmailAccount';
  const nameKey = 'baynanaEmailPlayerName';
  let closeAccount;
  document.documentElement.classList.add('challenge-context');
  window.addEventListener('message', event => {
    const frame = document.getElementById('baynanaAccountFrame');
    if (!frame || event.origin !== location.origin || event.source !== frame.contentWindow) return;
    if (event.data?.type === 'zamn-close-account') closeAccount?.();
  });

  function openAccount(link) {
    if (document.getElementById('baynanaAccountFrame')) return;
    const frame = document.createElement('iframe');
    frame.id = 'baynanaAccountFrame';
    frame.className = 'baynana-account-frame';
    frame.title = 'حسابي في بيننا تحدّي';
    frame.src = '/baynana/account/?embeddedAccount=1';
    const viewport = window.visualViewport;
    const listeners = new AbortController();
    let resizeFrame;
    function fitAccount() {
      frame.style.setProperty('--baynana-auth-top', (viewport?.offsetTop || 0) + 'px');
      frame.style.setProperty('--baynana-auth-height', (viewport?.height || window.innerHeight) + 'px');
    }
    function scheduleFit() {
      cancelAnimationFrame(resizeFrame);
      resizeFrame = requestAnimationFrame(fitAccount);
    }
    const options = { passive: true, signal: listeners.signal };
    viewport?.addEventListener('resize', scheduleFit, options);
    viewport?.addEventListener('scroll', scheduleFit, options);
    window.addEventListener('resize', scheduleFit, options);
    document.documentElement.classList.add('baynana-account-is-open');
    fitAccount();
    document.body.append(frame);
    frame.focus({ preventScroll: true });
    closeAccount = () => {
      listeners.abort();
      cancelAnimationFrame(resizeFrame);
      frame.remove();
      document.documentElement.classList.remove('baynana-account-is-open');
      closeAccount = undefined;
      link.focus({ preventScroll: true });
    };
  }

  async function request(action) {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 5000);
    try {
      const response = await fetch('/api/baynana-email', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action }),
        signal: controller.signal
      });
      const profile = action === 'session' && response.ok ? await response.json() : null;
      return { ok: response.ok, status: response.status, profile };
    } finally {
      clearTimeout(timeout);
    }
  }

  function setProfile(profile) {
    const before = localStorage.getItem(accountKey);
    if (profile) {
      localStorage.setItem(accountKey, profile.account);
      localStorage.setItem(nameKey, profile.name);
    } else {
      localStorage.removeItem(accountKey);
      localStorage.removeItem(nameKey);
    }
    const after = localStorage.getItem(accountKey);
    if (before !== after) window.dispatchEvent(new StorageEvent('storage', { key: accountKey }));
  }

  async function syncSession() {
    const before = localStorage.getItem(accountKey);
    try {
      const { profile, status } = await request('session');
      if (localStorage.getItem(accountKey) === before) {
        if (profile?.account) setProfile(profile);
        else if (status === 401) setProfile(null);
      }
    } catch {
      // The login form can open while the session service is slow or offline.
    }
    return Boolean(localStorage.getItem(accountKey));
  }

  function wireAccount(link) {
    const render = () => {
      link.textContent = localStorage.getItem(accountKey) ? 'حسابي' : 'تسجيل الدخول';
    };
    render();
    window.addEventListener('storage', event => {
      if (event.key === accountKey) render();
    });
    syncSession();
    if (params.get('account') === '1') openAccount(link);
    link.addEventListener('click', event => {
      if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
      event.preventDefault();
      openAccount(link);
    });
  }

  function init() {
    document.title = 'بيننا تحدّي';
    let icon = document.querySelector('link[rel="icon"]');
    if (!icon) {
      icon = document.createElement('link');
      icon.rel = 'icon';
      document.head.append(icon);
    }
    icon.href = '/baynana/assets/baynana-tab-geometric.png?v=2';
    icon.type = 'image/png';
    icon.setAttribute('sizes', '64x64');
    document.querySelectorAll('.zamn-header-brand').forEach(brand => {
      brand.setAttribute('aria-label', 'بيننا تحدّي');
      brand.innerHTML = '<span class="baynana-header-logo" role="img" aria-label="بيننا تحدّي"><img src="/baynana/assets/baynana-wordmark-v2.webp" alt="" style="width:100%;height:100%;object-fit:contain"></span>';
    });
    document.querySelectorAll('.zamn-header-brand,.challenge-footer-brand>a:first-child').forEach(link => {
      const brand = document.createElement('span');
      brand.className = link.className + ' zamn-brand-static';
      brand.innerHTML = link.innerHTML;
      link.replaceWith(brand);
    });
    if (!isGame) {
      document.querySelectorAll('.zamn-section-nav a').forEach(link => {
        const active = link.getAttribute('href') === '/baynana/';
        link.classList.toggle('is-active', active);
        if (active) link.setAttribute('aria-current', 'true');
        else link.removeAttribute('aria-current');
      });
    }
    document.querySelectorAll('a[href]').forEach(link => {
      const url = new URL(link.href, location.href);
      if (url.origin !== location.origin) return;
      if (['/about/', '/contact/', '/terms/', '/privacy/', '/blog/'].some(path => url.pathname === path || url.pathname === path.slice(0, -1))) {
        url.searchParams.set('section', 'baynana');
        link.href = url.href;
      }
      if (link.classList.contains('legal-home')) link.href = '/baynana/';
      if (link.matches('.zamn-header-login, .unified-header-login')) {
        link.href = isGame ? '/baynana/account/' : '/baynana/?account=1';
        if (isGame) wireAccount(link);
      }
    });
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();
