// GET /api/pncp?seg=vigilancia&uf=SP  (público, sem dado pessoal) – amostra de editais abertos no PNCP.
import { buscarPNCP } from '../_lib/pncp.js';
import { segPorId } from '../_lib/segmentos.js';
import { json } from '../_lib/resp.js';
export async function onRequestGet({ request }) {
  const u = new URL(request.url);
  const segs = (u.searchParams.get('seg') || '').split(',').map(segPorId).filter(Boolean).slice(0, 3);
  const uf = (u.searchParams.get('uf') || '').toUpperCase().replace(/[^A-Z]/g, '').slice(0, 2);
  if (!segs.length) return json({ erro: 'Informe o segmento' }, 400);
  const itens = await buscarPNCP({ termos: segs.flatMap(s => s.termos), ufs: uf ? [uf] : [], paginas: 3, limite: 8 });
  return json({ fonte: 'PNCP – API de consulta pública', itens });
}
