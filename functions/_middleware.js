// Porteiro do site. Rotas públicas passam direto; rotas restritas só com login real (Cloudflare Access).
//   app.mundolicitacoes.com.br      -> /app/      (equipe)
//   cliente.mundolicitacoes.com.br  -> /cliente/  (cliente vê só os próprios CNPJs; equipe também entra)
// Fora desses subdomínios (inclusive *.pages.dev), as mesmas rotas exigem o mesmo login.
import { quemE, configurado } from './_lib/auth.js';

const EQUIPE = [/^\/app(\/|$)/, /^\/api\/app\//];
const CLIENTE = [/^\/cliente(\/|$)/, /^\/restrito(\/|$)/, /^\/api\/cliente\//];
const casa = (l, p) => l.some(r => r.test(p));

const negar = (api, st, msg) => api
  ? new Response(JSON.stringify({ erro: msg }), { status: st, headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' } })
  : new Response(`<!doctype html><meta charset="utf-8"><meta name="robots" content="noindex"><title>Acesso restrito</title><body style="font:18px/1.5 system-ui;max-width:560px;margin:12vh auto;padding:0 20px"><h1>Acesso restrito</h1><p>${msg}</p><p><a href="https://mundolicitacoes.com.br/">Voltar ao site</a> · <a href="https://wa.me/5511994611040?text=Quero%20meu%20acesso">Pedir acesso</a></p></body>`, { status: st, headers: { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store', 'x-robots-tag': 'noindex' } });

export async function onRequest(ctx) {
  const { request, env, next, data } = ctx;
  const url = new URL(request.url);
  const host = url.hostname;
  let p = url.pathname;

  // Raiz de cada subdomínio abre o sistema certo.
  if (p === '/' && host.startsWith('app.')) return Response.redirect(url.origin + '/app/', 302);
  if (p === '/' && host.startsWith('cliente.')) return Response.redirect(url.origin + '/cliente/', 302);

  const eq = casa(EQUIPE, p), cl = casa(CLIENTE, p);
  if (!eq && !cl) return next();

  const api = p.startsWith('/api/');
  if (!configurado(env)) return negar(api, 503, 'O login desta área ainda não foi ativado. Nenhum dado é exibido até lá.');
  const u = await quemE(request, env);
  if (!u) return negar(api, 401, 'Entre com o seu e-mail cadastrado para continuar.');
  if (eq && !(u.papel === 'equipe' || (u.papel === 'servico' && p.startsWith('/api/app/importar')))) return negar(api, 403, 'Esta área é só da equipe da Mundo Licitações.');
  if (cl && !(u.papel === 'cliente' || u.papel === 'equipe')) return negar(api, 403, 'Seu e-mail ainda não está vinculado a uma empresa cliente.');
  data.usuario = u;
  const r = await next();
  const out = new Response(r.body, r);
  out.headers.set('cache-control', 'no-store');
  out.headers.set('x-robots-tag', 'noindex');
  return out;
}
