import { D } from '../data.js';
import * as f from '../fmt.js';
import * as Ch from '../charts.js';
import { esc, kpi, kpis, card, grid, tabela } from '../ui.js';

export default ({ when, C }) => {
  const ativos = D.motoristas.filter(m => m.ativo), media = k => ativos.reduce((a, m) => a + m[k], 0) / ativos.length;
  const top = [...ativos].sort((a, b) => b.entregasDia - a.entregasDia).slice(0, 8);
  when('c-top', e => Ch.hbarras(e, { items: top.map(m => ({ label: m.nome, value: m.entregasDia, extra: 'SLA ' + f.p(m.sla) })), fmt: v => v + ' ent./dia', color: C.c1 }));
  when('c-sc', e => Ch.dispersao(e, { pontos: ativos.map(m => ({ nome: m.nome, x: m.paradasHora, y: m.sla, color: m.sla >= 96 ? C.c3 : C.c2 })), xLabel: 'Paradas por hora', yLabel: 'SLA (%)', aria: 'Produtividade x SLA' }));
  when('c-rsla', e => Ch.hbarras(e, { items: [...D.regioes].sort((a, b) => b.sla - a.sla).map(r => ({ label: r.nome, value: r.sla, color: r.sla >= 96 ? C.c3 : C.c2 })), max: 100, ref: 96, fmt: f.p }));
  const rows = [...ativos].sort((a, b) => b.sla - a.sla).slice(0, 12).map((m, i) => `<tr><td class="num">${i + 1}</td><td><b>${esc(m.nome)}</b></td><td>${m.veiculo}</td><td>${m.regiao}</td><td class="num r">${m.entregasDia}</td><td class="num r">${f.p(m.sla)}</td><td class="num r">${f.n1(m.paradasHora)}</td><td class="num r">${f.n1(m.nota)}</td><td class="num r">${m.ocorr}</td></tr>`);
  return kpis(
    kpi('Entregas por motorista', f.n1(media('entregasDia')), '', 'média diária'),
    kpi('SLA médio da frota', f.p(media('sla')), '', 'meta 96,0%'),
    kpi('Paradas por hora', f.n1(media('paradasHora')), '', 'produtividade média'),
    kpi('Nota dos clientes', f.n1(media('nota')) + ' / 5', '', 'avaliação média')
  ) + grid(
    card('Maiores volumes', 'Top 8 motoristas por entregas/dia', '<div id="c-top"></div>'),
    card('SLA por região', 'Verde = acima da meta de 96%', '<div id="c-rsla"></div>'),
    card('Produtividade x SLA', 'Cada ponto é um motorista ativo', '<div id="c-sc"></div>', 'g5'),
    card('Ranking por SLA', 'Top 12 motoristas', tabela([['#'], ['Motorista'], ['Veículo'], ['Região'], ['Ent./dia', 'r'], ['SLA', 'r'], ['Par./h', 'r'], ['Nota', 'r'], ['Ocorr.', 'r']], rows), 'g7'));
};
