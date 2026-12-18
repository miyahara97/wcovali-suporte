/* Casca do portal: menu lateral, barra superior e carregamento de cada tela sob demanda (import dinâmico). */
import { NAV, ACC, ROLE, GRUPO } from './acesso.js';
import { $, esc, icone, paleta, exporta } from './ui.js';
import { limpa } from './charts.js';
import { indiceDados } from './coleta.js';
import { ATUALIZA_MIN } from './config.js';
import * as auth from './auth.js';
import { padraoPeriodo } from './filtros.js';

let S, view, anterior = null, seq = 0, post = [], versaoDados = null;
const permitidas = () => ACC[S.role] || ['avisos'];
const titulo = k => NAV.find(n => n[0] === k)[1];
const br = d => d.slice(8) + '/' + d.slice(5, 7);
const quando = iso => { const d = new Date(iso); return d.toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' }) + ' ' + d.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' }); };
let ultimoDs = null;

/* as telas avisam quando os dados foram atualizados pela última vez */
function proximaAtualizacao(agora = Date.now()) {
  const d = new Date(agora - 3 * 3600e3);
  d.setUTCSeconds(0, 0);
  for (let i = 0; i < 4 * 1440; i++) {
    d.setUTCMinutes(d.getUTCMinutes() + 1);
    const dia = d.getUTCDay(), h = d.getUTCHours(), m = d.getUTCMinutes();
    if ((dia !== 1 && h === 0 && m === 7) || (dia && (m === 7 || m === 37) && h >= 7 && h <= (dia === 6 ? 19 : 22))) return d.toISOString();
  }
  return '';
}

const atualizado = ds => {
  ultimoDs = ds;
  const e = $('#upd'); if (!e) return;
  if (ds.demo) { e.textContent = 'Dados de demonstração'; e.parentElement.dataset.s = 'demo'; return; }
  const ix = ds.indice || {}, ref = ix.sucesso || ds.atualizado, idade = (Date.now() - new Date(ref)) / 60000;
  const prox = proximaAtualizacao(), hojeBr = new Date(Date.now() - 3 * 3600e3).toISOString().slice(0, 10);
  e.textContent = `Última atualização ${quando(ref)} · próxima prevista ${prox.startsWith(hojeBr) ? '' : br(prox.slice(0, 10)) + ' '}${prox.slice(11, 16)}`;
  e.parentElement.dataset.s = idade <= 45 ? 'ok' : idade <= 120 ? 'warn' : 'bad';
};

/* Toda tabela: clicar no título ordena (A-Z, de novo Z-A), sem seta. A ordem escolhida volta quando a tela redesenha
   a tabela (achada pelo id do contêiner + coluna). ponytail: ordena só as linhas já desenhadas ("Mostrar mais" fica de fora). */
const ORD = new Map(), txt = (tr, i) => tr.children[i]?.textContent.trim() || '';
const num = v => /^[-+−]?[\d.]+(,\d+)?%?$/.test(v) ? +v.replace(/[.%]/g, '').replace(',', '.').replace('−', '-') : NaN;
function ordenaTab(tb, i, dir) {
  const rs = [...tb.rows].filter(r => r.children.length > i);
  rs.sort((a, b) => { const x = txt(a, i), y = txt(b, i), nx = num(x), ny = num(y);
    return dir * (!isNaN(nx) && !isNaN(ny) ? nx - ny : x.localeCompare(y, 'pt-BR', { numeric: true, sensitivity: 'base' })); });
  tb.append(...rs, ...[...tb.rows].filter(r => !rs.includes(r)));
}
const idTab = t => (t.closest('[id]')?.id || '') + ':' + [...document.querySelectorAll('table')].indexOf(t);
document.addEventListener('click', e => {
  const th = e.target.closest('thead th'); if (!th || th.querySelector('input,button,select') || e.target.closest('input,button,select')) return;
  const t = th.closest('table'), tb = t.tBodies[0]; if (!tb) return;
  const k = t.closest('[id]')?.id || idTab(t), o = ORD.get(k), dir = o && o.i === th.cellIndex ? -o.dir : 1;
  ORD.set(k, { i: th.cellIndex, dir }); ordenaTab(tb, th.cellIndex, dir);
});
/* Celular: cada linha de tabela vira um cartão "rótulo: valor" (o rótulo vem do cabeçalho da coluna; o CSS está em app.css).
   Só trabalha em tela estreita; linhas já rotuladas são puladas. */
const estreito = matchMedia('(max-width:700px)');
function rotula() {
  if (!estreito.matches) return;
  for (const t of document.querySelectorAll('#view .tw table')) {
    const h = [...t.querySelectorAll('thead th')].map(x => x.textContent.trim()); if (!h.length || !t.tBodies[0]) continue;
    for (const tr of t.tBodies[0].rows) if (!tr.dataset.r) { tr.dataset.r = 1; [...tr.cells].forEach((c, i) => { if (!c.dataset.l && c.colSpan < 2 && h[i]) c.dataset.l = h[i]; }); }
  }
}
estreito.addEventListener('change', rotula);
new MutationObserver(() => { rotula(); for (const [k, o] of ORD) { const t = document.getElementById(k)?.querySelector('table'); if (t?.tBodies[0] && t.dataset.ord !== String(t.tBodies[0].rows.length) + o.i + o.dir) { t.dataset.ord = String(t.tBodies[0].rows.length) + o.i + o.dir; ordenaTab(t.tBodies[0], o.i, o.dir); } } })
  .observe(document.body, { childList: true, subtree: true });

export function inicia(sessao) {
  S = sessao;
  S.sellers = auth.sellers();
  const app = $('#app');
  app.innerHTML = `<a class="skip" href="#view">Pular para o conteúdo</a>
<aside class="rail" aria-label="Navegação"><img class="rail-logo" src="assets/icone.webp" alt="WCOVALI" width="40" height="40"><nav>${NAV.filter(n => permitidas().includes(n[0])).map((n, i, a) => { const novo = !i || GRUPO[a[i - 1][0]] !== GRUPO[n[0]];
    return (novo ? `<small class="rail-gl">${GRUPO[n[0]]}</small>` : '') + `<button data-v="${n[0]}" title="${n[1]}"${novo && i ? ' class="g-ini"' : ''}>${icone(n[0])}<span>${n[1]}</span></button>`; }).join('')}</nav></aside>
<div class="main"><header class="top"><div><div class="kicker">Torre de controle · ${esc(ROLE[S.role])}</div><h1 id="ttl"></h1></div>
<div class="top-r"><span class="upd"><i></i><span id="upd">Carregando…</span></span>
<div class="usr"><span class="av">${esc(S.login.slice(0, 1).toUpperCase())}</span><b>${esc(S.login)}</b><button class="btn" id="sair">Sair</button></div></div></header>
<main id="view" tabindex="-1"></main></div>`;
  $('#login').hidden = true; app.hidden = false;
  const tema = $('#tema-btn'); if (tema) $('.top-r').prepend(tema);   // botão de tema discreto no cabeçalho

  $('.rail nav').onclick = e => { const b = e.target.closest('[data-v]'); if (b && b.dataset.v !== view) location.hash = b.dataset.v; };
  $('#view').addEventListener('click', e => { const b = e.target.closest('[data-xlsx]'); if (b) exporta(b.dataset.xlsx, b.dataset.nome || document.title.split(' | ')[0]); });
  $('#sair').onclick = () => { auth.sai(); location.reload(); };
  addEventListener('hashchange', vai);
  indiceDados().then(ix => atualizado({ demo: ix.demo, indice: ix, atualizado: ix.atualizado }));
  document.addEventListener('wc-tema', desenha);
  /* confere se o robô publicou dados novos; se sim, a tela se refaz sozinha */
  setInterval(async () => { if (document.hidden) return; const ix = await indiceDados(); if (versaoDados !== null && ix.atualizado !== versaoDados) renova(); versaoDados = ix.atualizado; }, ATUALIZA_MIN * 60000);
  indiceDados().then(ix => { versaoDados = ix.atualizado; });
  setInterval(() => { if (ultimoDs) atualizado(ultimoDs); }, 60000);
  vai();
}

function vai() {
  const k = location.hash.slice(1), ok = permitidas();
  const alvo = ok.includes(k) ? k : ok[0];
  if (alvo !== k) history.replaceState(null, '', '#' + alvo);
  if (alvo === view) return;
  view = alvo;
  padraoPeriodo(view === 'performance' ? 'hoje' : 'semana');
  document.querySelectorAll('.rail [data-v]').forEach(b => { if (b.dataset.v === view) b.setAttribute('aria-current', 'page'); else b.removeAttribute('aria-current'); });
  $('#ttl').textContent = titulo(view);
  document.title = titulo(view) + ' | Área do Funcionário · WCOVALI';
  scrollTo(0, 0);
  desenha();
}

async function renova() {
  if (anterior?.atualiza) return anterior.atualiza();
  const v = $('#view'), foto = v.cloneNode(true), y = scrollY, fim = Date.now() + 8000;
  foto.removeAttribute('id'); foto.className = 'foto';
  v.after(foto); v.classList.add('oculto');
  await desenha();
  while (Date.now() < fim && v.querySelector('.vazio')?.textContent.startsWith('Carregando')) await new Promise(r => setTimeout(r, 100));
  foto.remove(); v.classList.remove('oculto'); scrollTo(0, y);
}

async function desenha() {
  const meu = ++seq, k = view;
  let mod;
  try { mod = await import(`./views/${k}.js`); } catch (e) { if (meu === seq) $('#view').innerHTML = '<p class="vazio">Não foi possível carregar esta tela. Verifique a conexão e recarregue a página.</p>'; return; }
  if (meu !== seq) return;
  if (anterior && anterior.sai) anterior.sai();
  anterior = mod;
  limpa(); post = [];
  const ctx = { S, C: paleta(), atualizado, when: (id, fn) => post.push(() => { const el = document.getElementById(id); if (el) fn(el); }), depois: fn => post.push(fn) };
  let html;
  try { html = await mod.default(ctx); } catch (e) { if (meu === seq) $('#view').innerHTML = '<p class="vazio">Não foi possível montar esta tela. Recarregue a página.</p>'; return; }
  if (meu !== seq) return;
  $('#view').innerHTML = html;
  post.forEach(fn => fn());
}
