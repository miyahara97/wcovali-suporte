/* Barra de filtros compartilhada entre as telas: período (calendário + atalhos) e listas com busca. O estado vale para todas. */
import { esc } from './ui.js';
import { iso, addDias, paraData, hoje } from './coleta.js';

export const F = { ini: intervalo('semana')[0], fim: hoje(), preset: 'semana', motoristas: new Set(), sellers: new Set(), cidades: new Set(), bairros: new Set(), regioes: new Set(), clientes: new Set(), enderecos: new Set(), coletor: new Set(), descarregou: new Set(), situacao: new Set(), status: new Set(), prioridades: new Set(), horas: new Set() };
const ROTULO = { hoje: 'Hoje', ontem: 'Ontem', semana: 'Esta semana', ult7: 'Últimos 7 dias', ult30: 'Últimos 30 dias', q1: '1ª quinzena', q2: '2ª quinzena', mes: 'Este mês', mespassado: 'Mês passado', custom: 'Período' };
/* mesmo conjunto de filtros em todas as telas (Previsão e Visão geral sem período: são do futuro / de hoje) */
export const CAMPOS_TODOS = ['periodo', 'motoristas', 'sellers', 'cidades', 'bairros', 'regioes', 'clientes'];
const LISTAS = { motoristas: 'Motorista', sellers: 'Seller', cidades: 'Cidade', bairros: 'Bairro', regioes: 'Região', clientes: 'Cliente', enderecos: 'Endereço', coletor: 'Quem coletou', descarregou: 'Descarregado', situacao: 'Situação', status: 'Status', prioridades: 'Prioridade', horas: 'Hora' };
const MESES = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];
const br = s => s.slice(8) + '/' + s.slice(5, 7);
const ICO = '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="5" width="18" height="16" rx="2"/><path d="M3 10h18M8 3v4M16 3v4"/></svg>';

export function intervalo(p) {
  const h = hoje(), d = paraData(h), seg = addDias(h, -((d.getDay() + 6) % 7));
  if (p === 'ontem') return [addDias(h, -1), addDias(h, -1)];
  if (p === 'semana') return [seg, h];
  if (p === 'ult7') return [addDias(h, -6), h];
  if (p === 'ult30') return [addDias(h, -29), h];
  if (p === 'mes') return [h.slice(0, 8) + '01', h];
  if (p === 'q1') return [h.slice(0, 8) + '01', h.slice(8) < '15' ? h : h.slice(0, 8) + '15'];
  if (p === 'q2') { if (h.slice(8) >= '16') return [h.slice(0, 8) + '16', h]; const u = addDias(h.slice(0, 8) + '01', -1); return [u.slice(0, 8) + '16', u]; }   // antes do dia 16: 2ª quinzena do mês passado
  if (p === 'mespassado') { const u = addDias(h.slice(0, 8) + '01', -1); return [u.slice(0, 8) + '01', u]; }
  return [h, h];
}
export const rotuloPeriodo = () => (F.preset === 'custom' ? '' : ROTULO[F.preset] + ' · ') + (F.ini === F.fim ? br(F.ini) : br(F.ini) + ' – ' + br(F.fim));

/* ---- estado: algum filtro fora do padrão? o botão "Limpar filtros" aparece e volta tudo ao padrão (período = esta semana) ---- */
let padrao = 'semana';
const aplica = p => { F.preset = p; [F.ini, F.fim] = intervalo(p); };
export function padraoPeriodo(p) { if (F.preset === padrao) aplica(p); padrao = p; }
export const filtrado = campos => campos.some(k => k === 'periodo' ? F.preset !== padrao : F[k].size > 0);
export function limpaFiltros(campos) {
  for (const k of campos) { if (k === 'periodo') aplica(padrao); else F[k].clear(); }
}

/* ---- HTML ---- */
function htmlLista(k, itens) {
  const lbl = LISTAS[k];
  return `<div class="fl" data-f="${k}"><button type="button" class="fl-b" aria-haspopup="true" aria-expanded="false"><span>${lbl}</span><i class="fl-n" hidden></i></button>
<div class="fl-p" hidden><input class="inp fl-q" placeholder="Buscar ${lbl.toLowerCase()}…" aria-label="Buscar ${lbl.toLowerCase()}"><div class="fl-l">${itens.map(o => { const v = typeof o === 'string' ? o : o.v, t = typeof o === 'string' ? o : o.t; return `<label><input type="checkbox" value="${esc(v)}"><span>${esc(t)}</span></label>`; }).join('')}</div><div class="fl-a"><button type="button" class="btn" data-act="limpa">Limpar</button></div></div></div>`;
}
/* campos: ['periodo','motoristas',...]; opc: { motoristas:[...], sellers:[{v,t}], cidades, bairros, clientes } */
export function barraFiltros(campos, opc) {
  return `<div class="fbar" role="group" aria-label="Filtros">${campos.map(k => k === 'periodo'
    ? `<div class="fl" data-f="periodo"><button type="button" class="fl-b" aria-haspopup="dialog" aria-expanded="false">${ICO}<span>${rotuloPeriodo()}</span></button><div class="fl-p fl-cal" hidden></div></div>`
    : htmlLista(k, opc[k] || [])).join('')}<button type="button" class="btn fl-clr" id="fl-clr" hidden>Limpar filtros</button></div>`;
}

/* ---- calendário ---- */
function desenhaCal(el, st) {
  const [ano, mes] = st.mes.split('-').map(Number), prim = new Date(ano, mes - 1, 1, 12), nDias = new Date(ano, mes, 0).getDate(), h = hoje();
  const dias = []; for (let i = 0; i < prim.getDay(); i++) dias.push('<span></span>');
  for (let n = 1; n <= nDias; n++) {
    const d = `${st.mes}-${String(n).padStart(2, '0')}`, a = st.a || F.ini, b = st.a ? st.a : F.fim, lo = a < b ? a : b, hi = a < b ? b : a;
    const cls = [d === h ? 'hj' : '', d >= lo && d <= hi ? 'in' : '', d === lo ? 'ini' : '', d === hi ? 'fim' : ''].join(' ');
    dias.push(`<button type="button" class="${cls}" data-d="${d}" ${d > h ? 'disabled' : ''}>${n}</button>`);
  }
  const atalhos = Object.entries(ROTULO).filter(([k]) => k !== 'custom').map(([k, t]) => `<button type="button" class="${F.preset === k ? 'on' : ''}" data-p="${k}">${t}</button>`).join('');
  el.innerHTML = `<div class="cal-at">${atalhos}</div><div class="cal"><div class="cal-h"><button type="button" data-nav="-1" aria-label="Mês anterior">‹</button><b>${MESES[mes - 1]} ${ano}</b><button type="button" data-nav="1" aria-label="Próximo mês">›</button></div>
<div class="cal-g"><span>D</span><span>S</span><span>T</span><span>Q</span><span>Q</span><span>S</span><span>S</span>${dias.join('')}</div><p class="cal-d">${st.a ? 'Escolha a data final' : 'Escolha a data inicial'}</p></div>`;
}

/* ---- ligação ---- */
export function ligaFiltros(root, campos, onChange) {
  const bar = root.querySelector('.fbar'); if (!bar) return () => {};
  const fecha = () => bar.querySelectorAll('.fl-p:not([hidden])').forEach(p => { p.hidden = true; p.parentElement.querySelector('.fl-b').setAttribute('aria-expanded', 'false'); });
  const rotulos = () => {
    bar.querySelectorAll('.fl[data-f]').forEach(fl => {
      const k = fl.dataset.f; if (k === 'periodo') { fl.querySelector('.fl-b span').textContent = rotuloPeriodo(); return; }
      const n = F[k].size, i = fl.querySelector('.fl-n'); i.hidden = !n; i.textContent = n; fl.querySelector('.fl-b').classList.toggle('on', n > 0);
    });
    bar.querySelector('#fl-clr').hidden = !filtrado(campos);
  };
  const muda = () => { rotulos(); onChange(); };
  bar.querySelectorAll('.fl[data-f]:not([data-f=periodo])').forEach(fl => fl.querySelectorAll('input[type=checkbox]').forEach(c => { c.checked = F[fl.dataset.f].has(c.value); }));
  rotulos();
  let cal = { mes: F.fim.slice(0, 7), a: null };
  bar.addEventListener('click', e => {
    const t = e.target, fl = t.closest('.fl');
    if (t.closest('.fl-b')) {
      const p = fl.querySelector('.fl-p'), abrir = p.hidden; fecha(); p.hidden = !abrir; fl.querySelector('.fl-b').setAttribute('aria-expanded', String(abrir));
      if (abrir && fl.dataset.f === 'periodo') { cal = { mes: F.fim.slice(0, 7), a: null }; desenhaCal(p, cal); }
      if (abrir) { const r = fl.getBoundingClientRect(); p.style.top = r.bottom + 4 + 'px'; p.style.left = Math.max(8, Math.min(r.left, innerWidth - p.offsetWidth - 8)) + 'px'; }
      if (abrir && p.querySelector('.fl-q')) p.querySelector('.fl-q').focus();
      return;
    }
    if (t.id === 'fl-clr') { limpaFiltros(campos); bar.querySelectorAll('input[type=checkbox]').forEach(c => { c.checked = false; }); return muda(); }
    if (t.dataset.act === 'limpa') { const k = fl.dataset.f; F[k].clear(); fl.querySelectorAll('input[type=checkbox]').forEach(c => { c.checked = false; }); return muda(); }
    if (fl && fl.dataset.f === 'periodo') {
      const p = fl.querySelector('.fl-p');
      if (t.dataset.p) { F.preset = t.dataset.p; [F.ini, F.fim] = intervalo(F.preset); fecha(); return muda(); }
      if (t.dataset.nav) { const [a, m] = cal.mes.split('-').map(Number), d = new Date(a, m - 1 + +t.dataset.nav, 1, 12); cal.mes = iso(d).slice(0, 7); return desenhaCal(p, cal); }
      if (t.dataset.d) {
        if (!cal.a) { cal.a = t.dataset.d; return desenhaCal(p, cal); }
        const x = cal.a, y = t.dataset.d; F.ini = x < y ? x : y; F.fim = x < y ? y : x; F.preset = 'custom'; cal.a = null; fecha(); return muda();
      }
    }
  });
  bar.addEventListener('input', e => {
    const t = e.target, fl = t.closest('.fl');
    if (t.classList.contains('fl-q')) { const q = t.value.toLowerCase(); fl.querySelectorAll('.fl-l label').forEach(l => { l.hidden = !!q && !l.textContent.toLowerCase().includes(q); }); return; }
    if (t.type === 'checkbox') { const s = F[fl.dataset.f]; if (t.checked) s.add(t.value); else s.delete(t.value); muda(); }
  });
  /* fecha a caixa aberta em qualquer clique fora dela (inclusive no vazio da barra) */
  const fora = e => { const fl = e.target.closest && e.target.closest('.fl'); bar.querySelectorAll('.fl-p:not([hidden])').forEach(p => { if (p.parentElement !== fl) { p.hidden = true; p.parentElement.querySelector('.fl-b').setAttribute('aria-expanded', 'false'); } }); }, tecla = e => { if (e.key === 'Escape') fecha(); };
  document.addEventListener('pointerdown', fora); document.addEventListener('keydown', tecla); addEventListener('scroll', fecha); bar.addEventListener('scroll', fecha);
  return () => { document.removeEventListener('pointerdown', fora); document.removeEventListener('keydown', tecla); removeEventListener('scroll', fecha); };
}
