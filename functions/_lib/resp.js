export const json = (o, st = 200) => new Response(JSON.stringify(o), { status: st, headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store', 'x-robots-tag': 'noindex' } });
export const corpo = async request => { try { return await request.json(); } catch (e) { return {}; } };
export const kvGet = async (env, k, def) => { try { const v = env.DADOS ? await env.DADOS.get(k, 'json') : null; return v ?? def; } catch (e) { return def; } };
export const kvPut = async (env, k, v) => { if (!env.DADOS) throw new Error('KV DADOS não vinculado'); await env.DADOS.put(k, JSON.stringify(v)); };
