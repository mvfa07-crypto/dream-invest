// Dream Invest: ponte Open Finance (Pluggy)
//
// Cloudflare Worker que guarda as chaves da Pluggy longe do navegador e entrega
// ao painel só o que ele precisa: contas, cartões, investimentos e transações.
//
// Variáveis (defina com `wrangler secret put NOME`):
//   PLUGGY_CLIENT_ID      Client ID da aplicação no dashboard.pluggy.ai
//   PLUGGY_CLIENT_SECRET  Client Secret da mesma aplicação
//   PLUGGY_ITEM_IDS       Item IDs separados por vírgula, com nome opcional:
//                         "uuid-do-nubank:Nubank,uuid-do-inter:Inter"
//   APP_TOKEN             Senha de acesso que o painel envia (crie uma longa)
// Opcional (wrangler.toml [vars]):
//   ALLOWED_ORIGINS       Origens que podem chamar, separadas por vírgula

const API = 'https://api.pluggy.ai';
let cachedKey = null;
let cachedUntil = 0;

export default {
  async fetch(req, env) {
    const origin = req.headers.get('Origin') || '';
    const allowed = (env.ALLOWED_ORIGINS || 'https://mvfa07-crypto.github.io')
      .split(',').map((s) => s.trim()).filter(Boolean);
    const cors = {
      'Access-Control-Allow-Origin': allowed.includes(origin) ? origin : allowed[0],
      'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
      'Access-Control-Allow-Headers': 'Authorization, Content-Type',
      'Access-Control-Max-Age': '86400',
      Vary: 'Origin',
    };
    const json = (body, status = 200) =>
      new Response(JSON.stringify(body), {
        status,
        headers: { ...cors, 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' },
      });

    if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: cors });

    const url = new URL(req.url);
    if (url.pathname === '/' || url.pathname === '/saude') {
      return json({ ok: true, servico: 'dream-invest-openfinance' });
    }

    const missing = ['PLUGGY_CLIENT_ID', 'PLUGGY_CLIENT_SECRET', 'PLUGGY_ITEM_IDS', 'APP_TOKEN'].filter((k) => !env[k]);
    if (missing.length) return json({ erro: 'Configuração incompleta no servidor: ' + missing.join(', ') }, 500);

    const auth = req.headers.get('Authorization') || '';
    if (!safeEqual(auth.replace(/^Bearer\s+/i, ''), env.APP_TOKEN)) {
      return json({ erro: 'Senha de acesso inválida.' }, 401);
    }

    try {
      const items = parseItems(env.PLUGGY_ITEM_IDS);
      if (req.method === 'GET' && url.pathname === '/resumo') return json(await resumo(env, items));
      if (req.method === 'GET' && url.pathname === '/transacoes') {
        const de = url.searchParams.get('de');
        const ate = url.searchParams.get('ate');
        if (!isDate(de) || !isDate(ate)) return json({ erro: 'Use ?de=AAAA-MM-DD&ate=AAAA-MM-DD' }, 400);
        return json(await transacoes(env, items, de, ate));
      }
      if (req.method === 'POST' && url.pathname === '/atualizar') return json(await atualizar(env, items));
      return json({ erro: 'Rota não encontrada.' }, 404);
    } catch (e) {
      return json({ erro: e.message || 'Falha ao falar com a Pluggy.' }, e.status || 502);
    }
  },
};

function safeEqual(a, b) {
  const x = new TextEncoder().encode(String(a));
  const y = new TextEncoder().encode(String(b));
  let diff = x.length ^ y.length;
  for (let i = 0; i < Math.max(x.length, y.length); i++) diff |= (x[i] || 0) ^ (y[i] || 0);
  return diff === 0;
}

const isDate = (s) => /^\d{4}-\d{2}-\d{2}$/.test(s || '');

function parseItems(raw) {
  return String(raw).split(',').map((s) => s.trim()).filter(Boolean).map((s) => {
    const i = s.indexOf(':');
    return i > 0 ? { id: s.slice(0, i).trim(), label: s.slice(i + 1).trim() } : { id: s, label: '' };
  });
}

async function apiKey(env) {
  if (cachedKey && Date.now() < cachedUntil) return cachedKey;
  const r = await fetch(API + '/auth', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ clientId: env.PLUGGY_CLIENT_ID, clientSecret: env.PLUGGY_CLIENT_SECRET }),
  });
  if (!r.ok) throw httpError('A Pluggy recusou o Client ID ou o Client Secret.', 502);
  cachedKey = (await r.json()).apiKey;
  cachedUntil = Date.now() + 100 * 60 * 1000; // a chave vale 2 h; renovamos antes
  return cachedKey;
}

async function pluggy(env, path, init = {}) {
  const r = await fetch(API + path, {
    ...init,
    headers: { 'Content-Type': 'application/json', 'X-API-KEY': await apiKey(env), ...(init.headers || {}) },
  });
  if (r.status === 401 || r.status === 403) {
    cachedKey = null;
    throw httpError('A Pluggy negou acesso. Confira as chaves e se o período de teste ainda vale.', 502);
  }
  if (!r.ok) {
    let msg = '';
    try { msg = (await r.json()).message || ''; } catch (e) {}
    throw httpError('Pluggy respondeu ' + r.status + (msg ? ': ' + msg : '') + ' em ' + path.split('?')[0], 502);
  }
  return r.json();
}

function httpError(message, status) {
  const e = new Error(message);
  e.status = status;
  return e;
}

async function paged(env, path) {
  const out = [];
  let next = path;
  for (let i = 0; next && i < 40; i++) {
    const page = await pluggy(env, next);
    out.push(...(page.results || []));
    next = page.next ? path.split('?')[0] + page.next : null;
  }
  return out;
}

async function contasDoItem(env, item) {
  const [info, contas] = await Promise.all([
    pluggy(env, '/items/' + item.id),
    pluggy(env, '/accounts?itemId=' + encodeURIComponent(item.id)),
  ]);
  return { info, contas: contas.results || [] };
}

async function resumo(env, items) {
  const bancos = await Promise.all(items.map(async (item) => {
    try {
      const [{ info, contas }, invest] = await Promise.all([
        contasDoItem(env, item),
        paged(env, '/v2/investments?itemId=' + encodeURIComponent(item.id)).catch(() => []),
      ]);
      return {
        itemId: item.id,
        banco: item.label || (info.connector && info.connector.name) || 'Banco',
        logo: (info.connector && info.connector.imageUrl) || '',
        status: info.status,
        atualizadoEm: info.lastUpdatedAt || info.updatedAt || null,
        contas: contas.map((c) => ({
          id: c.id,
          nome: c.marketingName || c.name,
          numero: c.number || '',
          tipo: c.type, // BANK ou CREDIT
          subtipo: c.subtype, // CHECKING_ACCOUNT, SAVINGS_ACCOUNT, CREDIT_CARD
          saldo: c.balance,
          moeda: c.currencyCode,
          cartao: c.creditData ? {
            limite: c.creditData.creditLimit,
            disponivel: c.creditData.availableCreditLimit,
            fechamento: c.creditData.balanceCloseDate,
            vencimento: c.creditData.balanceDueDate,
            minimo: c.creditData.minimumPayment,
            bandeira: c.creditData.brand,
          } : null,
        })),
        investimentos: invest
          .filter((v) => v.status !== 'TOTAL_WITHDRAWAL')
          .map((v) => ({
            id: v.id,
            nome: v.name,
            tipo: v.type,
            subtipo: v.subtype,
            saldo: v.balance,
            aplicado: v.amountOriginal,
            rentabilidade12m: v.lastTwelveMonthsRate,
            data: v.date,
          })),
      };
    } catch (e) {
      return { itemId: item.id, banco: item.label || 'Banco', erro: e.message, contas: [], investimentos: [] };
    }
  }));
  return { geradoEm: new Date().toISOString(), bancos };
}

async function transacoes(env, items, de, ate) {
  const lista = [];
  for (const item of items) {
    const { info, contas } = await contasDoItem(env, item);
    const banco = item.label || (info.connector && info.connector.name) || 'Banco';
    for (const c of contas) {
      const q = '/v2/transactions?accountId=' + encodeURIComponent(c.id) + '&dateFrom=' + de + '&dateTo=' + ate;
      const txs = await paged(env, q);
      for (const t of txs) {
        lista.push({
          id: t.id,
          data: String(t.date || '').slice(0, 10),
          descricao: t.description || t.descriptionRaw || '',
          valor: t.amount,
          tipo: t.type, // DEBIT ou CREDIT
          categoria: t.category || '',
          status: t.status || '',
          contaId: c.id,
          conta: c.marketingName || c.name,
          contaTipo: c.type,
          banco,
        });
      }
    }
  }
  lista.sort((a, b) => (a.data < b.data ? 1 : a.data > b.data ? -1 : 0));
  return { de, ate, transacoes: lista };
}

async function atualizar(env, items) {
  const r = await Promise.all(items.map(async (item) => {
    try {
      const it = await pluggy(env, '/items/' + item.id, { method: 'PATCH', body: '{}' });
      return { itemId: item.id, status: it.status };
    } catch (e) {
      return { itemId: item.id, erro: e.message };
    }
  }));
  return { itens: r };
}
