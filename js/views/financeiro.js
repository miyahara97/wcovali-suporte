import { D, soma } from '../data.js';
import * as f from '../fmt.js';
import * as Ch from '../charts.js';
import { kpi, kpis, card, grid, dl, dpp, tabela } from '../ui.js';

export default ({ when, C }) => {
  const m = D.meses, u = m.at(-1), p = m.at(-2), cpe = x => x.custo / x.entregas;
  when('c-rc', e => Ch.barras(e, { labels: m.map(x => x.rot), series: [{ name: 'Receita', color: C.c1, data: m.map(x => x.receita) }, { name: 'Custo', color: C.c2, data: m.map(x => x.custo) }], line: { name: 'Lucro', color: C.c3, data: m.map(x => x.lucro) }, fmt: f.brl, yFmt: f.k, minX: 36, aria: 'Receita, custo e lucro' }));
  when('c-mg', e => Ch.linha(e, { labels: m.map(x => x.rot), series: [{ name: 'Margem', color: C.c3, data: m.map(x => x.margem), area: true }], fmt: f.p, min: 0, max: 25, ticks: [0, 5, 10, 15, 20, 25], yFmt: v => v + '%', legend: false, h: 210 }));
  when('c-cc', e => Ch.rosca(e, { items: [['Pessoal', u.pess, C.c1], ['Combustível', u.comb, C.c2], ['Manutenção', u.man, C.c4], ['Seguros', u.seg, C.c5], ['Outros', u.out, C.c6]].map(([label, value, color]) => ({ label, value, color })), centro: f.k(u.custo), sub: 'custo no mês', fmt: f.brl }));
  const rows = m.slice(-6).reverse().map(x => `<tr><td><b>${x.rot}</b></td><td class="num r">${f.brl(x.receita)}</td><td class="num r">${f.brl(x.custo)}</td><td class="num r">${f.brl(x.lucro)}</td><td class="num r">${f.p(x.margem)}</td><td class="num r">${f.n(x.entregas)}</td><td class="num r">${f.brl2(cpe(x))}</td></tr>`);
  return kpis(
    kpi('Receita (12 meses)', f.brl(soma(m, x => x.receita)), dl(u.receita, p.receita), 'mês atual vs anterior'),
    kpi('Lucro (12 meses)', f.brl(soma(m, x => x.lucro)), dl(u.lucro, p.lucro), 'resultado operacional'),
    kpi('Margem do mês', f.p(u.margem), dpp(u.margem, p.margem), 'meta 14,0%'),
    kpi('Custo por entrega', f.brl2(cpe(u)), dl(cpe(u), cpe(p), true), 'mês atual')
  ) + grid(
    card('Receita, custo e lucro', 'Últimos 12 meses', '<div id="c-rc"></div>', 'g8'),
    card('Composição do custo', 'Mês atual', '<div id="c-cc"></div>', 'g4'),
    card('Margem operacional', '% da receita', '<div id="c-mg"></div>', 'g5'),
    card('Últimos 6 meses', 'Resultado detalhado', tabela([['Mês'], ['Receita', 'r'], ['Custo', 'r'], ['Lucro', 'r'], ['Margem', 'r'], ['Entregas', 'r'], ['Custo/ent.', 'r']], rows), 'g7'));
};
