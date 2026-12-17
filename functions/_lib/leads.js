// Registro de leads do site: KV "LEADS" + lista "CRM – Leads" do ClickUp.
// Precisa, no projeto do Cloudflare Pages: vinculação KV "LEADS" e segredo "CLICKUP_TOKEN".
export const clean = (s, n = 120) => String(s || '').replace(/[\u0000-\u001f<>]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, n);
export const mask = c => /^\d{14}$/.test(c) ? c.replace(/^(\d{2})(\d{3})(\d{3})(\d{4})(\d{2})$/, '$1.$2.$3/$4-$5') : c;

export async function saveLead(env, lead) {
  lead.quando = new Date().toISOString();
  const key = 'lead:' + (lead.cnpj || 'sem-cnpj') + ':' + Date.now();
  try { if (env.LEADS) await env.LEADS.put(key, JSON.stringify(lead)); } catch (e) {}
  if (!env.CLICKUP_TOKEN) return { kv: !!env.LEADS, clickup: false };
  const linhas = [
    ['Origem', lead.origem], ['CNPJ', lead.cnpj ? mask(lead.cnpj) : ''], ['Razão social', lead.razao],
    ['Situação', lead.situacao], ['Porte', lead.porte], ['Município/UF', [lead.municipio, lead.uf].filter(Boolean).join('/')],
    ['CNAE', lead.cnae], ['Capital social', lead.capital], ['Sócios', lead.socios],
    ['Contato', lead.nome], ['Phone', lead.whats], ['Segmento', lead.seg], ['Conselho', lead.conselho],
    ['Mensagem', lead.msg], ['Last interaction', lead.quando.slice(0, 10)], ['Consentimento LGPD', 'sim']
  ].filter(x => x[1]).map(x => x[0] + ': ' + x[1]).join('\n');
  const quem = lead.razao || lead.empresa || lead.nome || (lead.cnpj ? 'CNPJ ' + mask(lead.cnpj) : 'Visitante');
  const tipo = { diagnostico: 'diagnóstico de certidões', kit: 'kit de habilitação', contato: 'contato', radar: 'Radar de Oportunidades', completo: 'diagnóstico completo' }[lead.tipo] || lead.tipo;
  let ok = false;
  try {
    const r = await fetch('https://api.clickup.com/api/v2/list/' + (env.CLICKUP_LIST || '1000280000027917') + '/task', {
      method: 'POST', headers: { Authorization: env.CLICKUP_TOKEN, 'content-type': 'application/json' },
      body: JSON.stringify({ name: quem + (lead.cnpj && !quem.includes(mask(lead.cnpj)) ? ' – CNPJ ' + mask(lead.cnpj) : '') + ' – ' + tipo + ' (site)', description: linhas, tags: ['site', 'site-' + lead.tipo] })
    });
    ok = r.ok;
  } catch (e) {}
  return { kv: !!env.LEADS, clickup: ok };
}
