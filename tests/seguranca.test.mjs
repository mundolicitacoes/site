const S=new URL('../functions', import.meta.url).pathname;
const { webcrypto } = await import('node:crypto');
const kp = await webcrypto.subtle.generateKey({ name: 'RSASSA-PKCS1-v1_5', modulusLength: 2048, publicExponent: new Uint8Array([1,0,1]), hash: 'SHA-256' }, true, ['sign','verify']);
const jwk = { ...(await webcrypto.subtle.exportKey('jwk', kp.publicKey)), kid: 'k1', alg: 'RS256' };
globalThis.fetch = async (u) => { if (String(u).includes('/cdn-cgi/access/certs')) return new Response(JSON.stringify({ keys: [jwk] })); throw new Error('net ' + u); };
const b64 = o => Buffer.from(typeof o === 'string' ? o : JSON.stringify(o)).toString('base64url');
const sign = async (pay, key = kp.privateKey) => { const h = b64({ alg: 'RS256', kid: 'k1' }), p = b64(pay); const s = await webcrypto.subtle.sign('RSASSA-PKCS1-v1_5', key, new TextEncoder().encode(h + '.' + p)); return h + '.' + p + '.' + Buffer.from(s).toString('base64url'); };
const kv = () => { const m = new Map(); return { m, get: async (k, t) => m.has(k) ? (t === 'json' ? JSON.parse(m.get(k)) : m.get(k)) : null, put: async (k, v) => m.set(k, v), delete: async k => m.delete(k), list: async ({ prefix }) => ({ keys: [...m.keys()].filter(k => k.startsWith(prefix)).map(name => ({ name })) }) }; };
const DADOS = kv();
const env = { ACCESS_TEAM: 'mundo.cloudflareaccess.com', ACCESS_AUD: 'audA,audB', EQUIPE_EMAILS: 'augusto@ex.com', SERVICO_IDS: 'svc123.access', DADOS };
const exp = Math.floor(Date.now() / 1000) + 600, iss = 'https://mundo.cloudflareaccess.com';
const mw = await import(S + '/_middleware.js');
const app = await import(S + '/api/app/[[rota]].js');
const cli = await import(S + '/api/cliente/dados.js');
const call = async (path, tok, method = 'GET', body) => {
  const request = new Request('https://app.mundolicitacoes.com.br' + path, { method, headers: tok ? { 'cf-access-jwt-assertion': tok, 'content-type': 'application/json' } : {}, body: body ? JSON.stringify(body) : undefined });
  const data = {};
  const next = async () => {
    if (path.startsWith('/api/app/')) return app.onRequest({ request, env, data, params: { rota: path.split('?')[0].slice(9).split('/') } });
    if (path.startsWith('/api/cliente/')) return cli.onRequestGet({ request, env, data });
    return new Response('page');
  };
  const r = await mw.onRequest({ request, env, data, next });
  return [r.status, await r.text()];
};
const ok = (c, m) => { console.log((c ? 'PASSA ' : 'FALHA ') + m); if (!c) process.exitCode = 1; };
const equipe = await sign({ email: 'augusto@ex.com', aud: ['audA'], exp, iss });
const svc = await sign({ common_name: 'svc123.access', aud: ['audA'], exp, iss });
const cliA = await sign({ email: 'cli@a.com', aud: ['audB'], exp, iss });
const desconhecido = await sign({ email: 'x@y.com', aud: ['audB'], exp, iss });
const audErrada = await sign({ email: 'augusto@ex.com', aud: ['outra'], exp, iss });
const expirado = await sign({ email: 'augusto@ex.com', aud: ['audA'], exp: 1000, iss });
const outra = await webcrypto.subtle.generateKey({ name: 'RSASSA-PKCS1-v1_5', modulusLength: 2048, publicExponent: new Uint8Array([1,0,1]), hash: 'SHA-256' }, true, ['sign','verify']);
const forjado = await sign({ email: 'augusto@ex.com', aud: ['audA'], exp, iss }, outra.privateKey);

ok((await call('/api/app/dados'))[0] === 401, 'sem token: 401');
ok((await call('/api/app/dados', forjado))[0] === 401, 'token assinado por outra chave: 401');
ok((await call('/api/app/dados', audErrada))[0] === 401, 'AUD errada: 401');
ok((await call('/api/app/dados', expirado))[0] === 401, 'expirado: 401');
ok((await call('/api/app/dados', cliA))[0] === 401, 'cliente sem vínculo: 401');
ok((await call('/app/', desconhecido))[0] === 401, 'e-mail desconhecido na página da equipe: 401');
ok((await call('/api/app/dados', equipe))[0] === 200, 'equipe: 200');
ok((await call('/api/app/dados', svc))[0] === 403, 'service token não lê dados: 403');

const snap = { fontes: { processos: { origem: 'ClickUp', confirmado: true }, contratos: { origem: 'Planilhas Google', confirmado: true }, effecti: { origem: 'Effecti (custo)', confirmado: false } },
  totais: { contratosValor: 999 },
  processos: [
    { id: 'p1', cliente: 'Alfa', cnpj: '45.857.250/0001-80', orgao: 'Pref X', numero: 'PE 1/2026', etapa: 'Proposta', sessao: '2026-12-30' },
    { id: 'p2', cliente: 'Alfa', cnpj: '45.857.250/0001-80', orgao: 'Pref X', numero: 'PE 1/2026', etapa: 'Disputa', sessao: '2026-12-30' },
    { id: 'p3', cliente: 'Beta', cnpj: '11.222.333/0001-81', orgao: 'Pref Y', numero: 'PE 2/2026', etapa: 'Apto', status: 'Apto', sessao: '2026-11-01' },
    { id: 'p4', cliente: 'Sem CNPJ Ltda', cnpj: '', orgao: 'Pref Z', numero: 'PE 3', etapa: 'Triagem' },
    { id: 'p5', cliente: 'GS Construção', cnpj: '46.181.096/0001-32', orgao: 'O', numero: '1', etapa: 'Triagem' },
    { id: 'p6', cliente: 'Gama', cnpj: '33.000.167/0001-01', orgao: 'Pref W', numero: 'PE 9', etapa: 'Triagem', sessao: '2027-01-10' }],
  empresas: [{ cnpj: '46.181.096/0001-32', nome: '3 Pontos' }],
  contratos: [{ cliente: 'Gama', cnpj: '33000167000101', orgao: 'Pref W', valor: 500 }] };
let [st, body] = await call('/api/app/importar', svc, 'POST', snap);
const j = JSON.parse(body);
ok(st === 200, 'service token importa: 200');
const tipos = j.pendencias.map(p => p.tipo).sort();
console.log('  pendências:', tipos.join(', '));
for (const t of ['processo_duplicado', 'sessao_passada_apta', 'empresa_sem_cnpj', 'cnpj_duplicado', 'total_contratos_divergente']) ok(tipos.includes(t), 'detecta ' + t);
ok(!DADOS.m.has('cliente:45857250000180') && !DADOS.m.has('cliente:46181096000132'), 'clientes com pendência ficam fora da área do cliente');
ok(DADOS.m.has('cliente:33000167000101'), 'cliente sem pendência publicado');
DADOS.m.set('acesso:cli@a.com', JSON.stringify({ cnpjs: ['33000167000101'] }));
[st, body] = await call('/api/cliente/dados', cliA);
ok(st === 200 && JSON.parse(body).dados.cnpj === '33000167000101', 'cliente vê o próprio CNPJ');
[st, body] = await call('/api/cliente/dados?cnpj=11222333000181', cliA);
ok(JSON.parse(body).dados.cnpj === '33000167000101', 'cliente não consegue pedir outro CNPJ');
ok((await call('/api/app/dados', cliA))[0] === 403, 'cliente não entra na área da equipe: 403');
// Radar: aprovação respeita opt-in e PARAR
DADOS.m.set('radar:perfis', JSON.stringify([{ id: 'v', nome: 'Vig', ativo: true, clientes: [{ nome: 'A', whats: '11911111111', optin: true }, { nome: 'B', whats: '11922222222', optin: false }, { nome: 'C', whats: '11933333333', optin: true }] }]));
DADOS.m.set('radar:fila', JSON.stringify([{ id: 'f1', perfil: 'v', status: 'pendente', objeto: 'x' }]));
DADOS.m.set('optout:11933333333', '{}');
[st, body] = await call('/api/app/radar/fila', equipe, 'POST', { ids: ['f1'], decisao: 'aprovado' });
const f1 = JSON.parse(body).fila[0];
ok(f1.destinatarios.length === 1 && f1.destinatarios[0].nome === 'A', 'lote aprovado só com opt-in e sem PARAR');
