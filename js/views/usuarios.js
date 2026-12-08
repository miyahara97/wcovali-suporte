import { esc, card, grid, tabela, botaoExcel } from '../ui.js';
import { ROLE, ACC, NAV } from '../acesso.js';
import { cifraAcesso } from '../auth.js';
import { executa, acompanha } from '../acoes.js';
import motoristas from './motoristas.js';

export default (ctx) => {
  const { S, when } = ctx;
  const U = S.usuarios && S.usuarios.length ? S.usuarios : [{ login: S.login, nome: S.nome, role: S.role, ativo: true }], por = {};
  U.forEach(x => { por[x.role] = (por[x.role] || 0) + 1; });
  const rows = U.map((x, i) => `<tr><td><b>${esc(x.login)}</b></td><td>${esc(x.nome)}</td><td>${ROLE[x.role] || esc(x.role)}</td><td>${x.ativo ? '<span class="chip ok">Ativo</span>' : '<span class="chip bad">Inativo</span>'}</td><td><button type="button" class="btn xl" data-ued="${i}">Editar</button></td></tr>`);
  const form = `<div id="u-run"></div><form id="u-form" class="bsc" autocomplete="off">
    <input class="inp" name="login" placeholder="Usuário (login)" required aria-label="Usuário">
    <input class="inp" name="nome" placeholder="Nome" required aria-label="Nome">
    <select class="inp" name="role" aria-label="Perfil">${Object.entries(ROLE).map(([k, v]) => `<option value="${k}">${v}</option>`).join('')}</select>
    <input class="inp" name="senha" type="password" minlength="6" autocomplete="new-password" placeholder="Senha (vazio = manter)" aria-label="Senha">
    <label><input type="checkbox" name="ativo" checked> Ativo</label>
    <button class="btn pri xl">Salvar acesso</button> <button type="reset" class="btn xl">Novo</button></form>`;
  when('u-form', f => {
    let edit = null;
    f.onreset = () => { edit = null; f.login.readOnly = false; f.senha.placeholder = 'Senha'; f.senha.required = true; };
    f.onreset();
    document.querySelectorAll('[data-ued]').forEach(b => b.onclick = () => {
      edit = U[+b.dataset.ued];
      Object.assign(f.login, { value: edit.login, readOnly: true }); f.nome.value = edit.nome; f.role.value = edit.role; f.ativo.checked = edit.ativo;
      Object.assign(f.senha, { value: '', required: false, placeholder: 'Senha nova (vazio = manter)' });
      f.scrollIntoView({ behavior: 'smooth', block: 'center' });
    });
    f.onsubmit = async ev => {
      ev.preventDefault();
      const box = document.getElementById('u-run'); box.className = 'aviso'; box.textContent = 'Cifrando…';
      try {
        if (!edit && U.some(x => x.login === f.login.value.replace(/\s+/g, '').toLowerCase())) throw new Error('Esse usuário já existe: use Editar.');
        const u = await cifraAcesso({ login: f.login.value, nome: f.nome.value.trim(), tel: edit?.tel, role: f.role.value, ativo: f.ativo.checked, senha: f.senha.value });
        const run = await executa('acoes.yml', { pedido: JSON.stringify({ acao: 'usuarios', set: [u], por: S.login }) }, acompanha(box, 'Salvar acesso'));
        if (run?.conclusion === 'success') box.innerHTML += ' · aparece na lista no próximo login (o site publica em ~1 min).';
      } catch (e) { box.textContent = 'Salvar acesso: ' + e.message; }
    };
  });
  const perfis = ['colaborador', 'ajudante', 'motorista'];
  const matriz = tabela([['Menu'], ...perfis.map(p => [ROLE[p], 'r'])], NAV.filter(([k]) => k !== 'usuarios').map(([k, nome]) => `<tr><td>${esc(nome)}</td>${perfis.map(p => `<td class="r"><input type="checkbox" data-acc="${p}" value="${k}"${ACC[p].includes(k) ? ' checked' : ''}${k === 'avisos' ? ' disabled' : ''} aria-label="${ROLE[p]} vê ${esc(nome)}"></td>`).join('')}</tr>`), 't-acc');
  when('acc-salvar', b => {
    b.onclick = async () => {
      const box = document.getElementById('acc-run'); box.className = 'aviso'; box.textContent = 'Salvar permissões: enviando…';
      const acc = Object.fromEntries(perfis.map(p => [p, [...document.querySelectorAll(`[data-acc="${p}"]:checked`)].map(c => c.value)]));
      try {
        const run = await executa('acoes.yml', { pedido: JSON.stringify({ acao: 'permissoes', acc, por: S.login }) }, acompanha(box, 'Salvar permissões'));
        if (run?.conclusion === 'success') box.innerHTML += ' · vale no próximo acesso (o site publica em ~1 min).';
      } catch (e) { box.textContent = 'Salvar permissões: ' + e.message; }
    };
  });
  return motoristas(ctx) + grid(
    card('O que cada perfil vê', 'Administrador vê tudo. Marque os menus dos demais e salve.', '<div id="acc-run"></div>' + matriz, 'g12', '<button type="button" class="btn pri xl" id="acc-salvar">Salvar permissões</button>'),
    card('Contas de acesso ao portal', Object.entries(por).map(([r, n]) => `${n} ${ROLE[r] || r}`).join(' · '), tabela([['Usuário'], ['Nome'], ['Perfil'], ['Situação'], ['']], rows, 't-user'), 'g12', botaoExcel('t-user', 'Acessos')),
    card('Criar ou editar acesso', 'Clique em Editar na tabela ou preencha um novo. A senha é cifrada neste aparelho; só o resultado cifrado vai para a nuvem.', form, 'g12'));
};
