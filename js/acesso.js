/* Telas do portal e quem pode abrir cada uma (a proteção real dos dados é a cifra: sem a senha não há como abri-los). */
export const NAV = [['visao', 'Visão geral'], ['coletas', 'Coletas'], ['rotas', 'Rotas'], ['performance', 'Performance'], ['forecast', 'Forecast – Atribuição'], ['roteirizacao', 'Roteirização'], ['motoristas', 'Motoristas'], ['financeiro', 'Financeiro'], ['avisos', 'Avisos'], ['usuarios', 'Acessos']];
export const ACC = {
  admin: NAV.map(x => x[0]),
  colaborador: ['visao', 'coletas', 'rotas', 'performance', 'avisos'],
  ajudante: ['avisos'],
  motorista: ['avisos'],
};
export const ROLE = { admin: 'Administrador', colaborador: 'Colaborador', ajudante: 'Ajudante', motorista: 'Motorista' };
