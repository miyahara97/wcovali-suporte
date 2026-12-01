import * as Ch from '../charts.js';
import { esc, card, grid, tabela, botaoExcel } from '../ui.js';
import { ROLE } from '../acesso.js';

export default ({ S, when, C }) => {
  const U = S.usuarios && S.usuarios.length ? S.usuarios : [{ login: S.login, nome: S.nome, role: S.role, ativo: true }], por = {};
  U.forEach(x => { por[x.role] = (por[x.role] || 0) + 1; });
  when('c-ur', e => Ch.rosca(e, { items: Object.entries(por).map(([r, n], i) => ({ label: ROLE[r] || r, value: n, color: C.ciclo[i % 4] })), centro: String(U.length), sub: 'acessos' }));
  const rows = U.map(x => `<tr><td><b>${esc(x.login)}</b></td><td>${esc(x.nome)}</td><td>${ROLE[x.role] || esc(x.role)}</td><td>${x.ativo ? '<span class="chip ok">Ativo</span>' : '<span class="chip bad">Inativo</span>'}</td></tr>`);
  return grid(
    card('Acessos por perfil', 'Contas cadastradas', '<div id="c-ur"></div>', 'g4'),
    card('Contas de acesso', 'Somente leitura nesta demonstração', tabela([['Usuário'], ['Nome'], ['Perfil'], ['Situação']], rows, 't-user'), 'g8', botaoExcel('t-user', 'Acessos')));
};
