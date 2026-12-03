/* Entrada do portal: só o login é carregado de início. O restante (casca, telas, gráficos, mapa) vem depois do acesso. */
import * as auth from './auth.js';

const $ = s => document.querySelector(s);
const inicia = s => import('./shell.js').then(m => m.inicia(s));

function login() {
  const form = $('#lf'), msg = $('#msg'), go = $('#go'), u = $('#u'), p = $('#p');
  $('#login').hidden = false;
  $('#eye').onclick = () => { p.type = p.type === 'password' ? 'text' : 'password'; };
  form.onsubmit = async e => {
    e.preventDefault();
    msg.textContent = ''; go.disabled = true; go.textContent = 'Verificando…';
    try { const s = await auth.entrar(u.value, p.value); await inicia(s); }
    catch (x) {
      msg.textContent = x.message === 'bloq' ? `Muitas tentativas. Tente novamente em ${x.min} min.` : x.message === 'rede' ? 'Sem conexão. Tente novamente.' : x.message === 'cred' ? 'Usuário ou senha incorretos.' : 'Não foi possível abrir o portal. Recarregue a página.';
      go.disabled = false; go.textContent = 'Entrar';
    }
  };
  u.focus();
}

const s = auth.sessao();
if (s) inicia(s); else auth.entrarAberto().then(inicia).catch(login);   // sem senha; se a chave não estiver publicada, volta ao login
