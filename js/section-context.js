(() => {
  const params = new URLSearchParams(location.search);
  const isGame = location.pathname.startsWith('/baynana');
  if (!isGame && params.get('section') !== 'baynana') return;
  const embedded = params.get('embeddedAccount') === '1';
  const accountKey = 'baynanaEmailAccount';
  const nameKey = 'baynanaEmailPlayerName';
  let closeAccount;
  document.documentElement.classList.add('challenge-context');
  if (embedded) {
    document.documentElement.classList.add('challenge-auth');
    document.addEventListener('click', event => {
      if (event.target.closest('[data-close-modal=accountModal]')) {
        parent.postMessage({ type: 'zamn-close-account' }, location.origin);
      }
    });
  }

  window.addEventListener('message', event => {
    const frame = document.getElementById('baynanaAccountFrame');
    if (!frame || event.origin !== location.origin || event.source !== frame.contentWindow) return;
    if (event.data?.type === 'zamn-close-account') closeAccount?.();
    if (event.data?.type === 'zamn-email-login') location.replace('/baynana/');
  });

  function openAccount() {
    if (document.getElementById('baynanaAccountFrame')) return;
    const frame = document.createElement('iframe');
    frame.id = 'baynanaAccountFrame';
    frame.className = 'baynana-account-frame';
    frame.title = 'تسجيل الدخول إلى بيننا تحدّي';
    frame.src = '/?login=email&section=baynana&embeddedAccount=1&v=193-registration-name';
    const viewport = window.visualViewport;
    const listeners = new AbortController();
    let resizeFrame;
    function fitAccount() {
      cancelAnimationFrame(resizeFrame);
      resizeFrame = requestAnimationFrame(() => {
        frame.style.setProperty('--baynana-auth-top', (viewport?.offsetTop || 0) + 'px');
        frame.style.setProperty('--baynana-auth-height', (viewport?.height || window.innerHeight) + 'px');
      });
    }
    const options = { passive: true, signal: listeners.signal };
    viewport?.addEventListener('resize', fitAccount, options);
    viewport?.addEventListener('scroll', fitAccount, options);
    window.addEventListener('resize', fitAccount, options);
    document.documentElement.classList.add('baynana-account-is-open');
    document.body.append(frame);
    fitAccount();
    closeAccount = () => {
      listeners.abort();
      cancelAnimationFrame(resizeFrame);
      frame.remove();
      document.documentElement.classList.remove('baynana-account-is-open');
      closeAccount = undefined;
    };
  }

  function request(action) {
    return fetch('/api/baynana-email', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action })
    });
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
    try {
      const response = await request('session');
      if (response.ok) setProfile(await response.json());
      else if (response.status === 401) setProfile(null);
    } catch {
      // Retain the local account during connection interruptions.
    }
    return Boolean(localStorage.getItem(accountKey));
  }

  function wireAccount(link) {
    const render = () => {
      link.textContent = localStorage.getItem(accountKey) ? 'تسجيل الخروج' : 'تسجيل الدخول';
    };
    render();
    window.addEventListener('storage', event => {
      if (event.key === accountKey) render();
    });
    const initialSession = syncSession();
    let busy = false;
    link.addEventListener('click', async event => {
      event.preventDefault();
      if (busy) return;
      busy = true;
      try {
        if (await syncSession()) {
          if (!(await request('logout')).ok) throw new Error();
          setProfile(null);
          location.replace('/baynana/');
        } else {
          openAccount();
        }
      } catch {
        alert('تعذّر تسجيل الخروج. حاول مرة أخرى.');
      } finally {
        busy = false;
      }
    });
    if (params.get('account') === '1') initialSession.then(signedIn => {
      if (!signedIn) openAccount();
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
        link.href = '/baynana/?account=1';
        if (isGame) wireAccount(link);
      }
    });
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();
