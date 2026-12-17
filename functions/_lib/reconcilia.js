// Reconciliação antes de importar dados para o app e para a área do cliente.
// Regras pedidas: sessão passada marcada apta, processo duplicado em duas etapas,
// CNPJ duplicado (mesmo CNPJ com nomes diferentes), empresa sem CNPJ e total de contratos divergente.
// O que tem pendência fica fora da área do cliente até alguém da equipe resolver na origem.
export const dig = s => String(s || '').replace(/\D/g, '');
export const cnpjValido = c => {
  c = dig(c);
  if (!/^\d{14}$/.test(c) || /^(\d)\1+$/.test(c)) return false;
  const calc = n => { let s = 0, p = n - 7; for (let i = 0; i < n; i++) { s += +c[i] * p--; if (p < 2) p = 9 } const r = s % 11; return r < 2 ? 0 : 11 - r };
  return calc(12) === +c[12] && calc(13) === +c[13];
};
const chave = s => String(s || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]/g, '');

export function reconcilia(snap, hoje = new Date()) {
  const pend = [];
  const bloqueados = new Set();
  const add = (tipo, detalhe, ref, cnpj) => { pend.push({ tipo, detalhe, ref }); if (cnpj) bloqueados.add(dig(cnpj)); };
  const empresas = [...(snap.empresas || []), ...(snap.processos || []).map(p => ({ cnpj: p.cnpj, nome: p.cliente })), ...(snap.contratos || []).map(c => ({ cnpj: c.cnpj, nome: c.cliente }))];

  // Empresas sem CNPJ / CNPJ inválido / mesmo CNPJ com nomes diferentes
  const porCnpj = new Map();
  const semCnpj = new Set();
  for (const e of empresas) {
    if (!e || !e.nome) continue;
    const c = dig(e.cnpj);
    if (!c) { semCnpj.add(e.nome); continue; }
    if (!cnpjValido(c)) { add('cnpj_invalido', `${e.nome}: CNPJ ${e.cnpj} não confere`, e.nome, c); continue; }
    if (!porCnpj.has(c)) porCnpj.set(c, new Set());
    porCnpj.get(c).add(e.nome);
  }
  for (const n of semCnpj) add('empresa_sem_cnpj', `${n}: sem CNPJ cadastrado`, n);
  for (const [c, nomes] of porCnpj) {
    const k = new Set([...nomes].map(chave));
    if (k.size > 1) add('cnpj_duplicado', `CNPJ ${c} aparece com nomes diferentes: ${[...nomes].join(' / ')}`, c, c);
  }

  // Processo duplicado (mesmo órgão + número) em mais de uma etapa
  const proc = new Map();
  for (const p of snap.processos || []) {
    const k = chave(p.orgao) + '|' + chave(p.numero) + '|' + dig(p.cnpj);
    if (!chave(p.numero)) continue;
    if (!proc.has(k)) proc.set(k, []);
    proc.get(k).push(p);
  }
  for (const [, l] of proc) if (l.length > 1 && new Set(l.map(p => p.etapa)).size > 1)
    add('processo_duplicado', `${l[0].orgao} ${l[0].numero}: está em ${l.map(p => p.etapa).join(' e ')}`, l.map(p => p.id).join(','), l[0].cnpj);

  // Sessão já passada e ainda marcada como apta
  for (const p of snap.processos || []) {
    const s = p.sessao ? new Date(p.sessao) : null;
    if (s && s < hoje && /apt/i.test(p.status || p.etapa || '')) add('sessao_passada_apta', `${p.orgao} ${p.numero}: sessão em ${s.toISOString().slice(0, 10)} ainda marcada apta`, p.id);
  }

  // Total de contratos divergente entre a soma das linhas e o total declarado na fonte
  const soma = (snap.contratos || []).reduce((a, c) => a + (+c.valor || 0), 0);
  const decl = snap.totais && +snap.totais.contratosValor;
  if (decl && Math.abs(decl - soma) > Math.max(1, decl * 0.005))
    add('total_contratos_divergente', `Soma das linhas R$ ${soma.toFixed(2)} x total declarado R$ ${decl.toFixed(2)}`, 'contratos');

  return { pendencias: pend, bloqueados: [...bloqueados], somaContratos: soma };
}

// Monta o pacote de cada cliente só com CNPJ válido e sem pendência.
export function pacotesCliente(snap, bloqueados) {
  const b = new Set(bloqueados);
  const out = {};
  const pega = c => { c = dig(c); if (!cnpjValido(c) || b.has(c)) return null; return out[c] = out[c] || { cnpj: c, empresa: '', processos: [], contratos: [], certidoes: [] }; };
  for (const p of snap.processos || []) { const o = pega(p.cnpj); if (o) { o.empresa = o.empresa || p.cliente; o.processos.push({ orgao: p.orgao, numero: p.numero, objeto: p.objeto, etapa: p.etapa, sessao: p.sessao, status: p.status }); } }
  for (const c of snap.contratos || []) { const o = pega(c.cnpj); if (o) { o.empresa = o.empresa || c.cliente; o.contratos.push({ orgao: c.orgao, objeto: c.objeto, valor: c.valor, inicio: c.inicio, fim: c.fim, comissaoPct: c.comissaoPct, recebido: c.recebido, aReceber: c.aReceber }); } }
  for (const c of snap.certidoes || []) { const o = pega(c.cnpj); if (o) o.certidoes.push({ nome: c.nome, vence: c.vence }); }
  return out;
}
