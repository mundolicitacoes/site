// POST /api/lead  { tipo: "kit"|"contato", nome, empresa, whats, seg, conselho, msg }
// Registra o lead dos formulários "kit de habilitação" e "contato" do site.
import { clean, saveLead } from '../_lib/leads.js';
const json = (o, st = 200) => new Response(JSON.stringify(o), { status: st, headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' } });

export async function onRequestPost({ request, env }) {
  let b = {};
  try { b = await request.json(); } catch (e) { try { b = JSON.parse(await request.text()); } catch (x) {} }
  const tipo = b.tipo === 'kit' ? 'kit' : 'contato';
  const empresa = clean(b.empresa);
  const cnpj = (empresa.match(/\d{2}\.?\d{3}\.?\d{3}\/?\d{4}-?\d{2}/) || [''])[0].replace(/\D/g, '');
  const lead = {
    tipo, origem: tipo === 'kit' ? 'Site – Kit de habilitação' : 'Site – Formulário de contato',
    nome: clean(b.nome), empresa, cnpj, whats: clean(b.whats, 20).replace(/[^\d+]/g, ''),
    seg: clean(b.seg), conselho: clean(b.conselho, 40), msg: clean(b.msg, 600)
  };
  if (!lead.nome && !lead.empresa) return json({ ok: false }, 400);
  return json({ ok: true, ...(await saveLead(env, lead)) });
}
