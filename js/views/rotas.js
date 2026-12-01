/* Rotas: sellers por motorista (previsto x coletado), mapa e base geral. Tudo responde aos filtros. */
import * as f from '../fmt.js';
import * as Ch from '../charts.js';
import { carregaPeriodo, addDias } from '../coleta.js';
import { calcula, opcoes, hhmm } from '../modelo.js';
import { F, barraFiltros, ligaFiltros } from '../filtros.js';
import { localiza, coord, cepValido, naoAchados } from '../geo.js';
import { criaMapa } from '../mapa.js';
import { META } from '../config.js';
import { esc, cor, card, grid, faixaDemo, botaoExcel, EXPORTA } from '../ui.js';

const CAMPOS = ['periodo', 'motoristas', 'sellers', 'cidades', 'bairros'], LIM = 150, H = Array.from({ length: 16 }, (_, i) => i + 6);
const pct = v => v == null ? '<span class="mut">—</span>' : `<b class="${v >= META ? 'ok' : v >= META - 10 ? 'wn' : 'ruim'}">${f.n1(v)}%</b>`;
const txt = v => v == null ? '—' : f.n1(v) + '%';
const kpi = (l, v, s) => `<div class="card kpi"><small>${l}</small><b>${v}</b><div class="row"><span class="sub">${s || ''}</span></div></div>`;

let solta = () => {}, mapa = null, token = 0;
export const sai = () => { solta(); token++; if (mapa) { mapa.destroi(); mapa = null; } };

export default ({ S, C, depois, atualizado }) => {
  const opc = opcoes(S); let ds = null, M = null, mostrar = LIM, busca = '';
  depois(() => monta());

  async function monta() {
    const raiz = document.getElementById('rt'); if (!raiz) return;
    if (mapa) { mapa.destroi(); mapa = null; }
    ds = ds || await carregaPeriodo(S, addDias(F.ini, -0), F.fim);
    raiz.innerHTML = barraFiltros(CAMPOS, opc) + '<div id="res"></div>';
    solta(); solta = ligaFiltros(raiz, CAMPOS, pinta);
    pinta();
  }

  async function pinta() {
    const my = ++token, el = document.getElementById('res'); if (!el) return;
    ds = await carregaPeriodo(S, F.ini, F.fim); if (my !== token || !document.getElementById('res')) return;
    atualizado(ds); mostrar = LIM;
    M = calcula(S, ds, F); const t = M.tot, cores = new Map(M.motoristas.map((m, i) => [m.nome, cor(i)]));
    const linhasMot = M.motoristas.map(m => `<tr class="mot ${F.motoristas.has(m.nome) ? 'sel' : ''}" data-m="${esc(m.nome)}" tabindex="0"><td><i class="dot" style="background:${cores.get(m.nome)}"></i><b>${esc(m.nome)}</b></td><td class="num r">${m.sellersPrev}</td><td class="num r">${m.sellersCol}</td><td class="num r">${m.pendentes ? `<b class="ruim">${m.pendentes}</b>` : '0'}</td><td class="num r">${f.n(m.pacCol)}</td><td class="r">${pct(m.visit)}</td><td class="r">${pct(m.collect)}</td><td class="num r">${hhmm(m.ult)}</td></tr>`).join('');
    el.innerHTML = faixaDemo(ds) + `<div class="kpis k6">${kpi('Sellers previstos', f.n(t.sellersPrev))}${kpi('Sellers coletados', f.n(t.sellersCol))}${kpi('Pacotes previstos', t.pacPrev ? f.n(Math.round(t.pacPrev)) : '—')}${kpi('Pacotes coletados', f.n(t.pacCol))}${kpi('Visit rate', txt(t.visit), 'meta ' + META + '%')}${kpi('Collect rate', txt(t.collect), 'meta ' + META + '%')}</div>`
      + grid(
        card('Mapa das coletas', '<span id="geo-st">Cheio = coletado · contorno = pendente · linha fina = ordem das coletas (até 6 motoristas)</span>', '<div id="rt-map" role="img" aria-label="Mapa dos sellers por motorista"></div>', 'g7'),
        card('Motoristas', 'Clique para filtrar', `<div class="tw tw-c" id="t-mot"><table><thead><tr><th>Motorista</th><th class="r" title="Sellers previstos">Prev.</th><th class="r" title="Sellers visitados">Vis.</th><th class="r" title="Sellers pendentes">Pend.</th><th class="r">Pacotes</th><th class="r">Visit</th><th class="r">Collect</th><th class="r" title="Hora do último pacote bipado">Últ. bip</th></tr></thead><tbody>${linhasMot || '<tr><td colspan="8" class="vazio">Nenhum motorista nos filtros.</td></tr>'}</tbody></table></div>`, 'g5', botaoExcel('t-mot', 'Rotas por motorista')),
        card('Pacotes por dia', 'Coletado no período', '<div id="c-d"></div>', 'g6'),
        card('Pacotes por hora', 'Coletado no período', '<div id="c-h"></div>', 'g6'),
        card('Base geral', 'Previsto, coletado e hora do último pacote bipado por seller', `<div class="bsc"><input id="bs" class="inp" placeholder="Buscar vendedor, endereço, bairro, cidade ou motorista…" aria-label="Buscar na base" value="${esc(busca)}"><span id="bs-n" class="mut" role="status"></span></div><div class="tw tw-b" id="bs-t"></div>`, 'g12', botaoExcel('t-base', 'Base geral de sellers')));
    Ch.limpa();
    const dias = M.dias, hm = new Map(); for (const r of ds.hora) if (r.d >= F.ini && r.d <= F.fim) hm.set(r.h, (hm.get(r.h) || 0) + r.q);
    Ch.barras(document.getElementById('c-d'), { labels: dias.map(d => d.slice(8) + '/' + d.slice(5, 7)), series: [{ name: 'Coletado', color: C.c1, data: dias.map(d => M.porData.get(d) || 0) }], fmt: f.n, minX: 36, h: 170, legend: false, aria: 'Pacotes por dia' });
    Ch.linha(document.getElementById('c-h'), { labels: H.map(h => String(h).padStart(2, '0') + 'h'), series: [{ name: 'Coletado', color: C.c2, data: H.map(h => hm.get(h) || 0), area: true }], fmt: f.n, minX: 30, h: 170, legend: false, aria: 'Pacotes por hora' });
    EXPORTA.set('t-base', () => ({ cab: ['Vendedor', 'ID', 'Endereço', 'Bairro', 'Cidade', 'CEP', 'Motorista', 'Previsto (pacotes)', 'Coletado (pacotes)', 'Último bip'], linhas: M.sellers.map(x => [x.nome, String(x.id), x.end, x.bairro, x.cidade, String(x.cep || ''), x.motorista, Math.round(x.prev), x.col, hhmm(x.ult)]) }));
    EXPORTA.set('t-mot', () => ({ cab: ['Motorista', 'Sellers previstos', 'Sellers visitados', 'Sellers pendentes', 'Pacotes', 'Visit rate', 'Collect rate', 'Último bip'], linhas: M.motoristas.map(m => [m.nome, m.sellersPrev, m.sellersCol, m.pendentes, m.pacCol, m.visit == null ? '' : { v: m.visit, t: 'pct' }, m.collect == null ? '' : { v: m.collect, t: 'pct' }, hhmm(m.ult)]) }));
    tabela(); ligaEventos(el, cores); desenhaMapa(cores, true);
  }

  function tabela() {
    const q = busca.toLowerCase(), todos = M.sellers.filter(x => !q || (x.nome + ' ' + x.end + ' ' + x.bairro + ' ' + x.cidade + ' ' + x.motorista).toLowerCase().includes(q)).sort((a, b) => b.col - a.col || a.nome.localeCompare(b.nome, 'pt-BR'));
    const rows = todos.slice(0, mostrar).map(x => `<tr><td><b>${esc(x.nome)}</b><br><small class="mut">${esc(x.id)}</small></td><td>${esc(x.end)}</td><td>${esc(x.bairro)}</td><td>${esc(x.cidade)}</td><td>${esc(x.motorista)}</td><td class="num r">${x.prev ? f.n(Math.round(x.prev)) : '—'}</td><td class="num r">${f.n(x.col)}</td><td class="num r">${hhmm(x.ult)}</td></tr>`).join('');
    document.getElementById('bs-t').innerHTML = `<table><thead><tr><th>Vendedor</th><th>Endereço</th><th>Bairro</th><th>Cidade</th><th>Motorista</th><th class="r">Previsto</th><th class="r">Coletado</th><th class="r">Último bip</th></tr></thead><tbody>${rows || '<tr><td colspan="8" class="vazio">Nada encontrado.</td></tr>'}</tbody></table>${todos.length > mostrar ? `<button class="btn mais" id="bs-mais">Mostrar mais (${f.n(todos.length - mostrar)} restantes)</button>` : ''}`;
    document.getElementById('bs-n').textContent = f.n(todos.length) + ' sellers';
  }

  function ligaEventos(el, cores) {
    const alterna = nome => { if (F.motoristas.has(nome) && F.motoristas.size === 1) F.motoristas.clear(); else { F.motoristas.clear(); F.motoristas.add(nome); } monta(); };
    el.querySelector('#t-mot').onclick = e => { const tr = e.target.closest('.mot'); if (tr) alterna(tr.dataset.m); };
    el.querySelector('#t-mot').onkeydown = e => { const tr = e.target.closest('.mot'); if (tr && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); alterna(tr.dataset.m); } };
    let t; document.getElementById('bs').oninput = e => { clearTimeout(t); t = setTimeout(() => { busca = e.target.value; mostrar = LIM; tabela(); }, 120); };
    document.getElementById('bs-t').onclick = e => { if (e.target.id === 'bs-mais') { mostrar += LIM * 2; tabela(); } };
  }

  async function desenhaMapa(cores, ajusta) {
    const my = token, el = document.getElementById('rt-map'); if (!el) return;
    mapa = await criaMapa(el); if (!mapa || my !== token) return;
    const pontos = () => { const vistos = new Map(); return M.sellers.map(x => { let c = coord(cepValido(x.cep)); if (c) { const k = c[0].toFixed(5) + ',' + c[1].toFixed(5), n = vistos.get(k) || 0; vistos.set(k, n + 1); if (n) { const a = n * 2.399963, d = .00022 * Math.sqrt(n); c = [c[0] + Math.sin(a) * d, c[1] + Math.cos(a) * d]; } } return c ? { ll: c, mot: x.motorista, ult: x.ult, cor: cores.get(x.motorista) || '#888', ok: x.col > 0, html: `<b>${esc(x.nome)}</b><br>${esc(x.motorista)}<br>${esc(x.end)}<br>${esc(x.bairro)} · ${esc(x.cidade)}<br>Previsto ${x.prev ? f.n(Math.round(x.prev)) : '—'} · Coletado ${f.n(x.col)} · Último bip ${hhmm(x.ult)}` } : null; }).filter(Boolean); };
    const linhas = P => { const por = new Map(); for (const p of P) if (p.ok && p.ult != null) (por.get(p.mot) || por.set(p.mot, []).get(p.mot)).push(p); if (por.size > 6) return []; return [...por.values()].filter(a => a.length > 1).map(a => ({ cor: a[0].cor, pts: a.sort((u, v) => u.ult - v.ult).map(p => p.ll) })); };
    const P0 = pontos(); mapa.desenha(P0, ajusta, linhas(P0));
    const ceps = M.sellers.map(x => cepValido(x.cep)).filter(Boolean);
    localiza(ceps, (feito, total) => {
      if (my !== token || !mapa) return;
      const st = document.getElementById('geo-st'); if (st) st.textContent = feito < total ? `Localizando endereços ${feito}/${total}…` : 'Cheio = coletado · contorno = pendente · linha fina = ordem das coletas (até 6 motoristas)' + (naoAchados(ceps) ? ` · ${naoAchados(ceps)} CEP(s) sem localização` : '');
      const P = pontos(); mapa.desenha(P, feito >= total, linhas(P));
    });
  }
  return '<div id="rt"><p class="vazio">Carregando…</p></div>';
};
