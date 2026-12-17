// Busca de editais abertos no PNCP (API oficial de consulta) com nota de aderência e motivo.
// A API não tem busca por palavra: lê páginas por UF e modalidade e filtra pelo objeto.
const API = 'https://pncp.gov.br/api/consulta/v1/contratacoes/proposta';
const norm = s => String(s || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
const ymd = d => d.toISOString().slice(0, 10).replace(/-/g, '');
export const MODALIDADES = { 4: 'Concorrência eletrônica', 6: 'Pregão eletrônico', 8: 'Dispensa', 9: 'Inexigibilidade', 5: 'Concorrência presencial', 7: 'Pregão presencial' };

export async function buscarPNCP(o) {
  const termos = [...new Set((o.termos || []).map(norm).filter(t => t.length > 2))].slice(0, 15);
  const excluir = (o.excluir || []).map(norm).filter(Boolean);
  const ufs = (o.ufs && o.ufs.length ? o.ufs : ['']).slice(0, 4);
  const mods = (o.modalidades && o.modalidades.length ? o.modalidades : [6, 4]).map(Number).slice(0, 3);
  const paginas = Math.min(o.paginas || 4, 8);
  const fim = new Date(Date.now() + 120 * 864e5);
  const vistos = new Map();
  const reqs = [];
  for (const uf of ufs) for (const m of mods) for (let pg = 1; pg <= paginas; pg++) {
    const q = new URLSearchParams({ dataFinal: ymd(fim), codigoModalidadeContratacao: m, pagina: pg, tamanhoPagina: 50 });
    if (uf) q.set('uf', uf);
    reqs.push(fetch(API + '?' + q, { headers: { accept: 'application/json' }, cf: { cacheTtl: 3600, cacheEverything: true } }).then(r => r.ok ? r.json() : null).catch(() => null));
  }
  const res = await Promise.all(reqs);
  const hoje = Date.now();
  for (const r of res) for (const x of (r && r.data) || []) {
    if (vistos.has(x.numeroControlePNCP)) continue;
    const obj = norm(x.objetoCompra + ' ' + (x.informacaoComplementar || ''));
    if (excluir.some(t => obj.includes(t))) continue;
    const hits = termos.filter(t => obj.includes(t));
    if (termos.length && !hits.length) continue;
    const valor = x.valorTotalEstimado || 0;
    if (o.valorMin && valor && valor < o.valorMin) continue;
    if (o.valorMax && valor > o.valorMax) continue;
    const enc = x.dataEncerramentoProposta ? new Date(x.dataEncerramentoProposta + '-03:00') : null;
    const dias = enc ? Math.floor((enc - hoje) / 864e5) : null;
    if (dias !== null && dias < 0) continue;
    // Nota: termos (até 60) + prazo (até 20) + valor informado (10) + modalidade eletrônica (10).
    let nota = Math.min(60, hits.length * 30 + (hits.some(t => obj.startsWith(t) || obj.slice(0, 120).includes(t)) ? 10 : 0));
    nota += dias === null ? 5 : dias >= 8 ? 20 : dias >= 3 ? 12 : 4;
    nota += valor ? 10 : 0;
    nota += [4, 6].includes(x.modalidadeId) ? 10 : 0;
    if (!termos.length) nota = Math.min(nota, 50);
    if (o.notaMin && nota < o.notaMin) continue;
    const motivo = [hits.length ? 'termos: ' + hits.join(', ') : 'sem termo definido', x.unidadeOrgao ? x.unidadeOrgao.municipioNome + '/' + x.unidadeOrgao.ufSigla : '', dias !== null ? `encerra em ${dias} dia(s)` : 'sem data de encerramento', valor ? 'valor estimado informado' : 'sem valor estimado'].filter(Boolean).join(' · ');
    vistos.set(x.numeroControlePNCP, {
      id: x.numeroControlePNCP, orgao: x.orgaoEntidade && x.orgaoEntidade.razaoSocial, municipio: x.unidadeOrgao && x.unidadeOrgao.municipioNome, uf: x.unidadeOrgao && x.unidadeOrgao.ufSigla,
      objeto: String(x.objetoCompra || '').slice(0, 400), modalidade: x.modalidadeNome, srp: !!x.srp, valor, encerra: x.dataEncerramentoProposta, dias, nota, motivo,
      link: `https://pncp.gov.br/app/editais/${x.orgaoEntidade && x.orgaoEntidade.cnpj}/${x.anoCompra}/${x.sequencialCompra}`
    });
  }
  return [...vistos.values()].sort((a, b) => b.nota - a.nota || (a.dias ?? 999) - (b.dias ?? 999)).slice(0, o.limite || 30);
}
