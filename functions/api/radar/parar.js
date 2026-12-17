// POST /api/radar/parar { whats } – descadastro imediato do Radar (equivale a responder PARAR no WhatsApp).
// Grava no KV "DADOS" (optout:<numero>); a fila de envio do app ignora esses números.
import { json, corpo } from '../../_lib/resp.js';
export async function onRequestPost({ request, env }) {
  const b = await corpo(request);
  const n = String(b.whats || '').replace(/\D/g, '').replace(/^55(?=\d{10,11}$)/, '');
  if (n.length < 10 || n.length > 11) return json({ ok: false, erro: 'Número inválido' }, 400);
  if (!env.DADOS) return json({ ok: false, erro: 'Descadastro indisponível agora. Responda PARAR no WhatsApp.' }, 503);
  await env.DADOS.put('optout:' + n, JSON.stringify({ quando: new Date().toISOString(), origem: 'site' }));
  return json({ ok: true });
}
