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

/* Versão nova publicada? O GitHub Pages deixa o navegador reusar os arquivos por 10 min. 5 s após abrir, revalida os .js/.css
   já carregados (304 quando nada mudou); se o ETag de algum mudou desde a última visita, o cache já foi renovado e a página recarrega uma vez. */
setTimeout(async () => {
  const ant = JSON.parse(localStorage.getItem('wc_etags') || '{}'), novo = {};
  const urls = performance.getEntriesByType('resource').map(r => r.name).filter(u => u.startsWith(location.origin) && /\.(js|css)$/.test(new URL(u).pathname));
  let mudou = false;
  for (const u of new Set([location.href.split('#')[0], ...urls])) {
    const e = await fetch(u, { cache: 'no-cache' }).then(r => r.headers.get('etag'), () => null);
    if (e) { novo[u] = e; if (ant[u] && ant[u] !== e) mudou = true; }
  }
  localStorage.setItem('wc_etags', JSON.stringify({ ...ant, ...novo }));
  const assina = JSON.stringify(novo);   // recarrega de novo só se a versão vista mudou (publicação pega no meio); nunca em loop pela mesma
  if (mudou && sessionStorage.getItem('wc_recarga') !== assina) { sessionStorage.setItem('wc_recarga', assina); location.reload(); }
}, 5000);
