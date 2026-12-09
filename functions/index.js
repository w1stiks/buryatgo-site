const functions = require('firebase-functions');
const admin = require('firebase-admin');
admin.initializeApp();

const db = admin.firestore();
const SITE = 'https://w1stiks.github.io/buryatgo-site/?paysuper=yk';

function ykKeys() {
  const cfg = (functions.config && functions.config().yookassa) || {};
  return {
    shopId: process.env.YOOKASSA_SHOP_ID || cfg.shopid || '',
    secret: process.env.YOOKASSA_SECRET || cfg.secret || ''
  };
}

function priceOf(kind, promo) {
  if (kind === 'module') return 99;
  if (String(promo || '').toUpperCase() === 'HAGAS') return 39;
  return 500;
}

async function ykFetch(path, shopId, secret, opts) {
  const resp = await fetch('https://api.yookassa.ru/v3' + path, Object.assign({
    headers: {
      'Authorization': 'Basic ' + Buffer.from(shopId + ':' + secret).toString('base64'),
      'Content-Type': 'application/json'
    }
  }, opts || {}));
  const json = await resp.json().catch(() => ({}));
  return { ok: resp.ok, json };
}

async function grantPaid(uid, kind, unitId, paymentId) {
  const userRef = db.collection('users').doc(uid);
  const snap = await userRef.get();
  if (!snap.exists) return false;
  let st = {};
  try { st = JSON.parse((snap.data() || {}).data || '{}'); } catch (e) { st = {}; }
  if (st._payId === paymentId) return true;
  const today = new Date().toISOString().slice(0, 10);
  if (kind === 'module' && unitId) {
    st.boughtModules = Array.isArray(st.boughtModules) ? st.boughtModules : [];
    if (st.boughtModules.indexOf(unitId) < 0) st.boughtModules.push(unitId);
  } else {
    st.premium = { plan: 'lifetime', since: today, until: '9999-12-31', autoRenew: false, via: 'yookassa' };
    st.buzzy = (st.buzzy || 0) + 1000;
    st.buzzyEarned = (st.buzzyEarned || 0) + 1000;
  }
  st._payId = paymentId;
  st._savedAt = Date.now();
  await userRef.set({
    data: JSON.stringify(st),
    updatedAt: Date.now(),
    paySeal: paymentId
  }, { merge: true });
  return true;
}

exports.createPayment = functions.https.onCall(async (data, context) => {
  if (!context.auth) throw new functions.https.HttpsError('unauthenticated', 'Нужен вход');
  const keys = ykKeys();
  if (!keys.shopId || !keys.secret) throw new functions.https.HttpsError('failed-precondition', 'ЮKassa ещё не настроена');
  const kind = data.kind === 'module' ? 'module' : 'super';
  const unitId = String(data.unitId || '').slice(0, 16);
  const promo = String(data.promo || '').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 24);
  const sum = priceOf(kind, promo);
  const title = kind === 'module' ? 'Модуль BuryatGo' : 'BuryatGo Super';
  const idempotence = Date.now().toString(36) + Math.random().toString(36).slice(2, 10);
  const { ok, json } = await ykFetch('/payments', keys.shopId, keys.secret, {
    method: 'POST',
    headers: {
      'Authorization': 'Basic ' + Buffer.from(keys.shopId + ':' + keys.secret).toString('base64'),
      'Idempotence-Key': idempotence,
      'Content-Type': 'application/json'
    },
    body: JSON.stringify({
      amount: { value: sum.toFixed(2), currency: 'RUB' },
      capture: true,
      confirmation: { type: 'redirect', return_url: SITE },
      description: title.slice(0, 128),
      metadata: { uid: context.auth.uid, kind, unitId, promo }
    })
  });
  if (!ok || !json.confirmation || !json.confirmation.confirmation_url) {
    throw new functions.https.HttpsError('internal', (json && json.description) || 'ЮKassa не открыла оплату');
  }
  return { url: json.confirmation.confirmation_url, id: json.id };
});

exports.confirmPayment = functions.https.onCall(async (data, context) => {
  if (!context.auth) throw new functions.https.HttpsError('unauthenticated', 'Нужен вход');
  const keys = ykKeys();
  if (!keys.shopId || !keys.secret) throw new functions.https.HttpsError('failed-precondition', 'ЮKassa ещё не настроена');
  const id = String(data.id || '');
  if (!/^[a-zA-Z0-9-]{8,64}$/.test(id)) throw new functions.https.HttpsError('invalid-argument', 'Нет платежа');
  const { ok, json } = await ykFetch('/payments/' + id, keys.shopId, keys.secret);
  if (!ok) throw new functions.https.HttpsError('internal', 'ЮKassa не ответила');
  const meta = json.metadata || {};
  if (json.status !== 'succeeded' || meta.uid !== context.auth.uid) return { ok: false };
  const kind = meta.kind === 'module' ? 'module' : 'super';
  const want = priceOf(kind, meta.promo);
  const paid = Math.round(parseFloat(json.amount && json.amount.value) || 0);
  if (paid !== want) return { ok: false };
  await grantPaid(context.auth.uid, kind, meta.unitId || '', json.id);
  return { ok: true, kind, unitId: meta.unitId || '' };
});

exports.yookassaWebhook = functions.https.onRequest(async (req, res) => {
  if (req.method !== 'POST') return res.status(405).send('Method Not Allowed');
  const payment = (req.body && req.body.object) || {};
  if (!payment.id || (req.body && req.body.event) !== 'payment.succeeded') return res.status(200).send('ignored');
  const keys = ykKeys();
  if (!keys.shopId || !keys.secret) return res.status(200).send('no keys');
  try {
    const { ok, json } = await ykFetch('/payments/' + payment.id, keys.shopId, keys.secret);
    if (!ok || json.status !== 'succeeded') return res.status(200).send('not paid');
    const meta = json.metadata || {};
    if (!meta.uid) return res.status(200).send('no uid');
    const kind = meta.kind === 'module' ? 'module' : 'super';
    await grantPaid(meta.uid, kind, meta.unitId || '', json.id);
    return res.status(200).send('ok');
  } catch (e) {
    console.error(e);
    return res.status(500).send('error');
  }
});


// Реферальный счётчик (без авторизации)
exports.refTrack = functions.https.onRequest(async (req, res) => {
  res.set('Access-Control-Allow-Origin', '*');
  if (req.method === 'OPTIONS') { res.status(204).send(''); return; }
  const code = (req.query.code || req.body && req.body.code || '').trim();
  if (!code || code.length < 4) { res.status(400).json({ error: 'bad code' }); return; }
  const ref = db.collection('refs').doc(code);
  const snap = await ref.get();
  const cur = snap.exists ? (snap.data().count || 0) : 0;
  await ref.set({ count: cur + 1, updated: Date.now() }, { merge: true });
  res.json({ ok: true, count: cur + 1 });
});

exports.refGet = functions.https.onRequest(async (req, res) => {
  res.set('Access-Control-Allow-Origin', '*');
  if (req.method === 'OPTIONS') { res.status(204).send(''); return; }
  const code = (req.query.code || '').trim();
  if (!code) { res.status(400).json({ error: 'no code' }); return; }
  const snap = await db.collection('refs').doc(code).get();
  const count = snap.exists ? (snap.data().count || 0) : 0;
  res.json({ count });
});


// Проверка подписки на Telegram-канал
const TG_TOKEN = process.env.TG_BOT_TOKEN || '9102306819:AAGmIZYova7qPFTXxHM4KLoz9pdeHODJPoo';
const TG_CHANNEL = '@buryatgotgk';

exports.refVerify = functions.https.onRequest(async (req, res) => {
  res.set('Access-Control-Allow-Origin', '*');
  if (req.method === 'OPTIONS') { res.status(204).send(''); return; }
  const code = (req.query.code || '').trim();
  if (!code) { res.status(400).json({ error: 'no code' }); return; }
  const doc = await db.collection('ref_checks').doc(code).get();
  if (!doc.exists) { res.json({ ok: false, reason: 'not_started' }); return; }
  const data = doc.data();
  if (data.verified) { res.json({ ok: true }); return; }
  // Check via bot if we have user_id
  if (data.tg_id) {
    try {
      const r = await fetch('https://api.telegram.org/bot' + TG_TOKEN + '/getChatMember?chat_id=' + TG_CHANNEL + '&user_id=' + data.tg_id);
      const j = await r.json();
      const status = j.result && j.result.status;
      if (status === 'member' || status === 'administrator' || status === 'creator') {
        await doc.ref.update({ verified: true, checked: Date.now() });
        res.json({ ok: true });
        return;
      }
    } catch (e) {}
  }
  res.json({ ok: false, reason: 'not_member' });
});

exports.refStartCheck = functions.https.onRequest(async (req, res) => {
  res.set('Access-Control-Allow-Origin', '*');
  if (req.method === 'OPTIONS') { res.status(204).send(''); return; }
  const code = (req.query.code || '').trim();
  if (!code) { res.status(400).json({ error: 'no code' }); return; }
  await db.collection('ref_checks').doc(code).set({ created: Date.now(), verified: false }, { merge: true });
  res.json({ ok: true, bot: 'https://t.me/BuryatGoFriends_bot?start=check_' + code });
});

const OWNER_UID = 'QvkUPLHoRPe7rXDQLdWGHCL3Ztn2';
const WORKER = 'https://buryatgo-site.matials345.workers.dev';
const SITE_ORIGIN = 'https://w1stiks.github.io';

function acNum(v) { const x = Math.round(+v || 0); return x > 0 ? x : 0; }
function acParse(snap) {
  if (!snap || !snap.exists) return {};
  try { return JSON.parse((snap.data() || {}).data || '{}') || {}; } catch (e) { return {}; }
}
function acDone(s) {
  const L = (s && s.lessons) || {};
  let c = 0;
  Object.keys(L).forEach(function (k) { if (L[k] && L[k].done) c++; });
  return c;
}
function acDays(a, b) {
  if (!a || !b) return 0;
  const pa = String(a).slice(0, 10).split('-').map(Number);
  const pb = String(b).slice(0, 10).split('-').map(Number);
  if (pa.length < 3 || pb.length < 3 || pa.some(function (n) { return !n && n !== 0; })) return 0;
  return Math.round((Date.UTC(pb[0], pb[1] - 1, pb[2]) - Date.UTC(pa[0], pa[1] - 1, pa[2])) / 86400000);
}
function acToday() {
  return new Date().toISOString().slice(0, 10);
}
function acNear(day) {
  const d = Math.abs(acDays(acToday(), String(day || '').slice(0, 10)));
  return d <= 1;
}
function acHash(s) {
  const str = String(s || '');
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return (h >>> 0).toString(16) + ':' + str.length;
}
function acList(v) {
  if (Array.isArray(v)) return v.filter(function (x) { return typeof x === 'string' && x; });
  try { const p = JSON.parse(v || '[]'); return Array.isArray(p) ? p.filter(function (x) { return typeof x === 'string' && x; }) : []; }
  catch (e) { return []; }
}
function acUnion(a, b) {
  const out = [];
  const seen = {};
  a.concat(b).forEach(function (x) {
    const k = String(x || '').toUpperCase();
    if (!k || seen[k] || out.length >= 200) return;
    seen[k] = 1;
    out.push(k);
  });
  return out;
}
function acSheep(s) { return Math.max(0, Math.min(13, acNum(s && s.pets && s.pets.sheep))); }
function acHorses(s) {
  const h = (s && s.horses) || {};
  return Array.isArray(h.owned) ? h.owned.filter(function (x) { return typeof x === 'string' && x; }).slice(0, 6) : [];
}
function acCors(req, res) {
  res.set('Access-Control-Allow-Origin', SITE_ORIGIN);
  res.set('Access-Control-Allow-Headers', 'Authorization, Content-Type');
  res.set('Access-Control-Allow-Methods', 'POST, OPTIONS');
  if (req.method === 'OPTIONS') { res.status(204).send(''); return true; }
  return false;
}
async function acAuth(req) {
  const header = String(req.headers.authorization || req.headers.Authorization || '');
  const token = header.replace(/^Bearer\s+/i, '').trim();
  if (!token) return null;
  try {
    const decoded = await admin.auth().verifyIdToken(token);
    return { uid: decoded.uid, token: token };
  } catch (e) { return null; }
}

exports.sealPay = functions.runWith({ invoker: 'public' }).https.onRequest(async function (req, res) {
  if (acCors(req, res)) return;
  if (req.method !== 'POST') return res.status(405).json({ ok: false });
  try {
    const user = await acAuth(req);
    if (!user) return res.status(401).json({ ok: false, error: 'Войдите в аккаунт' });
    const id = String((req.body && req.body.id) || '');
    if (!/^[a-zA-Z0-9-]{8,64}$/.test(id)) return res.status(400).json({ ok: false });
    const r = await fetch(WORKER + '/confirm', {
      method: 'POST',
      headers: { Authorization: 'Bearer ' + user.token, 'Content-Type': 'application/json' },
      body: JSON.stringify({ id: id })
    });
    const j = await r.json().catch(function () { return {}; });
    if (!r.ok || !j.ok) return res.status(200).json({ ok: false, pending: !!j.pending });
    const kind = j.kind === 'module' ? 'module' : 'super';
    const unitId = String(j.unitId || '').slice(0, 16);
    const ref = db.collection('users').doc(user.uid);
    const snap = await ref.get();
    if (!snap.exists) return res.status(200).json({ ok: false, error: 'Нет сохранения' });
    let st = {};
    try { st = JSON.parse((snap.data() || {}).data || '{}') || {}; } catch (e) { st = {}; }
    if (st._payId === id) return res.json({ ok: true, kind: kind, unitId: unitId, already: true });
    const today = acToday();
    if (kind === 'module' && unitId) {
      st.boughtModules = Array.isArray(st.boughtModules) ? st.boughtModules : [];
      if (st.boughtModules.indexOf(unitId) < 0) st.boughtModules.push(unitId);
    } else {
      st.premium = { plan: 'lifetime', since: today, until: '9999-12-31', autoRenew: false, via: 'yookassa' };
      st.buzzy = acNum(st.buzzy) + 1000;
      st.buzzyEarned = acNum(st.buzzyEarned) + 1000;
    }
    st._payId = id;
    st._savedAt = Date.now();
    const data = JSON.stringify(st);
    await ref.set({
      data: data,
      updatedAt: Date.now(),
      paySeal: id,
      acEcho: acHash(data),
      acGen: Date.now(),
      acSeenAt: Date.now()
    }, { merge: true });
    return res.json({ ok: true, kind: kind, unitId: unitId });
  } catch (e) {
    console.error(e);
    return res.status(500).json({ ok: false });
  }
});

exports.acPardon = functions.runWith({ invoker: 'public' }).https.onRequest(async function (req, res) {
  if (acCors(req, res)) return;
  if (req.method !== 'POST') return res.status(405).json({ ok: false });
  try {
    const user = await acAuth(req);
    if (!user || user.uid !== OWNER_UID) return res.status(403).json({ ok: false });
    const uid = String((req.body && req.body.uid) || '');
    if (!/^[A-Za-z0-9]{10,128}$/.test(uid)) return res.status(400).json({ ok: false });
    await db.collection('users').doc(uid).set({ acBan: '', acStrikes: 0 }, { merge: true });
    return res.json({ ok: true });
  } catch (e) {
    console.error(e);
    return res.status(500).json({ ok: false });
  }
});

exports.guardSave = functions.firestore.document('users/{uid}').onWrite(async function (change, context) {
  if (!change.after.exists) return null;
  const uid = context.params.uid;
  if (uid === OWNER_UID) return null;
  const beforeDoc = change.before.exists ? (change.before.data() || {}) : {};
  const afterDoc = change.after.data() || {};
  const raw = typeof afterDoc.data === 'string' ? afterDoc.data : '';
  if (afterDoc.acEcho && raw && afterDoc.acEcho === acHash(raw) && afterDoc.acGen && afterDoc.acGen !== beforeDoc.acGen) return null;
  let a = {};
  try { a = raw ? (JSON.parse(raw) || {}) : {}; } catch (e) { a = null; }
  const b = acParse(change.before);
  if (!a || typeof a !== 'object' || Array.isArray(a)) {
    if (!change.before.exists) return null;
    const prev = typeof beforeDoc.data === 'string' ? beforeDoc.data : '{}';
    await change.after.ref.set({ data: prev, acEcho: acHash(prev), acGen: Date.now(), acSeenAt: Date.now() }, { merge: true });
    return null;
  }
  const grace = !beforeDoc.acSeenAt;
  const elapsed = grace ? 0 : Math.max(0, Date.now() - acNum(beforeDoc.acSeenAt));
  const maxLessons = grace ? 40 : Math.max(1, Math.min(60, Math.floor(elapsed / 8000)));
  const allowPay = !!(afterDoc.paySeal && afterDoc.paySeal !== beforeDoc.paySeal);
  const seeded = beforeDoc.acUsed == null ? acUnion(acList(b.usedPromos), acList(b.giftLog)) : acList(beforeDoc.acUsed);
  const nowCodes = acUnion(acList(a.usedPromos), acList(a.giftLog));
  const fresh = nowCodes.filter(function (c) { return seeded.indexOf(c) < 0; });
  let promoB = 0, promoD = 0, promoLife = false, giftB = 0, giftD = 0;
  if (fresh.length) {
    let promos = {};
    try {
      const ps = await db.collection('events').doc('promos').get();
      promos = JSON.parse((ps.exists && ps.data() && ps.data().list) || '{}') || {};
    } catch (e) { promos = {}; }
    for (let i = 0; i < fresh.length; i++) {
      const code = fresh[i];
      const p = promos[code] || promos[code.toUpperCase()];
      if (p && p.type === 'buuza') promoB += Math.min(100000, acNum(p.amount));
      else if (p && p.type === 'super') {
        if (acNum(p.days) > 0) promoD += Math.min(60, acNum(p.days));
        else promoLife = true;
      }
      try {
        const g = await db.collection('gift_codes').doc(code).get();
        if (!g.exists) continue;
        const gd = g.data() || {};
        if (!gd.used) continue;
        if (gd.kind === 'buuza') giftB += Math.min(500, acNum(gd.amount));
        if (gd.kind === 'super') giftD += Math.min(21, acNum(gd.days));
      } catch (e) {}
    }
  }
  const hadFree = !!(beforeDoc.acFree3 || (b.modRewards && b.modRewards.free3));
  const hadAll = !!(beforeDoc.acAll15 || (b.modRewards && b.modRewards.all15));
  let allow = maxLessons * 120;
  if (!hadFree && a.modRewards && a.modRewards.free3 && acDone(a) >= 3 && acDone(a) - acDone(b) <= maxLessons) allow += 1000;
  if (!hadAll && a.modRewards && a.modRewards.all15 && acDone(a) >= 15 && acDone(a) - acDone(b) >= 15 && acDone(a) - acDone(b) <= maxLessons) allow += 50000;
  const weekOk = a.weekBonusDay && a.weekBonusDay !== b.weekBonusDay && acNear(a.weekBonusDay)
    && (!b.weekBonusDay || Math.abs(acDays(b.weekBonusDay, a.weekBonusDay)) >= 7);
  if (weekOk) allow += 1000;
  const giftRoomB = Math.max(0, 600 - acNum(beforeDoc.acGiftB));
  const giftRoomD = Math.max(0, 28 - acNum(beforeDoc.acGiftD));
  giftB = Math.min(giftB, giftRoomB);
  giftD = Math.min(giftD, giftRoomD);
  allow += promoB + giftB;
  if (allowPay) allow += 1500;
  const soldSheep = Math.max(0, acSheep(b) - acSheep(a));
  const bHorse = acHorses(b), aHorse = acHorses(a);
  const removedH = bHorse.filter(function (id) { return aHorse.indexOf(id) < 0; });
  const addedH = aHorse.filter(function (id) { return bHorse.indexOf(id) < 0; });
  if (addedH.length === 0) allow += removedH.length * 750;
  allow += soldSheep * 125;
  const bad = [];
  if (acNum(a.buzzy) - acNum(b.buzzy) > allow) bad.push('буузы');
  if (acNum(a.buzzyEarned) - acNum(b.buzzyEarned) > allow) bad.push('буузы');
  if (acNum(a.xp) - acNum(b.xp) > maxLessons * 20) bad.push('опыт');
  if (acDone(a) - acDone(b) > maxLessons) bad.push('уроки');
  const life = a.premium && a.premium.until === '9999-12-31';
  const wasLife = b.premium && b.premium.until === '9999-12-31';
  const superBad = life && !wasLife && !allowPay && !promoLife;
  let daysBad = false;
  const until = (a.premium && a.premium.until) || '';
  const oldUntil = (b.premium && b.premium.until) || '';
  const today = acToday();
  if (!life && until && until > (oldUntil || today)) {
    const base = oldUntil && oldUntil > today ? oldUntil : today;
    const got = acDays(base, until);
    const room = Math.max(0, 120 - Math.max(0, acDays(today, base)));
    if (got > Math.min(room, promoD + giftD)) daysBad = true;
  }
  const bMods = Array.isArray(b.boughtModules) ? b.boughtModules : [];
  const aMods = Array.isArray(a.boughtModules) ? a.boughtModules : [];
  const newMods = aMods.filter(function (id) { return bMods.indexOf(id) < 0; });
  const modsBad = newMods.length > (allowPay ? 4 : 0);
  const sheepBefore = (b.pets && typeof b.pets.sheep === 'number') ? acSheep(b) : Math.min(10, acSheep(a));
  const sheepBad = acSheep(a) > sheepBefore && (acNum(b.buzzy) - acNum(a.buzzy)) < (acSheep(a) - sheepBefore) * 250;
  const freeHorse = !(b.horses && b.horses.freeUsed) && a.horses && a.horses.freeUsed && addedH.length === 1 && removedH.length === 0;
  const spent = acNum(b.buzzy) - acNum(a.buzzy);
  const horseBad = addedH.length > removedH.length && !freeHorse && spent < (addedH.length - removedH.length) * 1000;
  const economy = bad.length > 0;
  const next = Object.assign({}, a);
  let dirty = false;
  if (economy || superBad || daysBad) {
    next.buzzy = acNum(b.buzzy);
    next.buzzyEarned = acNum(b.buzzyEarned);
    next.xp = acNum(b.xp);
    next.xpByDay = b.xpByDay || {};
    next.week = b.week || a.week || null;
    next.lessons = b.lessons || {};
    next.premium = b.premium || null;
    next.modRewards = b.modRewards || {};
    next.weekBonusDay = b.weekBonusDay || '';
    next.boughtModules = bMods.slice();
    next.pets = b.pets || a.pets || { sheep: 0 };
    next.horses = b.horses || a.horses || { owned: [], main: null, freeUsed: false };
    dirty = true;
  } else {
    if (modsBad) { next.boughtModules = bMods.slice(); dirty = true; }
    if (sheepBad) {
      next.pets = Object.assign({}, a.pets || {}, { sheep: sheepBefore });
      dirty = true;
    }
    if (horseBad) { next.horses = b.horses || { owned: [], main: null, freeUsed: false }; dirty = true; }
  }
  if (next.admin) { next.admin = false; dirty = true; }
  const dataOut = dirty ? JSON.stringify(next) : raw;
  const strikes = acNum(beforeDoc.acStrikes) + ((economy && !grace) ? 1 : 0);
  const patch = {
    acEcho: acHash(dataOut),
    acGen: Date.now(),
    acSeenAt: Date.now(),
    acUsed: JSON.stringify(acUnion(seeded, nowCodes)),
    acGiftB: acNum(beforeDoc.acGiftB) + (dirty ? 0 : giftB),
    acGiftD: acNum(beforeDoc.acGiftD) + (dirty ? 0 : giftD),
    acFree3: hadFree || !!(a.modRewards && a.modRewards.free3 && acDone(a) >= 3 && !dirty),
    acAll15: hadAll || !!(a.modRewards && a.modRewards.all15 && acDone(a) >= 15 && !dirty)
  };
  if (dirty) {
    patch.data = dataOut;
    patch.updatedAt = Date.now();
  }
  if (economy && !grace) {
    patch.acStrikes = strikes;
    if (strikes >= 4) patch.acBan = 'Античит: ' + bad.join(', ');
  }
  await change.after.ref.set(patch, { merge: true });
  return null;
});

exports.guardPresence = functions.firestore.document('presence/{uid}').onWrite(async function (change, context) {
  if (!change.after.exists) return null;
  const uid = context.params.uid;
  const a = change.after.data() || {};
  const name = String(a.name || '').trim().toLowerCase();
  if (name === 'гость' || name === 'guest') {
    await change.after.ref.delete();
    return null;
  }
  const user = await db.collection('users').doc(uid).get();
  const udoc = user.exists ? (user.data() || {}) : null;
  if (udoc && udoc.acBan) {
    await change.after.ref.delete();
    return null;
  }
  let st = {};
  if (udoc) { try { st = JSON.parse(udoc.data || '{}') || {}; } catch (e) { st = {}; } }
  const patch = {};
  if (uid !== OWNER_UID) {
    if (a.admin === true) patch.admin = false;
    if (a.owner === true) patch.owner = false;
  }
  if (udoc) {
    const capXp = acNum(st.xp);
    const capW = acNum(st.week && st.week.xp);
    if (acNum(a.xp) > capXp) patch.xp = capXp;
    if (acNum(a.weekXp) > capW) patch.weekXp = capW;
  }
  if (Object.keys(patch).length) await change.after.ref.set(patch, { merge: true });
  return null;
});

