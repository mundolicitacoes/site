// Cloudflare Pages Function: GET /api/cnpj?c=00000000000000[&nome=..&whats=..&seg=..&ok=1]
// Consulta dados públicos do CNPJ (BrasilAPI, base aberta da Receita Federal)
// e, se o visitante concordou (ok=1), registra o lead no KV "LEADS" e no ClickUp (lista CRM – Leads).
import { clean, saveLead } from '../_lib/leads.js';
import { segmentosDoCNAE } from '../_lib/segmentos.js';
const okCNPJ = c => {
  if (!/^\d{14}$/.test(c) || /^(\d)\1+$/.test(c)) return false;
  const calc = n => { let s = 0, p = n - 7; for (let i = 0; i < n; i++) { s += +c[i] * p--; if (p < 2) p = 9 } const r = s % 11; return r < 2 ? 0 : 11 - r };
  return calc(12) === +c[12] && calc(13) === +c[13];
};
const json = (o, st = 200) => new Response(JSON.stringify(o), { status: st, headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' } });

export async function onRequestGet({ request, env }) {
  const u = new URL(request.url);
  const c = (u.searchParams.get('c') || '').replace(/\D/g, '');
  if (!okCNPJ(c)) return json({ erro: 'CNPJ inválido' }, 400);

  let d = null;
  try {
    const r = await fetch('https://brasilapi.com.br/api/cnpj/v1/' + c, { headers: { 'user-agent': 'mundolicitacoes.com.br' }, cf: { cacheTtl: 86400 } });
    if (r.ok) d = await r.json();
  } catch (e) {}

  const emp = d ? {
    cnpj: c, razao: d.razao_social, fantasia: d.nome_fantasia, situacao: d.descricao_situacao_cadastral,
    abertura: d.data_inicio_atividade, porte: d.porte, natureza: d.natureza_juridica,
    capital: d.capital_social, simples: d.opcao_pelo_simples, mei: d.opcao_pelo_mei,
    cnae: d.cnae_fiscal ? { cod: d.cnae_fiscal, desc: d.cnae_fiscal_descricao } : null,
    secundarios: (d.cnaes_secundarios || []).filter(x => x.codigo).slice(0, 20).map(x => ({ cod: x.codigo, desc: x.descricao })),
    municipio: d.municipio, uf: d.uf, matriz: d.identificador_matriz_filial === 1,
    socios: (d.qsa || []).slice(0, 15).map(s => ({ nome: s.nome_socio, qual: s.qualificacao_socio, desde: s.data_entrada_sociedade }))
  } : { cnpj: c };
  if (d) emp.segmentos = segmentosDoCNAE([emp.cnae && emp.cnae.cod, ...emp.secundarios.map(x => x.cod)]);

  if (u.searchParams.get('ok') === '1') {
    const brl = v => v != null ? Number(v).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' }) : '';
    await saveLead(env, {
      tipo: 'diagnostico', origem: 'Site – Certidões e Habilitação', cnpj: c,
      razao: emp.razao || '', situacao: emp.situacao || '', porte: [emp.porte, emp.simples ? 'Simples' : '', emp.mei ? 'MEI' : ''].filter(Boolean).join(' · '),
      municipio: emp.municipio || '', uf: emp.uf || '', cnae: emp.cnae ? emp.cnae.cod + ' – ' + emp.cnae.desc : '',
      capital: brl(emp.capital), socios: (emp.socios || []).map(s => s.nome).join('; ').slice(0, 300),
      nome: clean(u.searchParams.get('nome')), whats: clean(u.searchParams.get('whats'), 20).replace(/[^\d+]/g, ''),
      seg: clean(u.searchParams.get('seg'))
    });
  }
  return json({ ok: !!d, empresa: emp });
}
