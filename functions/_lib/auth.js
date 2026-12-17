// Login real das áreas restritas: Cloudflare Access (Zero Trust) na frente de
// app.mundolicitacoes.com.br (equipe) e cliente.mundolicitacoes.com.br (clientes).
// Toda rota restrita confere aqui o token assinado pelo Access (RS256). Sem
// configuração, a resposta é negar: nada restrito abre "por engano".
//
// Variáveis do projeto Cloudflare Pages:
//   ACCESS_TEAM     ex.: mundolicitacoes.cloudflareaccess.com
//   ACCESS_AUD      tags AUD das aplicações Access (app e cliente), separadas por vírgula
//   EQUIPE_EMAILS   e-mails da equipe, separados por vírgula (papel "equipe")
//   SERVICO_IDS     Client IDs de service tokens do Access autorizados a importar (papel "servico")
// KV "DADOS": acesso:<email> -> {"cnpjs":["00000000000000"],"nome":"..."} (papel "cliente")

const b64u = s => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/') + '==='.slice((s.length + 3) % 4)), c => c.charCodeAt(0));
const txt = b => new TextDecoder().decode(b);
let certs = { at: 0, keys: [] };

async function chaves(team) {
  if (Date.now() - certs.at < 3600e3 && certs.keys.length) return certs.keys;
  const r = await fetch(`https://${team}/cdn-cgi/access/certs`);
  if (!r.ok) throw new Error('certs');
  certs = { at: Date.now(), keys: (await r.json()).keys || [] };
  return certs.keys;
}

export async function verificaJWT(token, env) {
  const team = (env.ACCESS_TEAM || '').trim();
  const auds = (env.ACCESS_AUD || '').split(',').map(s => s.trim()).filter(Boolean);
  if (!team || !auds.length || !token) return null;
  const [h, p, s] = token.split('.');
  if (!h || !p || !s) return null;
  let head, pay;
  try { head = JSON.parse(txt(b64u(h))); pay = JSON.parse(txt(b64u(p))); } catch (e) { return null; }
  if (head.alg !== 'RS256') return null;
  const jwk = (await chaves(team)).find(k => k.kid === head.kid);
  if (!jwk) return null;
  const key = await crypto.subtle.importKey('jwk', jwk, { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' }, false, ['verify']);
  const ok = await crypto.subtle.verify('RSASSA-PKCS1-v1_5', key, b64u(s), new TextEncoder().encode(h + '.' + p));
  if (!ok) return null;
  const agora = Math.floor(Date.now() / 1000);
  if (!pay.exp || pay.exp < agora || (pay.nbf && pay.nbf > agora + 60)) return null;
  if (pay.iss && pay.iss !== `https://${team}`) return null;
  const aud = [].concat(pay.aud || []);
  if (!aud.some(a => auds.includes(a))) return null;
  return pay;
}

const lista = v => (v || '').split(',').map(s => s.trim().toLowerCase()).filter(Boolean);

// Devolve {papel:'equipe'|'cliente'|'servico', email, cnpjs} ou null.
export async function quemE(request, env) {
  const cookie = (request.headers.get('cookie') || '').match(/CF_Authorization=([^;]+)/);
  const token = request.headers.get('cf-access-jwt-assertion') || (cookie && cookie[1]);
  let pay = null;
  try { pay = await verificaJWT(token, env); } catch (e) { pay = null; }
  if (!pay) return null;
  if (pay.common_name && !pay.email) {
    return lista(env.SERVICO_IDS).includes(String(pay.common_name).toLowerCase()) ? { papel: 'servico', email: '', id: pay.common_name, cnpjs: [] } : null;
  }
  const email = String(pay.email || '').toLowerCase();
  if (!email) return null;
  if (lista(env.EQUIPE_EMAILS).includes(email)) return { papel: 'equipe', email, cnpjs: [] };
  let ac = null;
  try { ac = env.DADOS ? await env.DADOS.get('acesso:' + email, 'json') : null; } catch (e) {}
  if (ac && Array.isArray(ac.cnpjs) && ac.cnpjs.length) return { papel: 'cliente', email, nome: ac.nome || '', cnpjs: ac.cnpjs.map(c => String(c).replace(/\D/g, '')) };
  return null;
}

export const configurado = env => !!(env.ACCESS_TEAM && env.ACCESS_AUD);
