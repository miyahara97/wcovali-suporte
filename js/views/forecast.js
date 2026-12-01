/* Previsão: média dos mesmos dias da semana nas últimas semanas, só dos sellers que costumam coletar naquele dia. */
import * as f from '../fmt.js';
import * as Ch from '../charts.js';
import { carregaPeriodo, previsaoDia, faixaDia, addDias, hoje, soma } from '../coleta.js';
import { baseRotas } from '../modelo.js';
import { card, grid, kpi, kpis, tabela, faixaDemo, esc } from '../ui.js';

const DOW = ['dom', 'seg', 'ter', 'qua', 'qui', 'sex', 'sáb'], br = s => s.slice(8) + '/' + s.slice(5, 7);
const dow = s => DOW[new Date(+s.slice(0, 4), +s.slice(5, 7) - 1, +s.slice(8), 12).getDay()];

export default async ({ S, C, when, atualizado }) => {
  const h = hoje(), ds = await carregaPeriodo(S, addDias(h, -15), h); atualizado(ds);
  if (!ds.temHistorico) return faixaDemo(ds) + grid(card('Previsão', 'Histórico insuficiente', '<p class="vazio">A previsão usa as últimas semanas de coleta. Assim que houver pelo menos 7 dias exportados, ela aparece aqui.</p>', 'g12'));
  const base = baseRotas(S), nome = id => (base.get(id) || {}).nome || ('Seller ' + id);
  const prox = Array.from({ length: 14 }, (_, i) => addDias(h, i + 1)).filter(d => dow(d) !== 'dom');
  const P = prox.map(d => { const m = previsaoDia(ds, d), tot = soma([...m.values()], x => x), fx = faixaDia(ds, d); return { d, m, tot, n: m.size, min: fx[0], max: fx[1] }; });
  const p7 = P.slice(0, 7), pico = P.reduce((a, x) => x.tot > a.tot ? x : a, P[0]);
  const [topId, topQ] = [...pico.m].sort((a, b) => b[1] - a[1])[0] || ['', 0];
  const real = Array.from({ length: 15 }, (_, i) => addDias(h, -i - 1)).filter(d => ds.porDia.has(d)).reverse();
  const R = real.map(d => ({ d, prev: soma([...previsaoDia(ds, d).values()], x => x), real: soma([...ds.porDia.get(d).values()], x => x) })).filter(x => x.prev > 0);
  const acc = R.length ? R.reduce((a, x) => a + Math.max(0, 1 - Math.abs(x.real - x.prev) / x.prev), 0) / R.length * 100 : null;
  when('c-prev', e => Ch.barras(e, { labels: P.map(x => br(x.d)), series: [{ name: 'Previsto', color: C.c1, data: P.map(x => Math.round(x.tot)) }], fmt: f.n, minX: 40, h: 200, legend: false, aria: 'Volume previsto por dia' }));
  when('c-real', e => Ch.barras(e, { labels: R.map(x => br(x.d)), series: [{ name: 'Previsto', color: C.c1, data: R.map(x => Math.round(x.prev)) }, { name: 'Realizado', color: C.c3, data: R.map(x => x.real) }], fmt: f.n, minX: 40, h: 200, aria: 'Previsto x realizado' }));
  const rows = p7.map(x => `<tr><td><b>${br(x.d)}</b> <span class="mut">${dow(x.d)}</span></td><td class="num r">${f.n(Math.round(x.tot))}</td><td class="num r">${x.max ? f.n(x.min) + ' – ' + f.n(x.max) : '—'}</td><td class="num r">${f.n(x.n)}</td></tr>`);
  return faixaDemo(ds) + kpis(
    kpi('Volume previsto (próx. 7 dias)', f.n(Math.round(soma(p7, x => x.tot))), '', 'pacotes'),
    kpi('Pico previsto', f.n(Math.round(pico.tot)), `<span class="delta dn">${br(pico.d)}</span>`, dow(pico.d)),
    kpi('Seller de maior volume no pico', esc(nome(topId)), '', f.n(Math.round(topQ)) + ' pacotes previstos'),
    kpi('Acurácia recente', acc == null ? '—' : f.p(acc), '', 'previsto x realizado, últimos dias')
  ) + grid(
    card('Volume previsto', 'Próximos dias de operação', '<div id="c-prev"></div>', 'g8'),
    card('Próximos 7 dias', 'Faixa = menor e maior volume nos mesmos dias da semana', tabela([['Dia'], ['Previsto', 'r'], ['Faixa', 'r'], ['Sellers', 'r']], rows), 'g4'),
    card('Previsto x realizado', 'Últimos 15 dias', '<div id="c-real"></div>', 'g12'));
};
