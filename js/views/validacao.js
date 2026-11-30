/* Validação de rota: recebe a planilha de coleta (modelo "COLETA GERAL"), confere os dados e mostra no mapa.
   O arquivo é lido só no navegador. Só os CEPs são consultados (AwesomeAPI/BrasilAPI) para achar as coordenadas.
   O Leaflet (~160 KB) só é baixado quando a tela é aberta. */
import { esc } from '../ui.js';
import { leXlsx } from '../xlsx.js';
import { n } from '../fmt.js';

const GK = 'wc_geo', LIM_PROB = 300, TICK = 25;
const st = { rows: [], nome: '', geo: {}, busy: false, total: 0, feito: 0, motorista: '' };
try { const g = JSON.parse(localStorage.getItem(GK)) || {}; for (const c in g) if (g[c]) st.geo[c] = g[c]; } catch (e) { /* sem cache */ }
const salva = () => { try { const g = {}; for (const c in st.geo) if (st.geo[c]) g[c] = st.geo[c]; localStorage.setItem(GK, JSON.stringify(g)); } catch (e) { /* cheio/bloqueado */ } };

const norm = s => String(s || '').split('|')[0].normalize('NFD').replace(/[̀-ͯ]/g, '').trim().toUpperCase();
const cepOf = v => { const d = String(v || '').replace(/\D/g, ''); return d.length === 8 ? d : ''; };
const semMot = m => !m || /^(#N\/A|-|—|N\/A|SEM.*)$/i.test(String(m).trim());
const cor = i => `hsl(${Math.round(i * 137.508) % 360} 70% 48%)`;

/* ---- planilha -> linhas ---- */
function prepara(rows) {
  const h = (rows[0] || []).map(norm), ix = k => h.indexOf(k);
  const I = { mot: ix('MOTORISTA'), ven: ix('VENDEDOR'), id: ix('ID DO VENDEDOR'), end: ix('ENDERECO'), cid: ix('CIDADE'), bai: ix('BAIRRO'), cep: ix('CEP') };
  if (I.mot < 0 || I.ven < 0 || I.cep < 0) throw new Error('Colunas MOTORISTA, VENDEDOR e CEP não encontradas. Use o modelo COLETA GERAL.');
  const g = (r, k) => String(I[k] >= 0 ? r[I[k]] ?? '' : '').trim(), pt = s => s.split('|')[0].trim();
  return rows.slice(1).filter(r => r.some(x => String(x || '').trim())).map(r => ({
    id: g(r, 'id'), mot: semMot(g(r, 'mot')) ? '' : pt(g(r, 'mot')).toUpperCase(), ven: g(r, 'ven'), end: g(r, 'end'), cid: g(r, 'cid'), bai: g(r, 'bai'),
    cep: cepOf(g(r, 'cep')), cepRaw: g(r, 'cep') }));
}

/* ---- análise (depende das linhas e, só para "CEP sem localização", dos CEPs já geocodificados) ---- */
function analisa(base) {
  const linhas = st.rows, porMot = new Map(), ids = new Map(), prob = [];
  for (const r of linhas) {
    if (r.mot) { (porMot.get(r.mot) || porMot.set(r.mot, []).get(r.mot)).push(r); }
    if (r.id) (ids.get(r.id) || ids.set(r.id, new Set()).get(r.id)).add(r.mot || '(sem)');
  }
  const media = linhas.length / Math.max(1, porMot.size), add = (tipo, r, det) => prob.push({ tipo, r, det });
  for (const r of linhas) {
    if (!r.mot) add('Sem motorista', r, 'Nenhum motorista atribuído');
    if (!r.cep) add('CEP inválido', r, 'CEP "' + r.cepRaw + '" não tem 8 dígitos');
    else if (st.geo[r.cep] === null) add('CEP sem localização', r, 'CEP ' + r.cep + ' não encontrado no mapa');
    if (r.id && ids.get(r.id).size > 1) add('Seller em 2+ motoristas', r, [...ids.get(r.id)].join(' / '));
    if (base && r.id && !base.has(r.id)) add('Fora da base de sellers', r, 'ID não existe na base cifrada');
  }
  const mots = [...porMot].map(([nome, rs]) => {
    const cids = [...new Set(rs.map(x => x.cid).filter(Boolean))], a = [];
    if (rs.length > media * 1.5) a.push('carga alta');
    if (rs.length < media * .5) a.push('carga baixa');
    if (cids.length >= 4) a.push('rota dispersa (' + cids.length + ' cidades)');
    return { nome, n: rs.length, cids, a, cor: '' };
  }).sort((x, y) => y.n - x.n);
  mots.forEach((m, i) => { m.cor = cor(i); });
  return { mots, prob, media };
}

/* ---- geocodificação por CEP: 3 consultas em paralelo; só repete em erro de rede/limite, nunca em "não achei" ---- */
const dorme = ms => new Promise(r => setTimeout(r, ms));
async function consulta(url, extrai) {
  try {
    const r = await fetch(url);
    if (r.status === 404) return { nao: true };
    if (!r.ok) return { erro: true };
    const g = extrai(await r.json());
    return g ? { g } : { nao: true };
  } catch (e) { return { erro: true }; }
}
async function acha(cep) {
  for (let t = 0; t < 4; t++) {
    const a = await consulta('https://cep.awesomeapi.com.br/json/' + cep, j => j.lat && j.lng ? [+j.lat, +j.lng] : null);
    if (a.g) return a.g;
    const b = await consulta('https://brasilapi.com.br/api/cep/v2/' + cep, j => { const c = j.location && j.location.coordinates; return c && c.latitude ? [+c.latitude, +c.longitude] : null; });
    if (b.g) return b.g;
    if (!a.erro && !b.erro) return null;
    await dorme(600 * (t + 1));
  }
  return null;
}
let geoId = 0;
async function geocodifica() {
  const id = ++geoId, fila = [...new Set(st.rows.map(r => r.cep).filter(c => c && st.geo[c] === undefined))];
  st.total = fila.length; st.feito = 0; st.busy = fila.length > 0;
  const w = async () => { while (fila.length && id === geoId) { const c = fila.shift(); st.geo[c] = await acha(c); st.feito++; if (st.feito % TICK === 0) { salva(); atualiza(); } } };
  await Promise.all([w(), w(), w()]);
  if (id !== geoId) return;
  st.busy = false; salva(); atualiza();
}

/* ---- tela ---- */
let mapa = null, camada = null, root = null, base = null, leaflet = null, A = null, ajusta = true;
const vivo = () => root && document.body.contains(root);
function carregaLeaflet() {
  if (window.L) return Promise.resolve();
  return leaflet || (leaflet = new Promise((ok, no) => {
    const l = document.createElement('link'); l.rel = 'stylesheet'; l.href = '/assets/vendor/leaflet.css'; document.head.append(l);
    const s = document.createElement('script'); s.src = '/assets/vendor/leaflet.js'; s.onload = ok; s.onerror = () => { leaflet = null; no(new Error('mapa')); }; document.head.append(s);
  }));
}
const derruba = () => { if (mapa) { try { mapa.remove(); } catch (e) { /* já removido */ } mapa = camada = null; } };
export const sai = () => { derruba(); root = null; };

const kpi = (l, v, s, ruim) => `<div class="card kpi"><small>${l}</small><b class="${ruim ? 'vr-bad' : ''}">${v}</b><div class="row"><span class="sub">${s}</span></div></div>`;
function kpisHtml() {
  const linhas = st.rows, nGeo = linhas.filter(r => st.geo[r.cep]).length, nSem = linhas.filter(r => !r.mot).length, nCep = linhas.filter(r => !r.cep).length;
  return kpi('Coletas na planilha', n(linhas.length), 'média de ' + A.media.toFixed(0) + ' por motorista') + kpi('Motoristas', A.mots.length, 'com sellers atribuídos') +
    kpi('Sem motorista', nSem, 'precisam de atribuição', nSem > 0) + kpi('CEP inválido', nCep, 'não aparecem no mapa', nCep > 0) +
    kpi('No mapa', nGeo + ' de ' + linhas.length, st.busy ? `localizando ${st.feito}/${st.total}…` : 'posição aproximada pelo CEP');
}
function problemasHtml() {
  const tipos = {}; A.prob.forEach(p => { tipos[p.tipo] = (tipos[p.tipo] || 0) + 1; });
  const resumo = A.prob.length ? Object.entries(tipos).map(([t, c]) => esc(t) + ': ' + c).join(' · ') : 'Nenhum problema encontrado';
  const corpo = A.prob.length
    ? `<div class="tw vr-tw"><table><thead><tr><th>Problema</th><th>Vendedor</th><th>Motorista</th><th>Detalhe</th></tr></thead><tbody>${A.prob.slice(0, LIM_PROB).map(p => `<tr><td><span class="chip bad">${esc(p.tipo)}</span></td><td>${esc(p.r.ven)}</td><td>${esc(p.r.mot || '—')}</td><td>${esc(p.det)}</td></tr>`).join('')}</tbody></table></div>${A.prob.length > LIM_PROB ? `<p class="vazio">Mostrando ${LIM_PROB} de ${A.prob.length}.</p>` : ''}`
    : '<p class="vazio">Tudo certo: todos os sellers têm motorista, CEP válido e aparecem no mapa.</p>';
  return `<header><div><h3>Pontos de atenção</h3><p>${resumo}</p></div></header>${corpo}`;
}
function resultado() {
  A = analisa(base);
  derruba(); ajusta = true;
  const motRows = A.mots.map(m => `<tr class="vr-mr" data-m="${esc(m.nome)}" tabindex="0"><td><i class="vr-dot" style="background:${m.cor}"></i><b>${esc(m.nome)}</b></td><td class="num r">${m.n}</td><td>${esc(m.cids.join(', '))}</td><td>${m.a.length ? m.a.map(x => `<span class="chip warn">${esc(x)}</span>`).join(' ') : '<span class="chip ok">ok</span>'}</td></tr>`).join('');
  root.querySelector('#vr-res').innerHTML = `<div class="kpis" id="vr-k">${kpisHtml()}</div>
 <div class="grid"><section class="card g12"><header><div><h3>Mapa das coletas</h3><p>Cada cor é um motorista. Posição aproximada pelo CEP.</p></div><select class="inp vr-sel" id="vr-m" aria-label="Filtrar motorista"><option value="">Todos os motoristas</option>${A.mots.map(m => `<option value="${esc(m.nome)}" ${m.nome === st.motorista ? 'selected' : ''}>${esc(m.nome)} (${m.n})</option>`).join('')}</select></header>
 <div id="vr-map" role="img" aria-label="Mapa das coletas por motorista"></div></section>
 <section class="card g5"><header><div><h3>Motoristas</h3><p>Clique para ver só a rota dele no mapa</p></div></header><div class="tw vr-tw"><table><thead><tr><th>Motorista</th><th class="r">Sellers</th><th>Cidades</th><th>Atenção</th></tr></thead><tbody>${motRows}</tbody></table></div></section>
 <section class="card g7" id="vr-p">${problemasHtml()}</section></div>`;
  desenhaMapa();
}
/* progresso da geocodificação: só números, lista de problemas e marcadores. O mapa não é refeito. */
function atualiza() {
  if (!vivo() || !st.rows.length) return;
  A = analisa(base);
  root.querySelector('#vr-k').innerHTML = kpisHtml();
  root.querySelector('#vr-p').innerHTML = problemasHtml();
  desenhaMapa();
}
async function desenhaMapa() {
  const el = root && root.querySelector('#vr-map'); if (!el) return;
  try { await carregaLeaflet(); } catch (e) { el.textContent = 'Não foi possível carregar o mapa. Verifique a conexão.'; return; }
  if (!vivo() || root.querySelector('#vr-map') !== el) return;
  if (!mapa) {
    mapa = L.map(el, { scrollWheelZoom: false, preferCanvas: true }).setView([-23.55, -46.4], 10);
    L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', { maxZoom: 18, attribution: '© OpenStreetMap', referrerPolicy: 'origin' }).addTo(mapa);
    camada = L.layerGroup().addTo(mapa);
  }
  camada.clearLayers();
  const corDe = Object.fromEntries(A.mots.map(m => [m.nome, m.cor])), pts = [], vistos = {};
  for (const r of st.rows) {
    if (st.motorista && r.mot !== st.motorista) continue;
    const g = st.geo[r.cep]; if (!g) continue;
    const k = vistos[r.cep] = (vistos[r.cep] || 0) + 1, ang = k * 2.4, d = k > 1 ? .00035 * Math.sqrt(k) : 0;
    const ll = [g[0] + Math.sin(ang) * d, g[1] + Math.cos(ang) * d]; pts.push(ll);
    L.circleMarker(ll, { radius: 7, weight: 2, color: '#fff', fillColor: corDe[r.mot] || '#888', fillOpacity: .95 })
      .bindPopup(() => `<b>${esc(r.ven)}</b><br>Motorista: ${esc(r.mot || 'sem motorista')}<br>${esc(r.end)}<br>${esc(r.bai)} · ${esc(r.cid)} · ${esc(r.cep)}`).addTo(camada);
  }
  if (ajusta && pts.length) { mapa.fitBounds(pts, { padding: [30, 30], maxZoom: 15 }); ajusta = false; }
  setTimeout(() => mapa && mapa.invalidateSize(), 50);
}

function liga() {
  const f = root.querySelector('#vr-f'), dz = root.querySelector('#vr-dz'), msg = root.querySelector('#vr-msg');
  const abre = async file => {
    if (!file) return;
    msg.textContent = 'Lendo…';
    try {
      if (!/\.xlsx$/i.test(file.name)) throw new Error('Envie um arquivo .xlsx.');
      const rows = prepara((await leXlsx(await file.arrayBuffer())).rows);
      if (!rows.length) throw new Error('A planilha não tem linhas de dados.');
      st.rows = rows; st.nome = file.name; st.motorista = '';
      root.querySelector('#vr-nome').textContent = file.name;
      root.querySelector('#vr-sub').textContent = rows.length + ' linhas lidas · clique para trocar';
      msg.textContent = '';
      resultado(); geocodifica();
    } catch (e) { msg.textContent = e.message && e.message.length < 140 ? e.message : 'Não consegui ler esta planilha. Use o modelo COLETA GERAL (.xlsx).'; }
  };
  f.onchange = () => { abre(f.files[0]); f.value = ''; };
  dz.ondragover = e => { e.preventDefault(); dz.classList.add('on'); };
  dz.ondragleave = () => dz.classList.remove('on');
  dz.ondrop = e => { e.preventDefault(); dz.classList.remove('on'); abre(e.dataTransfer.files[0]); };
  dz.onkeydown = e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); f.click(); } };
  /* um único tratador para a tabela de motoristas e o seletor */
  const escolhe = nome => { st.motorista = nome; root.querySelector('#vr-m').value = nome; desenhaMapa(); };
  root.addEventListener('change', e => { if (e.target.id === 'vr-m') { st.motorista = e.target.value; ajusta = true; desenhaMapa(); } });
  root.addEventListener('click', e => { const tr = e.target.closest('.vr-mr'); if (tr) { ajusta = true; escolhe(st.motorista === tr.dataset.m ? '' : tr.dataset.m); root.querySelector('#vr-map').scrollIntoView({ block: 'nearest' }); } });
  root.addEventListener('keydown', e => { const tr = e.target.closest && e.target.closest('.vr-mr'); if (tr && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); tr.click(); } });
}

export default ({ S, depois }) => {
  depois(() => {
    root = document.getElementById('vr-root');
    base = S.sellers ? new Set(S.sellers.rows.map(r => String(r[0]))) : null;
    liga();
    if (st.rows.length) { root.querySelector('#vr-nome').textContent = st.nome; root.querySelector('#vr-sub').textContent = st.rows.length + ' linhas lidas · clique para trocar'; resultado(); if (!st.busy) geocodifica(); }
  });
  return `<div id="vr-root"><div class="grid"><section class="card g12"><header><div><h3>Enviar planilha de coleta</h3><p>Modelo COLETA GERAL (.xlsx). O arquivo é lido no seu navegador e não é enviado a servidor algum.</p></div></header>
<label class="vr-drop" id="vr-dz" tabindex="0"><input type="file" id="vr-f" accept=".xlsx" hidden><b id="vr-nome">Clique aqui ou arraste a planilha</b><span id="vr-sub">Somente .xlsx · a primeira aba é usada</span></label><div class="msg" id="vr-msg" role="status"></div></section></div><div id="vr-res"></div></div>`;
};
