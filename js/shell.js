/* Casca do portal: menu lateral, barra superior e carregamento de cada tela sob demanda (import dinâmico). */
import { NAV, ACC, ROLE } from './acesso.js';
import { $, esc, icone, paleta } from './ui.js';
import { limpa } from './charts.js';
import * as auth from './auth.js';

const atualizado = new Date().toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' });
let S, view, N = 14, anterior = null, seq = 0, post = [];
const permitidas = () => ACC[S.role] || ['avisos'];
const titulo = k => NAV.find(n => n[0] === k)[1];

export function inicia(sessao) {
  S = sessao;
  S.sellers = auth.sellers();
  const app = $('#app');
  app.innerHTML = `<a class="skip" href="#view">Pular para o conteúdo</a>
<aside class="rail" aria-label="Navegação"><img class="rail-logo" src="/assets/icone.webp" alt="WCOVALI" width="44" height="44"><nav>${NAV.filter(n => permitidas().includes(n[0])).map(n => `<button data-v="${n[0]}">${icone(n[0])}<span>${n[1]}</span></button>`).join('')}</nav></aside>
<div class="main"><header class="top"><div><div class="kicker">Torre de controle · ${esc(ROLE[S.role])}</div><h1 id="ttl"></h1></div>
<div class="top-r"><div class="seg" id="seg" role="group" aria-label="Período" hidden>${[7, 14, 30].map(n => `<button data-n="${n}" aria-pressed="${n === N}">${n} dias</button>`).join('')}</div>
<span class="upd"><i></i>Atualizado ${atualizado}</span>
<div class="usr"><span class="av">${esc(S.nome.slice(0, 1))}</span><div><b>${esc(S.nome)}</b><small>${esc(S.login)}</small></div><button class="btn" id="sair">Sair</button></div></div></header>
<main id="view" tabindex="-1"></main></div>`;
  $('#login').hidden = true; app.hidden = false;

  /* um listener por região, em vez de um por botão */
  $('.rail nav').onclick = e => { const b = e.target.closest('[data-v]'); if (b && b.dataset.v !== view) location.hash = b.dataset.v; };
  $('#seg').onclick = e => {
    const b = e.target.closest('[data-n]'); if (!b || +b.dataset.n === N) return;
    N = +b.dataset.n; $('#seg').querySelectorAll('button').forEach(x => x.setAttribute('aria-pressed', String(+x.dataset.n === N))); desenha();
  };
  $('#sair').onclick = () => { auth.sai(); location.reload(); };
  addEventListener('hashchange', vai);
  document.addEventListener('wc-tema', desenha);
  vai();
}

function vai() {
  const k = location.hash.slice(1), ok = permitidas();
  const alvo = ok.includes(k) ? k : ok[0];
  if (alvo !== k) { history.replaceState(null, '', '#' + alvo); }
  if (alvo === view) return;
  view = alvo;
  document.querySelectorAll('.rail [data-v]').forEach(b => { if (b.dataset.v === view) b.setAttribute('aria-current', 'page'); else b.removeAttribute('aria-current'); });
  $('#ttl').textContent = titulo(view);
  document.title = titulo(view) + ' | Área do Funcionário · WCOVALI';
  $('#seg').hidden = view !== 'visao';
  scrollTo(0, 0);
  desenha();
}

async function desenha() {
  const meu = ++seq, k = view;
  let mod;
  try { mod = await import(`./views/${k}.js`); } catch (e) { if (meu === seq) $('#view').innerHTML = '<p class="vazio">Não foi possível carregar esta tela. Verifique a conexão e recarregue a página.</p>'; return; }
  if (meu !== seq) return;
  if (anterior && anterior !== mod && anterior.sai) anterior.sai();
  anterior = mod;
  limpa(); post = [];
  const ctx = { S, N, C: paleta(), when: (id, fn) => post.push(() => { const el = document.getElementById(id); if (el) fn(el); }), depois: fn => post.push(fn) };
  $('#view').innerHTML = mod.default(ctx);
  post.forEach(fn => fn());
}
