import * as f from '../fmt.js';
import * as Ch from '../charts.js';
import { decifraGz } from '../auth.js';
import { indiceDados, marca, nomeOp } from '../coleta.js';
import { baseRotas } from '../modelo.js';
import { F, barraFiltros, ligaFiltros } from '../filtros.js';
import { card, grid, tabela, faixaDados, esc, botaoExcel, EXPORTA, paleta } from '../ui.js';

const META = 99, ALERTA = 80, MAX_DETALHE = 200, MAX_SELLERS = 50, MIN_RANKING = 20;
const CATS = ['Coletado', 'Coletado com atraso', 'Justificado', 'Pendente'], CHIPS = ['ok', 'warn', 'inf', 'bad'];
const CORES = ['var(--ok)', 'var(--warn)', 'var(--c1)', 'var(--bad)'];
const FILTROS = { motoristas: 'mot', sellers: 'sid', cidades: 'cidade', bairros: 'bairro', regioes: 'regiao', clientes: 'marcaCli', enderecos: 'endereco', coletor: 'coletor', descarregou: 'des', situacao: 'sit', status: 'st', prioridades: 'prio', horas: 'horaTxt' };
const CAMPOS = ['periodo', ...Object.keys(FILTROS)];
const br = s => s.slice(8) + '/' + s.slice(5, 7);
const pct = (a, b) => b ? f.n2(a / b * 100) + '%' : '—';
const cls = v => v >= META ? 'ok' : v >= ALERTA ? 'warn' : 'bad';
const selo = (a, b) => b ? `<span class="chip ${cls(a / b * 100)}">${pct(a, b)}</span>` : '—';
const chip = c => `<span class="chip ${CHIPS[c]}">${CATS[c]}</span>`;
const nomeMot = n => !n ? '(sem rota)' : / - /.test(n) ? nomeOp(n) : 'WCL - ' + n;
const porNome = (a, b) => String(a).localeCompare(String(b), 'pt-BR', { numeric: true });
const chaveGap = r => [r.mot, r.regiao || '—', r.cliente].join('|');
const chaveSeller = r => r.seller.toUpperCase() + '|' + r.cliente;
const coletorDe = (cat, st, mot) => cat > 1 ? '—' : st === 'DROP Recebeu' ? 'DROP' : st.startsWith('Coletado por ') ? st.slice(13) : mot.split(' - ')[0];

export function proximaAtualizacao(agora = Date.now()) {
  const d = new Date(agora - 3 * 3600e3);
  d.setUTCSeconds(0, 0);
  for (let i = 0; i < 4 * 1440; i++) {
    d.setUTCMinutes(d.getUTCMinutes() + 1);
    const dia = d.getUTCDay(), h = d.getUTCHours(), m = d.getUTCMinutes();
    if ((dia !== 1 && h === 0 && m === 10) || (dia && (m === 7 || m === 37) && h >= 7 && h <= (dia === 6 ? 19 : 22))) return d.toISOString();
  }
  return '';
}

let solta = () => {}, drill = null, ranking = 'pen', busca = '';
const cache = new Map();
export let atualiza = null;
export const sai = () => { atualiza = null; solta(); Ch.limpa(); };

async function abre(arq, versao) {
  const k = arq + versao;
  if (!cache.has(k)) cache.set(k, await decifraGz(`data/${arq}.json`));
  return cache.get(k);
}

function soma(linhas) {
  const t = { prev: 0, q: [0, 0, 0, 0] };
  for (const r of linhas) { t.prev += r.n; t.q[r.cat] += r.n; if (r.atraso) t.q[1] += r.n; }
  return t;
}

function agrupa(linhas, chave) {
  const m = new Map();
  for (const r of linhas) { const k = chave(r); (m.get(k) || m.set(k, []).get(k)).push(r); }
  return m;
}

const finalizado = rs => rs.some(r => r.cat === 0)
  || rs.some(r => r.cat === 2 && !/^Miss Scan|cancelado/i.test(r.st))
  || !rs.some(r => r.cat === 1 || r.cat === 3);

function visita(linhas) {
  const sellers = [...agrupa(linhas, chaveSeller).values()];
  return [sellers.filter(finalizado).length, sellers.length];
}

const grupos = (L, chave) => [...agrupa(L, chave)].map(([k, rs]) => ({ k, rs, r: rs[0], t: soma(rs), v: visita(rs) }));

function medidor(v) {
  const arco = (p, r) => [100 - r * Math.cos(Math.PI * p), 100 - r * Math.sin(Math.PI * p)];
  const [x, y] = arco(Math.min(1, v / 100), 80), [mx, my] = arco(META / 100, 68), [nx, ny] = arco(META / 100, 94);
  return `<svg viewBox="0 0 200 112" class="pf-medidor" role="img" aria-label="Performance de visita ${f.n2(v)}%, meta ${META}%">
<path d="M20 100A80 80 0 0 1 180 100" fill="none" stroke="var(--line)" stroke-width="16"/>
${v > 0 ? `<path d="M20 100A80 80 0 0 1 ${x.toFixed(2)} ${y.toFixed(2)}" fill="none" stroke="var(--${cls(v)})" stroke-width="16"/>` : ''}
<line x1="${mx}" y1="${my}" x2="${nx}" y2="${ny}" stroke="var(--tx)" stroke-width="2"/>
<text x="100" y="98" text-anchor="middle" class="ch-big">${f.n2(v)}%</text></svg>`;
}

const barras = itens => itens.length ? `<div class="hb">${itens.map(i => `<button type="button" class="hb-r" ${i.attr} title="${esc(i.dica)}"><span class="hb-l">${esc(i.rotulo)}</span><span class="hb-t"><i style="width:${Math.max(1, i.largura)}%;background:${i.cor}"></i>${i.meta ? `<u style="left:${i.meta}%"></u>` : ''}</span><b class="hb-v">${i.valor}</b></button>`).join('')}</div>` : '<p class="vazio">Nada a mostrar.</p>';

export default ({ S, depois, atualizado }) => {
  const base = baseRotas(S);
  let linhas = [], fora = [], ix = null, seq = 0;

  const passa = r => Object.entries(FILTROS).every(([k, campo]) => !F[k].size || F[k].has(r[campo]));

  const monta = (d, s) => {
    const b = base.get(s[0]), cidade = b?.cidade || s[3], bairro = b?.bairro || s[4], regiao = b?.regiao || s[5];
    return { d, sid: s[0], seller: s[1], mot: nomeMot(s[2]), atrib: nomeMot(s[2]), cidade, bairro, regiao, cliente: s[6], marcaCli: marca(s[6]), endereco: s[7] || '', prio: s[8] || 'Normal' };
  };

  const completa = (r, cat, st, hora, mot, des) => {
    const nome = nomeMot(mot);
    return Object.assign(r, { cat, st, hora, des, mot: nome, coletor: coletorDe(cat, st, nome), horaTxt: hora >= 0 ? String(hora).padStart(2, '0') + 'h' : '—' });
  };

  function marcaSituacao(lista) {
    for (const rs of agrupa(lista, r => r.d + '|' + chaveSeller(r)).values()) {
      const sit = finalizado(rs) ? 'Finalizado' : 'Pendente';
      rs.forEach(r => { r.sit = sit; });
    }
  }

  async function carrega() {
    const meu = ++seq, el = document.getElementById('res'); if (!el) return;
    if (!el.childElementCount) el.innerHTML = '<p class="vazio">Carregando…</p>';
    const [coletas, indice] = await Promise.all([indiceDados(), fetch('data/perf-index.json', { cache: 'no-store' }).then(r => r.ok ? r.json() : null).catch(() => null)]);
    const dias = (indice?.dias || []).filter(d => d >= F.ini && d <= F.fim);
    const dados = await Promise.all(dias.map(d => abre(`perf-${d}`, indice.atualizado).catch(() => null)));
    if (meu !== seq || !document.getElementById('res')) return;
    const abertos = dados.filter(Boolean), semColeta = abertos.filter(p => p.coleta === null);
    ix = {
      ...indice, coletas, ilegiveis: dias.filter((d, i) => !dados[i]),
      semColeta: semColeta.map(p => p.dia), previstoSemColeta: semColeta.reduce((a, p) => a + p.g.reduce((s, g) => s + g.at(-1), 0), 0),
    };
    const prox = proximaAtualizacao(), hojeBr = new Date(Date.now() - 3 * 3600e3).toISOString().slice(0, 10);
    atualizado({ proxima: (prox.startsWith(hojeBr) ? '' : br(prox.slice(0, 10)) + ' ') + prox.slice(11, 16), demo: coletas.demo, indice: coletas, atualizado: indice?.atualizado || coletas.atualizado });
    linhas = []; fora = [];
    for (const p of abertos.filter(p => p.coleta !== null)) {
      for (const g of p.g) {
        const [i, cat, st, hora, mot, atraso] = g;
        linhas.push(Object.assign(completa(monta(p.dia, p.sellers[i]), cat, st, hora, mot, g.length > 7 ? g[6] : '—'), { atraso, n: g.at(-1) }));
      }
      for (const [sid, seller, cliente, op, n] of p.fora) fora.push({ ...completa(monta(p.dia, [sid, seller, op, '', '', '', cliente]), 0, 'Fora do forecast', -1, op, '—'), op, n });
    }
    marcaSituacao(linhas);
    pinta(); if (!document.querySelector('#bar .fl-p:not([hidden])')) filtros();
  }

  function filtros() {
    const bar = document.getElementById('bar'); if (!bar) return;
    solta();
    const opc = {};
    for (const [k, campo] of Object.entries(FILTROS)) {
      const valores = new Set([...linhas.map(r => r[campo]), ...F[k]].filter(v => v !== '' && v != null));
      opc[k] = [...valores].sort(porNome);
    }
    const nomes = new Map(linhas.map(r => [r.sid, r.seller]));
    opc.sellers = opc.sellers.map(v => ({ v, t: `${nomes.get(v) || v} (${v})` })).sort((a, b) => porNome(a.t, b.t));
    bar.innerHTML = barraFiltros(CAMPOS, opc);
    let periodo = F.ini + F.fim;
    solta = ligaFiltros(bar, CAMPOS, () => { drill = null; if (periodo !== F.ini + F.fim) { periodo = F.ini + F.fim; carrega(); } else pinta(); });
  }

  function aviso() {
    const dm = (tipo, texto) => {
      const d = Object.entries(ix.falhas || {}).filter(([dia, t]) => dia >= F.ini && dia <= F.fim && t.includes(tipo)).map(([dia]) => br(dia));
      return d.length ? `<b>${texto}:</b> ${d.join(', ')}.` : '';
    };
    const partes = [
      ix.semColeta.length ? `<b>Sem dados de coleta do iMile:</b> ${ix.semColeta.map(br).join(', ')} (${f.n(ix.previstoSemColeta)} pacotes previstos). Esses dias ficam fora dos indicadores até a exportação voltar.` : '',
      dm('forecast', 'Forecast não guardado'),
      dm('central', 'Consulta ao Central Waybill incompleta, status podem aparecer como "Sem consulta"'),
      ix.ilegiveis.length ? `<b>Não foi possível abrir:</b> ${ix.ilegiveis.map(br).join(', ')}.` : '',
    ].filter(Boolean);
    return faixaDados({ demo: false, indice: ix.coletas }) + partes.map(p => `<div class="aviso" role="alert">${p}</div>`).join('');
  }

  const botao = (dim, v, texto) => `<button type="button" class="pf-link" data-dim="${dim}" data-v="${esc(v)}">${esc(texto)}</button>`;
  const num = v => `<td class="num r">${v}</td>`;
  const cabecas = (nomes, numericas) => nomes.map((c, i) => [c, numericas.includes(i) ? 'r' : '']);
  const numeros = g => [f.n(g.t.prev), ...g.t.q.map(f.n), selo(g.t.q[0], g.t.prev), selo(g.t.q[0] + g.t.q[2], g.t.prev), selo(...g.v)].map(num).join('');
  const brutos = g => [g.t.prev, ...g.t.q, pct(g.t.q[0], g.t.prev), pct(g.t.q[0] + g.t.q[2], g.t.prev), pct(...g.v)];
  const MEDIDAS = ['Previsto', 'Coletado', 'Com atraso', 'Justificado', 'Pendente', '% Coleta', '% Eficiência', '% Visita'];

  function indicadores(L, X, t) {
    const [col, atr, jus, pen] = t.q, [vOk, vTot] = visita(L), v = vOk / vTot * 100;
    const coletados = col, desc = soma(L.filter(r => r.des === 'Sim')).prev, semDesc = soma(L.filter(r => r.des === 'Não')).prev;
    const aberto = soma(L.filter(r => r.cat === 3 && r.sit === 'Pendente')).prev, nFora = X.reduce((a, r) => a + r.n, 0);
    const bloco = (rotulo, valor, sub, attr = '') => `<${attr ? 'button type="button"' : 'div'} class="card kpi" ${attr}><small>${rotulo}</small><b>${valor}</b><span class="sub">${sub}</span></${attr ? 'button' : 'div'}>`;
    const ver = c => `data-dim="cat" data-v="${c}"`;
    return `<section class="card g4 pf-visita"><h3>Performance de visita</h3>${medidor(v)}
<p><span class="chip ${cls(v)}">${v >= META ? 'Na meta' : v >= ALERTA ? 'Atenção' : 'Crítico'}</span> meta ${META}%</p><p class="sub">${f.n(vOk)} de ${f.n(vTot)} sellers previstos finalizados</p></section>
<div class="g8 pf-blocos">
${bloco('Previsto', f.n(t.prev), `${f.n(vTot)} sellers no forecast`)}
${bloco('Coletado (collect rate)', pct(col, t.prev), `${f.n(col)} do forecast, no dia`, ver(0))}
${bloco('Eficiência', pct(col + jus, t.prev), `${f.n(col + jus)} coletados + justificados`)}
${bloco('Pendente', f.n(pen), `${f.n(aberto)} em sellers não finalizados`, ver(3))}
${bloco('Justificado', f.n(jus), `${pct(jus, t.prev)} do previsto`, ver(2))}
${bloco('Com atraso', f.n(atr), `${pct(atr, t.prev)} coletado depois do dia`, ver(1))}
${bloco('Descarregado', pct(desc, coletados), `${f.n(desc)} sim · ${f.n(semDesc)} não · ${f.n(coletados - desc - semDesc)} a consultar`)}
${bloco('Fora do forecast', f.n(nFora), 'coletados sem previsão, não contam')}
</div>`;
  }

  function destino(t) {
    const partes = t.q.map((q, c) => ({ q, c })).filter(p => p.q && p.c !== 1);
    return card('Destino do previsto', `${f.n(t.prev)} pacotes · clique para ver a lista`, `<div class="pf-pilha">${partes.map(p => `<button type="button" data-dim="cat" data-v="${p.c}" style="flex:${p.q};background:${CORES[p.c]}" title="${CATS[p.c]}: ${f.n(p.q)}" aria-label="${CATS[p.c]}: ${f.n(p.q)}"></button>`).join('')}</div>
<div class="pf-leg">${t.q.map((q, c) => c === 1 ? '' : `<span><i style="background:${CORES[c]}"></i>${CATS[c]} <b>${f.n(q)}</b> ${pct(q, t.prev)}</span>`).join('')}</div>`, 'g12');
  }

  function pinta() {
    const el = document.getElementById('res'); if (!el) return;
    const y = window.scrollY;
    el.style.minHeight = y ? Math.max(0, y + innerHeight - (el.getBoundingClientRect().top + y)) + 'px' : '';
    desenhaTudo(el);
    window.scrollTo(0, y);
  }

  function desenhaTudo(el) {
    Ch.limpa();
    const L = linhas.filter(passa), X = fora.filter(passa);
    if (!L.length) {
      const msg = ix.semColeta.length && !linhas.length ? 'O forecast está guardado, mas ainda não chegou nenhuma coleta do iMile para o período.'
        : linhas.length ? 'Nenhum pacote para os filtros escolhidos.' : 'Sem forecast guardado no período. O histórico começa no primeiro dia em que o robô guardou o forecast.';
      el.innerHTML = aviso() + grid(card('Performance', '', `<p class="vazio">${msg}</p>`, 'g12'));
      return;
    }
    const t = soma(L), C = paleta();

    const motivos = grupos(L.filter(r => r.cat > 1), r => r.st).sort((a, b) => b.t.prev - a.t.prev);
    const maiorMotivo = motivos[0]?.t.prev || 1;
    const barMotivos = barras(motivos.slice(0, 12).map(g => ({ rotulo: g.k, valor: f.n(g.t.prev), largura: g.t.prev / maiorMotivo * 100, cor: CORES[g.r.cat], attr: `data-set="status" data-v="${esc(g.k)}"`, dica: `${CATS[g.r.cat]} · ${pct(g.t.prev, t.prev)} do previsto · clique para filtrar` })));

    const quem = grupos(L.filter(r => r.cat < 2), r => r.coletor).sort((a, b) => b.t.prev - a.t.prev);
    const barQuem = barras(quem.slice(0, 6).map(g => ({ rotulo: g.k, valor: `${f.n(g.t.prev)} · ${pct(g.t.prev, t.q[0])}`, largura: g.t.prev / quem[0].t.prev * 100, cor: C.c1, attr: `data-set="coletor" data-v="${esc(g.k)}"`, dica: 'Clique para filtrar' })));

    const gaps = grupos(L.filter(r => r.cat === 3), chaveGap).sort((a, b) => b.t.prev - a.t.prev).slice(0, 10);
    const linGap = gaps.map(g => `<tr><td>${botao('gap', g.k, g.r.mot)}</td><td>${esc(g.r.regiao || '—')}</td><td>${esc(g.r.cliente)}</td>${num(f.n(g.t.prev))}</tr>`);

    const motoristas = grupos(L, r => r.atrib);
    const escolhidos = ranking === 'pen'
      ? motoristas.filter(g => g.t.q[3]).sort((a, b) => b.t.q[3] - a.t.q[3])
      : motoristas.filter(g => g.t.prev >= MIN_RANKING).sort((a, b) => a.t.q[0] / a.t.prev - b.t.q[0] / b.t.prev);
    const maiorPen = Math.max(1, ...escolhidos.map(g => g.t.q[3]));
    const barMot = barras(escolhidos.slice(0, 12).map(g => {
      const taxa = g.t.q[0] / g.t.prev * 100, pen = ranking === 'pen';
      return { rotulo: g.k, valor: pen ? f.n(g.t.q[3]) : pct(g.t.q[0], g.t.prev), largura: pen ? g.t.q[3] / maiorPen * 100 : taxa, cor: pen ? 'var(--bad)' : `var(--${cls(taxa)})`, meta: pen ? 0 : META, attr: `data-dim="atrib" data-v="${esc(g.k)}"`, dica: `Previsto ${f.n(g.t.prev)} · coletado ${f.n(g.t.q[0])} · pendente ${f.n(g.t.q[3])}` };
    }));
    const abas = [['pen', 'Mais pendências'], ['perf', `Menor collect rate (${MIN_RANKING}+)`]].map(([k, n]) => `<button type="button" class="btn${k === ranking ? ' pri' : ''}" data-rank="${k}">${n}</button>`).join(' ');

    const regioes = grupos(L, r => r.regiao || '—').sort((a, b) => b.t.prev - a.t.prev);
    const barReg = barras(regioes.map(g => {
      const v = g.v[0] / g.v[1] * 100;
      return { rotulo: g.k, valor: pct(...g.v), largura: v, cor: `var(--${cls(v)})`, meta: META, attr: `data-set="regioes" data-v="${esc(g.k === '—' ? '' : g.k)}"`, dica: `Visita ${g.v[0]}/${g.v[1]} sellers · previsto ${f.n(g.t.prev)} · collect rate ${pct(g.t.q[0], g.t.prev)}` };
    }));
    EXPORTA.set('t-regiao', () => ({ cab: ['Região', ...MEDIDAS], linhas: regioes.map(g => [g.k, ...brutos(g)]) }));

    const clientes = grupos(L, r => r.cliente).sort((a, b) => b.t.prev - a.t.prev);
    const linCli = clientes.map(g => `<tr><td>${botao('cliente', g.k, g.k)}</td>${numeros(g)}</tr>`);
    EXPORTA.set('t-cliente', () => ({ cab: ['Cliente', ...MEDIDAS], linhas: clientes.map(g => [g.k, ...brutos(g)]) }));
    const linMot = motoristas.sort((a, b) => b.t.q[3] - a.t.q[3] || b.t.prev - a.t.prev).map(g => `<tr><td>${botao('atrib', g.k, g.k)}</td>${numeros(g)}</tr>`);
    EXPORTA.set('t-mot', () => ({ cab: ['Motorista atribuído', ...MEDIDAS], linhas: motoristas.map(g => [g.k, ...brutos(g)]) }));

    const dias = grupos(L, r => r.d).sort((a, b) => porNome(a.k, b.k));
    const horas = grupos(L.filter(r => r.cat === 0 && r.hora >= 0), r => r.hora).sort((a, b) => a.k - b.k);
    const pico = [...horas].sort((a, b) => b.t.prev - a.t.prev)[0];

    const extras = grupos(X.map(r => ({ ...r, cat: 0 })), r => [r.d, r.sid, r.seller, r.cliente, r.op].join('|')).sort((a, b) => b.t.prev - a.t.prev);
    const cabFora = ['Data', 'Seller ID', 'Seller', 'Cliente', 'Quem coletou', 'Pacotes'];
    const celFora = g => [br(g.r.d), g.r.sid, g.r.seller, g.r.cliente, g.r.op, g.t.prev];
    EXPORTA.set('t-fora', () => ({ cab: cabFora, linhas: extras.map(celFora) }));

    el.innerHTML = aviso() + grid(
      indicadores(L, X, t),
      destino(t),
      `<div class="g6 pf-col">${card('Motivos de justificativa e pendência', 'Azul justifica, vermelho segue pendente · clique para filtrar', barMotivos, '')}
${card('Quem coletou', 'Pacotes do forecast coletados', barQuem, '')}
${card('Visita por região', `Traço marca a meta de ${META}%`, barReg, '', botaoExcel('t-regiao', 'Performance por regiao'))}</div>`,
      `<div class="g6 pf-col">${card('Motoristas', 'Pelo motorista atribuído · clique para ver os pacotes', `<p class="pf-abas">${abas}</p>${barMot}`, '')}</div>`,
      gaps.length ? card('Onde está o gap', 'Motorista, região e cliente com mais pendentes', tabela(cabecas(['Motorista', 'Região', 'Cliente', 'Pendentes'], [3]), linGap, 't-gap'), 'g12', botaoExcel('t-gap', 'Performance gap')) : '',
      card('Coletado por hora', pico ? `Pico às ${String(pico.k).padStart(2, '0')}h com ${f.n(pico.t.prev)} pacotes` : 'Sem coletas', horas.length ? '<div id="ch-hora"></div>' : '<p class="vazio">Sem coletas.</p>', 'g12'),
      dias.length > 1 ? card('Evolução diária', 'Collect rate e visita por dia', '<div id="ch-dia"></div>', 'g12') : '',
      card('Performance por cliente', '', tabela(cabecas(['Cliente', ...MEDIDAS], [1, 2, 3, 4, 5, 6, 7, 8]), linCli, 't-cliente'), 'g12', botaoExcel('t-cliente', 'Performance por cliente')),
      card('Performance por motorista', '', `<div class="pf-rola">${tabela(cabecas(['Motorista atribuído', ...MEDIDAS], [1, 2, 3, 4, 5, 6, 7, 8]), linMot, 't-mot')}</div>`, 'g12', botaoExcel('t-mot', 'Performance por motorista')),
      card('Detalhado por seller', '', `<input class="inp" id="pf-q" type="search" placeholder="Buscar seller, ID, motorista, bairro, endereço ou status" aria-label="Buscar seller" value="${esc(busca)}"><div id="pf-sellers"></div>`, 'g12', botaoExcel('t-sellers', 'Performance por seller')),
      card('Fora do forecast', 'Coletados que não estavam em nenhum forecast. Não entram nos indicadores.', `<div class="pf-rola">${tabela(cabecas(cabFora, [5]), extras.slice(0, MAX_DETALHE).map(g => `<tr>${celFora(g).map((v, i) => `<td${i === 5 ? ' class="num r"' : ''}>${esc(v)}</td>`).join('')}</tr>`), 't-fora')}</div>`, 'g12', botaoExcel('t-fora', 'Performance fora do forecast')),
      `<details class="card g12"><summary>Como calculamos cada indicador</summary><ul class="pf-regras">
<li><b>Previsto:</b> pacotes do forecast do dia, guardado pelo robô.</li>
<li><b>Coletado (collect rate):</b> pacotes do forecast com bipe de coleta no próprio dia, ou recebidos por DROP ou terceiro, divididos pelo previsto.</li>
<li><b>Com atraso:</b> pacotes do forecast bipados depois do dia previsto. É só uma anotação: o pacote continua como pendente ou justificado no dia dele.</li>
<li><b>Fechamento:</b> o resultado do dia é salvo logo após a meia-noite e não muda mais.</li>
<li><b>Justificado:</b> ocorrência aceita no Central Waybill (loja fechada, produto indisponível, endereço, cancelado, miss scan).</li>
<li><b>Eficiência:</b> coletado mais justificado, dividido pelo previsto.</li>
<li><b>Visita:</b> sellers finalizados (com coleta ou justificativa de visita) sobre os sellers previstos. Meta ${META}%, atenção a partir de ${ALERTA}%.</li>
<li><b>Descarregado:</b> pacote coletado que já tem estação de recebimento no Central Waybill.</li></ul></details>`);

    const h = document.getElementById('ch-hora');
    if (h) Ch.barras(h, { labels: horas.map(g => String(g.k).padStart(2, '0') + 'h'), series: [{ name: 'Pacotes', color: C.c1, data: horas.map(g => g.t.prev) }], fmt: f.n, rotulos: true, legend: false, h: 200 });
    const d = document.getElementById('ch-dia');
    if (d) Ch.barras(d, { labels: dias.map(g => br(g.k)), series: [{ name: 'Collect rate %', color: C.c1, data: dias.map(g => +(g.t.q[0] / g.t.prev * 100).toFixed(1)) }, { name: 'Visita %', color: C.c2, data: dias.map(g => +(g.v[0] / g.v[1] * 100).toFixed(1)) }], fmt: f.n1, h: 240 });
    tabelaSellers(L);
    if (drill) detalhe(L);
  }

  function tabelaSellers(L) {
    const alvo = document.getElementById('pf-sellers'); if (!alvo) return;
    const todos = grupos(L, chaveSeller).map(g => {
      const principal = [...agrupa(g.rs, r => r.st)].sort((a, b) => soma(b[1]).prev - soma(a[1]).prev)[0][0];
      const coletaram = [...new Set(g.rs.filter(r => r.cat < 2).map(r => r.mot))].join(' / ');
      const hs = g.rs.filter(r => r.cat < 2 && r.hora >= 0).map(r => r.horaTxt).sort();
      return { ...g, principal, coletaram, hora: hs[0] || '—', sit: finalizado(g.rs) ? 'Finalizado' : 'Pendente' };
    }).sort((a, b) => b.t.q[3] - a.t.q[3] || b.t.prev - a.t.prev);
    const termo = busca.trim().toLowerCase();
    const lista = termo ? todos.filter(g => [g.r.seller, g.r.sid, g.r.atrib, g.coletaram, g.r.bairro, g.r.cidade, g.r.endereco, g.r.cliente, g.principal].join(' ').toLowerCase().includes(termo)) : todos;
    const cab = ['Seller', 'Situação', 'Status principal', 'Previsto', 'Coletado', 'Com atraso', 'Justificado', 'Pendente', '% Coleta', 'Motorista atribuído', 'Coletado por', 'Hora', 'Cliente', 'Prioridade', 'Região', 'Cidade', 'Bairro', 'Endereço', 'Seller ID'];
    const cel = g => [g.r.seller, g.sit, g.principal, g.t.prev, ...g.t.q, pct(g.t.q[0], g.t.prev), g.r.atrib, g.coletaram, g.hora, g.r.cliente, g.r.prio, g.r.regiao, g.r.cidade, g.r.bairro, g.r.endereco, g.r.sid];
    EXPORTA.set('t-sellers', () => ({ cab, linhas: lista.map(cel) }));
    const VIS = [0, 1, 2, 3, 4, 6, 7, 8, 9, 11, 12];
    const rows = lista.slice(0, MAX_SELLERS).map(g => `<tr>${cel(g).map((v, i) => !VIS.includes(i) ? '' : i === 0 ? `<td title="${esc(v)}">${botao('seller', g.r.seller, v)}</td>` : i === 1 ? `<td><span class="chip ${v === 'Finalizado' ? 'ok' : 'bad'}">${v}</span></td>` : i >= 3 && i <= 8 ? num(i === 8 ? selo(g.t.q[0], g.t.prev) : f.n(v)) : `<td title="${esc(v)}">${esc(v || '—')}</td>`).join('')}</tr>`);
    alvo.innerHTML = `<p class="sub">${f.n(lista.length)} sellers${lista.length > MAX_SELLERS ? ` · mostrando ${MAX_SELLERS}, use a busca ou o Excel para ver todos` : ''}</p>` + tabela(cabecas(cab, [3, 4, 5, 6, 7, 8]).filter((c, i) => VIS.includes(i)), rows, 't-sellers');
  }

  function casa(r) {
    const [dim, v] = drill;
    if (dim === 'cat') return v === '1' ? !!r.atraso : r.cat === +v;
    if (dim === 'gap') return r.cat === 3 && chaveGap(r) === v;
    return r[dim] === v;
  }

  async function detalhe(L) {
    const alvo = document.getElementById('det'), meu = seq, pedido = drill.join('|'); if (!alvo) return;
    if (!alvo.open) { alvo.innerHTML = card('Pacotes', 'Carregando…', '', ''); alvo.showModal(); }
    const dias = [...new Set(L.filter(casa).map(r => r.d))].sort(), pac = [];
    let falhou = false;
    for (const d of dias) {
      const s = await abre(`forecast-${d}`, ix.atualizado).catch(() => null);
      if (!s?.res) { falhou = true; continue; }
      const doSeller = s.sellers.map(x => monta(d, x));
      const doDia = s.wb.map((wb, i) => {
        const [cat, st, atraso, mot, des] = s.res[i], c = s.c[wb] || [];
        const hora = cat < 2 ? -1 : c[2]?.slice(0, 10) === d ? +c[2].slice(11, 13) : -1;
        return Object.assign(completa({ ...doSeller[s.s[i]] }, cat, st, hora, mot, des || '—'), { wb, atraso, c });
      });
      marcaSituacao(doDia);
      const horas = F.horas.size ? new Set(F.horas) : null;
      if (horas) F.horas.clear();
      pac.push(...doDia.filter(r => passa(r) && casa(r)));
      if (horas) horas.forEach(h => F.horas.add(h));
    }
    if (meu !== seq || pedido !== drill?.join('|') || !alvo.isConnected) return;
    const cab = ['Waybill', 'Data', 'Situação', 'Status', 'Motivo no iMile', 'Hora do motivo', 'Estação', 'Descarregado', 'Coletado em', 'Seller ID', 'Seller', 'Motorista', 'Atribuído no forecast', 'Cliente', 'Cidade', 'Bairro', 'Região', 'Endereço', 'Consultado em'];
    const cel = r => [r.wb, br(r.d), CATS[r.cat], r.st, r.c[1] || '', r.c[2] || '', r.c[4] || '', r.des, r.atraso ? br(r.atraso) : '', r.sid, r.seller, r.mot, r.atrib, r.cliente, r.cidade, r.bairro, r.regiao, r.endereco, (r.c[6] || '').slice(0, 16).replace('T', ' ')];
    EXPORTA.set('t-det', () => ({ cab, linhas: pac.map(cel) }));
    const rows = pac.slice(0, MAX_DETALHE).map(r => `<tr>${cel(r).map((v, i) => `<td>${i === 2 ? chip(r.cat) : esc(v)}</td>`).join('')}</tr>`);
    const nota = `${f.n(pac.length)} pacotes${pac.length > MAX_DETALHE ? ` · mostrando ${MAX_DETALHE}, o Excel leva todos` : ''}${F.horas.size ? ' · o filtro de hora não se aplica à lista' : ''}${falhou ? ' · há dia sem lista de pacotes' : ''}`;
    alvo.innerHTML = card('Pacotes', nota, `<div class="pf-rola">${tabela(cab.map(c => [c]), rows, 't-det')}</div>`, '', `<span>${botaoExcel('t-det', 'Performance pacotes')} <button type="button" class="btn" data-fecha="1">Fechar</button></span>`);
  }

  depois(async () => {
    const raiz = document.getElementById('pf');
    raiz.innerHTML = '<div id="bar"></div><div id="res"></div><dialog id="det"></dialog>';
    document.getElementById('det').addEventListener('close', () => { drill = null; });
    atualiza = () => carrega();
    raiz.addEventListener('click', e => {
      const b = e.target.closest('[data-dim],[data-set],[data-rank],[data-fecha]'); if (!b) return;
      if (b.dataset.set) {
        const s = F[b.dataset.set], v = b.dataset.v; if (!v) return;
        const marcado = s.has(v); s.clear(); if (!marcado) s.add(v);
        drill = null; pinta(); filtros();
      } else if (b.dataset.rank) { ranking = b.dataset.rank; pinta(); }
      else if (b.dataset.dim) { drill = [b.dataset.dim, b.dataset.v]; detalhe(linhas.filter(passa)); }
      else document.getElementById('det').close();
    });
    raiz.addEventListener('input', e => { if (e.target.id === 'pf-q') { busca = e.target.value; tabelaSellers(linhas.filter(passa)); } });
    await carrega();
  });
  return '<div id="pf"></div>';
};
