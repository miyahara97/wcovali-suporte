import { D, kpis as kp, ult } from '../data.js';
import * as f from '../fmt.js';
import * as Ch from '../charts.js';
import { kpi, kpis, card, grid, dl, dpp, chip } from '../ui.js';

export default ({ N, when, C }) => {
  const k = kp(N), m = D.meses.at(-1), mp = D.meses.at(-2), dd = ult(N);
  const noPrazo = Math.round(k.entregas * k.sla / 100), meta = 96;
  when('c-vol', e => Ch.linha(e, { labels: dd.map(x => x.rot), series: [{ name: 'Entregues', color: C.c1, data: dd.map(x => x.entregues), area: true }, { name: 'Previsto', color: C.c4, data: dd.map(x => x.previsto), dash: true }], fmt: f.n, aria: 'Volume diário entregue e previsto' }));
  when('c-sla', e => Ch.anel(e, { size: 190, value: k.sla - 80, max: 20, texto: f.p(k.sla), label: 'meta 96,0%', color: k.sla >= meta ? C.c3 : C.c4, aria: 'SLA de entrega' }));
  when('c-hora', e => Ch.barras(e, { labels: D.horas.map(x => x.rot), series: [{ name: 'Média 30 dias', color: C.c1, data: D.horas.map(x => x.media) }, { name: 'Hoje', color: C.c2, data: D.horas.map(x => x.hoje) }], fmt: f.n, minX: 30, aria: 'Entregas por hora' }));
  when('c-mix', e => Ch.rosca(e, { items: D.servicos.map((s, i) => ({ label: s.nome, value: s.volume, color: C.ciclo[i] })), centro: f.k(D.servicos.reduce((a, s) => a + s.volume, 0)), sub: 'entregas/mês', fmt: f.n }));
  when('c-reg', e => Ch.hbarras(e, { items: [...D.regioes].sort((a, b) => b.volume - a.volume).slice(0, 8).map(r => ({ label: r.nome, value: r.volume, extra: 'SLA ' + f.p(r.sla) })), fmt: f.k, color: C.c1 }));
  const nivel = { alta: 'Alta', media: 'Média', baixa: 'Baixa' };
  const alertas = '<ul class="alr">' + D.alertas.map(a => `<li>${chip(nivel[a.nivel])}<div><b>${a.titulo}</b><p>${a.txt}</p></div></li>`).join('') + '</ul>';
  return kpis(
    kpi('Entregas', f.n(k.entregas), dl(k.entregas, k.entregasAnt), 'vs período anterior'),
    kpi('SLA de entrega', f.p(k.sla), dpp(k.sla, k.slaAnt), 'meta 96,0%'),
    kpi('Tempo médio', f.n1(k.tempo) + ' h', dl(k.tempo, k.tempoAnt, true), 'coleta → entrega'),
    kpi('Ocorrências', f.n(k.ocorr), dl(k.ocorr, k.ocorrAnt, true), f.p(k.taxaOcorr) + ' das entregas'),
    kpi('Receita do mês', f.brl(m.receita), dl(m.receita, mp.receita), 'mês anterior ' + f.brl(mp.receita)),
    kpi('Margem', f.p(m.margem), dpp(m.margem, mp.margem), 'lucro ' + f.brl(m.lucro))
  ) + grid(
    card('Volume diário', `Entregues x previsto · últimos ${N} dias`, '<div id="c-vol"></div>', 'g8'),
    card('SLA no período', 'Entregas dentro do prazo', `<div id="c-sla" class="center"></div><div class="mm"><div><small>No prazo</small><b class="num">${f.n(noPrazo)}</b></div><div><small>Fora do prazo</small><b class="num">${f.n(k.entregas - noPrazo)}</b></div></div><p class="note">Meta contratual: 96,0%. ${k.sla >= meta ? 'Meta atingida.' : 'Abaixo da meta em ' + f.n1(meta - k.sla) + ' p.p.'}</p>`, 'g4'),
    card('Entregas por hora', 'Hoje x média dos últimos 30 dias', '<div id="c-hora"></div>', 'g7'),
    card('Mix de serviços', 'Participação no volume mensal', '<div id="c-mix"></div>', 'g5'),
    card('Volume por região', 'Entregas nos últimos 30 dias · passe o mouse para o SLA', '<div id="c-reg"></div>', 'g5'),
    card('Alertas operacionais', 'Priorizados por impacto no SLA', alertas, 'g7'));
};
