/* Telas do portal e quem pode abrir cada uma (a proteção real dos dados é a cifra: sem a senha não há como abri-los). */
export const NAV = [['visao', 'Visão geral'], ['operacao', 'Operação'], ['rotas', 'Rotas'], ['validacao', 'Validação de rota'], ['performance', 'Performance'], ['forecast', 'Previsão'], ['clientes', 'Clientes'], ['financeiro', 'Financeiro'], ['equipe', 'Equipe'], ['ocorrencias', 'Ocorrências'], ['avisos', 'Avisos'], ['usuarios', 'Acessos']];
export const ACC = {
  admin: NAV.map(x => x[0]),
  colaborador: ['visao', 'operacao', 'rotas', 'validacao', 'performance', 'forecast', 'clientes', 'equipe', 'ocorrencias', 'avisos'],
  ajudante: ['operacao', 'equipe', 'avisos'],
  motorista: ['performance', 'avisos'],
};
export const ROLE = { admin: 'Administrador', colaborador: 'Colaborador', ajudante: 'Ajudante', motorista: 'Motorista' };
