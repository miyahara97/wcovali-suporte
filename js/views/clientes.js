import { D } from '../data.js';
import * as f from '../fmt.js';
import * as Ch from '../charts.js';
import { esc, kpi, kpis, card, grid, tabela } from '../ui.js';

export default ({ when, C }) => {
  const L = D.clientes, tot = L.reduce((a, c) => a + c.volume, 0);
  when('c-cv', e => Ch.hbarras(e, { items: L.map(c => ({ label: c.nome, value: c.volume, extra: 'SLA ' + f.p(c.sla) })), fmt: f.n, color: C.c1 }));
  when('c-cd', e => Ch.rosca(e, { items: L.slice(0, 6).map((c, i) => ({ label: c.nome, value: c.volume, color: C.ciclo[i] })), centro: String(L.length), sub: 'contas ativas', fmt: f.n }));
  const rows = L.map(c => `<tr><td><b>${esc(c.nome)}</b></td><td class="num r">${f.n(c.volume)}</td><td class="num r">${f.n1(c.volume / tot * 100)}%</td><td class="num r">${f.p(c.sla)}</td><td class="r"><span class="delta ${c.cresc >= 0 ? 'up' : 'dn'}">${c.cresc >= 0 ? '▲' : '▼'} ${f.n1(Math.abs(c.cresc))}%</span></td><td class="num r">${f.brl(c.receita)}</td><td class="r">${Ch.mini(c.serie, c.cresc >= 0 ? C.c3 : C.c2)}</td></tr>`);
  return kpis(
    kpi('Contas ativas', String(L.length), '', 'com entregas nos últimos 30 dias'),
    kpi('Volume (30 dias)', f.n(tot), '', 'entregas'),
    kpi('Receita (30 dias)', f.brl(L.reduce((a, c) => a + c.receita, 0)), '', 'soma das contas'),
    kpi('Maior conta', esc(L[0].nome), '', (L[0].volume / tot * 100).toFixed(0) + '% do volume')
  ) + grid(
    card('Volume por conta', 'Últimos 30 dias', '<div id="c-cv"></div>'),
    card('Concentração', 'Participação das 6 maiores contas', '<div id="c-cd"></div>'),
    card('Carteira de clientes', 'Volume, SLA, crescimento e tendência de 12 meses', tabela([['Conta'], ['Volume', 'r'], ['Share', 'r'], ['SLA', 'r'], ['Cresc.', 'r'], ['Receita', 'r'], ['Tendência', 'r']], rows), 'g12'));
};
