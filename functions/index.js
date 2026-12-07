const functions = require('firebase-functions');
const admin = require('firebase-admin');
admin.initializeApp();

const db = admin.firestore();

// Создать платёж в ЮKassa и вернуть URL для оплаты
exports.createPayment = functions.https.onCall(async (data, context) => {
  if (!context.auth) throw new functions.https.HttpsError('unauthenticated', 'Нужен вход');

  const uid = context.auth.uid;
  const kind = data.kind || 'super';
  const sum = kind === 'module' ? 99 : 500;
  const title = kind === 'module' ? 'Модуль BuryatGo' : 'BuryatGo Super';

  // Здесь нужен shopId и secret key от ЮKassa — задай в Firebase config:
  // firebase functions:config:set yookassa.shopid="..." yookassa.secret="..."
  const shopId = functions.config().yookassa && functions.config().yookassa.shopid;
  const secret = functions.config().yookassa && functions.config().yookassa.secret;
  if (!shopId || !secret) throw new functions.https.HttpsError('failed-precondition', 'ЮKassa не настроена');

  const idempotence = Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
  const body = {
    amount: { value: sum + '.00', currency: 'RUB' },
    capture: true,
    confirmation: { type: 'redirect', return_url: 'https://w1stiks.github.io/buryatgo-site/' },
    description: title,
    metadata: { uid, kind }
  };

  const resp = await fetch('https://api.yookassa.ru/v3/payments', {
    method: 'POST',
    headers: {
      'Authorization': 'Basic ' + Buffer.from(shopId + ':' + secret).toString('base64'),
      'Idempotence-Key': idempotence,
      'Content-Type': 'application/json'
    },
    body: JSON.stringify(body)
  });
  const json = await resp.json();
  if (!resp.ok) throw new functions.https.HttpsError('internal', json.description || 'Ошибка ЮKassa');

  return { url: json.confirmation && json.confirmation.confirmation_url };
});

// Webhook от ЮKassa
exports.yookassaWebhook = functions.https.onRequest(async (req, res) => {
  if (req.method !== 'POST') return res.status(405).send('Method Not Allowed');

  const body = req.body || {};
  const event = body.event;
  const payment = body.object || {};

  if (event !== 'payment.succeeded') return res.status(200).send('ignored');

  const status = payment.status;
  const metadata = payment.metadata || {};
  const uid = metadata.uid;
  const kind = metadata.kind || 'super';

  if (status !== 'succeeded' || !uid) {
    console.warn('Invalid payment or missing uid', { status, uid });
    return res.status(200).send('no uid');
  }

  try {
    const userRef = db.collection('users').doc(uid);
    const snap = await userRef.get();
    if (!snap.exists) {
      console.warn('User not found', uid);
      return res.status(200).send('user not found');
    }

    const until = '2099-12-31';
    const premium = {
      plan: 'lifetime',
      since: new Date().toISOString().slice(0, 10),
      until,
      autoRenew: false,
      via: 'yookassa',
      paymentId: payment.id || ''
    };

    const update = { premium };
    if (kind === 'super') {
      const data = snap.data() || {};
      update.buzzy = (data.buzzy || 0) + 1000;
      update.buzzyEarned = (data.buzzyEarned || 0) + 1000;
    }

    await userRef.set(update, { merge: true });
    console.log('Super granted', uid, payment.id);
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
