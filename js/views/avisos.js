import { esc, card, grid } from '../ui.js';
import { ROLE, ACC } from '../acesso.js';

export default ({ S }) => {
  const visivel = x => S.role === 'admin' || x.para === 'todos' || x.para === 'tipo:' + S.role || x.para === 'user:' + S.login;
  const a = (S.avisos || []).filter(visivel).sort((x, y) => String(y.em).localeCompare(String(x.em)));
  const lista = a.length ? a : [{ titulo: 'Bem-vindo à Torre de controle', msg: 'Este espaço reúne os comunicados da operação para o seu perfil.', em: new Date().toISOString() }];
  const itens = lista.map(x => `<li><div><b>${esc(x.titulo)}</b><p>${esc(x.msg)}</p></div><span class="chip">${new Date(x.em).toLocaleDateString('pt-BR')}</span></li>`).join('');
  return grid(
    card('Comunicados', 'Mais recentes primeiro', `<ul class="avs">${itens}</ul>`, 'g8'),
    card('Seu perfil', 'Acesso atual', `<dl class="perfil"><dt>Nome</dt><dd>${esc(S.nome)}</dd><dt>Usuário</dt><dd>${esc(S.login)}</dd><dt>Perfil</dt><dd>${ROLE[S.role]}</dd><dt>Telas liberadas</dt><dd>${ACC[S.role].length}</dd></dl>`, 'g4'));
};
