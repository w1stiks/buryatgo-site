/* Бесплатный Cloudflare Worker: создаёт платёж в магазине ЮKassa и проверяет его.
   Секреты задаются в панели Cloudflare, в код их класть нельзя:
   YOOKASSA_SHOP_ID, YOOKASSA_SECRET */
const FB_KEY = 'AIzaSyCmla6_LD-O3igLzJKnbH6--PE1Boj6EKc';
const SITE = 'https://w1stiks.github.io/buryatgo-site/?paysuper=yk';
const REF_PAGE = 'https://w1stiks.github.io/buryatgo-site/ref.html';
const ALLOW = 'https://w1stiks.github.io';
const INVITE_PRICE = { 1: 79, 3: 199, 5: 299 };

function priceOf(kind, promo) {
  if (kind === 'module') return 99;
  if (String(promo || '').toUpperCase() === 'HAGAS') return 39;
  return 500;
}

function json(data, status) {
  return new Response(JSON.stringify(data), {
    status: status || 200,
    headers: { 'Content-Type': 'application/json; charset=utf-8' }
  });
}

function cors(res) {
  const h = new Headers(res.headers);
  h.set('Access-Control-Allow-Origin', ALLOW);
  h.set('Access-Control-Allow-Headers', 'Authorization, Content-Type');
  h.set('Access-Control-Allow-Methods', 'POST, OPTIONS');
  return new Response(res.body, { status: res.status, headers: h });
}

async function uidFromToken(req) {
  const header = req.headers.get('Authorization') || '';
  const token = header.replace(/^Bearer\s+/i, '').trim();
  if (!token) return '';
  const r = await fetch('https://identitytoolkit.googleapis.com/v1/accounts:lookup?key=' + FB_KEY, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ idToken: token })
  });
  if (!r.ok) return '';
  const j = await r.json().catch(() => ({}));
  return (j.users && j.users[0] && j.users[0].localId) || '';
}

async function yk(env, path, opts) {
  const shopId = env.YOOKASSA_SHOP_ID || '';
  const secret = env.YOOKASSA_SECRET || '';
  if (!shopId || !secret) {
    const description = !shopId && !secret ? 'Нет номера магазина и ключа' : (!shopId ? 'Нет номера магазина' : 'Нет секретного ключа');
    return { ok: false, json: { description } };
  }
  const r = await fetch('https://api.yookassa.ru/v3' + path, {
    method: (opts && opts.method) || 'GET',
    headers: {
      'Authorization': 'Basic ' + btoa(shopId + ':' + secret),
      'Idempotence-Key': (opts && opts.key) || crypto.randomUUID(),
      'Content-Type': 'application/json'
    },
    body: opts && opts.body ? opts.body : undefined
  });
  const j = await r.json().catch(() => ({}));
  return { ok: r.ok, json: j };
}

export default {
  async fetch(req, env) {
    if (req.method === 'OPTIONS') return cors(new Response(null, { status: 204 }));
    const path = new URL(req.url).pathname;
    try {
      if (path === '/pay' && req.method === 'POST') return cors(await createPay(req, env));
      if (path === '/confirm' && req.method === 'POST') return cors(await confirmPay(req, env));
      if (path === '/invite' && req.method === 'POST') return cors(await createInvitePay(req, env));
      if (path === '/invite-ok' && req.method === 'POST') return cors(await confirmInvitePay(req, env));
      if (path === '/support' && req.method === 'POST') return cors(await supportTicket(req, env));
      if (path === '/tg' && req.method === 'POST') return botUpdate(req, env);
      return cors(json({ error: 'Нет такого адреса' }, 404));
    } catch (e) {
      return cors(json({ error: 'Оплата не открылась' }, 500));
    }
  }
};

async function createPay(req, env) {
  const uid = await uidFromToken(req);
  if (!uid) return json({ error: 'Войдите в аккаунт' }, 401);
  const body = await req.json().catch(() => ({}));
  const kind = body.kind === 'module' ? 'module' : 'super';
  const unitId = String(body.unitId || '').slice(0, 16);
  const promo = String(body.promo || '').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 24);
  const sum = priceOf(kind, promo);
  const title = kind === 'module' ? 'Модуль BuryatGo' : 'BuryatGo Super';
  const { ok, json: j } = await yk(env, '/payments', {
    method: 'POST',
    key: crypto.randomUUID(),
    body: JSON.stringify({
      amount: { value: sum.toFixed(2), currency: 'RUB' },
      capture: true,
      confirmation: { type: 'redirect', return_url: SITE },
      description: title,
      metadata: { uid, kind, unitId, promo }
    })
  });
  if (!ok || !j.confirmation || !j.confirmation.confirmation_url) {
    return json({ error: (j && j.description) || 'ЮKassa не открыла оплату' }, 502);
  }
  return json({ url: j.confirmation.confirmation_url, id: j.id });
}

async function confirmPay(req, env) {
  const uid = await uidFromToken(req);
  if (!uid) return json({ error: 'Войдите в аккаунт' }, 401);
  const body = await req.json().catch(() => ({}));
  const id = String(body.id || '');
  if (!/^[a-zA-Z0-9-]{8,64}$/.test(id)) return json({ error: 'Нет платежа' }, 400);
  const { ok, json: j } = await yk(env, '/payments/' + id);
  if (!ok) return json({ error: 'ЮKassa не ответила' }, 502);
  const meta = j.metadata || {};
  if (j.status !== 'succeeded') return json({ ok: false, pending: j.status !== 'canceled' });
  if (meta.uid !== uid) return json({ ok: false });
  if (meta.kind === 'invites') return json({ ok: false });
  const kind = meta.kind === 'module' ? 'module' : 'super';
  const want = priceOf(kind, meta.promo);
  const paid = Math.round(parseFloat(j.amount && j.amount.value) || 0);
  if (paid !== want) return json({ ok: false });
  return json({ ok: true, kind, unitId: meta.unitId || '' });
}

async function createInvitePay(req, env) {
  const body = await req.json().catch(() => ({}));
  const ref = String(body.ref || '').toLowerCase();
  const n = Number(body.n);
  const sum = INVITE_PRICE[n];
  if (!/^[a-z0-9]{4,12}$/.test(ref) || !sum) return json({ error: 'Нельзя открыть этот пакет' }, 400);
  const { ok, json: j } = await yk(env, '/payments', {
    method: 'POST',
    key: crypto.randomUUID(),
    body: JSON.stringify({
      amount: { value: sum.toFixed(2), currency: 'RUB' },
      capture: true,
      confirmation: { type: 'redirect', return_url: REF_PAGE + '?me=' + ref + '&payinv=1' },
      description: 'Приглашения BuryatGo',
      metadata: { kind: 'invites', ref, n: String(n) }
    })
  });
  if (!ok || !j.confirmation || !j.confirmation.confirmation_url) {
    return json({ error: (j && j.description) || 'ЮKassa не открыла оплату' }, 502);
  }
  return json({ url: j.confirmation.confirmation_url, id: j.id });
}

async function confirmInvitePay(req, env) {
  const body = await req.json().catch(() => ({}));
  const id = String(body.id || '');
  if (!/^[a-zA-Z0-9-]{8,64}$/.test(id)) return json({ error: 'Нет платежа' }, 400);
  const { ok, json: j } = await yk(env, '/payments/' + id);
  if (!ok) return json({ error: 'ЮKassa не ответила' }, 502);
  const meta = j.metadata || {};
  const n = Number(meta.n);
  const sum = INVITE_PRICE[n];
  if (meta.kind !== 'invites' || !sum) return json({ ok: false });
  if (j.status !== 'succeeded') return json({ ok: false, pending: j.status !== 'canceled' });
  const paid = Math.round(parseFloat(j.amount && j.amount.value) || 0);
  if (paid !== sum) return json({ ok: false });
  return json({ ok: true, n, ref: String(meta.ref || '') });
}

async function supportChat(env) {
  if (env.TG_ADMIN_CHAT) return String(env.TG_ADMIN_CHAT);
  return '8458843237';
}

async function supportTicket(req, env) {
  const token = env.TG_BOT_TOKEN || '9102306819:AAGmIZYova7qPFTXxHM4KLoz9pdeHODJPoo';
  const form = await req.formData().catch(() => null);
  if (!form) return json({ error: 'Заявка не прочиталась' }, 400);
  const contact = String(form.get('contact') || '').trim().slice(0, 160);
  const text = String(form.get('text') || '').trim().slice(0, 1200);
  const code = String(form.get('code') || '').toLowerCase().replace(/[^a-z0-9]/g, '').slice(0, 12);
  const photo = form.get('photo');
  if (contact.length < 3) return json({ error: 'Напиши, как с тобой связаться' }, 400);
  if (text.length < 5) return json({ error: 'Напиши, что случилось' }, 400);
  if (!photo || typeof photo.arrayBuffer !== 'function' || photo.size < 1000 || photo.size > 5000000) {
    return json({ error: 'Нужен снимок, что оплата прошла' }, 400);
  }
  if (!/^image\//.test(photo.type || '')) return json({ error: 'Нужна фотография' }, 400);
  const chat = await supportChat(env);
  if (!chat) return json({ error: 'Поддержка ещё подключается. Напиши чуть позже.' }, 503);
  const caption = 'Заявка с ёлки\nКонтакт: ' + contact + (code ? '\nКод: ' + code : '') + '\n\n' + text;
  const out = new FormData();
  out.set('chat_id', chat);
  out.set('caption', caption.slice(0, 1000));
  out.set('photo', photo, photo.name || 'pay.jpg');
  const sent = await fetch('https://api.telegram.org/bot' + token + '/sendPhoto', { method: 'POST', body: out });
  if (!sent.ok) return json({ error: 'Не удалось отправить заявку' }, 502);
  return json({ ok: true });
}

async function botUpdate(req, env) {
  try {
    const token = env.TG_BOT_TOKEN || '9102306819:AAGmIZYova7qPFTXxHM4KLoz9pdeHODJPoo';
    const update = await req.json().catch(() => ({}));
    const msg = update.message || update.edited_message;
    if (msg && msg.chat) {
      const text = String(msg.text || '');
      const reply = text.startsWith('/start')
        ? 'Бот на связи. Заявки со страницы поддержки будут приходить сюда.'
        : 'Я получил сообщение. Заявки с сайта тоже приходят в этот чат.';
      await fetch('https://api.telegram.org/bot' + token + '/sendMessage', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ chat_id: msg.chat.id, text: reply })
      });
    }
  } catch (e) {}
  return new Response('ok');
}
