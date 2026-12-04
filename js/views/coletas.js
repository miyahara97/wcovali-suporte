/* Coletas: análise do que foi coletado. Por motorista (dias, pacotes, receita), ritmo do mês, intensidade por hora,
   concentração de sellers (curva ABC) e sellers em queda. Os filtros valem para tudo e o botão "Limpar filtros" volta ao padrão. */
import * as f from '../fmt.js';
import * as Ch from '../charts.js';
import { carregaPeriodo, soma, diasEntre, addDias, paraData } from '../coleta.js';
import { opcoes, baseRotas } from '../modelo.js';
import { F, barraFiltros, ligaFiltros } from '../filtros.js';
import { TARIFA } from '../config.js';
import { esc, cor, card, grid, faixaDemo, prog, botaoExcel, EXPORTA } from '../ui.js';
import { hhmm } from '../modelo.js';

const CAMPOS = ['periodo', 'motoristas', 'sellers', 'cidades', 'bairros'];
const H = Array.from({ length: 16 }, (_, i) => i + 6), DOW = ['dom', 'seg', 'ter', 'qua', 'qui', 'sex', 'sáb'];
const nomeOp = o => String(o || '').replace(/^CWL/, 'WCL').trim() || 'Sem nome no iMile';   // motorista = quem bipou; CWL e WCL são o mesmo
const br = s => s.slice(8) + '/' + s.slice(5, 7), vazio = s => s.size === 0, brl = f.brl2;
const kpi = (l, v, s, d) => `<div class="card kpi"><small>${l}</small><b>${v}</b><div class="row">${d || ''}<span class="sub">${s || ''}</span></div></div>`;
let solta = () => {};
export const sai = () => solta();

export default ({ S, C, depois, atualizado }) => {
  const opc = opcoes(S), base = baseRotas(S);
  const info = id => base.get(id) || { id, nome: 'Seller ' + id, motorista: '', cidade: '', bairro: '' };
  depois(() => monta());

  async function carga() {
    const mesAnt = addDias(F.fim.slice(0, 8) + '01', -1).slice(0, 8) + '01';     // 1º dia do mês anterior: base do comparativo
    return carregaPeriodo(S, F.ini < mesAnt ? F.ini : mesAnt, F.fim);
  }
  async function monta() {
    const raiz = document.getElementById('cl'); if (!raiz) return;
    const ds = await carga(); if (!document.getElementById('cl')) return;
    raiz.innerHTML = barraFiltros(CAMPOS, opc) + '<div id="res"></div>';
    solta(); solta = ligaFiltros(raiz, CAMPOS, pinta);
    pinta();
  }

  async function pinta() {
    const el = document.getElementById('res'); if (!el) return;
    const ds = await carga(); if (!document.getElementById('res')) return; atualizado(ds);
    const passa = r => { const i = info(r.s); return (vazio(F.motoristas) || F.motoristas.has(nomeOp(r.o))) && (vazio(F.sellers) || F.sellers.has(r.s)) && (vazio(F.cidades) || F.cidades.has(i.cidade)) && (vazio(F.bairros) || F.bairros.has(i.bairro)); };
    const todas = ds.dia.filter(passa), rows = todas.filter(r => r.d >= F.ini && r.d <= F.fim), dias = diasEntre(F.ini, F.fim);
    const total = soma(rows, r => r.q), porDia = new Map(), porSel = new Map(), sellersDia = new Map(), mot = new Map();
    for (const r of rows) {
      porDia.set(r.d, (porDia.get(r.d) || 0) + r.q); porSel.set(r.s, (porSel.get(r.s) || 0) + r.q);
      (sellersDia.get(r.d) || sellersDia.set(r.d, new Set()).get(r.d)).add(r.s);
      const m = nomeOp(r.o); let x = mot.get(m); if (!x) mot.set(m, x = { nome: m, dias: new Set(), pac: 0, sellers: new Set(), ult: null });
      x.dias.add(r.d); x.pac += r.q; x.sellers.add(r.s); if (r.u != null && (x.ult == null || r.u > x.ult)) x.ult = r.u;
    }
    const ativos = porDia.size, melhor = [...porDia].sort((a, b) => b[1] - a[1])[0];
    const motoristas = [...mot.values()].sort((a, b) => b.pac - a.pac), cores = new Map(motoristas.map((m, i) => [m.nome, cor(i)]));

    /* ritmo do mês: acumulado dia a dia, este mês x mês anterior (mesmos filtros) */
    const mesAtual = F.fim.slice(0, 7), iniMes = mesAtual + '-01', iniAnt = addDias(iniMes, -1).slice(0, 8) + '01', diaFim = +F.fim.slice(8);
    const acum = (ini, fim) => { const p = new Map(); for (const r of todas) if (r.d >= ini && r.d <= fim) p.set(+r.d.slice(8), (p.get(+r.d.slice(8)) || 0) + r.q); let a = 0; return diasEntre(ini, fim).map((_, i) => (a += p.get(i + 1) || 0)); };
    const nAnt = diasEntre(iniAnt, addDias(iniMes, -1)).length, cur = acum(iniMes, F.fim), ant = acum(iniAnt, addDias(iniMes, -1));
    const ritmo = ant[Math.min(diaFim, nAnt) - 1] ? (cur[diaFim - 1] / ant[Math.min(diaFim, nAnt) - 1] - 1) * 100 : null;

    /* intensidade: média de pacotes por hora, por dia da semana (últimas 5 semanas até o fim do período) */
    const j0 = addDias(F.fim, -34), mapaH = new Map(), ocorr = new Map();
    for (const r of ds.hora) if (r.d >= j0 && r.d <= F.fim) { const w = paraData(r.d).getDay(), k = w * 100 + r.h; mapaH.set(k, (mapaH.get(k) || 0) + r.q); }
    for (const d of new Set(ds.hora.filter(r => r.d >= j0 && r.d <= F.fim).map(r => r.d))) { const w = paraData(d).getDay(); ocorr.set(w, (ocorr.get(w) || 0) + 1); }
    const semana = [1, 2, 3, 4, 5, 6], matriz = semana.map(w => H.map(h => Math.round((mapaH.get(w * 100 + h) || 0) / (ocorr.get(w) || 1))));
    const pico = (() => { let b = [0, 0, 0]; semana.forEach((w, i) => H.forEach((h, j) => { if (matriz[i][j] > b[0]) b = [matriz[i][j], w, h]; })); return b; })();

    /* curva ABC: quantos sellers concentram o volume */
    const ord = [...porSel.values()].sort((a, b) => b - a); let ac = 0, n80 = 0, n95 = 0;
    ord.forEach((q, i) => { ac += q; if (!n80 && ac >= total * .8) n80 = i + 1; if (!n95 && ac >= total * .95) n95 = i + 1; });
    const curva = Array.from({ length: 20 }, (_, i) => { const k = Math.max(1, Math.round(ord.length * (i + 1) / 20)); return total ? Math.round(soma(ord.slice(0, k), x => x) / total * 100) : 0; });

    /* sellers em queda: período atual x período anterior de mesmo tamanho (até 35 dias) */
    const n = dias.length, pAnt = [addDias(F.ini, -n), addDias(F.ini, -1)], atual = porSel, antes = new Map();
    if (n <= 35) for (const r of todas) if (r.d >= pAnt[0] && r.d <= pAnt[1]) antes.set(r.s, (antes.get(r.s) || 0) + r.q);
    const queda = [...antes].filter(([, a]) => a >= 10).map(([id, a]) => { const c = atual.get(id) || 0; return { id, a, c, v: (c - a) / a * 100, d: c - a }; }).filter(x => x.v <= -25).sort((x, y) => x.d - y.d).slice(0, 6);

    const linhasMot = motoristas.map(m => `<tr class="mot ${F.motoristas.has(m.nome) ? 'sel' : ''}" data-m="${esc(m.nome)}" tabindex="0"><td><i class="dot" style="background:${cores.get(m.nome)}"></i><b>${esc(m.nome)}</b></td><td class="num r">${m.dias.size}</td><td class="num r">${f.n(m.pac)}</td><td class="num r">${f.n(Math.round(m.pac / m.dias.size))}</td><td class="num r">${m.sellers.size}</td><td class="num r"><b>${brl(m.pac * TARIFA)}</b></td><td class="num r">${hhmm(m.ult)}</td><td class="barra">${prog(total ? m.pac / (motoristas[0].pac || 1) * 100 : 0, cores.get(m.nome))}</td></tr>`).join('');
    const linhasDia = dias.filter(d => porDia.has(d)).reverse().map(d => { const q = porDia.get(d); return `<tr><td><b>${br(d)}</b> <span class="mut">${DOW[paraData(d).getDay()]}</span></td><td class="num r">${f.n(q)}</td><td class="num r">${f.n(sellersDia.get(d).size)}</td><td class="num r">${brl(q * TARIFA)}</td></tr>`; }).join('');
    /* quem bipou (motorista real do iMile) x dia, com total; CWL e WCL são o mesmo motorista */
    const diasCol = dias.filter(d => porDia.has(d)), op = new Map(), opSel = new Map();
    for (const r of rows) {
      const k = nomeOp(r.o); let x = op.get(k); if (!x) op.set(k, x = new Map()); x.set(r.d, (x.get(r.d) || 0) + r.q);
      let ss = opSel.get(k); if (!ss) opSel.set(k, ss = new Map()); let s = ss.get(r.s); if (!s) ss.set(r.s, s = new Map()); s.set(r.d, (s.get(r.d) || 0) + r.q);
    }
    const ops = [...op].map(([nome, m]) => ({ nome, m, t: soma([...m.values()], v => v),
      sel: [...opSel.get(nome)].map(([id, m]) => ({ ...info(id), m, t: soma([...m.values()], v => v) })).sort((a, b) => b.t - a.t) })).sort((a, b) => b.t - a.t);
    const celDias = m => diasCol.map(d => `<td class="num r">${m.get(d) ? f.n(m.get(d)) : '–'}</td>`).join('');
    const linhasOp = ops.map((x, i) => { const aberto = F.motoristas.has(x.nome);
      return `<tr class="op" data-i="${i}" tabindex="0" style="cursor:pointer" aria-expanded="${aberto}"><td><span class="seta">${aberto ? '▾' : '▸'}</span> <b>${esc(x.nome)}</b> <span class="mut">${x.sel.length} sellers</span></td><td class="num r"><b>${f.n(x.t)}</b></td>${celDias(x.m)}</tr>`
        + x.sel.map(s => `<tr class="op-s" data-p="${i}"${aberto ? '' : ' hidden'}><td style="padding-left:28px"><b>${esc(s.nome)}</b><br><small class="mut">${esc([s.end, s.bairro, s.cidade, s.cep && 'CEP ' + s.cep].filter(Boolean).join(' · '))}</small></td><td class="num r">${f.n(s.t)}</td>${celDias(s.m)}</tr>`).join(''); }).join('');
    const linhasQueda = queda.map(x => `<tr><td><b>${esc(info(x.id).nome)}</b><br><small class="mut">${esc(info(x.id).motorista)}</small></td><td class="num r">${f.n(x.a)}</td><td class="num r">${f.n(x.c)}</td><td class="r"><span class="delta dn">▼ ${f.n1(Math.abs(x.v))}%</span></td></tr>`).join('');

    el.innerHTML = faixaDemo(ds) + `<div class="kpis k6">${kpi('Pacotes coletados', f.n(total), 'no período filtrado')}${kpi('Receita gerada', brl(total * TARIFA), f.n(total) + ' × ' + brl(TARIFA))}${kpi('Sellers atendidos', f.n(porSel.size), 'com ao menos 1 pacote')}${kpi('Motoristas ativos', f.n(motoristas.filter(m => m.nome !== 'Sem nome no iMile').length), 'com coleta no período')}${kpi('Média por dia', ativos ? f.n(Math.round(total / ativos)) : '—', ativos + ' dia(s) com coleta')}${kpi('Ritmo do mês', ritmo == null ? '—' : (ritmo >= 0 ? '+' : '') + f.n1(ritmo) + '%', 'vs mesmo ponto do mês anterior')}</div>`
      + grid(
        card('Pacotes por dia', melhor ? 'Melhor dia: ' + br(melhor[0]) + ' com ' + f.n(melhor[1]) : 'Coletado', '<div id="c-d"></div>', 'g6'),
        card('Ritmo do mês', 'Acumulado dia a dia, este mês x mês anterior', '<div id="c-a"></div>', 'g6'),
        card('Motoristas', 'Dias coletados, pacotes e receita gerada · clique em um motorista para filtrar', `<div class="tw tw-x" id="t-mot"><table><thead><tr><th>Motorista</th><th class="r">Dias</th><th class="r">Pacotes</th><th class="r">Média/dia</th><th class="r">Sellers</th><th class="r">Receita</th><th class="r">Último bip</th><th>Receita relativa</th></tr></thead><tbody>${linhasMot || '<tr><td colspan="8" class="vazio">Sem coletas nos filtros.</td></tr>'}</tbody></table></div>`, 'g12', botaoExcel('t-mot', 'Coletas por motorista')),
        card('Coletado por motorista e dia', 'Quem bipou no iMile · clique no motorista para ver os sellers coletados (endereço, bairro, CEP e dia)', `<div class="tw tw-x" id="t-op"><table><thead><tr><th>Motorista</th><th class="r">Total</th>${diasCol.map(d => `<th class="r">${br(d)}</th>`).join('')}</tr></thead><tbody>${linhasOp || '<tr><td colspan="2" class="vazio">Sem coletas no período.</td></tr>'}</tbody></table></div>`, 'g12', botaoExcel('t-op', 'Coletado por motorista e dia')),
        card('Intensidade da coleta', pico[0] ? `Pacotes por hora, média das últimas 5 semanas · pico: ${DOW[pico[1]]} às ${String(pico[2]).padStart(2, '0')}h` : 'Pacotes por hora, média das últimas 5 semanas', '<div id="c-h"></div>', 'g7'),
        card('Concentração de sellers', n80 ? `${f.n1(n80 / ord.length * 100)}% dos sellers (${f.n(n80)}) geram 80% do volume` : 'Curva ABC', `<div id="c-abc"></div><p class="note">95% do volume vem de ${f.n(n95)} de ${f.n(ord.length)} sellers.</p>`, 'g5'),
        card('Sellers em queda', n <= 35 ? 'Mais de 25% abaixo do período anterior de mesmo tamanho' : 'Disponível para períodos de até 35 dias', n <= 35 ? `<div class="tw tw-x" id="t-queda"><table><thead><tr><th>Seller</th><th class="r">Antes</th><th class="r">Agora</th><th class="r">Variação</th></tr></thead><tbody>${linhasQueda || '<tr><td colspan="4" class="vazio">Nenhum seller em queda relevante.</td></tr>'}</tbody></table></div>` : '<p class="vazio">Escolha um período de até 35 dias.</p>', 'g6', n <= 35 ? botaoExcel('t-queda', 'Sellers em queda') : ''),
        card('Maiores sellers', 'Top 10 do período', '<div id="c-s"></div>', 'g6'),
        card('Por dia', 'Pacotes, sellers e receita', `<div class="tw tw-x" id="t-dia"><table><thead><tr><th>Dia</th><th class="r">Pacotes</th><th class="r">Sellers</th><th class="r">Receita</th></tr></thead><tbody>${linhasDia || '<tr><td colspan="4" class="vazio">Sem coletas.</td></tr>'}</tbody></table></div>`, 'g12', botaoExcel('t-dia', 'Coletas por dia')));

    Ch.limpa();
    const hm = new Map(); for (const r of ds.hora) if (r.d >= F.ini && r.d <= F.fim) hm.set(r.h, (hm.get(r.h) || 0) + r.q);
    Ch.barras(document.getElementById('c-d'), { labels: dias.map(br), series: [{ name: 'Coletado', color: C.c1, data: dias.map(d => porDia.get(d) || 0) }], fmt: f.n, minX: 36, h: 190, legend: false, aria: 'Pacotes por dia' });
    Ch.linha(document.getElementById('c-a'), { labels: Array.from({ length: Math.max(diaFim, nAnt) }, (_, i) => String(i + 1)), series: [{ name: 'Este mês', color: C.c1, data: cur.slice(0, diaFim), area: true }, { name: 'Mês anterior', color: C.c4, data: ant, dash: true }], fmt: f.n, minX: 20, h: 190, aria: 'Acumulado do mês' });
    Ch.calor(document.getElementById('c-h'), { rows: semana.map(w => DOW[w]), cols: H.map(h => String(h).padStart(2, '0') + 'h'), data: matriz, fmt: v => f.n(v) + ' pacotes/h' });
    Ch.linha(document.getElementById('c-abc'), { labels: curva.map((_, i) => (i + 1) * 5 + '%'), series: [{ name: '% do volume', color: C.c2, data: curva, area: true }], fmt: v => v + '%', yFmt: v => v + '%', min: 0, max: 100, ticks: [0, 25, 50, 75, 100], minX: 46, h: 170, legend: false, aria: 'Curva ABC de sellers' });
    Ch.hbarras(document.getElementById('c-s'), { items: [...porSel].sort((a, b) => b[1] - a[1]).slice(0, 10).map(([id, q]) => ({ label: info(id).nome, value: q, extra: info(id).motorista })), fmt: f.n, color: C.c1 });
    const tm = el.querySelector('#t-mot'); const alterna = nome => { if (F.motoristas.size === 1 && F.motoristas.has(nome)) F.motoristas.clear(); else { F.motoristas.clear(); F.motoristas.add(nome); } monta(); };
    if (tm) { tm.onclick = e => { const tr = e.target.closest('.mot'); if (tr) alterna(tr.dataset.m); }; tm.onkeydown = e => { const tr = e.target.closest('.mot'); if (tr && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); alterna(tr.dataset.m); } }; }
    EXPORTA.set('t-mot', () => ({ cab: ['Motorista', 'Dias coletados', 'Pacotes', 'Média por dia', 'Sellers', 'Receita (R$)', 'Último bip'], linhas: motoristas.map(m => [m.nome, m.dias.size, m.pac, Math.round(m.pac / m.dias.size), m.sellers.size, { v: m.pac * TARIFA, t: 'brl' }, hhmm(m.ult)]) }));
    const to = el.querySelector('#t-op'); const abre = tr => { const v = tr.getAttribute('aria-expanded') !== 'true'; tr.setAttribute('aria-expanded', v); tr.querySelector('.seta').textContent = v ? '▾' : '▸'; to.querySelectorAll(`.op-s[data-p="${tr.dataset.i}"]`).forEach(s => { s.hidden = !v; }); };
    if (to) { to.onclick = e => { const tr = e.target.closest('.op'); if (tr) abre(tr); }; to.onkeydown = e => { const tr = e.target.closest('.op'); if (tr && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); abre(tr); } }; }
    EXPORTA.set('t-op', () => ({ cab: ['Motorista', 'Seller', 'ID seller', 'Endereço', 'Bairro', 'Cidade', 'CEP', 'Total', ...diasCol],
      linhas: ops.flatMap(x => [[x.nome, '(total do motorista)', '', '', '', '', '', x.t, ...diasCol.map(d => x.m.get(d) || 0)],
        ...x.sel.map(s => [x.nome, s.nome, String(s.id), s.end || '', s.bairro || '', s.cidade || '', String(s.cep || ''), s.t, ...diasCol.map(d => s.m.get(d) || 0)])]) }));
    EXPORTA.set('t-dia', () => ({ cab: ['Data', 'Dia', 'Pacotes', 'Sellers', 'Receita (R$)'], linhas: dias.filter(d => porDia.has(d)).map(d => [d, DOW[paraData(d).getDay()], porDia.get(d), sellersDia.get(d).size, { v: porDia.get(d) * TARIFA, t: 'brl' }]) }));
  }
  return '<div id="cl"><p class="vazio">Carregando…</p></div>';
};
