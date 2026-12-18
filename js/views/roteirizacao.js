/* Roteirização: base seller -> motorista (a mesma da extensão). Troca de motorista num clique (popup com busca e
   sugestões), salva direto na nuvem (workflow "Ações iMile", ação "base") e o forecast do dia seguinte já usa.
   Seller sem motorista válido recebe o do CEP mais próximo ("Roteirização inteligente", mesma regra do forecast). */
import * as f from '../fmt.js';
import { decifra } from '../auth.js';
import { executa, acompanha } from '../acoes.js';
import { carregaPeriodo, addDias, hoje } from '../coleta.js';
import { localiza, coord, aprox, cepValido, semPosicao } from '../geo.js';
import { criaMapa } from '../mapa.js';
import { cor, norm, refoca, limpa, esc, card, grid, prog, botaoExcel, EXPORTA } from '../ui.js';

const CAMPOS = ['id', 'vendedor', 'endereco', 'bairro', 'cidade', 'cep', 'motorista'];
const chave = r => r.id ? 'ID:' + r.id : 'N:' + String(r.vendedor).normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/\s+/g, ' ').trim().toUpperCase();
const kpi = (l, v, s = '') => `<div class="card kpi"><small>${l}</small><b>${v}</b><div class="row"><span class="sub">${s}</span></div></div>`;
const cepN = r => +String(r.cep || '').replace(/\D/g, '') || 0;
const quando = s => s ? f.dataBR(s.slice(0, 10)) + ' ' + s.slice(11, 16) : '';
const LUPA = '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/></svg>';

/* Ordem de coleta por motorista: vizinho mais próximo, com o volume pesando um pouco no custo,
   então sellers grandes tendem a ficar para o fim sem sacrificar a distância. Começa no ponto mais longe do maior seller.
   ponytail: heurística gulosa O(n²) por motorista; trocar por 2-opt se as rotas ficarem com cruzamentos visíveis. */
const km = (a, b) => { const r = Math.PI / 180, x = (b[1] - a[1]) * r * Math.cos((a[0] + b[0]) * r / 2), y = (b[0] - a[0]) * r; return Math.hypot(x, y) * 6371; };
export function ordena(P) {   // P: [{ll, q}] -> mesma lista na ordem de coleta
  if (P.length < 2) return P.slice();
  const qmax = Math.max(1, ...P.map(p => p.q)), maior = P.reduce((a, b) => b.q > a.q ? b : a);
  const resto = P.slice(), out = [resto.splice(resto.indexOf(resto.reduce((a, b) => km(b.ll, maior.ll) > km(a.ll, maior.ll) ? b : a)), 1)[0]];
  while (resto.length) { const u = out[out.length - 1].ll; let bi = 0, bc = Infinity;
    resto.forEach((p, i) => { const c = km(u, p.ll) * (1 + .35 * p.q / qmax); if (c < bc) { bc = c; bi = i; } }); out.push(resto.splice(bi, 1)[0]); }
  return out;
}
let mapa = null;
export const sai = () => { if (mapa) { mapa.destroi(); mapa = null; } };

export default ({ S }) => {
  let fMot = '', fCid = '', fOri = '';   // filtros combinados: motorista, cidade e origem (base x roteirização inteligente)
  let B, media = new Map(), ordem = new Map(), camada = null, busca = '', alterados = new Map(), removidos = new Set(), sel = new Set(), mostrar = 200, alvo = [];
  setTimeout(carrega);

  async function carrega() {
    const el = document.getElementById('rz'); if (!el) return;
    try { B = await decifra('data/roteirizacao.json'); } catch (e) { el.innerHTML = '<p class="vazio">A base de roteirização ainda não foi enviada ao site (rode uma vez tools/semear_base.py).</p>'; return; }
    B.hist ||= [];
    try { const fim = addDias(hoje(), -1), ds = await carregaPeriodo(S, addDias(fim, -13), fim), dias = new Set();
      for (const r of ds.dia) { dias.add(r.d); media.set(String(r.s), (media.get(String(r.s)) || 0) + r.q); }
      for (const [k, v] of media) media.set(k, v / Math.max(1, dias.size)); } catch (e) { /* sem coletas: média fica — */ }
    document.getElementById('rz-mc').innerHTML = grid(card('Mapa da roteirização', '<span id="rz-st">Roda do mouse aproxima onde o cursor está · clique numa bolinha para aproximar · número = ordem de coleta</span>',
      '<div class="rz-mw"><div id="rz-map" role="img" aria-label="Mapa dos sellers por motorista e ordem de coleta"></div><aside id="rz-side" aria-label="Rotas por motorista"></aside></div>', 'g12'));
    document.getElementById('rz-side').onclick = e => { const b = e.target.closest('[data-m]'); if (!b) return; fMot = fMot === b.dataset.m ? '' : b.dataset.m; mostrar = 200; pinta(); };   // painel lateral = filtro por motorista
    pinta();
  }
  const atual = () => B.sellers.filter(r => !removidos.has(chave(r))).map(r => alterados.get(chave(r)) || r)
    .concat([...alterados.values()].filter(r => !B.sellers.some(x => chave(x) === chave(r))));
  // motoristas dos CEPs mais próximos (distintos), a mesma régua do forecast
  const proximos = (r, L, validos, n) => { const c = cepN(r), vist = new Set(); if (!c) return [];
    return L.filter(x => x !== r && validos.has(x.motorista) && cepN(x)).sort((a, b) => Math.abs(cepN(a) - c) - Math.abs(cepN(b) - c))
      .filter(x => !vist.has(x.motorista) && vist.add(x.motorista)).slice(0, n).map(x => x.motorista); };

  function pinta() {
    const el = document.getElementById('rz'); if (!el) return;
    const validos = new Set(B.motoristas), base = atual();
    const L = base.map(r => validos.has(r.motorista) ? r : { ...r, motorista: proximos(r, base, validos, 1)[0] || r.motorista, intel: true });
    const ultimo = new Map(); for (const h of B.hist) ultimo.set(h.vendedor, h);
    const q = norm(busca), ord = (a, b) => a.localeCompare(b, 'pt-BR'), mots = [...new Set(L.map(r => r.motorista).filter(Boolean))].sort(ord), cids = [...new Set(L.map(r => r.cidade).filter(Boolean))].sort(ord);
    const lista = L.filter(r => (!fMot || r.motorista === fMot) && (!fCid || r.cidade === fCid) && (!fOri || (fOri === 'intel') === !!r.intel) && (!q || norm(CAMPOS.map(c => r[c]).join(' ')).includes(q)));
    const opt = (v, atual) => `<option value="${esc(v)}"${v === atual ? ' selected' : ''}>${esc(v)}</option>`;
    const ativos = [busca && ['b', `Busca: ${busca}`], fMot && ['m', `Motorista: ${fMot}`], fCid && ['c', `Cidade: ${fCid}`], fOri && ['o', fOri === 'intel' ? 'Só roteirização inteligente' : 'Só base']].filter(Boolean);
    const filtros = `<div class="rz-fb"><select id="rz-fm" class="inp" aria-label="Filtrar por motorista"><option value="">Todos os motoristas</option>${mots.map(m => opt(m, fMot)).join('')}</select>
      <select id="rz-fc" class="inp" aria-label="Filtrar por cidade"><option value="">Todas as cidades</option>${cids.map(c => opt(c, fCid)).join('')}</select>
      <select id="rz-fo" class="inp" aria-label="Filtrar por origem do motorista"><option value="">Base e inteligente</option><option value="base"${fOri === 'base' ? ' selected' : ''}>Só base</option><option value="intel"${fOri === 'intel' ? ' selected' : ''}>Só roteirização inteligente</option></select>
      ${ativos.map(([k, t]) => `<span class="fa">${esc(t)}<button type="button" data-fx="${k}" aria-label="Remover filtro ${esc(t)}">✕</button></span>`).join('')}${ativos.length ? '<button type="button" class="btn xl" id="rz-lf">Limpar filtros</button>' : ''}</div>`;
    const vis = lista.slice(0, mostrar), todos = vis.length && vis.every(r => sel.has(chave(r)));
    const tr = r => { const k = chave(r), h = ultimo.get(r.vendedor);
      return `<tr data-k="${esc(k)}" tabindex="0" class="${r.intel ? 'intel' : ''}${sel.has(k) ? ' sel' : ''}"><td class="ck"><input type="checkbox" data-ck${sel.has(k) ? ' checked' : ''} aria-label="Selecionar ${esc(r.vendedor)}"></td>
      <td><b>${esc(r.vendedor)}</b><small class="mut">${esc(r.id)}</small>${r.intel ? '<small class="ri">Roteirização inteligente</small>' : ''}</td>
      <td>${esc(r.endereco)}<small class="mut">${esc(r.bairro)} · ${esc(r.cidade)}</small></td><td class="num">${esc(r.cep) || '—'}</td><td class="num c">${ordem.get(k) || '—'}</td><td class="num c">${media.has(String(r.id)) ? f.n(Math.round(media.get(String(r.id)))) : '—'}</td>
      <td><span class="mt">${esc(r.motorista) || '<i>sem motorista</i>'}<svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="m6 9 6 6 6-6"/></svg></span>${h ? `<small class="mut">${esc(h.por)} · ${quando(h.em)}</small>` : ''}</td></tr>`; };

    // painel estratégico do histórico
    const H = B.hist, d30 = new Date(Date.now() - 30 * 864e5).toISOString(), h30 = H.filter(h => h.em >= d30);
    const conta = (arr, fn) => { const m = new Map(); for (const x of arr) { const k = fn(x); if (k) m.set(k, (m.get(k) || 0) + 1); } return [...m].sort((a, b) => b[1] - a[1]); };
    const ganhou = conta(h30, h => h.para), perdeu = new Map(conta(h30, h => h.de)), eds = conta(h30, h => h.por), u = H[H.length - 1];
    const saldo = ganhou.slice(0, 6), mx = saldo[0]?.[1] || 1;
    const hist = H.length ? `<div class="kpis k4">${kpi('Alterações 30 dias', f.n(h30.length))}${kpi('Sellers reatribuídos', f.n(new Set(h30.map(h => h.vendedor)).size))}${kpi('Editores', f.n(eds.length), eds[0] ? 'mais ativo: ' + esc(eds[0][0]) : '')}${kpi('Última alteração', quando(u.em), esc(u.por))}</div>
      <div class="rz-h"><div><h4>Quem mais recebeu sellers (30 dias)</h4><table><tbody>${saldo.map(([m, n]) => `<tr><td>${esc(m)}</td><td class="num r">+${n}${perdeu.get(m) ? ` / −${perdeu.get(m)}` : ''}</td><td>${prog(n / mx * 100)}</td></tr>`).join('') || '<tr><td class="vazio">—</td></tr>'}</tbody></table></div>
      <div><h4>Últimas alterações</h4><div class="tw" style="max-height:260px"><table><thead><tr><th>Quando</th><th>Quem</th><th>Seller</th><th>De → Para</th></tr></thead><tbody>${H.slice(-60).reverse().map(h => `<tr><td class="num">${quando(h.em)}</td><td>${esc(h.por)}</td><td>${esc(h.vendedor)}</td><td><small>${esc(h.de) || '—'} → <b>${esc(h.para) || 'removido'}</b></small></td></tr>`).join('')}</tbody></table></div></div></div>`
      : '<p class="vazio">Nenhuma alteração registrada ainda. As próximas trocas aparecem aqui com data e autor.</p>';

    desenhaMapa(L, validos, lista); // ordem é calculada antes do primeiro await
    el.innerHTML = `<div id="rz-run"></div>
      ${grid(card('Base de Roteirização', 'Clique nas linhas para selecionar e use Trocar motorista: salva na hora e vale no forecast do próximo dia', `<div class="bsc"><input id="rz-bs" class="inp" placeholder="Buscar vendedor, endereço, cidade, CEP ou motorista…" value="${esc(busca)}" aria-label="Buscar na base">${busca ? limpa('rz-bs') : ''}<span class="mut">${f.n(lista.length)} de ${f.n(L.length)} sellers · ${f.n(L.filter(r => r.intel).length)} por roteirização inteligente</span>
          ${sel.size ? `<span class="rz-sel"><b>${sel.size} selecionado(s)</b> <button class="btn pri xl" data-trs>Trocar motorista</button> <button class="btn xl" data-rm>Remover</button> <button class="btn xl" data-lp>Limpar</button></span>` : ''}</div>${filtros}
          <div class="tw tw-b" id="rz-tab"><table class="rz-t"><colgroup><col style="width:40px"><col style="width:24%"><col><col style="width:100px"><col style="width:70px"><col style="width:90px"><col style="width:26%"></colgroup><thead><tr><th class="ck"><input type="checkbox" id="rz-all"${todos ? ' checked' : ''} aria-label="Selecionar todos"></th><th>Vendedor</th><th>Endereço</th><th>CEP</th><th class="c" title="Posição na ordem de coleta do motorista">Ordem</th><th class="c" title="Pacotes por dia nas últimas duas semanas">Média de duas semanas</th><th>Motorista</th></tr></thead><tbody>${vis.map(tr).join('') || '<tr><td colspan="7" class="vazio">Nada encontrado.</td></tr>'}</tbody></table>${sel.size ? `<div class="rz-bar"><b>${sel.size} selecionado(s)</b> <button class="btn pri xl" data-trs>Trocar motorista</button> <button class="btn xl" data-rm>Remover</button> <button class="btn xl" data-lp>Limpar</button></div>` : ''}${lista.length > mostrar ? `<button class="btn mais" id="rz-mais">Mostrar mais (${f.n(lista.length - mostrar)})</button>` : ''}</div>`, 'g12', botaoExcel('rz-xl', 'Base de Roteirização')))}
      <dialog id="rz-dlg" class="rz-dlg"><form method="dialog"><header><b id="rz-dt"></b><button class="btn xl" value="x" aria-label="Fechar">✕</button></header>
        <label class="rz-lp">${LUPA}<input id="rz-q" class="inp" placeholder="Buscar motorista…" aria-label="Buscar motorista" autocomplete="off"></label><div id="rz-op"></div></form></dialog>`;
    document.getElementById('rz-hi').innerHTML = grid(card('Histórico de alterações', 'Quem mudou, quando e para onde a carga foi', hist, 'g12'));
    EXPORTA.set('rz-xl', () => ({ cab: ['ID', 'Vendedor', 'Endereço', 'Bairro', 'Cidade', 'CEP', 'Motorista', 'Origem', 'Ordem', 'Média de duas semanas'], linhas: L.map(r => [...CAMPOS.map(c => String(r[c] ?? '')), r.intel ? 'Roteirização inteligente' : 'Base', ordem.get(chave(r)) || '', media.has(String(r.id)) ? Math.round(media.get(String(r.id))) : '']) }));
    liga(L, vis, validos);
  }

  async function desenhaMapa(L0, validos, lista) {
    const assina = [busca, fMot, fCid, fOri].join('|');   // filtro mudou: reenquadra o mapa (só os pinos são refeitos, o mapa fica)
    if (assina !== ultBusca) { ajustar = true; ultBusca = assina; }
    const mots = [...new Set(L0.map(r => r.motorista))].filter(m => validos.has(m)).sort(), cores = new Map(mots.map((m, i) => [m, cor(i)]));
    // ordem de coleta de todos (a coluna da tabela vale mesmo com o mapa filtrado)
    const por = new Map(); ordem = new Map();
    const sem = new Map();
    const vistos = new Map();   // CEPs com a mesma coordenada: espalha em espiral para nenhum pino ficar escondido
    const espalha = c => { if (!c) return c; const k = c[0].toFixed(5) + ',' + c[1].toFixed(5), n = vistos.get(k) || 0; vistos.set(k, n + 1); if (!n) return c; const t = n * 2.399963, d = .0009 * Math.sqrt(n); return [c[0] + Math.sin(t) * d, c[1] + Math.cos(t) * d]; };
    const apx = new Map();   // sellers cujo CEP só tem o centro da cidade: um círculo por cidade, fora da rota
    for (const r of L0) { const cp = cepValido(r.cep), ll = espalha(coord(cp)), g = ll ? por : sem; (g.get(r.motorista) || g.set(r.motorista, []).get(r.motorista)).push({ r, ll, q: media.get(String(r.id)) || 0 });
      const a = !ll && aprox(cp); if (a) (apx.get(a.join(',')) || apx.set(a.join(','), { ll: a, rs: [] }).get(a.join(','))).rs.push(r); }
    const rotas = [...new Set([...por.keys(), ...sem.keys()])].map(m => { const o = ordena(por.get(m) || []), fim = (sem.get(m) || []).sort((a, b) => cepN(a.r) - cepN(b.r));
      [...o, ...fim].forEach((p, i) => ordem.set(chave(p.r), i + 1)); return { m, o }; });
    const el = document.getElementById('rz-map'); if (!el || criando) return;
    if (!mapa) { criando = true; mapa = await criaMapa(el, true); criando = false; if (!mapa) return; camada = window.L.layerGroup().addTo(mapa.mapa); ajustar = true; }   // sem redesenho a cada zoom: o Leaflet já escala os pinos
    camada.clearLayers();
    const mostra = new Set(lista.map(chave)), vis = rotas.map(x => ({ m: x.m, o: x.o.filter(p => mostra.has(chave(p.r))), tot: x.o.length })).filter(x => x.o.length);
    const W = window.L;
    for (const { m, o, tot } of vis) {
      const c = cores.get(m) || '#888';
      if (o.length > 1) { W.polyline(o.map(p => p.ll), { color: '#fff', weight: 5, opacity: .7, interactive: false }).addTo(camada);
        W.polyline(o.map(p => p.ll), { color: c, weight: 2.5, opacity: .9, dashArray: vis.length > 1 ? '6 5' : null, interactive: false }).addTo(camada); }
      o.forEach((p, j) => { const i = ordem.get(chave(p.r)) - 1;
        const html = `<b>${esc(p.r.vendedor)}</b><br>${esc(m)} · parada ${i + 1} de ${tot}<br>${esc(p.r.endereco)}<br>${esc(p.r.bairro)} · ${esc(p.r.cidade)} · CEP ${esc(p.r.cep)}<br>Média de duas semanas: ${p.q ? f.n(Math.round(p.q)) : '—'} pacotes/dia` + (j ? `<br>${f.n1(km(o[j - 1].ll, p.ll))} km da parada anterior` : '');
        const mk = W.marker(p.ll, { icon: W.divIcon({ className: 'rz-pin', html: `<span style="background:${c}">${i + 1}</span>`, iconSize: [18, 18] }) });
        mk.bindTooltip(html, { sticky: true, direction: 'auto', opacity: 1, className: 'mp-tip' }).on('click', () => mapa.mapa.flyTo(p.ll, Math.max(mapa.mapa.getZoom() + 2, 15), { duration: .6 })).addTo(camada);
      });
    }
    const apPts = []; let apN = 0;
    for (const { ll, rs } of apx.values()) {
      const v = rs.filter(r => mostra.has(chave(r))); if (!v.length) continue;
      apPts.push(ll); apN += v.length;
      const pm = new Map(); v.forEach(r => pm.set(r.motorista, (pm.get(r.motorista) || 0) + 1)); const top = [...pm].sort((a, b) => b[1] - a[1]);
      const html = `<b>${f.n(v.length)} seller(s) · posição aproximada</b><br>Centro de ${esc(v[0].cidade || 'cidade')}: o CEP não tem coordenada própria.<br>${top.slice(0, 5).map(([m, n]) => `${esc(m || 'sem motorista')}: ${n}`).join('<br>')}${top.length > 5 ? `<br>+${top.length - 5} motorista(s)` : ''}<br><i>Clique para filtrar esta cidade</i>`;
      W.marker(ll, { icon: W.divIcon({ className: 'rz-apx', html: `<span>${v.length}</span>`, iconSize: [34, 34] }) }).bindTooltip(html, { sticky: true, direction: 'auto', opacity: 1, className: 'mp-tip' })
        .on('click', () => { if (v[0].cidade) { fCid = v[0].cidade; mostrar = 200; pinta(); } }).addTo(camada);
    }
    const pts = [...vis.flatMap(x => x.o.map(p => p.ll)), ...apPts];
    if (pts.length && ajustar) { ajustar = false; mapa.mapa.fitBounds(pts, { padding: [30, 30], maxZoom: 15 }); }
    const ceps = L0.map(r => cepValido(r.cep)).filter(Boolean), st = document.getElementById('rz-st');
    const sp = semPosicao(ceps);
    if (st && !localizando) st.textContent = DICA + (sp ? ` · ${f.n(sp)} CEP(s) só com posição aproximada (círculo cinza = centro da cidade, sem rota)` : '');
    if (!geoIniciado) { geoIniciado = true; localiza(ceps, (feito, total) => { localizando = feito < total ? `Localizando endereços ${feito}/${total}…` : ''; if (st) st.textContent = localizando || DICA; ajustar = feito >= total; pinta(); }); }
    const side = document.getElementById('rz-side');   // painel lateral: um botão por motorista (cor do mapa, nº de sellers); clicar filtra tabela e mapa
    if (side) { const tot = new Map(); for (const r of L0) tot.set(r.motorista, (tot.get(r.motorista) || 0) + 1);
      side.innerHTML = `<h4>Rotas por motorista</h4><p class="mut">${f.n(vis.reduce((t, x) => t + x.o.length, 0))} pontos exatos${apN ? ` · ${f.n(apN)} só por cidade` : ''} · clique para filtrar</p>`
        + [...tot].filter(([m]) => m).sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0], 'pt-BR'))
          .map(([m, n]) => `<button type="button" class="rz-r${m === fMot ? ' on' : ''}" data-m="${esc(m)}"><i style="background:${cores.get(m) || '#888'}"></i><span>${esc(m)}</span><b>${n}</b></button>`).join(''); }
  }
  const DICA = 'Roda do mouse aproxima onde o cursor está · clique numa bolinha para aproximar · número = ordem de coleta';
  let ajustar = false, geoIniciado = false, criando = false, localizando = '', ultBusca = '';

  function salva(set, del) {
    const box = document.getElementById('rz-run'); box.className = 'aviso'; box.textContent = 'Salvando na base…';
    executa('acoes.yml', { pedido: JSON.stringify({ acao: 'base', set, del, por: S.login }) }, acompanha(box, 'Salvar base'))
      .then(run => { if (run?.conclusion === 'success') box.innerHTML += ' · o forecast do próximo dia já usa a base nova.'; })
      .catch(e => { box.textContent = 'Salvar base: ' + e.message; });
  }

  function liga(L, vis, validos) {
    const $ = id => document.getElementById(id), achar = k => L.find(r => chave(r) === k), dlg = $('rz-dlg');
    let t; $('rz-bs').oninput = e => { clearTimeout(t); t = setTimeout(() => { busca = e.target.value; mostrar = 200; pinta(); refoca('rz-bs'); }, 250); };
    const refiltra = () => { mostrar = 200; pinta(); };
    $('rz-fm').onchange = e => { fMot = e.target.value; refiltra(); };
    $('rz-fc').onchange = e => { fCid = e.target.value; refiltra(); };
    $('rz-fo').onchange = e => { fOri = e.target.value; refiltra(); };
    if ($('rz-lf')) $('rz-lf').onclick = () => { busca = fMot = fCid = fOri = ''; refiltra(); };
    for (const b of document.querySelectorAll('#rz [data-fx]')) b.onclick = () => { const k = b.dataset.fx; if (k === 'b') busca = ''; else if (k === 'm') fMot = ''; else if (k === 'c') fCid = ''; else fOri = ''; refiltra(); };
    $('rz-all').onchange = e => { for (const r of vis) e.target.checked ? sel.add(chave(r)) : sel.delete(chave(r)); pinta(); };

    const opcoes = () => {
      const q = norm($('rz-q').value), r = achar(alvo[0]);
      const ja = alvo.length === 1 ? [...new Set(B.hist.filter(h => h.vendedor === r.vendedor).flatMap(h => [h.de, h.para]))].filter(m => validos.has(m) && m !== r.motorista) : [];
      const sug = [...new Set([...ja, ...(alvo.length === 1 ? proximos(r, L, validos, 4) : [])])].filter(m => m !== r?.motorista).slice(0, 5);
      const bt = (m, tag) => `<button class="rz-o" value="${esc(m)}">${esc(m)}${tag ? `<small>${tag}</small>` : ''}</button>`;
      $('rz-op').innerHTML = (q ? '' : sug.length ? `<h4>Sugeridos</h4>${sug.map(m => bt(m, ja.includes(m) ? 'já atendeu este seller' : 'atende CEP próximo')).join('')}<h4>Todos</h4>` : '')
        + (B.motoristas.filter(m => norm(m).includes(q)).map(m => bt(m, m === r?.motorista && alvo.length === 1 ? 'atual' : '')).join('') || '<p class="vazio">Nenhum motorista.</p>');
    };
    const abre = ks => { alvo = ks; $('rz-dt').textContent = ks.length === 1 ? achar(ks[0]).vendedor : `${ks.length} sellers`; $('rz-q').value = ''; opcoes(); dlg.showModal(); $('rz-q').focus(); };
    $('rz-q').oninput = opcoes;
    dlg.onclose = () => {
      const m = dlg.returnValue; dlg.returnValue = ''; if (!m || m === 'x' || !validos.has(m)) return;
      const set = alvo.map(k => ({ ...Object.fromEntries(CAMPOS.map(c => [c, achar(k)[c]])), motorista: m }));
      for (const r of set) alterados.set(chave(r), r); sel.clear(); pinta(); salva(set, []);
    };

    $('rz-tab').onclick = e => {
      if (e.target.id === 'rz-mais') { mostrar += 400; return pinta(); }
      const tr = e.target.closest('tr[data-k]'); if (!tr) return;
      sel.has(tr.dataset.k) ? sel.delete(tr.dataset.k) : sel.add(tr.dataset.k); pinta();   // clicar na linha seleciona; o botão Trocar motorista abre a troca
    };
    $('rz-tab').onkeydown = e => { if (e.key === 'Enter' && e.target.matches('tr[data-k]')) e.target.click(); };
    const trs = () => abre([...sel]), lp = () => { sel.clear(); pinta(); }, rm = () => {
      if (!confirm(`Remover ${sel.size} seller(s) da base?`)) return;
      const del = [...sel].filter(k => B.sellers.some(r => chave(r) === k));
      for (const k of sel) { alterados.delete(k); removidos.add(k); } sel.clear(); pinta(); salva([], del);
    };
    for (const b of document.querySelectorAll('#rz [data-trs],#rz [data-rm],#rz [data-lp]')) b.onclick = e => { e.stopPropagation(); ('trs' in b.dataset ? trs : 'rm' in b.dataset ? rm : lp)(); };
  }
  return '<div id="rz"><p class="vazio">Carregando…</p></div><div id="rz-mc"></div><div id="rz-hi"></div>';
};
