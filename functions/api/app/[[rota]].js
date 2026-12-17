// API da equipe (app.mundolicitacoes.com.br). O porteiro (_middleware.js) já exigiu login de equipe.
// Fonte única: o app NÃO cria processos nem contratos; lê o retrato importado das origens
// (ClickUp, planilhas Google, Bling) e guarda só o que é dele: tarefas manuais, perfis e fila do Radar e acessos de clientes.
// Um escritor por vez: o app não envia WhatsApp. Ele só marca lotes aprovados; o envio fica com a rotina única (Muse).
import { json, corpo, kvGet, kvPut } from '../../_lib/resp.js';
import { reconcilia, pacotesCliente, dig, cnpjValido } from '../../_lib/reconcilia.js';
import { buscarPNCP } from '../../_lib/pncp.js';

const id = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
const limpa = (s, n = 200) => String(s ?? '').replace(/[\u0000-\u001f<>]/g, ' ').trim().slice(0, n);
const arr = v => Array.isArray(v) ? v : [];

export async function onRequest({ request, env, params, data }) {
  const rota = arr(params.rota).join('/');
  const m = request.method;
  const u = data.usuario || {};
  try {
    if (rota === 'eu' && m === 'GET') return json({ email: u.email, papel: u.papel });

    // ---------- Retrato das origens ----------
    if (rota === 'dados' && m === 'GET') {
      const snap = await kvGet(env, 'snapshot:equipe', null);
      const [tarefas, perfis, fila] = await Promise.all([kvGet(env, 'tarefas:manuais', []), kvGet(env, 'radar:perfis', []), kvGet(env, 'radar:fila', [])]);
      return json({ snap, tarefas, radar: { perfis, fila } });
    }
    if (rota === 'importar' && m === 'POST') {
      const snap = await corpo(request);
      if (!snap || typeof snap !== 'object' || !snap.fontes) return json({ erro: 'Envie o retrato com "fontes" declaradas' }, 400);
      const rec = reconcilia(snap);
      snap.pendencias = rec.pendencias;
      snap.importadoEm = new Date().toISOString();
      snap.importadoPor = u.email || u.id;
      const simular = new URL(request.url).searchParams.get('simular') === '1';
      const pacotes = pacotesCliente(snap, rec.bloqueados);
      if (!simular) {
        await kvPut(env, 'snapshot:equipe', snap);
        const antes = await env.DADOS.list({ prefix: 'cliente:' });
        for (const k of antes.keys) if (!pacotes[k.name.slice(8)]) await env.DADOS.delete(k.name);
        for (const [c, p] of Object.entries(pacotes)) await kvPut(env, 'cliente:' + c, { ...p, atualizado: snap.importadoEm });
        if (snap.radar && arr(snap.radar.perfis).length && !(await kvGet(env, 'radar:perfis', [])).length) await kvPut(env, 'radar:perfis', snap.radar.perfis);
      }
      return json({ ok: true, simulado: simular, pendencias: rec.pendencias, clientesPublicados: Object.keys(pacotes).length, bloqueados: rec.bloqueados });
    }

    // ---------- Tarefas manuais ----------
    if (rota === 'tarefas') {
      let t = await kvGet(env, 'tarefas:manuais', []);
      if (m === 'GET') return json(t);
      const b = await corpo(request);
      if (m === 'POST') {
        const x = { id: b.id || id(), titulo: limpa(b.titulo, 160), cliente: limpa(b.cliente, 80), prazo: limpa(b.prazo, 10), prioridade: ['alta', 'media', 'baixa'].includes(b.prioridade) ? b.prioridade : 'media', coluna: ['fazer', 'fazendo', 'feito'].includes(b.coluna) ? b.coluna : 'fazer', dono: limpa(b.dono || u.email, 80), criada: b.criada || new Date().toISOString() };
        if (!x.titulo) return json({ erro: 'Título obrigatório' }, 400);
        t = t.filter(y => y.id !== x.id).concat(x);
      } else if (m === 'DELETE') t = t.filter(y => y.id !== b.id);
      await kvPut(env, 'tarefas:manuais', t);
      return json(t);
    }

    // ---------- Radar ----------
    if (rota === 'radar/perfis') {
      if (m === 'GET') return json(await kvGet(env, 'radar:perfis', []));
      if (m === 'PUT') {
        const b = await corpo(request);
        const p = arr(b).slice(0, 80).map(x => ({
          id: limpa(x.id || id(), 40), nome: limpa(x.nome, 80), origem: limpa(x.origem || 'manual', 40),
          termos: arr(x.termos).map(t => limpa(t, 60)).filter(Boolean).slice(0, 15), excluir: arr(x.excluir).map(t => limpa(t, 60)).filter(Boolean).slice(0, 15),
          ufs: arr(x.ufs).map(s => limpa(s, 2).toUpperCase()).filter(s => /^[A-Z]{2}$/.test(s)), modalidades: arr(x.modalidades).map(Number).filter(n => n > 0 && n < 20),
          portais: arr(x.portais).map(s => limpa(s, 40)).slice(0, 10), valorMin: +x.valorMin || 0, valorMax: +x.valorMax || 0, notaMin: Math.min(100, +x.notaMin || 0),
          clientes: arr(x.clientes).map(c => ({ nome: limpa(c.nome, 80), whats: dig(c.whats).slice(-11), optin: c.optin === true })).slice(0, 50), ativo: x.ativo !== false
        }));
        await kvPut(env, 'radar:perfis', p);
        return json(p);
      }
    }
    if (rota === 'radar/buscar' && m === 'POST') {
      const b = await corpo(request);
      const perfis = (await kvGet(env, 'radar:perfis', [])).filter(p => p.ativo && (!b.perfil || p.id === b.perfil)).slice(0, 3);
      let fila = await kvGet(env, 'radar:fila', []);
      const ja = new Set(fila.map(f => f.perfil + '|' + f.edital));
      let novos = 0;
      for (const p of perfis) {
        const itens = await buscarPNCP({ termos: p.termos, excluir: p.excluir, ufs: p.ufs, modalidades: p.modalidades, valorMin: p.valorMin, valorMax: p.valorMax, notaMin: p.notaMin, paginas: 3, limite: 15 });
        for (const it of itens) {
          if (ja.has(p.id + '|' + it.id)) continue;
          fila.push({ id: id(), perfil: p.id, perfilNome: p.nome, edital: it.id, ...it, status: 'pendente', criado: new Date().toISOString(),
            rascunho: `Olá! Oportunidade do Radar Mundo Licitações (${p.nome}):\n${it.orgao} – ${it.municipio}/${it.uf}\n${it.objeto.slice(0, 220)}\nEncerra: ${it.encerra ? it.encerra.slice(0, 16).replace('T', ' ') : 'ver edital'}\n${it.link}\n\nQuer participar? Responda SIM ou NÃO.\nPara não receber mais, responda PARAR.` });
          novos++;
        }
      }
      fila = fila.slice(-400);
      await kvPut(env, 'radar:fila', fila);
      return json({ novos, fila });
    }
    if (rota === 'radar/fila' && m === 'GET') return json(await kvGet(env, 'radar:fila', []));
    if (rota === 'radar/fila' && m === 'POST') {
      // { ids:[...], decisao:'aprovado'|'rejeitado'|'pendente', rascunho? }
      const b = await corpo(request);
      const ids = new Set(arr(b.ids));
      const dec = ['aprovado', 'rejeitado', 'pendente'].includes(b.decisao) ? b.decisao : null;
      let fila = await kvGet(env, 'radar:fila', []);
      const perfis = await kvGet(env, 'radar:perfis', []);
      const lote = dec === 'aprovado' ? 'lote-' + id() : null;
      for (const f of fila) if (ids.has(f.id)) {
        if (typeof b.rascunho === 'string' && ids.size === 1) f.rascunho = limpa(b.rascunho, 1200).replace(/ {2,}/g, ' ');
        if (dec) {
          f.status = dec; f.decididoPor = u.email; f.decididoEm = new Date().toISOString();
          if (lote) {
            // Destinatários: só clientes do perfil com opt-in e sem PARAR registrado.
            const p = perfis.find(x => x.id === f.perfil) || { clientes: [] };
            const dest = [];
            for (const c of p.clientes || []) if (c.optin && c.whats && !(env.DADOS && await env.DADOS.get('optout:' + c.whats))) dest.push(c);
            f.lote = lote; f.destinatarios = dest; f.envio = 'aguardando rotina única (não enviado pelo app)';
          }
        }
      }
      await kvPut(env, 'radar:fila', fila);
      return json({ ok: true, lote, fila });
    }

    // ---------- Acessos de clientes (e-mail -> CNPJs) ----------
    if (rota === 'acessos') {
      if (m === 'GET') {
        const l = env.DADOS ? await env.DADOS.list({ prefix: 'acesso:' }) : { keys: [] };
        const out = [];
        for (const k of l.keys) out.push({ email: k.name.slice(7), ...(await kvGet(env, k.name, {})) });
        return json(out);
      }
      const b = await corpo(request);
      const email = limpa(b.email, 120).toLowerCase();
      if (!/^[^@\s]+@[^@\s]+\.[a-z]{2,}$/.test(email)) return json({ erro: 'E-mail inválido' }, 400);
      if (m === 'DELETE') { await env.DADOS.delete('acesso:' + email); return json({ ok: true }); }
      const cnpjs = arr(b.cnpjs).map(dig).filter(cnpjValido);
      if (!cnpjs.length) return json({ erro: 'Informe ao menos um CNPJ válido' }, 400);
      await kvPut(env, 'acesso:' + email, { nome: limpa(b.nome, 80), cnpjs, por: u.email, em: new Date().toISOString() });
      return json({ ok: true, aviso: 'Inclua também este e-mail na política da aplicação Access "cliente".' });
    }
    return json({ erro: 'Rota não encontrada' }, 404);
  } catch (e) {
    return json({ erro: String(e.message || e) }, 500);
  }
}
