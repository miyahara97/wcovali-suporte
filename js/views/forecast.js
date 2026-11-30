import { D, ult } from '../data.js';
import * as f from '../fmt.js';
import * as Ch from '../charts.js';
import { kpi, kpis, card, grid, prog, tabela } from '../ui.js';

export default ({ when, C }) => {
  const p = D.previsao, u14 = ult(14);
  when('c-prev', e => Ch.barras(e, { labels: p.map(x => x.rot), series: [{ name: 'Previsto', color: C.c1, data: p.map(x => x.previsto) }], line: { name: 'Capacidade', color: C.c4, data: p.map(x => x.capacidade) }, fmt: f.n, minX: 44, aria: 'Previsão de volume x capacidade' }));
  when('c-real', e => Ch.barras(e, { labels: u14.map(x => x.rot), series: [{ name: 'Previsto', color: C.c1, data: u14.map(x => x.previsto) }, { name: 'Realizado', color: C.c3, data: u14.map(x => x.entregues) }], fmt: f.n, minX: 44 }));
  const pico = p.reduce((a, x) => x.previsto > a.previsto ? x : a), uso = p.reduce((a, x) => a + x.previsto / x.capacidade, 0) / p.length * 100;
  const acc = u14.reduce((a, x) => a + (1 - Math.abs(x.entregues - x.previsto) / x.previsto), 0) / u14.length * 100;
  const rows = p.slice(0, 7).map(x => { const u = x.previsto / x.capacidade; return `<tr><td><b>${x.rot}</b> <span class="mut">${x.dow}</span></td><td class="num r">${f.n(x.previsto)}</td><td class="num r">${f.n(x.min)} – ${f.n(x.max)}</td><td class="num r">${f.n(x.capacidade)}</td><td>${prog(u * 100, u > .9 ? C.c2 : '')} <span class="num">${(u * 100).toFixed(0)}%</span></td><td class="num r">${x.conf}%</td></tr>`; });
  return kpis(
    kpi('Volume previsto (14 dias)', f.n(p.reduce((a, x) => a + x.previsto, 0)), '', 'entregas'),
    kpi('Pico previsto', f.n(pico.previsto), `<span class="delta dn">${pico.rot}</span>`, pico.dow),
    kpi('Uso médio da capacidade', uso.toFixed(0) + '%', '', 'próximos 14 dias'),
    kpi('Acurácia recente', f.p(acc), '', 'previsto x realizado')
  ) + grid(
    card('Volume previsto x capacidade', 'Próximos 14 dias', '<div id="c-prev"></div>', 'g8'),
    card('Próximos 7 dias', 'Faixa de confiança e utilização', tabela([['Dia'], ['Previsto', 'r'], ['Faixa', 'r'], ['Capac.', 'r'], ['Uso'], ['Conf.', 'r']], rows), 'g4'),
    card('Previsto x realizado', 'Últimos 14 dias', '<div id="c-real"></div>', 'g12'));
};
