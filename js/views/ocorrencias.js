import { D, kpis as kp, ult } from '../data.js';
import * as f from '../fmt.js';
import * as Ch from '../charts.js';
import { esc, kpi, kpis, card, grid, dl, chip, tabela } from '../ui.js';

export default ({ when, C }) => {
  const O = D.ocorrencias, d30 = ult(30), k = kp(30), tp = {};
  O.forEach(o => { tp[o.tipo] = (tp[o.tipo] || 0) + 1; });
  const abertas = O.filter(o => o.status !== 'Resolvida').length;
  when('c-ot', e => Ch.hbarras(e, { items: Object.entries(tp).sort((a, b) => b[1] - a[1]).map(([label, value]) => ({ label, value })), fmt: v => v + ' casos', color: C.c2 }));
  when('c-od', e => Ch.linha(e, { labels: d30.map(x => x.rot), series: [{ name: 'Ocorrências', color: C.c2, data: d30.map(x => x.ocorr), area: true }], fmt: f.n, legend: false, h: 210 }));
  const rows = [...O].sort((a, b) => b.data.localeCompare(a.data)).slice(0, 12).map(o => `<tr><td><b>${o.id}</b></td><td class="num">${f.dataBR(o.data)}</td><td>${o.tipo}</td><td>${esc(o.cliente)}</td><td>${o.regiao}</td><td>${chip(o.prioridade)}</td><td>${chip(o.status)}</td></tr>`);
  return kpis(
    kpi('Em aberto', String(abertas), '<span class="delta dn">tratar hoje</span>', 'abertas ou em tratativa'),
    kpi('Taxa de ocorrência', f.p(k.taxaOcorr), dl(k.ocorr, k.ocorrAnt, true), 'sobre entregas'),
    kpi('Tempo médio de solução', f.n1(6.4) + ' h', '<span class="delta up">▼ 8,0%</span>', 'vs 30 dias anteriores'),
    kpi('Resolvidas', ((O.length - abertas) / O.length * 100).toFixed(0) + '%', '', 'dos casos recentes')
  ) + grid(
    card('Ocorrências por tipo', 'Últimos 7 dias', '<div id="c-ot"></div>', 'g5'),
    card('Evolução diária', 'Últimos 30 dias', '<div id="c-od"></div>', 'g7'),
    card('Casos recentes', 'Prioridade e situação', tabela([['Caso'], ['Data'], ['Tipo'], ['Cliente'], ['Região'], ['Prioridade'], ['Status']], rows), 'g12'));
};
