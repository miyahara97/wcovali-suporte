import { D } from '../data.js';
import * as f from '../fmt.js';
import * as Ch from '../charts.js';
import { esc, kpi, kpis, card, grid, tabela, campoFiltro, filtraTabela } from '../ui.js';

const PADRAO = [{ nome: 'Manhã', ent: '08:00', alm: '12:00', ret: '13:00', sai: '17:00', dias: [1, 2, 3, 4, 5] }, { nome: 'Tarde', ent: '13:00', alm: '17:00', ret: '18:00', sai: '22:00', dias: [1, 2, 3, 4, 5] }];
const DN = ['D', 'S', 'T', 'Q', 'Q', 'S', 'S'];

export default ({ S, when, depois, C }) => {
  const M = D.motoristas, ativos = M.filter(m => m.ativo), escalas = S.escalas && S.escalas.length ? S.escalas : PADRAO;
  when('c-vei', e => Ch.rosca(e, { items: [...new Set(M.map(m => m.veiculo))].map((v, i) => ({ label: v, value: ativos.filter(m => m.veiculo === v).length || 1, color: C.ciclo[i % 5] })), centro: String(ativos.length), sub: 'motoristas ativos' }));
  depois(() => filtraTabela('f-eq', 't-eq'));
  const rows = M.map(m => `<tr><td class="num">${m.id}</td><td><b>${esc(m.nome)}</b></td><td>${m.veiculo}</td><td>${m.regiao}</td><td>${m.turno}</td><td class="num r">${m.entregasDia}</td><td class="num r">${f.p(m.sla)}</td><td>${m.ativo ? '<span class="chip ok">Ativo</span>' : '<span class="chip warn">Folga</span>'}</td></tr>`);
  const esc_ = escalas.map(e => `<div class="esc-i"><b>${esc(e.nome)}</b><span class="num">${esc(e.ent)} – ${esc(e.sai)}</span><small>${e.alm && e.ret ? 'Almoço ' + esc(e.alm) + ' – ' + esc(e.ret) : 'Sem intervalo'}</small><div class="dias">${DN.map((d, i) => `<i class="${(e.dias || []).includes(i) ? 'on' : ''}">${d}</i>`).join('')}</div></div>`).join('');
  return kpis(
    kpi('Motoristas ativos', String(ativos.length), '', 'de ' + M.length + ' cadastrados'),
    kpi('Ajudantes', '14', '', 'em operação hoje'),
    kpi('Disponibilidade', (ativos.length / M.length * 100).toFixed(0) + '%', '', 'equipe escalada hoje'),
    kpi('Escalas ativas', String(escalas.length), '', 'modelos de jornada')
  ) + grid(
    card('Frota por tipo de veículo', 'Motoristas ativos por categoria', '<div id="c-vei"></div>', 'g4'),
    card('Escalas de trabalho', 'Modelos de jornada cadastrados', `<div class="esc">${esc_}</div>`, 'g8'),
    card('Motoristas', 'Cadastro e desempenho', campoFiltro('f-eq', 'Filtrar motoristas', 'Filtrar por nome, veículo ou região…') + tabela([['ID'], ['Nome'], ['Veículo'], ['Região'], ['Turno'], ['Ent./dia', 'r'], ['SLA', 'r'], ['Situação']], rows, 't-eq'), 'g12'));
};
