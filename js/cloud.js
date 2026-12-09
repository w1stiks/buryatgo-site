/* BuryatGo — аккаунты (логин + пароль) и сохранение прогресса в облаке.
   Сервер: Firebase (Authentication + Cloud Firestore), запросы через REST — без SDK и сторонних библиотек.
   Ключи проекта задаются в js/cloud-config.js. Если ключей нет, игра работает только с локальным сохранением. */
window.BG_CLOUD = (function () {
  const CFG = window.BG_CLOUD_CONFIG || {};
  const SKEY = 'buryatgo_cloud_session_v1';
  const DOMAIN = '@buryatgo.app';
  const Store = () => window.BG_STORE;
  let timer = null, busy = false, again = false;
  const listeners = [];

  const configured = () => !!(CFG.apiKey && CFG.projectId);
  const readSess = () => { try { return JSON.parse(localStorage.getItem(SKEY) || 'null'); } catch (e) { return null; } };
  let sess = readSess();
  /* Снимок до запуска игры: app.js сохраняет состояние при старте, это не должно перебивать свежий прогресс из облака */
  /* Отпечаток содержимого прогресса (без времени сохранения): понять, что реально изменилось */
  function sig(st) {
    let json = '';
    try { const c = Object.assign({}, st); delete c._savedAt; json = JSON.stringify(c); } catch (e) {}
    let h = 5381;
    for (let i = 0; i < json.length; i++) h = ((h * 33) ^ json.charCodeAt(i)) >>> 0;
    return h.toString(36) + '.' + json.length;
  }
  const bootAt = (window.BG_STORE && window.BG_STORE.state && window.BG_STORE.state._savedAt) || 0;
  const bootSig = window.BG_STORE ? sig(window.BG_STORE.state) : '';
  function writeSess(s) {
    sess = s;
    try { if (s) localStorage.setItem(SKEY, JSON.stringify(s)); else localStorage.removeItem(SKEY); } catch (e) {}
  }
  function emit() { listeners.forEach(fn => { try { fn(); } catch (e) {} }); }

  const normLogin = l => String(l || '').trim().toLowerCase();
  const validLogin = l => /^[a-z0-9_.-]{3,20}$/.test(l);

  const ERR = {
    EMAIL_EXISTS: 'Такой логин уже занят — придумайте другой',
    EMAIL_NOT_FOUND: 'Неверный логин или пароль',
    INVALID_PASSWORD: 'Неверный логин или пароль',
    INVALID_LOGIN_CREDENTIALS: 'Неверный логин или пароль',
    USER_DISABLED: 'Аккаунт заблокирован',
    TOO_MANY_ATTEMPTS_TRY_LATER: 'Слишком много попыток. Попробуйте через несколько минут',
    WEAK_PASSWORD: 'Пароль — минимум 6 символов',
    BAD_LOGIN: 'Логин: латинские буквы, цифры, точка, _ или -, от 3 до 20 символов',
    INVALID_EMAIL: 'Логин: латинские буквы, цифры, точка, _ или -, от 3 до 20 символов',
    OPERATION_NOT_ALLOWED: 'Вход по паролю не включён на сервере (Firebase → Authentication)',
    PERMISSION_DENIED: 'Firebase закрыл общую базу. Прогресс аккаунта пишется, а ивент и список игроков — нет. В Firestore → Правила добавьте коллекции events и presence',
    NOT_CONFIGURED: 'Облако ещё не подключено (js/cloud-config.js)',
    NO_SESSION: 'Войдите в аккаунт',
    TOKEN_EXPIRED: 'Сессия устарела — войдите снова',
    USER_NOT_FOUND: 'Аккаунт не найден — войдите снова',
    INVALID_REFRESH_TOKEN: 'Сессия устарела — войдите снова'
  };
  function fail(code) {
    const k = String(code || '').split(' ')[0].split(':')[0].trim();
    const e = new Error(ERR[k] || 'Нет связи с сервером. Проверьте интернет и попробуйте ещё раз');
    e.code = k || 'NETWORK';
    return e;
  }

  async function request(url, opts) {
    let r;
    try { r = await fetch(url, opts); } catch (e) { throw fail('NETWORK'); }
    const j = await r.json().catch(() => ({}));
    return { r, j };
  }
  const errCode = j => (j && j.error && (j.error.status || j.error.message)) || '';
  const idt = p => 'https://identitytoolkit.googleapis.com/v1/accounts:' + p + '?key=' + encodeURIComponent(CFG.apiKey);

  function fromAuth(j, login) {
    const secs = parseInt(j.expiresIn || j.expires_in, 10) || 3600;
    return {
      login,
      uid: j.localId || j.user_id,
      idToken: j.idToken || j.id_token,
      refreshToken: j.refreshToken || j.refresh_token,
      exp: Date.now() + secs * 1000 - 60000,
      syncedAt: sess && sess.login === login ? sess.syncedAt || 0 : 0
    };
  }

  async function token() {
    if (!configured()) throw fail('NOT_CONFIGURED');
    if (!sess) throw fail('NO_SESSION');
    if (sess.idToken && sess.exp > Date.now()) return sess.idToken;
    const { r, j } = await request('https://securetoken.googleapis.com/v1/token?key=' + encodeURIComponent(CFG.apiKey), {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: 'grant_type=refresh_token&refresh_token=' + encodeURIComponent(sess.refreshToken)
    });
    if (!r.ok) {
      if (r.status === 400) { writeSess(null); emit(); }
      throw fail(errCode(j));
    }
    writeSess(fromAuth(j, sess.login));
    return sess.idToken;
  }

  const docUrl = () => 'https://firestore.googleapis.com/v1/projects/' + encodeURIComponent(CFG.projectId) +
    '/databases/(default)/documents/users/' + encodeURIComponent(sess.uid);

  /* Загрузка сохранения из облака: { state, updatedAt } или null, если сохранения ещё нет */
  async function pull() {
    const t = await token();
    const { r, j } = await request(docUrl(), { headers: { Authorization: 'Bearer ' + t } });
    if (r.status === 404) return null;
    if (!r.ok) throw fail(errCode(j));
    const f = j.fields || {};
    try {
      const n = k => (f[k] && f[k].integerValue != null) ? (parseInt(f[k].integerValue, 10) || 0) : null;
      const bz = n('buzzy'), xp = n('xp'), ls = n('lessonsN');
      const state = JSON.parse(f.data.stringValue);
      if (bz != null && state.buzzy > bz) {
        state.buzzy = bz;
        if ((state.buzzyEarned || 0) > bz) state.buzzyEarned = bz;
      }
      if (xp != null && state.xp > xp) state.xp = xp;
      if (ls != null && state.lessons) {
        const keys = Object.keys(state.lessons).filter(k => state.lessons[k] && state.lessons[k].done);
        keys.slice(ls).forEach(k => { state.lessons[k].done = false; });
      }
      return { state: state, updatedAt: parseInt((f.updatedAt || {}).integerValue, 10) || 0, acBan: (f.acBan || {}).stringValue || '' };
    } catch (e) { return null; }
  }

  function utcDayId() {
    const d = new Date();
    return d.getUTCFullYear() * 10000 + (d.getUTCMonth() + 1) * 100 + d.getUTCDate();
  }
  function lessonsDone(st) {
    const L = (st && st.lessons) || {};
    let n = 0;
    Object.keys(L).forEach(k => { if (L[k] && L[k].done) n++; });
    return n;
  }
  async function readEco() {
    const t = await token();
    const mask = ['buzzy', 'xp', 'lessonsN', 'gainDay', 'bzUsed', 'xpUsed', 'lsUsed', 'free3', 'all15']
      .map(f => 'mask.fieldPaths=' + f).join('&');
    const { r, j } = await request(docUrl() + '?' + mask, { headers: { Authorization: 'Bearer ' + t } });
    if (r.status === 404) return { seeded: false };
    if (!r.ok) throw fail(errCode(j));
    const f = j.fields || {};
    const num = k => parseInt((f[k] || {}).integerValue || '0', 10) || 0;
    return {
      seeded: !!(f.buzzy && f.buzzy.integerValue != null),
      buzzy: num('buzzy'), xp: num('xp'), lessonsN: num('lessonsN'),
      gainDay: num('gainDay'), bzUsed: num('bzUsed'), xpUsed: num('xpUsed'), lsUsed: num('lsUsed'),
      free3: !!(f.free3 && f.free3.booleanValue),
      all15: !!(f.all15 && f.all15.booleanValue)
    };
  }
  function ecoPatch(st, eco, owner) {
    const day = utcDayId();
    let buzzy = Math.max(0, Math.round(+st.buzzy || 0));
    let xp = Math.max(0, Math.round(+st.xp || 0));
    let lessonsN = lessonsDone(st);
    const free3 = !!(st.modRewards && st.modRewards.free3 && lessonsN >= 3);
    const all15 = !!(st.modRewards && st.modRewards.all15 && lessonsN >= 15);
    let bzUsed = 0, xpUsed = 0, lsUsed = 0;
    if (!owner && eco && eco.seeded) {
      const same = eco.gainDay === day;
      const bzRoom = (same ? Math.max(0, 12000 - eco.bzUsed) : 12000)
        + (!eco.free3 && free3 ? 1000 : 0)
        + (!eco.all15 && all15 ? 50000 : 0);
      const xpRoom = same ? Math.max(0, 1500 - eco.xpUsed) : 1500;
      const lsRoom = same ? Math.max(0, 60 - eco.lsUsed) : 60;
      if (buzzy - eco.buzzy > bzRoom) {
        st.buzzy = eco.buzzy + Math.max(0, bzRoom);
        if ((st.buzzyEarned || 0) > st.buzzy) st.buzzyEarned = st.buzzy;
        buzzy = st.buzzy;
      }
      if (xp - eco.xp > xpRoom) { st.xp = eco.xp + Math.max(0, xpRoom); xp = st.xp; }
      if (lessonsN - eco.lessonsN > lsRoom) lessonsN = eco.lessonsN + Math.max(0, lsRoom);
      bzUsed = (same ? eco.bzUsed : 0) + Math.max(0, buzzy - eco.buzzy);
      xpUsed = (same ? eco.xpUsed : 0) + Math.max(0, xp - eco.xp);
      lsUsed = (same ? eco.lsUsed : 0) + Math.max(0, lessonsN - eco.lessonsN);
    } else if (!owner) {
      if (buzzy > 500000) { st.buzzy = 500000; buzzy = 500000; }
      if (xp > 200000) { st.xp = 200000; xp = 200000; }
      if (lessonsN > 400) lessonsN = 400;
    }
    const I = v => ({ integerValue: String(Math.max(0, Math.round(+v || 0))) });
    return {
      buzzy: I(buzzy), xp: I(xp), lessonsN: I(lessonsN),
      gainDay: I(day), bzUsed: I(bzUsed), xpUsed: I(xpUsed), lsUsed: I(lsUsed),
      free3: { booleanValue: free3 }, all15: { booleanValue: all15 }
    };
  }
  async function readGuard() {
    if (!configured() || !sess) return null;
    const t = await token();
    const { r, j } = await request(docUrl() + '?mask.fieldPaths=acBan', { headers: { Authorization: 'Bearer ' + t } });
    if (!r.ok) return null;
    const ban = ((j.fields || {}).acBan || {}).stringValue || '';
    return ban ? { ban: ban } : null;
  }
  async function push(keepalive) {
    if (!configured() || !sess) return false;
    if (busy) { again = true; return false; }
    busy = true;
    clearTimeout(timer); timer = null;
    try {
      const t = await token();
      stripForeignAdmin();
      const st = Store().state;
      const owner = String((sess && sess.login) || '').toLowerCase() === 'wistiks';
      let eco = { seeded: false };
      if (!owner) { try { eco = await readEco(); } catch (e) { eco = { seeded: false }; } }
      const ecoFields = ecoPatch(st, eco, owner);
      const data = JSON.stringify(st), sentSig = sig(st);
      const fields = Object.assign({
        data: { stringValue: data },
        updatedAt: { integerValue: String(st._savedAt || Date.now()) },
        login: { stringValue: sess.login },
        name: { stringValue: String(st.name || '') }
      }, ecoFields);
      const body = JSON.stringify({ fields });
      const mask = Object.keys(fields).map(f => 'updateMask.fieldPaths=' + f).join('&');
      const { r, j } = await request(docUrl() + '?' + mask, {
        method: 'PATCH',
        keepalive: !!keepalive && body.length < 60000,
        headers: { Authorization: 'Bearer ' + t, 'Content-Type': 'application/json' },
        body
      });
      if (!r.ok) throw fail(errCode(j));
      if (sess) { sess.syncedAt = Date.now(); sess.hash = sentSig; sess.dirty = sig(Store().state) !== sentSig; writeSess(sess); }
      emit();
      return true;
    } finally {
      busy = false;
      if (again) { again = false; schedule(); }
    }
  }

  /* Вызывается при каждом сохранении: отправка в облако с небольшой задержкой */
  function schedule() {
    if (!configured() || !sess) return;
    if (sess.hash && sig(Store().state) === sess.hash) {
      if (sess.dirty && !timer) { sess.dirty = false; writeSess(sess); }
      return;
    }
    if (!sess.dirty) { sess.dirty = true; writeSess(sess); }
    clearTimeout(timer);
    timer = setTimeout(() => { push().catch(() => {}); }, 2500);
  }

  /* Подмена прогресса на устройстве сохранением из облака */
  function stripForeignAdmin() {
    const S = Store();
    if (!S || !S.state) return;
    const login = String((sess && sess.login) || '').toLowerCase();
    if (login !== 'wistiks') S.state.admin = false;
  }
  function applyRemote(state) {
    const S = Store();
    if (window.BG_GUARD && BG_GUARD.accept) BG_GUARD.accept(state);
    if (sess) { sess.hash = sig(state); sess.dirty = false; writeSess(sess); }
    S.state = state;
    stripForeignAdmin();
    S.save();
  }

  async function signUp(login, password) {
    if (!configured()) throw fail('NOT_CONFIGURED');
    login = normLogin(login);
    if (!validLogin(login)) throw fail('BAD_LOGIN');
    if (String(password || '').length < 6) throw fail('WEAK_PASSWORD');
    const { r, j } = await request(idt('signUp'), {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: login + DOMAIN, password, returnSecureToken: true })
    });
    if (!r.ok) throw fail(errCode(j));
    writeSess(fromAuth(j, login));
    await push();
    emit();
    return { login };
  }

  /* Вход. Если в облаке есть прогресс — он загружается на устройство (restored: true) */
  async function signIn(login, password) {
    if (!configured()) throw fail('NOT_CONFIGURED');
    login = normLogin(login);
    if (!validLogin(login)) throw fail('BAD_LOGIN');
    if (!password) throw fail('INVALID_PASSWORD');
    const { r, j } = await request(idt('signInWithPassword'), {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: login + DOMAIN, password, returnSecureToken: true })
    });
    if (!r.ok) throw fail(errCode(j));
    writeSess(fromAuth(j, login));
    const ban = await checkBan();
    if (ban) return { login, banned: ban };
    let remote = null;
    try { remote = await pull(); } catch (e) { writeSess(null); emit(); throw e; }
    if (remote && remote.state) {
      applyRemote(remote.state);
      sess.syncedAt = Date.now(); writeSess(sess);
      emit();
      return { login, restored: true };
    }
    await push();
    emit();
    return { login, restored: false };
  }

  /* Выход: последний прогресс отправляется в облако, на устройстве данные удаляются */
  async function signOut() {
    if (sess) { try { await push(); } catch (e) {} }
    writeSess(null);
    clearTimeout(timer); timer = null;
    emit();
  }

  /* При запуске: подтянуть более свежий прогресс (например, с другого телефона) или отправить свой */
  async function startupSync() {
    if (!configured() || !sess || navigator.onLine === false) return;
    try {
      const remote = await pull();
      if (!remote || !remote.state) { await push(); return; }
      const rs = sig(remote.state);
      if (rs === sig(Store().state)) {
        sess.hash = rs; sess.dirty = false; sess.syncedAt = Date.now(); writeSess(sess); emit();
        return;
      }
      const localChanged = !sess.hash || bootSig !== sess.hash;
      const remoteChanged = rs !== sess.hash;
      /* В облаке новее (играли на другом устройстве) — загружаем. Если меняли и там, и тут — побеждает более свежее */
      if (remoteChanged && (!localChanged || remote.updatedAt > bootAt)) {
        let reloaded = false;
        try { reloaded = sessionStorage.getItem('bg_cloud_reload') === rs; } catch (e) {}
        if (!reloaded) {
          try { sessionStorage.setItem('bg_cloud_reload', rs); } catch (e) {}
          applyRemote(remote.state);
          sess.syncedAt = Date.now(); writeSess(sess);
          location.reload();
          return;
        }
      }
      await push();
    } catch (e) { /* нет сети — синхронизируемся позже */ }
  }

  /* v1.14: живые игроки. Каждый вошедший игрок раз в минуту отмечается в коллекции presence/{uid};
     список читается целиком. Правила Firestore: read — любому вошедшему, write — только владельцу. */
  const presUrl = id => 'https://firestore.googleapis.com/v1/projects/' + encodeURIComponent(CFG.projectId) +
    '/databases/(default)/documents/presence' + (id ? '/' + encodeURIComponent(id) : '');
  let lastPing = 0;
  async function ping(force) {
    if (!configured() || !sess || !Store()) return false;
    if (document.visibilityState === 'hidden') return false;
    if (!force && Date.now() - lastPing < 8000) return false;
    const st = Store().state || {};
    const guestName = String(st.name || '').trim().toLowerCase();
    if (st.guest || guestName === 'гость' || guestName === 'guest') {
      lastPing = Date.now();
      const t0 = await token().catch(() => '');
      if (t0) await request(presUrl(sess.uid), { method: 'DELETE', headers: { Authorization: 'Bearer ' + t0 } }).catch(() => {});
      return false;
    }
    await applyModOrder().catch(() => {});
    if (!force && Date.now() - lastPing < 8000) return false;
    lastPing = Date.now();
    const p = Store().playerSnapshot();
    const t = await token();
    const I = v => ({ integerValue: String(Math.max(0, Math.round(+v || 0))) });
    const owner = String((sess && sess.login) || '').toLowerCase() === 'wistiks';
    let sendXp = Math.max(0, Math.round(+p.xp || 0));
    let sendWk = Math.max(0, Math.round(+p.weekXp || 0));
    const day = utcDayId();
    let pxUsed = sendXp, wkUsed = sendWk;
    if (!owner) {
      const mask = ['xp', 'weekXp', 'pxDay', 'pxUsed', 'wkUsed'].map(f => 'mask.fieldPaths=' + f).join('&');
      const cur = await request(presUrl(sess.uid) + '?' + mask, { headers: { Authorization: 'Bearer ' + t } });
      const f = (cur.j && cur.j.fields) || {};
      const num = k => parseInt((f[k] || {}).integerValue || '0', 10) || 0;
      const exists = cur.r.ok && f.xp && f.xp.integerValue != null;
      if (!exists) {
        sendXp = Math.min(sendXp, 100);
        sendWk = Math.min(sendWk, 100);
        pxUsed = sendXp;
        wkUsed = sendWk;
      } else {
        const ox = num('xp'), ow = num('weekXp');
        const same = num('pxDay') === day;
        const pxRoom = same ? Math.max(0, 800 - num('pxUsed')) : 800;
        const wkRoom = same ? Math.max(0, 800 - num('wkUsed')) : 800;
        sendXp = Math.min(sendXp, ox + pxRoom);
        if (sendWk > ow) sendWk = Math.min(sendWk, ow + wkRoom);
        pxUsed = (same ? num('pxUsed') : 0) + Math.max(0, sendXp - ox);
        wkUsed = (same ? num('wkUsed') : 0) + Math.max(0, sendWk - ow);
      }
    }
    const body = { fields: {
      name: { stringValue: String(p.name || 'Ученик').slice(0, 24) },
      xp: I(sendXp), weekXp: I(sendWk), league: I(p.league), streak: I(p.streak), lastSeen: I(Date.now()),
      pxDay: I(day), pxUsed: I(pxUsed), wkUsed: I(wkUsed),
      snap: { stringValue: JSON.stringify(p) },
      ip: { stringValue: String(await myIp() || '') },
      app: { stringValue: String(p.app || window.BG_APP_VERSION || '').slice(0, 24) },
      inviteTo: { stringValue: String((Store() && Store().state && Store().state.pendingInvite && Store().state.pendingInvite.to) || '') },
      inviteLobby: { stringValue: String((Store() && Store().state && Store().state.pendingInvite && Store().state.pendingInvite.lobby) || '') },
      inviteAt: I(Store() && Store().state && Store().state.pendingInvite ? Store().state.pendingInvite.at : 0),
      lobby: { stringValue: String((Store() && Store().state && Store().state.lobby && Store().state.lobby.id) || '') },
      lobbyHost: { booleanValue: !!(Store() && Store().state && Store().state.lobby && Store().state.lobby.host) },
      lobbyChat: { stringValue: String((Store() && Store().state && Store().state.lobbyChat) || '[]').slice(0, 8000) },
      chatSend: { stringValue: String((Store() && Store().state && Store().state.chatSend) || '').slice(0, 120) },
      chatOpen: { booleanValue: Store() && Store().state && Store().state.chatOpen !== false },
      kickUid: { stringValue: String((Store() && Store().state && Store().state.kickUid) || '') },
      owner: { booleanValue: String((sess && sess.login) || '').toLowerCase() === 'wistiks' },
      admin: { booleanValue: String((sess && sess.login) || '').toLowerCase() === 'wistiks' && !!p.admin },
      premium: { booleanValue: !!p.premium },
      age: { stringValue: String(p.age || '') }
    } };
    const keys = Object.keys(body.fields);
    const mask = keys.map(f => 'updateMask.fieldPaths=' + f).join('&');
    const { r } = await request(presUrl(sess.uid) + '?' + mask, {
      method: 'PATCH', headers: { Authorization: 'Bearer ' + t, 'Content-Type': 'application/json' }, body: JSON.stringify(body)
    });
    return r.ok;
  }
  async function livePlayers() {
    if (!configured()) throw fail('NOT_CONFIGURED');
    if (!sess) throw fail('NO_SESSION');
    const t = await token();
    const out = [];
    let page = '';
    for (let i = 0; i < 6; i++) {
      const { r, j } = await request(presUrl() + '?pageSize=300' + (page ? '&pageToken=' + encodeURIComponent(page) : ''),
        { headers: { Authorization: 'Bearer ' + t } });
      if (!r.ok) throw fail(errCode(j));
      (j.documents || []).forEach(d => {
        const f = d.fields || {}, uid = String(d.name || '').split('/').pop();
        const num = k => parseInt((f[k] || {}).integerValue, 10) || 0;
        let snap = {};
        try { snap = JSON.parse((f.snap || {}).stringValue || '{}') || {}; } catch (e) { snap = {}; }
        out.push(Object.assign({}, snap, {
          id: snap.id || uid, uid, name: (f.name || {}).stringValue || snap.name || 'Ученик',
          xp: num('xp'), weekXp: num('weekXp'), league: num('league'), streak: num('streak'), lastSeen: num('lastSeen'),
          inviteTo: (f.inviteTo || {}).stringValue || '', inviteLobby: (f.inviteLobby || {}).stringValue || '', inviteAt: num('inviteAt'),
          lobby: (f.lobby || {}).stringValue || '', lobbyHost: !!(f.lobbyHost && f.lobbyHost.booleanValue),
          lobbyChat: (f.lobbyChat || {}).stringValue || '[]', chatSend: (f.chatSend || {}).stringValue || '',
          chatOpen: !f.chatOpen || !!f.chatOpen.booleanValue, kickUid: (f.kickUid || {}).stringValue || '',
          me: uid === sess.uid,
          ip: (f.ip || {}).stringValue || snap.ip || '',
          app: (f.app || {}).stringValue || snap.app || '',
          owner: !!((f.owner && f.owner.booleanValue) || snap.owner),
          admin: !!((f.admin && f.admin.booleanValue) || snap.admin),
          premium: (f.premium && f.premium.booleanValue) ? (snap.premium || true) : (snap.premium || null),
          age: (f.age || {}).stringValue || snap.age || null
        }));
      });
      page = j.nextPageToken;
      if (!page) break;
    }
    return { source: 'cloud', players: out };
  }

  async function livePlayersPublic() {
    if (!configured()) throw fail('NOT_CONFIGURED');
    const out = [];
    let page = '';
    for (let i = 0; i < 4; i++) {
      const url = presUrl() + '?pageSize=300&key=' + encodeURIComponent(CFG.apiKey) + (page ? '&pageToken=' + encodeURIComponent(page) : '');
      const { r, j } = await request(url);
      if (!r.ok) throw fail(errCode(j));
      (j.documents || []).forEach(d => {
        const f = d.fields || {}, uid = String(d.name || '').split('/').pop();
        const num = k => parseInt((f[k] || {}).integerValue, 10) || 0;
        let snap = {};
        try { snap = JSON.parse((f.snap || {}).stringValue || '{}') || {}; } catch (e) { snap = {}; }
        out.push(Object.assign({}, snap, {
          uid, name: (f.name || {}).stringValue || snap.name || 'Ученик',
          xp: num('xp'), weekXp: num('weekXp'), league: num('league'), streak: num('streak'), lastSeen: num('lastSeen'),
          owner: !!((f.owner && f.owner.booleanValue) || snap.owner),
          admin: !!((f.admin && f.admin.booleanValue) || snap.admin),
          premium: (f.premium && f.premium.booleanValue) ? (snap.premium || true) : (snap.premium || null),
          age: (f.age || {}).stringValue || snap.age || null,
          equip: snap.equip || {},
          me: false
        }));
      });
      page = j.nextPageToken;
      if (!page) break;
    }
    return { source: 'public', players: out };
  }

  const fsDoc = path => 'https://firestore.googleapis.com/v1/projects/' + encodeURIComponent(CFG.projectId) +
    '/databases/(default)/documents/' + path;
  function nyFromFields(f) {
    if (!f) return null;
    const on = !!((f.nyOn && f.nyOn.booleanValue) || (f.on && f.on.booleanValue));
    const id = (f.nyId && f.nyId.stringValue) || (f.id && f.id.stringValue) || '';
    const at = parseInt(((f.nyAt || f.at || {}).integerValue) || '0', 10) || 0;
    const startAt = parseInt(((f.startAt || {}).integerValue) || '0', 10) || at;
    if (!id) return null;
    return { on, id, at, startAt };
  }
  async function publishNy(on, startAt) {
    if (!configured()) throw fail('NOT_CONFIGURED');
    if (!sess) throw fail('NO_SESSION');
    const t = await token();
    const id = on ? ('ny' + Date.now().toString(36)) : (sess.nyId || 'ny0');
    const at = Date.now();
    const when = on ? Math.max(0, parseInt(startAt, 10) || at) : 0;
    const headers = { Authorization: 'Bearer ' + t, 'Content-Type': 'application/json' };
    const evFields = {
      on: { booleanValue: !!on }, id: { stringValue: id }, at: { integerValue: String(at) },
      startAt: { integerValue: String(when) },
      nyOn: { booleanValue: !!on }, nyId: { stringValue: id }, nyAt: { integerValue: String(at) }
    };
    const evMask = Object.keys(evFields).map(f => 'updateMask.fieldPaths=' + f).join('&');
    const ev = await request(fsDoc('events/ny') + '?' + evMask, { method: 'PATCH', headers, body: JSON.stringify({ fields: evFields }) });
    const prFields = { nyOn: evFields.nyOn, nyId: evFields.nyId, nyAt: evFields.nyAt };
    const prMask = Object.keys(prFields).map(f => 'updateMask.fieldPaths=' + f).join('&');
    const pr = await request(presUrl(sess.uid) + '?' + prMask, { method: 'PATCH', headers, body: JSON.stringify({ fields: prFields }) });
    if (!ev.r.ok && !pr.r.ok) throw fail(errCode(ev.j) || errCode(pr.j));
    sess.nyId = id; writeSess(sess);
    return { on: !!on, id, at, startAt: when, shared: ev.r.ok };
  }
  let nySlowAt = 0, nySlowCache = null;
  async function readNy() {
    if (!configured() || !sess) return null;
    const t = await token();
    const ev = await request(fsDoc('events/ny'), { cache: 'no-store', headers: { Authorization: 'Bearer ' + t, 'Cache-Control': 'no-cache' } });
    if (ev.r.ok) {
      const n = nyFromFields(ev.j.fields) || { on: false, id: '', at: 0, startAt: 0 };
      const start = n.startAt || n.at || 0;
      if (n.on && start && start < Date.now() - 180000) n.on = false;
      return n;
    }
    if (Date.now() - nySlowAt < 2000) return nySlowCache;
    nySlowAt = Date.now();
    let best = null, page = '';
    for (let i = 0; i < 2; i++) {
      const mask = ['nyOn', 'nyId', 'nyAt'].map(f => 'mask.fieldPaths=' + f).join('&');
      const { r, j } = await request(presUrl() + '?pageSize=80&' + mask + (page ? '&pageToken=' + encodeURIComponent(page) : ''),
        { headers: { Authorization: 'Bearer ' + t } });
      if (!r.ok) break;
      (j.documents || []).forEach(d => {
        const n = nyFromFields(d.fields);
        if (n && n.on && n.at && Date.now() - n.at < 180000 && (!best || n.at > best.at)) best = n;
      });
      page = j.nextPageToken;
      if (!page) break;
    }
    nySlowCache = best;
    return best;
  }
  setInterval(() => { ping().catch(() => {}); }, 60000);
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') ping(true).catch(() => {}); });
  window.addEventListener('load', () => setTimeout(() => ping(true).catch(() => {}), 3000));

  let cachedIp = '';
  async function myIp() {
    if (cachedIp) return cachedIp;
    try {
      const { r, j } = await request('https://api.ipify.org?format=json');
      if (r.ok && j && j.ip) cachedIp = String(j.ip);
    } catch (e) {}
    return cachedIp;
  }
  async function readBans() {
    if (!configured() || !sess) return [];
    const t = await token();
    const ev = await request(fsDoc('events/bans'), { headers: { Authorization: 'Bearer ' + t } });
    if (!ev.r.ok) return [];
    try { return JSON.parse(((ev.j.fields || {}).list || {}).stringValue || '[]') || []; } catch (e) { return []; }
  }
  async function writeBans(list) {
    const t = await token();
    const fields = { list: { stringValue: JSON.stringify(list) } };
    const ev = await request(fsDoc('events/bans') + '?updateMask.fieldPaths=list', {
      method: 'PATCH', headers: { Authorization: 'Bearer ' + t, 'Content-Type': 'application/json' }, body: JSON.stringify({ fields })
    });
    if (!ev.r.ok) throw fail(errCode(ev.j));
    return list;
  }
  async function banPlayer(entry) {
    const list = await readBans();
    const byIp = entry.mode === 'ip';
    const uid = byIp ? '' : String(entry.uid || '');
    const ip = byIp ? String(entry.ip || '') : '';
    if (byIp && !ip) throw fail('NO_SESSION');
    if (!byIp && !uid) throw fail('USER_NOT_FOUND');
    const id = byIp ? ('ip-' + ip) : ('acc-' + uid);
    const row = { id, uid, ip, kind: byIp ? 'ip' : 'account', name: entry.name || '', reason: entry.reason || 'Нарушение правил', wipe: false, at: Date.now(), by: (sess && sess.login) || '' };
    await writeBans([row].concat(list.filter(b => b.id !== id)));
    return row;
  }
  async function unban(id) {
    const keys = (Array.isArray(id) ? id : [id]).map(v => String(v || '')).filter(Boolean);
    const list = await readBans();
    await writeBans(list.filter(b => !keys.includes(b.id) && !keys.includes(b.uid) && !keys.includes(String(b.ip || ''))));
  }
  async function deleteSelf() {
    if (!sess) return;
    const t = await token();
    await request(docUrl(), { method: 'DELETE', headers: { Authorization: 'Bearer ' + t } }).catch(() => {});
    await request(presUrl(sess.uid), { method: 'DELETE', headers: { Authorization: 'Bearer ' + t } }).catch(() => {});
    await request(idt('delete'), { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ idToken: t }) }).catch(() => {});
    writeSess(null);
  }
  async function readPurged() {
    if (!configured()) return [];
    const headers = {};
    let url = fsDoc('events/purged');
    if (sess) headers.Authorization = 'Bearer ' + await token();
    else url += '?key=' + encodeURIComponent(CFG.apiKey);
    const ev = await request(url, { headers });
    if (!ev.r.ok) return [];
    try { return JSON.parse(((ev.j.fields || {}).list || {}).stringValue || '[]') || []; } catch (e) { return []; }
  }
  async function purgeAccount(uid, name) {
    uid = String(uid || '');
    if (!uid) throw fail('USER_NOT_FOUND');
    const list = await readPurged();
    const row = { uid, name: String(name || '') };
    const next = [row].concat(list.filter(x => (typeof x === 'string' ? x : (x && x.uid)) !== uid)).slice(0, 400);
    const t = await token();
    const fields = { list: { stringValue: JSON.stringify(next) } };
    const ev = await request(fsDoc('events/purged') + '?updateMask.fieldPaths=list', {
      method: 'PATCH', headers: { Authorization: 'Bearer ' + t, 'Content-Type': 'application/json' }, body: JSON.stringify({ fields })
    });
    if (!ev.r.ok) throw fail(errCode(ev.j));
    const hdr = { Authorization: 'Bearer ' + t };
    const userDoc = await request(fsDoc('users/' + encodeURIComponent(uid)), { method: 'DELETE', headers: hdr });
    const pres = await request(presUrl(uid), { method: 'DELETE', headers: hdr });
    return { user: userDoc.r.ok || userDoc.r.status === 404, presence: pres.r.ok || pres.r.status === 404 };
  }
  async function checkPurge() {
    if (!configured() || !sess) return false;
    const list = await readPurged();
    if (list.indexOf(sess.uid) < 0 && !list.some(x => x && x.uid === sess.uid)) return false;
    try { await deleteSelf(); } catch (e) {}
    return true;
  }
  async function applyModOrder() {
    if (!configured() || !sess) return;
    const t = await token();
    const ev = await request(fsDoc('events/mod_' + sess.uid), { headers: { Authorization: 'Bearer ' + t } });
    if (!ev.r.ok) return;
    let data = null;
    try { data = JSON.parse(((ev.j.fields || {}).list || {}).stringValue || 'null'); } catch (e) { return; }
    if (!data || (!data.stripAdmin && !data.stripPremium)) return;
    const S = Store();
    if (!S || !S.state) return;
    if (data.stripAdmin) {
      S.state.admin = false;
      try { localStorage.removeItem('buryatgo_dev_login_v1'); } catch (e) {}
    }
    if (data.stripPremium) S.state.premium = null;
    await request(fsDoc('events/mod_' + sess.uid), { method: 'DELETE', headers: { Authorization: 'Bearer ' + t } }).catch(() => {});
    S.save();
  }
  async function writeMod(uid, patch) {
    if (!configured() || !sess) throw fail('NO_SESSION');
    uid = String(uid || '');
    if (!uid) throw fail('USER_NOT_FOUND');
    const name = 'mod_' + uid;
    const prev = await readEvent(name).catch(() => null);
    const data = Object.assign({}, prev || {}, patch || {}, { at: Date.now() });
    const t = await token();
    const fields = { list: { stringValue: JSON.stringify(data) } };
    const body = JSON.stringify({ fields });
    const headers = { Authorization: 'Bearer ' + t, 'Content-Type': 'application/json' };
    const patched = await request(fsDoc('events/' + encodeURIComponent(name)) + '?updateMask.fieldPaths=list', { method: 'PATCH', headers, body });
    if (patched.r.ok) return data;
    const created = await request(fsDoc('events') + '?documentId=' + encodeURIComponent(name), { method: 'POST', headers, body });
    if (!created.r.ok && created.r.status !== 409) throw fail(errCode(created.j));
    if (created.r.status === 409) {
      const again = await request(fsDoc('events/' + encodeURIComponent(name)) + '?updateMask.fieldPaths=list', { method: 'PATCH', headers, body });
      if (!again.r.ok) throw fail(errCode(again.j));
    }
    return data;
  }
  async function readEvent(name) {
    if (!configured() || !sess) return null;
    const t = await token();
    const ev = await request(fsDoc('events/' + encodeURIComponent(name)), { headers: { Authorization: 'Bearer ' + t } });
    if (!ev.r.ok) return null;
    try { return JSON.parse(((ev.j.fields || {}).list || {}).stringValue || 'null'); } catch (e) { return null; }
  }
  async function writeEvent(name, data) {
    const t = await token();
    const fields = { list: { stringValue: JSON.stringify(data) } };
    const ev = await request(fsDoc('events/' + encodeURIComponent(name)) + '?updateMask.fieldPaths=list', {
      method: 'PATCH', headers: { Authorization: 'Bearer ' + t, 'Content-Type': 'application/json' }, body: JSON.stringify({ fields })
    });
    if (!ev.r.ok) throw fail(errCode(ev.j));
    return data;
  }
  async function checkBan() {
    if (!configured() || !sess) return null;
    const ip = await myIp();
    const list = await readBans();
    const hit = list.find(b => (b.uid && b.uid === sess.uid) || (ip && b.ip && b.ip === ip));
    return hit || null;
  }

  async function freeName(name) {
    if (!configured() || !sess) return false;
    const key = String(name || '').trim().toLowerCase();
    if (!key) return false;
    const t = await token();
    const { r } = await request(fsDoc('names/' + encodeURIComponent(key)), { method: 'DELETE', headers: { Authorization: 'Bearer ' + t } });
    return r.ok || r.status === 404;
  }
  async function claimName(name) {
    if (!configured() || !sess) return false;
    const key = String(name || '').trim().toLowerCase();
    if (!key) return false;
    const t = await token();
    const url = fsDoc('names/' + encodeURIComponent(key));
    const { r, j } = await request(url, { headers: { Authorization: 'Bearer ' + t } });
    if (r.ok && j.fields && (j.fields.uid || {}).stringValue && j.fields.uid.stringValue !== sess.uid) return false;
    const body = { fields: { uid: { stringValue: sess.uid }, name: { stringValue: String(name).slice(0, 24) }, at: { integerValue: String(Date.now()) } } };
    const { r: w } = await request(url, { method: 'PATCH', headers: { Authorization: 'Bearer ' + t, 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
    return w.ok;
  }
  async function nameTaken(name) {
    if (!configured()) return false;
    const key = String(name || '').trim().toLowerCase();
    if (!key) return false;
    try {
      const t = sess ? await token() : null;
      const headers = t ? { Authorization: 'Bearer ' + t } : {};
      const { r, j } = await request(fsDoc('names/' + encodeURIComponent(key)), { headers });
      if (!r.ok) return false;
      const uid = (j.fields && j.fields.uid || {}).stringValue || '';
      return !!(uid && (!sess || uid !== sess.uid));
    } catch (e) { return false; }
  }
  async function lobbyWrite(id, data) {
    if (!configured() || !sess) return false;
    const t = await token();
    const fields = {};
    Object.keys(data).forEach(k => {
      const v = data[k];
      if (typeof v === 'boolean') fields[k] = { booleanValue: v };
      else if (typeof v === 'number') fields[k] = { integerValue: String(Math.round(v)) };
      else fields[k] = { stringValue: String(v == null ? '' : v) };
    });
    const mask = Object.keys(fields).map(f => 'updateMask.fieldPaths=' + f).join('&');
    const { r } = await request(fsDoc('lobbies/' + id) + '?' + mask, { method: 'PATCH', headers: { Authorization: 'Bearer ' + t, 'Content-Type': 'application/json' }, body: JSON.stringify({ fields }) });
    return r.ok;
  }
  async function lobbyRead(id) {
    if (!configured() || !sess) return null;
    const t = await token();
    const { r, j } = await request(fsDoc('lobbies/' + id), { headers: { Authorization: 'Bearer ' + t } });
    if (!r.ok) return null;
    const f = j.fields || {}, s = k => (f[k] || {}).stringValue || '';
    return { id, host: s('host'), hostName: s('hostName'), members: s('members'), open: !!(f.open && f.open.booleanValue) };
  }
  async function inviteWrite(toUid, data) {
    if (!configured() || !sess) return false;
    const t = await token();
    const fields = {};
    Object.keys(data).forEach(k => { fields[k] = { stringValue: String(data[k] == null ? '' : data[k]) }; });
    const mask = Object.keys(fields).map(f => 'updateMask.fieldPaths=' + f).join('&');
    const { r } = await request(fsDoc('invites/' + toUid) + '?' + mask, { method: 'PATCH', headers: { Authorization: 'Bearer ' + t, 'Content-Type': 'application/json' }, body: JSON.stringify({ fields }) });
    return r.ok;
  }
  async function readGift(code) {
    if (!configured()) return null;
    const { r, j } = await request(fsDoc('gift_codes/' + encodeURIComponent(code)) + '?key=' + encodeURIComponent(CFG.apiKey));
    if (!r.ok || !j.fields) return null;
    const f = j.fields;
    const num = k => parseInt((f[k] || {}).integerValue || '0', 10) || 0;
    const str = k => (f[k] || {}).stringValue || '';
    return { kind: str('kind'), amount: num('amount'), days: num('days'), ref: str('ref'), tier: num('tier'), used: !!(f.used && f.used.booleanValue) };
  }
  async function giftInvites(ref) {
    if (!configured() || !ref) return 0;
    const { r, j } = await request(fsDoc('refs/' + encodeURIComponent(ref) + '/invites') + '?pageSize=40&key=' + encodeURIComponent(CFG.apiKey));
    if (!r.ok) return 0;
    return (j.documents || []).length;
  }
  async function claimGift(code) {
    if (!configured() || !sess) return false;
    const t = await token();
    const fields = { used: { booleanValue: true } };
    const { r } = await request(fsDoc('gift_codes/' + encodeURIComponent(code)) + '?updateMask.fieldPaths=used', {
      method: 'PATCH', headers: { Authorization: 'Bearer ' + t, 'Content-Type': 'application/json' }, body: JSON.stringify({ fields })
    });
    return r.ok;
  }
  const PAY_URL = 'https://buryatgo-site.matials345.workers.dev';
  const FN_URL = 'https://us-central1-buryatgo.cloudfunctions.net';
  async function sealPay(id) {
    if (!configured() || !sess) throw fail('NO_SESSION');
    const t = await token();
    const { r, j } = await request(FN_URL + '/sealPay', {
      method: 'POST',
      headers: { Authorization: 'Bearer ' + t, 'Content-Type': 'application/json' },
      body: JSON.stringify({ id: id })
    });
    if (r.status === 401) throw fail('NO_SESSION');
    if (!r.ok) throw new Error('Оплата не подтвердилась');
    return j || { ok: false };
  }
  async function pardon(uid) {
    if (!configured() || !sess) throw fail('NO_SESSION');
    const t = await token();
    const { r, j } = await request(FN_URL + '/acPardon', {
      method: 'POST',
      headers: { Authorization: 'Bearer ' + t, 'Content-Type': 'application/json' },
      body: JSON.stringify({ uid: uid })
    });
    if (!r.ok) throw fail('PERMISSION_DENIED');
    return j || { ok: false };
  }
  async function yooCall(path, data) {
    const t = await token();
    const { r, j } = await request(PAY_URL + path, {
      method: 'POST',
      headers: { Authorization: 'Bearer ' + t, 'Content-Type': 'application/json' },
      body: JSON.stringify(data || {})
    });
    if (!r.ok) throw new Error((j && j.error) || 'Оплата не открылась');
    return j;
  }
  async function yooPay(data) { return yooCall('/pay', data); }
  async function yooConfirm(id) { return yooCall('/confirm', { id }); }
  async function inviteRead() {
    if (!configured() || !sess) return null;
    const t = await token();
    const { r, j } = await request(fsDoc('invites/' + sess.uid), { headers: { Authorization: 'Bearer ' + t } });
    if (!r.ok) return null;
    const f = j.fields || {}, s = k => (f[k] || {}).stringValue || '';
    if (!s('lobby')) return null;
    return { from: s('from'), fromName: s('fromName'), lobby: s('lobby'), at: parseInt(s('at'), 10) || 0, hostEquip: s('hostEquip') };
  }
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden' && sess && (timer || sess.dirty)) push(true).catch(() => {});
  });
  window.addEventListener('pagehide', () => { if (sess && timer) push(true).catch(() => {}); });
  window.addEventListener('load', () => setTimeout(startupSync, 400));

  return {
    configured,
    user: () => (sess ? sess.login : null),
    uid: () => (sess ? sess.uid : null),
    syncedAt: () => (sess ? sess.syncedAt || 0 : 0),
    pending: () => !!(sess && (sess.dirty || timer)),
    signUp, signIn, signOut, push, pull, schedule, startupSync, ping, livePlayers, livePlayersPublic, publishNy, readNy,
    claimName, nameTaken, freeName, lobbyWrite, lobbyRead, inviteWrite, inviteRead,
    readGift, claimGift, giftInvites, yooPay, yooConfirm, sealPay, pardon,
    myIp, readBans, banPlayer, unban, checkBan, readPurged, purgeAccount, checkPurge, readEvent, writeEvent, writeMod, readGuard,
    onChange(fn) { listeners.push(fn); }
  };
})();
