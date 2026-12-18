/* Telas do portal e quem pode abrir cada uma (a proteção real dos dados é a cifra: sem a senha não há como abri-los). */
export const NAV = [['visao', 'Visão geral'], ['coletas', 'Coletas'], ['performance', 'Performance'], ['forecast', 'Forecast – Atribuição'], ['roteirizacao', 'Roteirização'], ['financeiro', 'Financeiro'], ['avisos', 'Avisos'], ['usuarios', 'Motoristas e acessos']];
/* contexto de cada tela: o menu lateral separa as telas por grupo */
export const GRUPO = { visao: 'Operação', coletas: 'Operação', performance: 'Operação', forecast: 'Planejamento', roteirizacao: 'Planejamento', financeiro: 'Gestão', avisos: 'Gestão', usuarios: 'Gestão' };
export const ACC = {
  admin: NAV.map(x => x[0]),
  colaborador: ['visao', 'coletas', 'performance', 'avisos'],
  ajudante: ['avisos'],
  motorista: ['avisos'],
};
export const ROLE = { admin: 'Administrador', colaborador: 'Colaborador', ajudante: 'Ajudante', motorista: 'Motorista' };
try { const r = await fetch('data/users.json', { cache: 'no-store' }); const { acc } = await r.json(); for (const [papel, telas] of Object.entries(acc || {})) if (papel !== 'admin' && ACC[papel]) ACC[papel] = [...new Set([...telas, 'avisos'])]; } catch (e) { /* sem regras salvas: vale o padrao */ }
