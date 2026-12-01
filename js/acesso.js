/* Telas do portal e quem pode abrir cada uma (a proteção real dos dados é a cifra: sem a senha não há como abri-los). */
export const NAV = [['visao', 'Visão geral'], ['rotas', 'Rotas'], ['coletas', 'Coletas'], ['forecast', 'Previsão'], ['financeiro', 'Financeiro'], ['avisos', 'Avisos'], ['usuarios', 'Acessos']];
export const ACC = {
  admin: NAV.map(x => x[0]),
  colaborador: ['visao', 'rotas', 'coletas', 'forecast', 'avisos'],
  ajudante: ['avisos'],
  motorista: ['avisos'],
};
export const ROLE = { admin: 'Administrador', colaborador: 'Colaborador', ajudante: 'Ajudante', motorista: 'Motorista' };
