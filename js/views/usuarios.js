/* Motoristas e acessos: cadastro de motoristas (iMile) + contas de acesso ao portal + permissões por perfil.
   Novo motorista / novo acesso / editar / ativar e desativar: o perfil é cifrado neste aparelho e o robô só grava o resultado cifrado. */
import { esc, card, grid, tabela, botaoExcel, norm } from '../ui.js';
import { ROLE, ACC, NAV } from '../acesso.js';
import { cifraAcesso, decifra } from '../auth.js';
import { executa, acompanha } from '../acoes.js';
import { telefone } from '../report.js';
import motoristas from './motoristas.js';

const LOGIN = /^[a-z0-9._-]{3,32}$/, SENHA_MIN = 8;
const normLogin = s => String(s || '').replace(/\s+/g, '').toLowerCase();
const digitos = s => String(s || '').replace(/\D/g, '');
const foneBR = s => { const t = digitos(s); return t.length === 11 ? `(${t.slice(0, 2)}) ${t.slice(2, 7)}-${t.slice(7)}` : t.length === 10 ? `(${t.slice(0, 2)}) ${t.slice(2, 6)}-${t.slice(6)}` : t; };
const sugereLogin = nome => { const p = norm(nome).replace(/^(wcl|cwl)\s*-\s*/, '').replace(/[^a-z ]/g, '').split(' ').filter(Boolean); return p.length ? p[0] + (p.length > 1 ? '.' + p[p.length - 1] : '') : ''; };
const telas = papel => papel === 'admin' ? NAV.map(n => n[1]) : NAV.filter(n => (ACC[papel] || []).includes(n[0])).map(n => n[1]);

export default (ctx) => {
  const { S, when } = ctx;
  const U = S.usuarios && S.usuarios.length ? S.usuarios : [{ login: S.login, nome: S.nome, role: S.role, ativo: true }];
  const pend = new Set();   // acessos salvos e ainda sendo publicados no site
  let busca = '', fRole = '', edit = null, modo = 'motorista', cad = null, codigoSel = '';
  const $ = id => document.getElementById(id);

  const resumo = () => { const por = {}; U.forEach(x => { por[x.role] = (por[x.role] || 0) + 1; }); return Object.entries(por).map(([r, n]) => `${n} ${ROLE[r] || r}`).join(' · '); };
  const linhas = () => { const q = norm(busca);
    return U.filter(x => (!fRole || x.role === fRole) && (!q || norm(`${x.login} ${x.nome} ${x.tel || ''} ${ROLE[x.role] || ''}`).includes(q)))
      .sort((a, b) => String(a.nome).localeCompare(String(b.nome), 'pt-BR'))
      .map(x => `<tr><td><b>${esc(x.login)}</b>${x.codigo ? `<small class="mut">iMile ${esc(x.codigo)}</small>` : ''}</td><td>${esc(x.nome)}</td><td>${ROLE[x.role] || esc(x.role)}</td><td>${esc(foneBR(x.tel)) || '—'}</td>
        <td>${x.ativo ? '<span class="chip ok">Ativo</span>' : '<span class="chip bad">Inativo</span>'}${pend.has(x.login) ? ' <span class="chip pend">Publicando</span>' : ''}</td>
        <td class="r"><button type="button" class="btn xl" data-ued="${esc(x.login)}">Editar</button><button type="button" class="btn xl" data-utg="${esc(x.login)}">${x.ativo ? 'Desativar' : 'Ativar'}</button></td></tr>`).join('')
      || '<tr><td colspan="6" class="vazio">Nenhum acesso encontrado.</td></tr>'; };
  const repinta = () => { const t = document.querySelector('#t-user tbody'); if (t) t.innerHTML = linhas(); const r = $('u-resumo'); if (r) r.textContent = resumo(); };

  /* ---- validação (o robô confere de novo: login novo, formato e duplicidade) ---- */
  function valida(f) {
    const login = normLogin(f.login.value), nome = f.nome.value.trim(), tel = digitos(f.tel.value), senha = f.senha.value, role = f.role.value;
    if (nome.length < 3) return 'Informe o nome completo.';
    if (!edit && !LOGIN.test(login)) return 'Usuário: 3 a 32 caracteres, só letras minúsculas, números, ponto, hífen ou "_" (sem espaços).';
    if (!edit && U.some(x => x.login === login)) return `O usuário "${login}" já existe. Use Editar na lista.`;
    if (!edit) { const igual = U.find(x => norm(x.nome) === norm(nome) && x.role === role); if (igual) return `Já existe um acesso de ${ROLE[role]} com este nome (usuário "${igual.login}").`; }
    if (codigoSel) { const dono = U.find(x => x.codigo === codigoSel && x.login !== (edit && edit.login)); if (dono) return `Este motorista do iMile já tem acesso (usuário "${dono.login}").`; }
    if (tel && !/^\d{10,11}$/.test(tel)) return 'Telefone: DDD + número (10 ou 11 dígitos).';
    if (!edit && senha.length < SENHA_MIN) return `Defina uma senha de pelo menos ${SENHA_MIN} caracteres.`;
    if (edit && senha && senha.length < SENHA_MIN) return `A senha nova precisa ter pelo menos ${SENHA_MIN} caracteres.`;
    if (edit && edit.login === S.login && !f.ativo.checked) return 'Você não pode desativar o seu próprio acesso.';
    return '';
  }

  /* ---- gravação: cifra no aparelho, o robô grava e o portal confere o resultado ---- */
  async function grava(d, rotulo) {
    const box = $('u-run'); box.className = 'aviso'; box.textContent = 'Cifrando…';
    try {
      const u = await cifraAcesso(d);
      if (!d.editando) u.novo = true;   // o robô recusa se o usuário já existir (nunca sobrescreve a senha de outro acesso)
      const run = await executa('acoes.yml', { pedido: JSON.stringify({ acao: 'usuarios', set: [u], por: S.login }) }, acompanha(box, rotulo));
      if (run?.conclusion !== 'success') return false;
      const novo = { login: normLogin(d.login), nome: d.nome, tel: digitos(d.tel), codigo: d.codigo || '', role: d.role, ativo: !!d.ativo }, i = U.findIndex(x => x.login === novo.login);
      if (i < 0) U.push(novo); else U[i] = novo;
      pend.add(novo.login); setTimeout(() => { pend.delete(novo.login); repinta(); }, 90000);
      box.innerHTML += ' · já está na lista; o login vale em ~1 min (o site publica o acesso novo).';
      repinta(); return true;
    } catch (e) { box.className = 'aviso ruim'; box.textContent = rotulo + ': ' + e.message; return false; }
  }

  when('u-bar', () => {
    const dlg = $('u-dlg'), f = $('u-form');
    const permissoes = () => { $('u-perm').textContent = 'Este perfil vê: ' + (telas(f.role.value).join(', ') || 'só Avisos') + '. (Editável em "O que cada perfil vê".)'; };
    f.role.onchange = permissoes;
    const carregaCadastro = async () => {
      if (!cad) { try { cad = (await decifra('data/motoristas.json')).motoristas.filter(m => m.ativo !== false); } catch (e) { cad = []; } $('u-mots').innerHTML = cad.map(m => `<option value="${esc(m.nome)}">`).join(''); }
      if (edit?.codigo) $('u-vinc').value = cad.find(m => m.codigo === edit.codigo)?.nome || '';
    };
    function abre(quem, x) {
      edit = x || null; modo = quem; codigoSel = x?.codigo || ''; f.reset(); $('u-err').textContent = ''; f.login.dataset.manual = '';
      $('u-tit').textContent = x ? `Editar acesso: ${x.nome}` : quem === 'motorista' ? 'Novo motorista' : 'Novo acesso';
      $('u-sub').textContent = x ? 'Deixe a senha em branco para mantê-la.' : quem === 'motorista' ? 'Cria o acesso do motorista ao portal (perfil Motorista).' : 'Cria um acesso ao portal com o perfil escolhido.';
      f.login.readOnly = !!x; f.login.value = x ? x.login : ''; f.nome.value = x ? x.nome : ''; f.tel.value = x ? foneBR(x.tel) : '';
      f.role.value = x ? x.role : quem === 'motorista' ? 'motorista' : 'colaborador'; f.role.disabled = !x && quem === 'motorista';
      f.ativo.checked = x ? x.ativo : true; f.senha.value = ''; $('u-senha-d').textContent = x ? '(vazio = manter a atual)' : `(mínimo ${SENHA_MIN} caracteres) *`;
      $('u-vinc').value = ''; $('u-vl').hidden = !(quem === 'motorista' || x?.role === 'motorista');
      permissoes(); dlg.showModal(); ($('u-vl').hidden || x ? f.nome : $('u-vinc')).focus(); carregaCadastro();
    }
    $('u-novo-m').onclick = () => abre('motorista');
    $('u-novo').onclick = () => abre('acesso');
    /* vincular ao cadastro do iMile: preenche nome, telefone e uma sugestão de usuário */
    $('u-vinc').onchange = e => {
      const m = (cad || []).find(x => norm(x.nome) === norm(e.target.value));
      codigoSel = m ? m.codigo : (edit?.codigo || '');
      if (!m) return;
      f.nome.value = m.nome; f.tel.value = foneBR(telefone(m)); if (!edit && !f.login.dataset.manual) f.login.value = sugereLogin(m.nome);
    };
    f.nome.oninput = () => { if (!edit && !f.login.dataset.manual) f.login.value = sugereLogin(f.nome.value); };
    f.login.oninput = () => { f.login.dataset.manual = '1'; };
    f.tel.onblur = () => { f.tel.value = foneBR(f.tel.value); };
    f.onsubmit = async ev => {
      ev.preventDefault();
      const err = valida(f); $('u-err').textContent = err; if (err) return;
      const d = { login: f.login.value, nome: f.nome.value.trim(), tel: f.tel.value, codigo: codigoSel, role: f.role.value, ativo: f.ativo.checked, senha: f.senha.value, editando: !!edit };
      dlg.close(); await grava(d, modo === 'motorista' && !edit ? 'Novo motorista' : 'Salvar acesso');
    };
    $('t-user').onclick = async e => {
      const be = e.target.closest('[data-ued]'), bt = e.target.closest('[data-utg]'), x = U.find(u => u.login === (be || bt)?.dataset[be ? 'ued' : 'utg']);
      if (!x) return;
      if (be) return abre(x.role === 'motorista' ? 'motorista' : 'acesso', x);
      if (x.login === S.login && x.ativo) return alert('Você não pode desativar o seu próprio acesso.');
      if (x.ativo && !confirm(`Desativar o acesso de ${x.nome}? Ele não conseguirá mais entrar no portal.`)) return;
      await grava({ login: x.login, nome: x.nome, tel: x.tel, codigo: x.codigo, role: x.role, ativo: !x.ativo, senha: '', editando: true }, x.ativo ? 'Desativar acesso' : 'Ativar acesso');
    };
    let t; $('u-bs').oninput = e => { clearTimeout(t); t = setTimeout(() => { busca = e.target.value; repinta(); }, 200); };
    $('u-fr').onchange = e => { fRole = e.target.value; repinta(); };
  });

  const perfis = ['colaborador', 'ajudante', 'motorista'];
  const matriz = tabela([['Menu'], ...perfis.map(p => [ROLE[p], 'r'])], NAV.filter(([k]) => k !== 'usuarios').map(([k, nome]) => `<tr><td>${esc(nome)}</td>${perfis.map(p => `<td class="r"><input type="checkbox" data-acc="${p}" value="${k}"${ACC[p].includes(k) ? ' checked' : ''}${k === 'avisos' ? ' disabled' : ''} aria-label="${ROLE[p]} vê ${esc(nome)}"></td>`).join('')}</tr>`), 't-acc');
  when('acc-salvar', b => {
    b.onclick = async () => {
      const box = $('acc-run'); box.className = 'aviso'; box.textContent = 'Salvar permissões: enviando…';
      const acc = Object.fromEntries(perfis.map(p => [p, [...document.querySelectorAll(`[data-acc="${p}"]:checked`)].map(c => c.value)]));
      try {
        const run = await executa('acoes.yml', { pedido: JSON.stringify({ acao: 'permissoes', acc, por: S.login }) }, acompanha(box, 'Salvar permissões'));
        if (run?.conclusion === 'success') box.innerHTML += ' · vale no próximo acesso (o site publica em ~1 min).';
      } catch (e) { box.className = 'aviso ruim'; box.textContent = 'Salvar permissões: ' + e.message; }
    };
  });

  const dialogo = `<dialog id="u-dlg" class="dlg" aria-labelledby="u-tit"><form method="dialog" id="u-form" novalidate autocomplete="off">
    <header><div><h3 id="u-tit"></h3><p id="u-sub"></p></div><button class="btn xl" value="x" aria-label="Fechar">✕</button></header>
    <label id="u-vl">Vincular ao motorista do iMile (opcional)<input class="inp" id="u-vinc" list="u-mots" placeholder="Digite o nome para preencher os dados…" autocomplete="off"></label><datalist id="u-mots"></datalist>
    <div class="row2"><label>Nome completo *<input class="inp" name="nome" required maxlength="80"></label><label>Telefone / WhatsApp<input class="inp" name="tel" inputmode="tel" placeholder="(11) 90000-0000" maxlength="16"></label></div>
    <div class="row2"><label>Usuário (login) *<input class="inp" name="login" required maxlength="32" autocapitalize="none" spellcheck="false" placeholder="nome.sobrenome"></label>
      <label>Perfil de acesso *<select class="inp" name="role">${Object.entries(ROLE).map(([k, v]) => `<option value="${k}">${v}</option>`).join('')}</select></label></div>
    <label>Senha <span id="u-senha-d"></span><input class="inp" name="senha" type="password" autocomplete="new-password" maxlength="64"></label>
    <p class="mut" id="u-perm"></p>
    <label class="ck"><input type="checkbox" name="ativo" checked> Acesso ativo</label>
    <div class="err" id="u-err" role="alert"></div>
    <footer><button class="btn" value="x">Cancelar</button><button class="btn pri" type="submit">Salvar acesso</button></footer></form></dialog>`;

  const barra = `<div class="cad-bar" id="u-bar"><button type="button" class="btn pri" id="u-novo-m">＋ Novo motorista</button><button type="button" class="btn" id="u-novo">＋ Novo acesso (outro perfil)</button>
    <span class="mut">Motorista cadastrado no iMile? Use "Novo motorista" e vincule pelo nome.</span></div><div id="u-run"></div>${dialogo}`;
  const filtro = `<div class="cad-bar"><input id="u-bs" class="inp" placeholder="Buscar usuário, nome ou telefone…" aria-label="Buscar acesso"><select id="u-fr" class="inp" aria-label="Filtrar por perfil"><option value="">Todos os perfis</option>${Object.entries(ROLE).map(([k, v]) => `<option value="${k}">${v}</option>`).join('')}</select></div>`;
  return barra + motoristas(ctx) + grid(
    card('O que cada perfil vê', 'Administrador vê tudo. Marque os menus dos demais e salve.', '<div id="acc-run"></div>' + matriz, 'g12', '<button type="button" class="btn pri xl" id="acc-salvar">Salvar permissões</button>'),
    card('Contas de acesso ao portal', `<span id="u-resumo">${resumo()}</span>`, filtro + tabela([['Usuário'], ['Nome'], ['Perfil'], ['Telefone'], ['Situação'], ['']], [linhas()], 't-user'), 'g12', botaoExcel('t-user', 'Acessos')));
};
