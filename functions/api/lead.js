// POST /api/lead  { tipo: "kit"|"contato"|"radar"|"completo", nome, empresa, whats, seg, ufs, conselho, msg, optin }
// Registra o lead dos formulários do site. O Radar só registra com opt-in expresso (optin === true).
import { clean, saveLead } from '../_lib/leads.js';
const json = (o, st = 200) => new Response(JSON.stringify(o), { status: st, headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' } });

export async function onRequestPost({ request, env }) {
  let b = {};
  try { b = await request.json(); } catch (e) { try { b = JSON.parse(await request.text()); } catch (x) {} }
  const tipo = ['kit', 'radar', 'completo'].includes(b.tipo) ? b.tipo : 'contato';
  if (tipo === 'radar' && b.optin !== true) return json({ ok: false, erro: 'Sem autorização para envio pelo WhatsApp' }, 400);
  const empresa = clean(b.empresa);
  const cnpj = (empresa.match(/\d{2}\.?\d{3}\.?\d{3}\/?\d{4}-?\d{2}/) || [''])[0].replace(/\D/g, '');
  const lead = {
    tipo, origem: { kit: 'Site – Kit de habilitação', radar: 'Site – Radar de Oportunidades (opt-in WhatsApp)', completo: 'Site – Diagnóstico completo' }[tipo] || 'Site – Formulário de contato',
    nome: clean(b.nome), empresa, cnpj, whats: clean(b.whats, 20).replace(/[^\d+]/g, ''),
    seg: clean(b.seg), conselho: clean(b.conselho, 40), msg: clean([b.ufs ? 'UFs: ' + clean(b.ufs, 60) : '', tipo === 'radar' ? 'Opt-in WhatsApp: sim (responder PARAR cancela)' : '', b.msg].filter(Boolean).join(' · '), 700)
  };
  if (!lead.nome && !lead.empresa) return json({ ok: false }, 400);
  return json({ ok: true, ...(await saveLead(env, lead)) });
}
