// GET /api/cliente/dados[?cnpj=] – só os CNPJs vinculados ao e-mail logado. Equipe pode consultar qualquer um.
import { json, kvGet } from '../../_lib/resp.js';
export async function onRequestGet({ request, env, data }) {
  const u = data.usuario;
  const pedido = (new URL(request.url).searchParams.get('cnpj') || '').replace(/\D/g, '');
  const meus = u.papel === 'equipe' ? (pedido ? [pedido] : []) : u.cnpjs;
  const c = pedido && meus.includes(pedido) ? pedido : meus[0];
  if (!c) return json({ papel: u.papel, empresas: [], dados: null });
  const dados = await kvGet(env, 'cliente:' + c, null);
  const empresas = [];
  for (const x of meus) { const d = x === c ? dados : await kvGet(env, 'cliente:' + x, null); empresas.push({ cnpj: x, nome: (d && d.empresa) || '' }); }
  return json({ papel: u.papel, email: u.email, empresas, dados });
}
