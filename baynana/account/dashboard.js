(() => {
  'use strict';
  const $ = id => document.getElementById(id);
  const gamesStatus = $('zamnGamesStatus');
  const scripts = new Map();
  let view = 0;
  let profile;
  let onLogout;

  async function request(url, data, timeout = 12000) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeout);
    try {
      const response = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(data),
        signal: controller.signal
      });
      const result = await response.json();
      if (!response.ok || !result.ok) throw Object.assign(new Error(result.error), { code: result.error, status: response.status });
      return result;
    } finally {
      clearTimeout(timer);
    }
  }

  function loadScript(url) {
    if (!scripts.has(url)) {
      const pending = new Promise((resolve, reject) => {
        const script = document.createElement('script');
        script.src = url;
        script.onload = resolve;
        script.onerror = () => { script.remove(); reject(new Error('script_unavailable')); };
        document.head.append(script);
      });
      scripts.set(url, pending);
      pending.catch(() => scripts.delete(url));
    }
    return scripts.get(url);
  }

  function digits(value) {
    return value.replace(/[٠-٩۰-۹]/g, digit => String('٠١٢٣٤٥٦٧٨٩۰۱۲۳۴۵۶۷۸۹'.indexOf(digit) % 10)).replace(/\D/g, '');
  }

  async function renderGames(result, current) {
    const games = $('zamnAccountGames');
    const params = new URLSearchParams(location.search);
    const requested = params.get('section') === 'zamn' && params.get('game');
    if (result.games.length || requested) await loadScript('/js/games.js');
    if (current !== view) return;
    const target = window.ZAMN_GAMES?.find(game => game.slug === requested);
    if (target) $('zamnAccountBack').href = target.path;
    const storeStatus = result.storeAvailable === false ? 'تعذّر عرض مشتريات المتجر حاليًا.' : '';
    if (!result.games.length) {
      games.replaceChildren();
      gamesStatus.textContent = storeStatus || 'ما عندك مشتريات في ألعاب زامن حاليًا.';
      return;
    }
    const owned = new Set(result.games);
    games.replaceChildren(...window.ZAMN_GAMES.filter(game => owned.has(game.slug)).map(game => {
      const item = document.createElement('li');
      const link = document.createElement('a');
      const img = document.createElement('img');
      img.src = game.squareImage || game.image;
      img.alt = '';
      img.width = img.height = 52;
      img.loading = 'lazy';
      link.href = game.path;
      link.target = '_top';
      link.append(img, game.name);
      item.append(link);
      return item;
    }));
    gamesStatus.textContent = storeStatus;
  }

  async function loadLibrary(account, current) {
    gamesStatus.textContent = 'جارٍ تحميل مشتريات ألعاب زامن…';
    try {
      const result = await request('/api/game-access', { action: 'library', emailAccount: account });
      if (current !== view) return;
      await renderGames(result, current);
    } catch (error) {
      if (current !== view) return;
      if (error.status === 401) return leaveDashboard();
      gamesStatus.textContent = 'تعذّر تحميل ألعابك. حاول تحديث صفحة الحساب.';
    }
  }

  async function loadRounds(account, current) {
    const status = $('accountBaynanaStatus');
    status.textContent = 'جارٍ تحميل الجولات…';
    try {
      const result = await request('/api/game-access', { action: 'baynana-rounds', emailAccount: account });
      if (current !== view) return;
      const recent = [...result.rounds].sort((a, b) => b.updatedAt - a.updatedAt).slice(0, 3);
      $('accountBaynanaRounds').replaceChildren(...recent.map(round => {
        const item = document.createElement('li');
        item.textContent = round.session.name;
        return item;
      }));
      status.textContent = recent.length ? '' : 'ما عندك جولات محفوظة حتى الآن.';
    } catch {
      if (current === view) status.textContent = 'تعذّر تحميل الجولات. افتح ألعابي السابقة للمحاولة مجددًا.';
    }
  }

  function leaveDashboard() {
    view++;
    profile = null;
    onLogout();
  }

  function show(currentProfile) {
    const current = ++view;
    profile = currentProfile;
    $('sharedAccountName').textContent = currentProfile.name;
    $('sharedAccountStatus').textContent = '';
    $('zamnAccountGames').replaceChildren();
    $('accountBaynanaRounds').replaceChildren();
    loadLibrary(currentProfile.account, current);
    loadRounds(currentProfile.account, current);
  }

  $('sharedAccountLogout').addEventListener('click', async event => {
    const button = event.currentTarget;
    const status = $('sharedAccountStatus');
    button.disabled = true;
    status.textContent = 'جارٍ تسجيل الخروج…';
    try {
      await request('/api/baynana-email', { action: 'logout' }, 5000);
      leaveDashboard();
    } catch {
      status.textContent = 'تعذّر تسجيل الخروج. حاول مرة ثانية.';
    } finally {
      button.disabled = false;
    }
  });

  $('accountCodeForm').addEventListener('submit', async event => {
    event.preventDefault();
    const input = $('emailAccountGameCode');
    const code = digits(input.value);
    const button = event.currentTarget.querySelector('[type="submit"]');
    if (!code || button.disabled) return;
    const current = view;
    button.disabled = true;
    gamesStatus.textContent = 'جارٍ تفعيل الكود…';
    try {
      const result = await request('/api/game-access', { action: 'activate', code, emailAccount: profile.account });
      if (current !== view) return;
      input.value = '';
      await renderGames(result, current);
      if (current === view) gamesStatus.textContent = 'تم حفظ اللعبة أو الباقة في حسابك.';
    } catch (error) {
      if (current !== view) return;
      if (error.status === 401) return leaveDashboard();
      gamesStatus.textContent = error.code === 'invalid_code' ? 'كود التفعيل غير صحيح.' : 'تعذّر تفعيل الكود. حاول مرة ثانية.';
    } finally {
      button.disabled = false;
    }
  });

  window.ZamnDashboard = { show, request, onLogout: handler => { onLogout = handler; } };
})();
