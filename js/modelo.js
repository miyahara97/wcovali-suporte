/* Cruza a base de rotas (seller -> motorista, endereço) com as coletas e a previsão. Telas só desenham o resultado. */
import { diasEntre, previsaoDia, soma, horaPassa, CLIENTES, REGIAO_MARISA } from './coleta.js';

const SEM_ROTA = '(sem rota)';
const nomeMotorista = n => !n ? SEM_ROTA : /^WCL\s*-/i.test(n) ? n : 'WCL - ' + n;
let cacheBase = null, cacheDe = null;

/* base de rotas: Map id -> {id, nome, end, bairro, cidade, cep, regiao, motorista} */
export function baseRotas(S) {
  const rows = S && S.sellers && S.sellers.rows;
  if (cacheDe === rows && cacheBase) return cacheBase;
  const m = new Map();
  for (const r of rows || []) m.set(String(r[0]), { id: String(r[0]), nome: r[1], end: [r[2], r[3]].filter(Boolean).join(' · '), cidade: r[4], bairro: r[5], cep: r[6], regiao: r[7], motorista: nomeMotorista(r[9]) });
  cacheDe = rows; return (cacheBase = m);
}

const vazio = s => !s || s.size === 0;

/* f = { ini, fim, motoristas:Set, sellers:Set, cidades:Set, bairros:Set, clientes:Set } (Set vazio = todos) */
export function calcula(S, ds, f) {
  const base = baseRotas(S), dias = diasEntre(f.ini, f.fim);
  const info = id => base.get(id) || { id, nome: id ? 'Seller ' + id : 'Lojas Marisa (sem ID no iMile)', end: '', cidade: '', bairro: '', cep: '', regiao: id ? '' : REGIAO_MARISA, motorista: SEM_ROTA };
  const passa = i => (vazio(f.motoristas) || f.motoristas.has(i.motorista)) && (vazio(f.sellers) || f.sellers.has(i.id)) && (vazio(f.cidades) || f.cidades.has(i.cidade)) && (vazio(f.bairros) || f.bairros.has(i.bairro)) && (vazio(f.regioes) || f.regioes.has(i.regiao));
  const porSeller = new Map(), get = id => { let x = porSeller.get(id); if (!x) { const i = info(id); if (!passa(i)) return null; porSeller.set(id, x = { ...i, prev: 0, col: 0, ult: null }); } return x; };
  const porData = new Map(), horas = new Map(), clientes = new Map();
  for (const r of ds.dia) {
    if (r.d < f.ini || r.d > f.fim || (!vazio(f.clientes) && !f.clientes.has(r.c))) continue;
    const x = get(r.s); if (!x) continue;
    x.col += r.q; if (r.u != null && (x.ult == null || r.u > x.ult)) x.ult = r.u; porData.set(r.d, (porData.get(r.d) || 0) + r.q); clientes.set(r.c, (clientes.get(r.c) || 0) + r.q);
  }
  /* horas: sem filtro de seller (a hora vem por operador), então só acompanha o período */
  const hp = horaPassa(f); for (const r of ds.hora) if (r.d >= f.ini && r.d <= f.fim && hp(r)) horas.set(r.h, (horas.get(r.h) || 0) + r.q);
  let prevTotal = 0;
  if (ds.temHistorico) for (const d of dias) for (const [id, q] of previsaoDia(ds, d)) {
    if (!vazio(f.clientes)) continue;                    // a previsão não é separada por cliente
    const x = get(id); if (!x) continue;
    x.prev += q; prevTotal += q;
  }
  /* sem histórico (primeiros dias): o previsto de sellers é o que a roteirização atribuiu */
  const sellers = [...porSeller.values()];
  if (!ds.temHistorico) for (const i of base.values()) if (passa(i) && !porSeller.has(i.id)) sellers.push({ ...i, prev: 0, col: 0, ult: null });
  const prevista = x => ds.temHistorico ? x.prev > 0 : true;
  const motoristas = new Map();
  for (const x of sellers) {
    let m = motoristas.get(x.motorista); if (!m) motoristas.set(x.motorista, m = { nome: x.motorista, sellersPrev: 0, sellersCol: 0, pendentes: 0, pacPrev: 0, pacCol: 0, ult: null });
    if (prevista(x)) { m.sellersPrev++; if (x.col === 0) m.pendentes++; } if (x.col > 0) m.sellersCol++; m.pacPrev += x.prev; m.pacCol += x.col; if (x.ult != null && (m.ult == null || x.ult > m.ult)) m.ult = x.ult;
  }
  const taxa = (a, b) => b > 0 ? a / b * 100 : null;
  const lista = [...motoristas.values()].map(m => ({ ...m, visit: taxa(Math.min(m.sellersCol, m.sellersPrev), m.sellersPrev), collect: taxa(m.pacCol, m.pacPrev) })).sort((a, b) => b.pacCol - a.pacCol);
  const sPrev = soma(lista, m => m.sellersPrev), sCol = soma(lista, m => m.sellersCol), sPend = soma(lista, m => m.pendentes), pCol = soma(lista, m => m.pacCol);
  return {
    sellers, motoristas: lista, porData, horas, clientes, dias,
    tot: { sellersPrev: sPrev, sellersCol: sCol, pendentes: sPend, pacPrev: prevTotal, pacCol: pCol, visit: taxa(Math.min(sCol, sPrev), sPrev), collect: taxa(pCol, prevTotal) },
  };
}
export const opcoes = S => {
  const b = [...baseRotas(S).values()], u = k => [...new Set(b.map(x => x[k]).filter(Boolean))].sort((x, y) => x.localeCompare(y, 'pt-BR'));
  return { motoristas: u('motorista'), cidades: u('cidade'), bairros: u('bairro'), regioes: [...new Set([...u('regiao'), REGIAO_MARISA])].sort(), clientes: CLIENTES.slice().sort(), sellers: b.map(x => ({ v: x.id, t: x.nome + ' · ' + x.id })).sort((x, y) => x.t.localeCompare(y.t, 'pt-BR')) };
};

/* minutos desde 00:00 -> "HH:MM" */
export const hhmm = min => min == null ? '—' : String(Math.floor(min / 60)).padStart(2, '0') + ':' + String(min % 60).padStart(2, '0');
