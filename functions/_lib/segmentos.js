// Segmentos atendidos pela Mundo, com prefixos de CNAE (IBGE/CONCLA) e termos de busca no PNCP.
export const SEGMENTOS = [
  { id: 'vigilancia', nome: 'Vigilância e segurança', cnae: ['8011', '8012', '8020'], termos: ['vigilância', 'vigilancia', 'segurança patrimonial', 'portaria', 'controle de acesso', 'monitoramento eletrônico'] },
  { id: 'obras', nome: 'Obras e reforma predial', cnae: ['4120', '4292', '4299', '4321', '4322', '4329', '4330', '4391', '4399', '7112'], termos: ['reforma', 'obra', 'construção', 'ampliação', 'manutenção predial', 'engenharia'] },
  { id: 'saneamento', nome: 'Habitação e saneamento', cnae: ['4222', '3600', '3701', '3702', '4221'], termos: ['saneamento', 'drenagem', 'rede de esgoto', 'abastecimento de água', 'habitacional'] },
  { id: 'pavimentacao', nome: 'Pavimentação', cnae: ['4211', '4213', '2330'], termos: ['pavimentação', 'recapeamento', 'asfalto', 'tapa-buraco', 'calçada', 'guia e sarjeta'] },
  { id: 'limpeza', nome: 'Limpeza e facilities', cnae: ['8111', '8121', '8122', '8129', '8130', '3811', '3812', '8299'], termos: ['limpeza', 'conservação', 'higienização', 'coleta', 'jardinagem', 'copeiragem', 'apoio administrativo'] },
  { id: 'locacao', nome: 'Locação de máquinas e transporte', cnae: ['7732', '7719', '4930', '4929', '4921', '4924', '7711'], termos: ['locação de máquinas', 'locação de veículos', 'caminhão', 'retroescavadeira', 'transporte escolar', 'fretamento'] },
  { id: 'tecnologia', nome: 'Tecnologia e software', cnae: ['6201', '6202', '6203', '6204', '6209', '6311', '6319', '9511', '6190'], termos: ['software', 'sistema', 'licença', 'tecnologia da informação', 'suporte técnico', 'computadores'] },
  { id: 'materiais', nome: 'Materiais e fornecimento', cnae: ['46', '47'], termos: ['aquisição de material', 'material de escritório', 'material de limpeza', 'equipamentos', 'mobiliário', 'gêneros'] }
];

export function segmentosDoCNAE(cods) {
  const lista = cods.map(c => String(c || '').replace(/\D/g, '')).filter(Boolean);
  const achados = [];
  for (const s of SEGMENTOS) {
    const cnaes = lista.filter(c => s.cnae.some(p => c.startsWith(p)));
    if (cnaes.length) achados.push({ id: s.id, nome: s.nome, cnaes, principal: s.cnae.some(p => lista[0] && lista[0].startsWith(p)) });
  }
  return achados.sort((a, b) => (b.principal - a.principal) || (b.cnaes.length - a.cnaes.length));
}
export const segPorId = id => SEGMENTOS.find(s => s.id === id);
