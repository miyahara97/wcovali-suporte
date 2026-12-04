/* Dados de coleta: carrega os meses publicados (cifrados), junta, e calcula previsão e taxas.

   Arquivo mensal (já decifrado), colunar e com dicionário para ficar pequeno:
     { mes:"2026-12", atualizado:"2026-12-01T14:30:00-03:00",
       dic:{ c:[clientes], s:[[id,nome],...], o:[operadores] },
       dia:{ d:[dia do mês], c:[idx cliente], s:[idx seller], o:[idx operador], q:[pacotes], u:[minuto do último bip, opcional] },
       hora:{ d:[dia do mês], h:[hora], o:[idx operador], q:[pacotes] } }
   Índice (público, sem dados): data/coleta-index.json = { meses:["2026-11","2026-12"], atualizado:"..." }.
   Sem índice, o portal mostra dados de demonstração (faixa visível na tela). */
import * as auth from './auth.js';
import { SEMANAS } from './config.js';
/* cliente do iMile agrupado por marca: MARISA830, MARISA 43 -> Marisa; KWAI W2D FM -> Kwai; TikTok_BRA_L2L pick up -> TikTok */
const MARCAS = { MARISA: 'Marisa', KWAI: 'Kwai', TIKTOK: 'TikTok', SHEIN: 'Shein' };
/* motorista = quem bipou no iMile (CWL e WCL são o mesmo) */
export const nomeOp = o => String(o || '').replace(/^CWL/, 'WCL').trim() || 'Sem nome no iMile';
/* coletas por hora só sabem quem bipou: com motorista filtrado, só as horas dele */
export const horaPassa = f => r => !f.motoristas || !f.motoristas.size || f.motoristas.has(nomeOp(r.o));
export const CLIENTES = Object.values(MARCAS);
export const REGIAO_MARISA = 'SP Metro - Leste';   // lojas Marisa (sem seller no iMile) ficam nesta região
export const marca = c => { const k = String(c || '').toUpperCase().match(/^[A-Z]+/); return (k && MARCAS[k[0]]) || String(c || 'Sem cliente').trim(); };
import { gerarDemo } from './demo.js';

const HIST_DIAS = 7 * SEMANAS + 7;
const meses = new Map();               // "2026-12" -> linhas já decodificadas
let indice = null, versao = '';

/* ---- datas (sempre texto AAAA-MM-DD, que ordena como data) ---- */
export const iso = d => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
export const paraData = s => new Date(+s.slice(0, 4), +s.slice(5, 7) - 1, +s.slice(8, 10), 12);
export const addDias = (s, n) => { const d = paraData(s); d.setDate(d.getDate() + n); return iso(d); };
export const hoje = () => iso(new Date());
export const diasEntre = (a, b) => { const r = []; for (let d = a; d <= b; d = addDias(d, 1)) r.push(d); return r; };
const mesDe = s => s.slice(0, 7);

/* ---- carga ---- */
export async function indiceDados() {
  try {
    const r = await fetch('data/coleta-index.json', { cache: 'no-store' });
    if (!r.ok) throw new Error('sem índice');
    const j = await r.json();
    if (!j.meses || !j.meses.length) throw new Error('vazio');
    if (j.atualizado !== versao) { meses.clear(); versao = j.atualizado; }
    return (indice = { ...j, demo: false, semDados: [...new Set([...(j.faltando || []), ...(j.falhas || [])])].sort() });
  } catch (e) { return (indice = { meses: [], atualizado: '', demo: true }); }
}

function decodifica(m) {
  const { dic, dia, hora } = m, [ano, mes] = m.mes.split('-'), dd = n => `${ano}-${mes}-${String(n).padStart(2, '0')}`;
  const d = [], h = [];
  for (let i = 0; i < dia.d.length; i++) d.push({ d: dd(dia.d[i]), c: marca(dic.c[dia.c[i]]), s: dic.s[dia.s[i]][0], n: dic.s[dia.s[i]][1], o: dic.o[dia.o[i]], q: dia.q[i], u: dia.u && dia.u[i] != null ? dia.u[i] : null });
  for (let i = 0; i < hora.d.length; i++) h.push({ d: dd(hora.d[i]), h: hora.h[i], o: dic.o[hora.o[i]], q: hora.q[i] });
  return { dia: d, hora: h };
}

/* Linhas de [ini - histórico, fim]. `S` é a sessão (a base de sellers deixa a demonstração coerente). */
export async function carregaPeriodo(S, ini, fim) {
  const ix = indice || await indiceDados(), de = addDias(ini, -HIST_DIAS);
  const ds = { dia: [], hora: [], demo: ix.demo, atualizado: ix.atualizado, indice: ix, ini, fim };
  if (ix.demo) {
    const g = gerarDemo(S, de, fim); ds.dia = g.dia; ds.hora = g.hora; ds.atualizado = new Date().toISOString();
  } else {
    const lista = [...new Set(diasEntre(de, fim).map(mesDe))].filter(m => ix.meses.includes(m));
    await Promise.all(lista.map(async m => {
      if (!meses.has(m)) { try { meses.set(m, decodifica(await auth.decifra(`data/coleta-${m}.json`))); } catch (e) { meses.set(m, { dia: [], hora: [] }); } }
    }));
    for (const m of lista) { ds.dia.push(...meses.get(m).dia); ds.hora.push(...meses.get(m).hora); }
    /* bipe automático do iMile ("System") não é motorista: vai para o motorista da rota do seller */
    const rota = new Map(((S && S.sellers && S.sellers.rows) || []).filter(r => r[9]).map(r => [String(r[0]), /^WCL\s*-/i.test(r[9]) ? r[9] : 'WCL - ' + r[9]]));
    for (const r of ds.dia) if (/^system$/i.test(String(r.o || '').trim()) && rota.has(r.s)) r.o = rota.get(r.s);
  }
  ds.dia = ds.dia.filter(r => r.d >= de && r.d <= fim); ds.hora = ds.hora.filter(r => r.d >= de && r.d <= fim);
  /* índice dia -> seller -> pacotes (usado pela previsão) */
  ds.porDia = new Map();
  for (const r of ds.dia) { let m = ds.porDia.get(r.d); if (!m) ds.porDia.set(r.d, m = new Map()); m.set(r.s, (m.get(r.s) || 0) + r.q); }
  ds.temHistorico = ds.porDia.size >= 7;
  return ds;
}

/* ---- previsão: média dos últimos N mesmos dias da semana, só para sellers que coletaram em pelo menos 2 deles ---- */
export function previsaoDia(ds, data) {
  const dias = []; for (let k = 1; k <= SEMANAS; k++) dias.push(addDias(data, -7 * k));
  const soma = new Map(), vezes = new Map(), disp = dias.filter(d => ds.porDia.has(d)).length;
  for (const d of dias) { const m = ds.porDia.get(d); if (m) for (const [s, q] of m) { soma.set(s, (soma.get(s) || 0) + q); vezes.set(s, (vezes.get(s) || 0) + 1); } }
  const minimo = disp >= 3 ? 2 : 1, out = new Map();
  for (const [s, q] of soma) if (vezes.get(s) >= minimo) out.set(s, q / vezes.get(s));
  return out;
}
/* faixa observada nos mesmos dias da semana (menor e maior total) */
export function faixaDia(ds, data) {
  const t = []; for (let k = 1; k <= SEMANAS; k++) { const m = ds.porDia.get(addDias(data, -7 * k)); if (m) t.push([...m.values()].reduce((a, b) => a + b, 0)); }
  return t.length ? [Math.min(...t), Math.max(...t)] : [0, 0];
}

/* ---- agregações simples ---- */
export const soma = (a, f) => a.reduce((s, x) => s + f(x), 0);
export const horario = rows => { const t = soma(rows, r => r.q); return t ? soma(rows, r => r.h * r.q) / t : null; };
