// Cloudflare Pages Function: GET /api/cnpj?c=00000000000000[&nome=..&whats=..&seg=..&ok=1]
// Consulta dados públicos do CNPJ (BrasilAPI, base aberta da Receita Federal)
// e, se o visitante concordou (ok=1), registra o lead no KV "LEADS" e no ClickUp (lista CRM – Leads).
const okCNPJ = c => {
  if (!/^\d{14}$/.test(c) || /^(\d)\1+$/.test(c)) return false;
  const calc = n => { let s = 0, p = n - 7; for (let i = 0; i < n; i++) { s += +c[i] * p--; if (p < 2) p = 9 } const r = s % 11; return r < 2 ? 0 : 11 - r };
  return calc(12) === +c[12] && calc(13) === +c[13];
};
const json = (o, st = 200) => new Response(JSON.stringify(o), { status: st, headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' } });
const clean = (s, n = 120) => String(s || '').replace(/[\u0000-\u001f<>]/g, '').trim().slice(0, n);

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

  if (u.searchParams.get('ok') === '1') {
    const lead = { cnpj: c, razao: emp.razao || '', uf: emp.uf || '', cnae: emp.cnae ? emp.cnae.desc : '',
      nome: clean(u.searchParams.get('nome')), whats: clean(u.searchParams.get('whats'), 20).replace(/[^\d+]/g, ''),
      seg: clean(u.searchParams.get('seg')), quando: new Date().toISOString() };
    try { if (env.LEADS) await env.LEADS.put('cnpj:' + c + ':' + Date.now(), JSON.stringify(lead)); } catch (e) {}
    try {
      if (env.CLICKUP_TOKEN) await fetch('https://api.clickup.com/api/v2/list/' + (env.CLICKUP_LIST || '1000280000027917') + '/task', {
        method: 'POST', headers: { Authorization: env.CLICKUP_TOKEN, 'content-type': 'application/json' },
        body: JSON.stringify({ name: (lead.razao || 'CNPJ ' + c) + ' – diagnóstico de certidões (site)',
          description: `Lead Source: Site – Certidões e Habilitação\nCNPJ: ${c}\nRazão social: ${lead.razao}\nUF: ${lead.uf}\nCNAE: ${lead.cnae}\nContato: ${lead.nome}\nPhone: ${lead.whats}\nSegmento: ${lead.seg}\nLast interaction: ${lead.quando.slice(0, 10)}\nConsentimento LGPD: sim` }) });
    } catch (e) {}
  }
  return json({ ok: !!d, empresa: emp });
}
