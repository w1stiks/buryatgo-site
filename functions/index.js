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
    updatedAt: Date.now()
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
