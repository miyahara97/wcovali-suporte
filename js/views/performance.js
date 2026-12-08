import * as f from '../fmt.js';
import { decifraGz } from '../auth.js';
import { indiceDados, marca, nomeOp } from '../coleta.js';
import { baseRotas, opcoes } from '../modelo.js';
import { F, barraFiltros, ligaFiltros, CAMPOS_TODOS } from '../filtros.js';
import { card, grid, kpi, kpis, tabela, faixaDados, esc, botaoExcel, EXPORTA } from '../ui.js';

const META = 99, ALERTA = 80, MAX_DETALHE = 200;
const CATS = ['Coletado', 'Coletado com atraso', 'Justificado', 'Pendente'], CHIPS = ['ok', 'warn', 'inf', 'bad'];
const VISOES = { d: 'Dia', mot: 'Motorista', seller: 'Seller', cliente: 'Cliente', regiao: 'Região' };
const br = s => s.slice(8) + '/' + s.slice(5, 7);
const pct = (a, b) => b ? f.n2(a / b * 100) + '%' : '—';
const cls = v => v >= META ? 'ok' : v >= ALERTA ? 'warn' : 'bad';
const selo = (a, b) => b ? `<span class="chip ${cls(a / b * 100)}">${pct(a, b)}</span>` : '—';
const chip = c => `<span class="chip ${CHIPS[c]}">${CATS[c]}</span>`;
const nomeMot = n => !n ? '(sem rota)' : / - /.test(n) ? nomeOp(n) : 'WCL - ' + n;
const porNome = (a, b) => a.localeCompare(b, 'pt-BR');
const chaveGap = r => [r.mot, r.regiao || '—', r.cliente].join('|');

let solta = () => {}, visao = 'd', drill = null;
const cache = new Map();
export const sai = () => solta();

async function abre(arq, versao) {
  const k = arq + versao;
  if (!cache.has(k)) cache.set(k, await decifraGz(`data/${arq}.json`));
  return cache.get(k);
}

function soma(linhas) {
  const t = { prev: 0, q: [0, 0, 0, 0] };
  for (const r of linhas) { t.prev += r.n; t.q[r.cat] += r.n; }
  return t;
}

function agrupa(linhas, chave) {
  const m = new Map();
  for (const r of linhas) { const k = chave(r); (m.get(k) || m.set(k, []).get(k)).push(r); }
  return m;
}

function visita(linhas) {
  const sellers = agrupa(linhas, r => r.seller.toUpperCase() + '|' + r.cliente);
  let ok = 0;
  for (const rs of sellers.values()) {
    const coletou = rs.some(r => r.cat === 0), motivo = rs.some(r => r.cat === 2 && !/^Miss Scan|cancelado/i.test(r.st));
    if (coletou || motivo || !rs.some(r => r.cat === 1 || r.cat === 3)) ok++;
  }
  return [ok, sellers.size];
}

export default ({ S, depois, atualizado }) => {
  const base = baseRotas(S);
  let linhas = [], fora = [], ix = null, seq = 0;

  const passa = r => (!F.motoristas.size || F.motoristas.has(r.mot)) && (!F.sellers.size || F.sellers.has(r.sid)) && (!F.cidades.size || F.cidades.has(r.cidade))
    && (!F.bairros.size || F.bairros.has(r.bairro)) && (!F.regioes.size || F.regioes.has(r.regiao)) && (!F.clientes.size || F.clientes.has(marca(r.cliente)));

  const monta = (d, s) => {
    const b = base.get(s[0]);
    return { d, sid: s[0], seller: s[1], mot: nomeMot(s[2]), atrib: nomeMot(s[2]), cidade: b?.cidade || s[3], bairro: b?.bairro || s[4], regiao: b?.regiao || s[5], cliente: s[6] };
  };

  async function carrega() {
    const meu = ++seq, el = document.getElementById('res'); if (!el) return;
    el.innerHTML = '<p class="vazio">Carregando…</p>';
    const [coletas, indice] = await Promise.all([indiceDados(), fetch('data/perf-index.json', { cache: 'no-store' }).then(r => r.ok ? r.json() : null).catch(() => null)]);
    const dias = (indice?.dias || []).filter(d => d >= F.ini && d <= F.fim);
    const dados = await Promise.all(dias.map(d => abre(`perf-${d}`, indice.atualizado).catch(() => null)));
    if (meu !== seq || !document.getElementById('res')) return;
    ix = { ...indice, coletas, ilegiveis: dias.filter((d, i) => !dados[i]) };
    atualizado({ demo: coletas.demo, indice: coletas, atualizado: indice?.atualizado || coletas.atualizado });
    linhas = []; fora = [];
    for (const p of dados.filter(Boolean)) {
      for (const [i, cat, st, hora, mot, atraso, n] of p.g) linhas.push({ ...monta(p.dia, p.sellers[i]), mot: nomeMot(mot), cat, st, hora, atraso, n });
      for (const [sid, seller, cliente, op, n] of p.fora) fora.push({ ...monta(p.dia, [sid, seller, op, '', '', '', cliente]), op, n });
    }
    pinta();
  }

  function aviso() {
    const dm = (tipo, texto) => {
      const d = Object.entries(ix.falhas || {}).filter(([dia, t]) => dia >= F.ini && dia <= F.fim && t.includes(tipo)).map(([dia]) => br(dia));
      return d.length ? `<b>${texto}:</b> ${d.join(', ')}.` : '';
    };
    const partes = [dm('forecast', 'Forecast não guardado'), dm('central', 'Consulta ao Central Waybill falhou'), ix.ilegiveis.length ? `<b>Não foi possível abrir:</b> ${ix.ilegiveis.map(br).join(', ')}.` : ''].filter(Boolean);
    return faixaDados({ demo: false, indice: ix.coletas }) + (partes.length ? `<div class="aviso" role="alert">${partes.join(' ')}</div>` : '');
  }

  const botao = (dim, v, texto) => `<button type="button" class="btn" data-dim="${dim}" data-v="${esc(v)}">${esc(texto)}</button>`;
  const num = v => `<td class="num r">${v}</td>`;

  function pinta() {
    const el = document.getElementById('res'); if (!el) return;
    const L = linhas.filter(passa), X = fora.filter(passa);
    if (!L.length) { el.innerHTML = aviso() + grid(card('Performance', 'Sem forecast guardado', '<p class="vazio">Nenhum pacote previsto no período para os filtros escolhidos. O histórico começa no primeiro dia em que o robô guardou o forecast.</p>', 'g12')); return; }
    const t = soma(L), [vOk, vTot] = visita(L), [col, atr, jus, pen] = t.q, v = vOk / vTot * 100;

    const grupos = [...agrupa(L, r => r[visao])].map(([k, rs]) => ({ k, t: soma(rs), v: visita(rs) }))
      .sort((a, b) => visao === 'd' ? porNome(a.k, b.k) : b.t.q[3] - a.t.q[3] || b.t.prev - a.t.prev);
    const nome = k => visao === 'd' ? br(k) : k || '—';
    const cabVisao = [VISOES[visao], 'Previsto', 'Coletado', 'Com atraso', 'Justificado', 'Pendente', '% Coleta', '% Eficiência', '% Visita'];
    EXPORTA.set('t-visao', () => ({ cab: cabVisao, linhas: grupos.map(g => [nome(g.k), g.t.prev, ...g.t.q, pct(g.t.q[0], g.t.prev), pct(g.t.q[0] + g.t.q[2], g.t.prev), pct(...g.v)]) }));
    const linVisao = grupos.map(g => `<tr><td>${botao(visao, g.k, nome(g.k))}</td>${num(f.n(g.t.prev))}${g.t.q.map(q => num(f.n(q))).join('')}${num(selo(g.t.q[0], g.t.prev))}${num(selo(g.t.q[0] + g.t.q[2], g.t.prev))}${num(selo(...g.v))}</tr>`);

    const status = [...agrupa(L.filter(r => r.st !== 'Coletado'), r => r.cat + '|' + r.st)].map(([k, rs]) => ({ k, cat: rs[0].cat, st: rs[0].st, n: soma(rs).prev })).sort((a, b) => a.cat - b.cat || b.n - a.n);
    const linStatus = status.map(s => `<tr><td>${chip(s.cat)}</td><td>${botao('status', s.k, s.st)}</td>${num(f.n(s.n))}${num(pct(s.n, t.prev))}</tr>`);

    const gaps = [...agrupa(L.filter(r => r.cat === 3), chaveGap)].map(([k, rs]) => ({ k, r: rs[0], n: soma(rs).prev })).sort((a, b) => b.n - a.n).slice(0, 10);
    const linGap = gaps.map(g => `<tr><td>${botao('gap', g.k, g.r.mot)}</td><td>${esc(g.r.regiao || '—')}</td><td>${esc(g.r.cliente)}</td>${num(f.n(g.n))}</tr>`);

    const horas = [...agrupa(L.filter(r => r.cat === 0 && r.hora >= 0), r => r.hora)].map(([h, rs]) => [h, soma(rs).prev]).sort((a, b) => a[0] - b[0]);
    const linHora = horas.map(([h, n]) => `<tr><td>${String(h).padStart(2, '0')}h</td>${num(f.n(n))}${num(pct(n, col))}</tr>`);

    const extras = [...agrupa(X, r => [r.d, r.sid, r.seller, r.cliente, r.op].join('|')).values()].map(rs => ({ ...rs[0], n: rs.reduce((a, r) => a + r.n, 0) })).sort((a, b) => b.n - a.n);
    const nFora = extras.reduce((a, r) => a + r.n, 0), cabFora = ['Data', 'Seller ID', 'Seller', 'Cliente', 'Quem coletou', 'Pacotes'];
    EXPORTA.set('t-fora', () => ({ cab: cabFora, linhas: extras.map(r => [br(r.d), r.sid, r.seller, r.cliente, r.op, r.n]) }));
    const linFora = extras.slice(0, MAX_DETALHE).map(r => `<tr><td>${br(r.d)}</td><td>${esc(r.sid)}</td><td>${esc(r.seller)}</td><td>${esc(r.cliente)}</td><td>${esc(r.op)}</td>${num(f.n(r.n))}</tr>`);

    const abas = Object.entries(VISOES).map(([k, n]) => `<button type="button" class="btn${k === visao ? ' pri' : ''}" data-visao="${k}">${n}</button>`).join(' ');
    el.innerHTML = aviso() + kpis(
      kpi('Performance de visita', selo(vOk, vTot), '', `${v >= META ? 'Na meta' : v >= ALERTA ? 'Atenção' : 'Crítico'} · ${f.n(vOk)} de ${f.n(vTot)} sellers · meta ${META}%`),
      kpi('Previsto', f.n(t.prev), '', 'pacotes no forecast'),
      kpi('Coletado', f.n(col), '', `${pct(col, t.prev)} de coleta`),
      kpi('Com atraso', f.n(atr), '', pct(atr, t.prev)),
      kpi('Justificado', f.n(jus), '', pct(jus, t.prev)),
      kpi('Pendente', f.n(pen), '', pct(pen, t.prev)),
      kpi('Eficiência', selo(col + jus, t.prev), '', 'coletado + justificado'))
      + grid(
        card('Visão', 'Clique no nome para ver os pacotes', `<p style="margin-bottom:10px">${abas}</p>` + tabela(cabVisao.map((c, i) => [c, i ? 'r' : '']), linVisao, 't-visao'), 'g12', botaoExcel('t-visao', 'Performance por ' + VISOES[visao])),
        '<div id="det" class="g12" hidden></div>',
        card('Justificativas e pendências', 'Por status do Central Waybill', tabela([['Situação'], ['Status'], ['Pacotes', 'r'], ['% previsto', 'r']], linStatus, 't-status'), 'g6', botaoExcel('t-status', 'Performance status')),
        card('Onde está o gap', 'Motorista, região e cliente com mais pendentes', tabela([['Motorista'], ['Região'], ['Cliente'], ['Pendentes', 'r']], linGap, 't-gap'), 'g6', botaoExcel('t-gap', 'Performance gap')),
        card('Coletado por hora', 'Bipes dos pacotes previstos', tabela([['Hora'], ['Pacotes', 'r'], ['% coletado', 'r']], linHora, 't-hora'), 'g4', botaoExcel('t-hora', 'Performance por hora')),
        card('Fora do forecast', `${f.n(nFora)} pacotes coletados que não estavam em nenhum forecast`, tabela(cabFora.map((c, i) => [c, i === 5 ? 'r' : '']), linFora, 't-fora'), 'g8', botaoExcel('t-fora', 'Performance fora do forecast')));
    if (drill) detalhe(L);
  }

  function casa(r) {
    const [dim, v] = drill;
    if (dim === 'status') return r.cat + '|' + r.st === v;
    if (dim === 'gap') return r.cat === 3 && chaveGap(r) === v;
    return r[dim] === v;
  }

  async function detalhe(L) {
    const alvo = document.getElementById('det'), meu = seq, pedido = drill.join('|'); if (!alvo) return;
    alvo.hidden = false;
    alvo.innerHTML = card('Pacotes', 'Carregando…', '', 'g12');
    const dias = [...new Set(L.filter(casa).map(r => r.d))].sort(), pac = [];
    let falhou = false;
    for (const d of dias) {
      const s = await abre(`forecast-${d}`, ix.atualizado).catch(() => null);
      if (!s?.res) { falhou = true; continue; }
      const doSeller = s.sellers.map(x => monta(d, x));
      s.wb.forEach((wb, i) => {
        const [cat, st, atraso, mot] = s.res[i], r = { ...doSeller[s.s[i]], mot: nomeMot(mot), wb, cat, st, atraso };
        if (passa(r) && casa(r)) pac.push({ ...r, c: s.c[wb] || [] });
      });
    }
    if (meu !== seq || pedido !== drill?.join('|') || !alvo.isConnected) return;
    const cab = ['Waybill', 'Data', 'Situação', 'Status', 'Motivo no iMile', 'Hora do motivo', 'Estação', 'Coletado em', 'Seller ID', 'Seller', 'Motorista', 'Atribuído no forecast', 'Cliente', 'Cidade', 'Bairro', 'Região', 'Consultado em'];
    const cel = r => [r.wb, br(r.d), CATS[r.cat], r.st, r.c[1] || '', r.c[2] || '', r.c[4] || '', r.atraso ? br(r.atraso) : '', r.sid, r.seller, r.mot, r.atrib, r.cliente, r.cidade, r.bairro, r.regiao, (r.c[6] || '').slice(0, 16).replace('T', ' ')];
    EXPORTA.set('t-det', () => ({ cab, linhas: pac.map(cel) }));
    const rows = pac.slice(0, MAX_DETALHE).map(r => `<tr>${cel(r).map((v, i) => `<td>${i === 2 ? chip(r.cat) : esc(v)}</td>`).join('')}</tr>`);
    const nota = `${f.n(pac.length)} pacotes${pac.length > MAX_DETALHE ? ` · mostrando ${MAX_DETALHE}, o Excel leva todos` : ''}${falhou ? ' · há dia sem lista de pacotes' : ''}`;
    alvo.innerHTML = card('Pacotes', nota, tabela(cab.map(c => [c]), rows, 't-det'), 'g12', `<span>${botaoExcel('t-det', 'Performance pacotes')} <button type="button" class="btn" data-fecha="1">Fechar</button></span>`);
    alvo.scrollIntoView({ block: 'nearest' });
  }

  depois(async () => {
    const raiz = document.getElementById('pf');
    raiz.innerHTML = '<div id="bar"></div><div id="res"></div>';
    raiz.addEventListener('click', e => {
      const b = e.target.closest('[data-visao],[data-dim],[data-fecha]'); if (!b) return;
      if (b.dataset.visao) { visao = b.dataset.visao; drill = null; }
      else drill = b.dataset.dim ? [b.dataset.dim, b.dataset.v] : null;
      pinta();
    });
    let periodo = F.ini + F.fim;
    await carrega();
    const bar = document.getElementById('bar'); if (!bar || !raiz.isConnected) return;
    const opc = opcoes(S);
    opc.motoristas = [...new Set([...opc.motoristas, ...linhas.map(r => r.mot), ...F.motoristas])].sort(porNome);
    bar.innerHTML = barraFiltros(CAMPOS_TODOS, opc);
    solta = ligaFiltros(bar, CAMPOS_TODOS, () => { drill = null; if (periodo !== F.ini + F.fim) { periodo = F.ini + F.fim; carrega(); } else pinta(); });
  });
  return '<div id="pf"></div>';
};
