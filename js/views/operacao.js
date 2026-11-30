import { D } from '../data.js';
import * as f from '../fmt.js';
import * as Ch from '../charts.js';
import { esc, kpi, kpis, card, grid, chip, prog, tabela, campoFiltro, filtraTabela } from '../ui.js';

export default ({ when, depois, C }) => {
  const R = D.rotas, ativos = D.motoristas.filter(m => m.ativo).length;
  const st = ['Em rota', 'Concluída', 'Atrasada', 'Aguardando saída'].map(s => ({ s, n: R.filter(r => r.status === s).length }));
  const total = R.reduce((a, r) => a + r.total, 0), feitas = R.reduce((a, r) => a + r.feitas, 0);
  when('c-st', e => Ch.rosca(e, { items: st.map((x, i) => ({ label: x.s, value: x.n, color: [C.c5, C.c3, C.c2, C.c4][i] })), centro: String(R.length), sub: 'rotas hoje' }));
  when('c-heat', e => Ch.calor(e, { rows: D.DIAS, cols: D.horas.map(h => h.rot), data: D.calor, fmt: f.n }));
  depois(() => filtraTabela('f-rot', 't-rot'));
  const rows = R.map(r => `<tr><td><b>${r.id}</b></td><td>${esc(r.motorista)}</td><td>${r.veiculo}</td><td>${r.regiao}</td><td>${prog(r.feitas / r.total * 100, r.status === 'Atrasada' ? C.c2 : '')} <span class="num">${r.feitas}/${r.total}</span></td><td class="num">${r.saida}</td><td class="num">${r.eta}</td><td class="num r">${r.km} km</td><td>${chip(r.status)}</td></tr>`);
  return kpis(
    kpi('Rotas hoje', String(R.length), '', 'em ' + new Set(R.map(r => r.regiao)).size + ' regiões'),
    kpi('Paradas concluídas', f.n(feitas), `<span class="delta up">${(feitas / total * 100).toFixed(0)}%</span>`, 'de ' + f.n(total) + ' paradas'),
    kpi('Rotas atrasadas', String(st[2].n), '<span class="delta dn">atenção</span>', 'ETA acima de 20 min'),
    kpi('Veículos em operação', String(R.filter(r => r.status !== 'Concluída').length), '', 'de ' + ativos + ' ativos'),
    kpi('Km rodados', f.n(R.reduce((a, r) => a + r.km, 0)), '', 'hoje, toda a frota')
  ) + grid(
    card('Status das rotas', 'Situação em tempo real', '<div id="c-st"></div>', 'g4'),
    card('Intensidade de volume', 'Entregas por dia da semana e hora (média)', '<div id="c-heat"></div>', 'g8'),
    card('Rotas do dia', 'Progresso de paradas por motorista', campoFiltro('f-rot', 'Filtrar rotas', 'Filtrar por motorista, região ou status…') + tabela([['Rota'], ['Motorista'], ['Veículo'], ['Região'], ['Progresso'], ['Saída'], ['ETA'], ['Km', 'r'], ['Status']], rows, 't-rot'), 'g12'));
};
