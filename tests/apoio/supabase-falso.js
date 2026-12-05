// ============================================================
// tests/apoio/supabase-falso.js — Supabase SIMULADO para os testes
// ------------------------------------------------------------
// Roda dentro do navegador do teste (addInitScript), ANTES dos scripts
// da página, e define window.supabase. Nada sai do computador: o banco
// real nunca é tocado.
//
// • Estado guardado no localStorage (chave __falso_db), então continua
//   valendo ao trocar de página (login → início → agendar…). Cada teste
//   roda num navegador limpo, então começa sempre do cenário inicial.
// • Imita as políticas (RLS) da produção:
//     agendamentos: cliente lê/altera só os seus; Ju lê/altera tudo;
//                   inserir só com o próprio cliente_id; apagar só a Ju
//     clientes:     cliente lê/altera só o seu perfil; Ju lê todos
//     horarios_bloqueados: todos leem; só a Ju grava
//   e o índice único (data, horario) onde status <> 'cancelado' (23505).
// • rpc('horarios_ocupados') devolve só horário e serviço do dia.
//
// Personalizar num teste (antes do page.goto):
//   window.__FALSO_SESSAO = 'maria'        → já entra logada (maria|ana|ju)
//   window.__FALSO_EXTRA  = { usuarios: [{id,email,senha}], clientes: [...], agendamentos: [...] }
//   (window.__FALSO_SESSAO também aceita o id de um usuário extra)
//   window.__FALSO_ERRO   = 'agendamentos' ou 'agendamentos:update'
//   window.__FALSO_LENTO  = 800            → atraso das respostas (ms)
// Ler o estado no teste:  JSON.parse(localStorage.__falso_db)
// Consultas feitas nesta página: window.__falso.log  (ex.: 'agendamentos:select')
// ============================================================
(function () {
  'use strict';
  const ADMIN = 'jrrenzetti@gmail.com';

  // Datas relativas a "hoje" no fuso de São Paulo
  const fmt = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Sao_Paulo', year: 'numeric', month: '2-digit', day: '2-digit' });
  const hojeISO = fmt.format(new Date());
  const d = n => { const x = new Date(hojeISO + 'T12:00:00Z'); x.setUTCDate(x.getUTCDate() + n); return x.toISOString().slice(0, 10); };
  // n-ésimo dia de funcionamento (terça a sábado) a partir de amanhã
  const util = n => { let i = 0, c = 0; while (true) { i++; const w = new Date(d(i) + 'T12:00:00Z').getUTCDay(); if (w >= 2 && w <= 6 && ++c === n) return d(i); } };

  // ─── Cenário inicial ──────────────────────────────────────────
  function cenario() {
    const U = {
      maria: { id: 'u-maria', email: 'maria@teste.com', senha: 'senha123', nome: 'Maria Silva',   whatsapp: '(19) 99999-8888' },
      ana:   { id: 'u-ana',   email: 'ana@teste.com',   senha: 'senha123', nome: 'Ana Ribeiro',   whatsapp: '(19) 98888-7777' },
      celia: { id: 'u-celia', email: 'celia@teste.com', senha: 'senha123', nome: 'Célia Andrade', whatsapp: '(19) 97777-6666' },
      ju:    { id: 'u-ju',    email: ADMIN,             senha: 'senha-ju', nome: null },
    };
    const ag = (id, u, serv, data, hora, status = 'confirmado', extra = {}) => ({
      id, cliente_id: u.id, nome_cliente: u.nome, whatsapp: u.whatsapp, servico_nome: serv, data, horario: hora + ':00',
      status, observacoes: null, created_at: d(-1) + 'T10:00:00Z', data_original: null, horario_original: null, ...extra,
    });
    const db = {
      usuarios: Object.values(U).map(u => ({ id: u.id, email: u.email, senha: u.senha })),
      clientes: [
        { id: U.maria.id, nome: U.maria.nome, whatsapp: U.maria.whatsapp, created_at: d(-200) + 'T10:00:00Z' },
        { id: U.ana.id,   nome: U.ana.nome,   whatsapp: U.ana.whatsapp,   created_at: d(-90) + 'T10:00:00Z' },
        { id: U.celia.id, nome: U.celia.nome, whatsapp: U.celia.whatsapp, created_at: d(-40) + 'T10:00:00Z' },
        // perfil antigo da conta da Ju (existe na produção): o painel não deve listá-lo
        { id: U.ju.id, nome: ADMIN, whatsapp: '', created_at: d(-180) + 'T10:00:00Z' },
      ],
      agendamentos: [
        ag('a-hoje-1', U.maria, 'Coloração', d(0), '09:00'),
        ag('a-hoje-2', U.ana, 'Corte + Hidratação', d(0), '13:00'),
        ag('a-hoje-3', U.celia, 'Escova Temporária', d(0), '16:30', 'confirmado', { observacoes: 'Chegar 10 min antes.' }),
        ag('a-hoje-canc', U.ana, 'Corte', d(0), '11:30', 'cancelado'),
        ag('a-maria-1', U.maria, 'Corte', util(2), '10:00'),
        ag('a-ana-1', U.ana, 'Corte', util(3), '09:00'),
        ag('a-celia-1', U.celia, 'Hidratação', util(4), '14:00'),
        ag('a-maria-passado', U.maria, 'Hidratação', d(-20), '14:00'),
        ag('a-ana-passado', U.ana, 'Coloração', d(-12), '10:00', 'cancelado'),
      ],
      horarios_bloqueados: [
        { id: 'b-hoje', data: d(0), horario: '15:00:00', dia_inteiro: false, motivo: 'Médico', created_at: d(-1) },
        { id: 'b-dia', data: util(5), horario: null, dia_inteiro: true, motivo: 'Feriado', created_at: d(-1) },
      ],
    };
    const x = window.__FALSO_EXTRA || {};
    ['usuarios', 'clientes', 'agendamentos', 'horarios_bloqueados'].forEach(t => { if (x[t]) db[t].push(...x[t]); });
    return db;
  }

  // ─── Persistência ─────────────────────────────────────────────
  const CHAVE = '__falso_db', CHAVE_SESSAO = '__falso_sessao';
  function carregar() {
    const s = localStorage.getItem(CHAVE);
    if (s) return JSON.parse(s);
    const db = cenario();
    localStorage.setItem(CHAVE, JSON.stringify(db));
    if (window.__FALSO_SESSAO && !localStorage.getItem(CHAVE_SESSAO)) {
      const apelidos = { maria: 'u-maria', ana: 'u-ana', celia: 'u-celia', ju: 'u-ju' };
      localStorage.setItem(CHAVE_SESSAO, apelidos[window.__FALSO_SESSAO] || window.__FALSO_SESSAO);
    }
    return db;
  }
  const salvar = db => localStorage.setItem(CHAVE, JSON.stringify(db));
  function usuarioAtual(db) {
    const id = localStorage.getItem(CHAVE_SESSAO);
    const u = id && db.usuarios.find(x => x.id === id);
    return u ? { id: u.id, email: u.email } : null;
  }
  // Exposto para os testes inspecionarem
  window.__falso = { hoje: hojeISO, d, util, db: () => carregar(), log: [] };

  let seq = 1000;
  const novoId = () => 'n-' + (seq++) + '-' + Math.random().toString(36).slice(2, 6);

  // ─── RLS ──────────────────────────────────────────────────────
  function podeVer(tabela, linha, u) {
    if (tabela === 'horarios_bloqueados') return true;
    if (!u) return false;
    if (u.email === ADMIN) return true;
    if (tabela === 'agendamentos') return linha.cliente_id === u.id;
    if (tabela === 'clientes') return linha.id === u.id;
    return false;
  }
  function podeGravar(tabela, op, linha, u) {
    if (!u) return false;
    const admin = u.email === ADMIN;
    if (tabela === 'horarios_bloqueados') return admin;
    if (tabela === 'agendamentos') {
      if (op === 'insert') return linha.cliente_id === u.id;
      if (op === 'delete') return admin;
      return admin || linha.cliente_id === u.id;
    }
    if (tabela === 'clientes') return linha.id === u.id;
    return false;
  }
  const conflito = (T, linha, ignorar) => T.some(r => r !== ignorar && r.status !== 'cancelado' && linha.status !== 'cancelado' && r.data === linha.data && r.horario === linha.horario);

  // ─── Filtros (subconjunto do PostgREST) ───────────────────────
  const val = (r, k) => (r[k] === null || r[k] === undefined ? null : String(r[k]));
  function cond(r, k, op, v) {
    const x = val(r, k);
    switch (op) {
      case 'eq': return x === String(v);
      case 'neq': return x !== String(v);
      case 'gte': return x !== null && x >= String(v);
      case 'lte': return x !== null && x <= String(v);
      case 'gt': return x !== null && x > String(v);
      case 'lt': return x !== null && x < String(v);
      case 'in': return v.map(String).includes(x);
      case 'is': return v === null ? x === null : x === String(v);
      default: throw new Error('filtro não suportado no simulado: ' + op);
    }
  }
  function partes(s) { const out = []; let n = 0, cur = ''; for (const ch of s) { if (ch === '(') n++; if (ch === ')') n--; if (ch === ',' && !n) { out.push(cur); cur = ''; } else cur += ch; } if (cur) out.push(cur); return out; }
  function expr(s) {
    if (s.startsWith('and(')) { const ps = partes(s.slice(4, -1)).map(expr); return r => ps.every(f => f(r)); }
    if (s.startsWith('or(')) { const ps = partes(s.slice(3, -1)).map(expr); return r => ps.some(f => f(r)); }
    const [k, op, ...rest] = s.split('.'); const v = rest.join('.');
    return r => cond(r, k, op, v === 'null' ? null : v);
  }
  const atraso = () => new Promise(r => setTimeout(r, window.__FALSO_LENTO || 0));
  const erroForcado = (tabela, op) => window.__FALSO_ERRO && (window.__FALSO_ERRO === tabela || window.__FALSO_ERRO === tabela + ':' + op);

  // ─── Construtor de consultas ──────────────────────────────────
  function consulta(tabela) {
    const st = { op: 'select', f: [], ord: [], lim: null, cols: '*', ret: false, v: null, single: false, maybe: false };
    const q = {
      then(ok, falha) {
        window.__falso.log.push(tabela + ':' + st.op);
        return atraso().then(() => {
          if (erroForcado(tabela, st.op)) return { data: null, error: { message: 'rede indisponível' } };
          const db = carregar();
          const T = db[tabela];
          if (!T) return { data: null, error: { message: 'tabela inexistente: ' + tabela } };
          const u = usuarioAtual(db);
          const passa = r => st.f.every(f => f(r));
          if (st.op === 'insert') {
            const linhas = (Array.isArray(st.v) ? st.v : [st.v]).map(x => ({ id: novoId(), created_at: new Date().toISOString(), ...x }));
            if (tabela === 'agendamentos') linhas.forEach(l => { l.status = l.status || 'confirmado'; l.data_original ??= null; l.horario_original ??= null; l.observacoes ??= null; });
            for (const l of linhas) {
              if (!podeGravar(tabela, 'insert', l, u)) return { data: null, error: { code: '42501', message: 'new row violates row-level security policy' } };
              if (tabela === 'agendamentos' && conflito(T, l)) return { data: null, error: { code: '23505', message: 'duplicate key value violates unique constraint' } };
              if (tabela === 'clientes' && T.some(r => r.id === l.id)) return { data: null, error: { code: '23505', message: 'duplicate key' } };
            }
            T.push(...linhas); salvar(db);
            return { data: st.ret ? linhas.map(l => ({ ...l })) : null, error: null };
          }
          const alvo = T.filter(r => passa(r) && podeVer(tabela, r, u));
          if (st.op === 'update') {
            const ok = alvo.filter(r => podeGravar(tabela, 'update', r, u));
            for (const r of ok) {
              const novo = { ...r, ...st.v };
              if (tabela === 'agendamentos' && conflito(T, novo, r)) return { data: null, error: { code: '23505', message: 'duplicate key value violates unique constraint' } };
            }
            ok.forEach(r => Object.assign(r, st.v)); salvar(db);
            return { data: st.ret ? ok.map(r => ({ ...r })) : null, error: null };
          }
          if (st.op === 'delete') {
            const sai = new Set(alvo.filter(r => podeGravar(tabela, 'delete', r, u)));
            db[tabela] = T.filter(r => !sai.has(r)); salvar(db);
            return { data: st.ret ? [...sai].map(r => ({ ...r })) : null, error: null };
          }
          let linhas = alvo.map(r => ({ ...r }));
          if (st.ord.length) linhas.sort((a, b) => { for (const [k, asc] of st.ord) { const x = val(a, k) ?? '', y = val(b, k) ?? ''; if (x !== y) return (x < y ? -1 : 1) * (asc ? 1 : -1); } return 0; });
          if (st.lim != null) linhas = linhas.slice(0, st.lim);
          if (st.cols.replace(/\s/g, '') !== '*') { const ks = st.cols.split(',').map(s => s.trim()); linhas = linhas.map(r => Object.fromEntries(ks.map(k => [k, r[k]]))); }
          if (st.single) {
            if (!linhas.length) return st.maybe ? { data: null, error: null } : { data: null, error: { code: 'PGRST116', message: 'no rows' } };
            return { data: linhas[0], error: null };
          }
          return { data: linhas, error: null, count: linhas.length };
        }).then(ok, falha);
      },
    };
    ['eq', 'neq', 'gte', 'lte', 'gt', 'lt', 'in', 'is'].forEach(op => q[op] = (k, v) => { st.f.push(r => cond(r, k, op, v)); return q; });
    q.or = s => { const ps = partes(s).map(expr); st.f.push(r => ps.some(f => f(r))); return q; };
    q.match = o => { Object.entries(o).forEach(([k, v]) => st.f.push(r => cond(r, k, 'eq', v))); return q; };
    q.order = (k, o = {}) => { st.ord.push([k, o.ascending !== false]); return q; };
    q.limit = n => { st.lim = n; return q; };
    q.select = c => { if (st.op === 'select') st.cols = c || '*'; else st.ret = true; return q; };
    q.single = () => { st.single = true; return q; };
    q.maybeSingle = () => { st.single = true; st.maybe = true; return q; };
    ['insert', 'update', 'delete', 'upsert'].forEach(m => q[m] = v => { st.op = m === 'upsert' ? 'insert' : m; st.v = v; return q; });
    return q;
  }

  // ─── Auth ─────────────────────────────────────────────────────
  const resposta = (data, error = null) => atraso().then(() => ({ data, error }));
  const sessaoDe = u => (u ? { user: { id: u.id, email: u.email }, access_token: 'falso' } : null);
  const auth = {
    getSession: () => resposta({ session: sessaoDe(usuarioAtual(carregar())) }),
    getUser: () => resposta({ user: usuarioAtual(carregar()) }),
    onAuthStateChange: () => ({ data: { subscription: { unsubscribe() {} } } }),
    signInWithPassword: ({ email, password }) => {
      const db = carregar();
      const u = db.usuarios.find(x => x.email === String(email).trim().toLowerCase());
      if (!u || u.senha !== password) return resposta({ user: null, session: null }, { message: 'Invalid login credentials', status: 400 });
      localStorage.setItem(CHAVE_SESSAO, u.id);
      return resposta({ user: { id: u.id, email: u.email }, session: sessaoDe(u) });
    },
    signUp: ({ email, password }) => {
      const db = carregar();
      email = String(email).trim().toLowerCase();
      const existe = db.usuarios.find(x => x.email === email);
      // Igual ao Supabase com proteção contra enumeração: e-mail repetido volta sem identities
      if (existe) return resposta({ user: { id: existe.id, email, identities: [] }, session: null });
      const u = { id: novoId(), email, senha: password };
      db.usuarios.push(u); salvar(db);
      localStorage.setItem(CHAVE_SESSAO, u.id);
      return resposta({ user: { id: u.id, email, identities: [{ id: u.id }] }, session: sessaoDe(u) });
    },
    signOut: () => { localStorage.removeItem(CHAVE_SESSAO); return resposta(null); },
    updateUser: dados => {
      const db = carregar(); const u = usuarioAtual(db);
      if (!u) return resposta(null, { message: 'Auth session missing!' });
      const reg = db.usuarios.find(x => x.id === u.id);
      if (dados.password) reg.senha = dados.password;
      if (dados.email) reg.email = dados.email;
      salvar(db);
      return resposta({ user: { id: reg.id, email: reg.email } });
    },
    resetPasswordForEmail: () => resposta({}),
  };

  function rpc(nome, args = {}) {
    window.__falso.log.push('rpc:' + nome);
    return atraso().then(() => {
      if (erroForcado('rpc', nome)) return { data: null, error: { message: 'rede indisponível' } };
      const db = carregar(); const u = usuarioAtual(db);
      if (nome !== 'horarios_ocupados') return { data: null, error: { message: 'função inexistente: ' + nome } };
      if (!u) return { data: null, error: { code: '42501', message: 'permission denied' } };
      // security definer: enxerga todos os agendamentos, mas devolve só horário e serviço
      const data = db.agendamentos
        .filter(a => a.data === args.p_data && a.status !== 'cancelado' && !(args.p_ignorar && a.id === args.p_ignorar && a.cliente_id === u.id))
        .map(a => ({ horario: a.horario, servico_nome: a.servico_nome }));
      return { data, error: null };
    });
  }

  window.supabase = { createClient: () => ({ auth, from: consulta, rpc }) };
})();
