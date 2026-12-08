/* Peças de interface compartilhadas pelas telas: escape, ícones, cartões, tabelas, filtros e paleta. */
import { n1, delta } from './fmt.js';

export const $ = (s, r = document) => r.querySelector(s);
const ESC = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
/* busca: sem acento, sem diferença de maiúscula e espaços repetidos */
export const norm = s => String(s ?? '').normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/\s+/g, ' ').trim().toLowerCase();
/* devolve o foco ao campo redesenhado com o cursor no fim (sem isso o texto seguinte entra antes do que já foi digitado) */
export const refoca = id => { const i = document.getElementById(id); if (i) { i.focus(); i.setSelectionRange(i.value.length, i.value.length); } };
/* botão "Limpar" de busca: esvazia o campo e redispara a busca */
export const limpa = id => `<button type="button" class="btn xl" data-limpa="${id}" title="Limpar a busca">✕ Limpar</button>`;
document.addEventListener('click', e => { const b = e.target.closest('[data-limpa]'); if (!b) return; const i = document.getElementById(b.dataset.limpa); if (i) { i.value = ''; i.dispatchEvent(new Event('input', { bubbles: true })); } });
export const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ESC[c]);

/* ---- ícones (um <path> por tela) ---- */
const ICON = {
  visao: '<path d="M3 11 12 4l9 7"/><path d="M5 10v10h14V10"/>',
  rotas: '<path d="M12 21s-6-5.2-6-10a6 6 0 0 1 12 0c0 4.8-6 10-6 10z"/><circle cx="12" cy="11" r="2.2"/>',
  coletas: '<path d="M3 8l9-5 9 5v8l-9 5-9-5z"/><path d="M3 8l9 5 9-5M12 13v8"/>',
  performance: '<path d="M3 17l5-5 4 4 8-9"/><path d="M15 7h5v5"/>',
  financeiro: '<circle cx="12" cy="12" r="9"/><path d="M14.5 9.2c-.5-.8-1.4-1.2-2.5-1.2-1.5 0-2.5.8-2.5 2s1 1.7 2.5 2 2.5.8 2.5 2-1 2-2.5 2c-1.2 0-2.1-.5-2.6-1.3M12 6.5V8m0 8v1.5"/>',
  forecast: '<path d="M4 4h16v16H4z"/><path d="M8 15l3-3 2 2 4-5"/>',
  roteirizacao: '<circle cx="6" cy="18" r="2"/><circle cx="18" cy="6" r="2"/><path d="M8 18h6a3 3 0 0 0 0-6h-4a3 3 0 0 1 0-6h6"/>',
  motoristas: '<rect x="3" y="5" width="18" height="14" rx="2"/><circle cx="9" cy="11" r="2"/><path d="M6 16c.6-1.4 1.7-2 3-2s2.4.6 3 2M14 10h4M14 13h3"/>',
  copiar: '<rect x="8" y="8" width="12" height="12" rx="2"/><path d="M16 8V6a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2v8a2 2 0 0 0 2 2h2"/>',
  enviar: '<path d="M21 3 10 14"/><path d="M21 3l-7 18-4-7-7-4z"/>',
  feito: '<path d="M5 12.5l4.5 4.5L19 7.5"/>',
  avisos: '<path d="M6 9a6 6 0 0 1 12 0c0 6 2 7 2 7H4s2-1 2-7M10 20a2 2 0 0 0 4 0"/>',
  usuarios: '<circle cx="12" cy="8" r="4"/><path d="M4 21c1.6-4 4.5-6 8-6s6.4 2 8 6"/>',
};
export const icone = k => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ICON[k]}</svg>`;

/* ---- variações (setas coloridas); `inv` = quanto menor, melhor ---- */
const seta = d => d > 0 ? '▲' : d < 0 ? '▼' : '■';
export const dl = (a, b, inv) => { const d = delta(a, b), c = d === 0 ? 'flat' : (d > 0) !== !!inv ? 'up' : 'dn'; return `<span class="delta ${c}">${seta(d)} ${n1(Math.abs(d))}%</span>`; };
export const dpp = (a, b) => { const d = +(a - b).toFixed(1), c = d === 0 ? 'flat' : d > 0 ? 'up' : 'dn'; return `<span class="delta ${c}">${seta(d)} ${n1(Math.abs(d))} p.p.</span>`; };

/* ---- blocos de tela ---- */
export const kpi = (l, v, d, sub) => `<div class="card kpi"><small>${l}</small><b>${v}</b><div class="row">${d || ''}<span class="sub">${sub || ''}</span></div></div>`;
export const kpis = (...a) => `<div class="kpis">${a.join('')}</div>`;
export const card = (t, s, b, c = 'g6', extra = '') => `<section class="card ${c}"><header><div><h3>${t}</h3>${s ? `<p>${s}</p>` : ''}</div>${extra}</header>${b}</section>`;
export const grid = (...a) => `<div class="grid">${a.join('')}</div>`;
const CHIP = { 'Em rota': 'inf', 'Concluída': 'ok', 'Atrasada': 'bad', 'Aguardando saída': 'warn', 'Aberta': 'bad', 'Em tratativa': 'warn', 'Resolvida': 'ok', 'Alta': 'bad', 'Média': 'warn', 'Baixa': 'ok' };
export const chip = s => `<span class="chip ${CHIP[s] || ''}">${esc(s)}</span>`;
export const prog = (v, cor) => `<span class="prog"><i style="width:${Math.min(100, v).toFixed(0)}%${cor ? `;background:${cor}` : ''}"></i></span>`;
export const tabela = (cols, rows, id) => `<div class="tw"${id ? ` id="${id}"` : ''}><table><thead><tr>${cols.map(c => `<th class="${c[1] || ''}">${c[0]}</th>`).join('')}</tr></thead><tbody>${rows.join('')}</tbody></table></div>`;

/* ---- exportar tabela para Excel: botão no cabeçalho do cartão; a tela pode registrar os dados completos (ex.: base inteira) ---- */
export const EXPORTA = new Map();
/* tabela longa: linhas com class="extra" ficam escondidas até clicar em "Mostrar todos" (o Excel leva tudo) */
export const MAX_LINHAS = 15;
export const extra = i => i >= MAX_LINHAS ? ' extra' : '';
export const botaoMais = (id, total) => total > MAX_LINHAS ? `<button type="button" class="btn mais" data-mais="${id}" data-n="${total}">Mostrar todos (${total})</button>` : '';
document.addEventListener('click', e => { const b = e.target.closest('[data-mais]'); if (!b) return; const t = document.getElementById(b.dataset.mais); if (!t) return;
  const curto = t.classList.toggle('aberto') === false; b.textContent = curto ? `Mostrar todos (${b.dataset.n})` : 'Mostrar só os 15 primeiros'; });
export const botaoExcel = (id, nome = '') => `<button type="button" class="btn xl" data-xlsx="${id}" data-nome="${nome}" title="Baixar esta tabela em Excel">Exportar Excel</button>`;
export async function exporta(id, nome) {
  const { baixarXlsx, daTabela } = await import('./xlsx.js');
  const reg = EXPORTA.get(id), tab = reg ? reg() : daTabela(document.getElementById(id).querySelector('table') || document.getElementById(id));
  const d = new Date(), hoje = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  const arq = nome.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^A-Za-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'tabela';   // nome de arquivo sem acento
  baixarXlsx(`${arq}_${hoje}`, nome, tab.cab, tab.linhas);
}

/* ---- faixa de aviso quando os dados são de demonstração ---- */
export const faixaDemo = ds => ds.demo ? '<div class="demo" role="note">Dados de demonstração. As coletas reais aparecem aqui assim que a primeira exportação for publicada.</div>' : '';
/* faixa no topo das telas: demonstração, ou dias em que a exportação falhou (vem do índice publicado pelo robô) */
export const faixaDados = ds => {
  if (ds.demo) return faixaDemo(ds);
  const ix = ds.indice || {}, f = ix.semDados || [], dm = d => d.slice(8) + '/' + d.slice(5, 7);
  const ok = ix.sucesso ? new Date(ix.sucesso) : null, agora = new Date(), min = agora.getHours() * 60 + agora.getMinutes();
  const expediente = agora.getDay() !== 0 && min >= 450 && min <= 1350;
  const parada = ok && expediente && (agora - ok) / 60000 > 90;
  const quandoOk = ok ? ok.toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' }) + ' ' + ok.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' }) : '';
  const partes = [];
  if (parada) partes.push(`<b>Atualização do iMile parada:</b> última exportação bem-sucedida em ${quandoOk}; dados até ${ix.ultimo_dia ? dm(ix.ultimo_dia) : '—'}.`);
  if (f.length) partes.push(`<b>Dias sem dados:</b> ${f.map(dm).join(', ')}`);
  return partes.length ? `<div class="aviso" role="alert">${partes.join(' ')}</div>` : '';
};
export const cor = i => `hsl(${Math.round(i * 137.508) % 360} 62% 46%)`;

/* ---- paleta do tema atual (lida uma vez por desenho de tela) ---- */
export function paleta() {
  const cs = getComputedStyle(document.body), v = n => cs.getPropertyValue('--' + n).trim() || '#7b88ff';
  const c = { c1: v('c1'), c2: v('c2'), c3: v('c3'), c4: v('c4'), c5: v('c5'), c6: v('c6') };
  c.ciclo = [c.c1, c.c2, c.c3, c.c4, c.c5, c.c6];
  return c;
}
