/* Coletas: análise do que foi coletado. Por motorista (dias, pacotes, receita), ritmo do mês, intensidade por hora,
   comparativo (altas e quedas) e sellers em queda. Os filtros valem para tudo e o botão "Limpar filtros" volta ao padrão. */
import * as f from '../fmt.js';
import * as Ch from '../charts.js';
import { carregaPeriodo, soma, diasEntre, addDias, paraData, iso } from '../coleta.js';
import { opcoes, baseRotas } from '../modelo.js';
import { F, barraFiltros, ligaFiltros } from '../filtros.js';
import { TARIFA } from '../config.js';
import { esc, cor, card, grid, faixaDemo, prog, botaoExcel, EXPORTA } from '../ui.js';
import { hhmm } from '../modelo.js';

const CAMPOS = ['periodo', 'motoristas', 'sellers', 'cidades', 'bairros', 'regioes', 'clientes'];
const H = Array.from({ length: 16 }, (_, i) => i + 6), DOW = ['dom', 'seg', 'ter', 'qua', 'qui', 'sex', 'sáb'];
const nomeOp = o => String(o || '').replace(/^CWL/, 'WCL').trim() || 'Sem nome no iMile';   // motorista = quem bipou; CWL e WCL são o mesmo
const br = s => s.slice(8) + '/' + s.slice(5, 7), vazio = s => s.size === 0, brl = f.brl2;
const kpi = (l, v, s, d) => `<div class="card kpi"><small>${l}</small><b>${v}</b><div class="row">${d || ''}<span class="sub">${s || ''}</span></div></div>`;
let solta = () => {}, topK = 's', cmpK = 's', cmpT = 'up', aviso = '';
export const sai = () => solta();

export default ({ S, C, depois, atualizado }) => {
  const opc = opcoes(S), base = baseRotas(S);
  const info = id => base.get(id) || { id, nome: id ? 'Seller ' + id : 'Lojas Marisa (sem ID no iMile)', motorista: '', cidade: '', bairro: '' };
  depois(() => monta());

  async function carga() {
    const mesAnt = addDias(F.fim.slice(0, 8) + '01', -1).slice(0, 8) + '01';     // 1º dia do mês anterior: base do comparativo
    return carregaPeriodo(S, F.ini < mesAnt ? F.ini : mesAnt, F.fim);
  }
  async function monta() {
    const raiz = document.getElementById('cl'); if (!raiz) return;
    const ds = await carga(); if (!document.getElementById('cl')) return;
    // lista de motoristas = quem bipou na base (mesma chave do filtro), não o cadastro de rotas
    const motoristas = [...new Set([...ds.dia.map(r => nomeOp(r.o)), ...F.motoristas])].sort((a, b) => a.localeCompare(b, 'pt-BR'));
    raiz.innerHTML = barraFiltros(CAMPOS, { ...opc, motoristas, clientes: [...new Set([...ds.dia.map(r => r.c), ...F.clientes])].sort((a, b) => a.localeCompare(b, 'pt-BR')) }) + '<div id="res"></div>';
    solta(); solta = ligaFiltros(raiz, CAMPOS, pinta);
    pinta();
  }

  async function pinta() {
    const el = document.getElementById('res'); if (!el) return;
    const ds = await carga(); if (!document.getElementById('res')) return; atualizado(ds);
    /* seller fora da base de rotas (lojas Marisa, drop off): região = a que o motorista que bipou mais coleta */
    const cont = new Map(); for (const r of ds.dia) { const g = (base.get(r.s) || {}).regiao; if (!g) continue; const k = nomeOp(r.o); let x = cont.get(k); if (!x) cont.set(k, x = new Map()); x.set(g, (x.get(g) || 0) + r.q); }
    const regMot = new Map([...cont].map(([k, x]) => [k, [...x].sort((a, b) => b[1] - a[1])[0][0]]));
    const regiao = r => (base.get(r.s) || {}).regiao || regMot.get(nomeOp(r.o)) || 'Sem região';
    const passa = r => { const i = info(r.s); return (vazio(F.motoristas) || F.motoristas.has(nomeOp(r.o))) && (vazio(F.sellers) || F.sellers.has(r.s)) && (vazio(F.cidades) || F.cidades.has(i.cidade)) && (vazio(F.bairros) || F.bairros.has(i.bairro)) && (vazio(F.regioes) || F.regioes.has(regiao(r))) && (vazio(F.clientes) || F.clientes.has(r.c)); };
    const todas = ds.dia.filter(passa), rows = todas.filter(r => r.d >= F.ini && r.d <= F.fim), dias = diasEntre(F.ini, F.fim);
    if (!rows.length && (F.motoristas.size || F.sellers.size)) {
      const ult = todas.reduce((m, r) => r.d > m ? r.d : m, '');
      if (ult) { aviso = `Sem coletas de ${br(F.ini)} a ${br(F.fim)} para o filtro escolhido · mostrando o último dia coletado (${br(ult)}).`; F.ini = F.fim = ult; F.preset = 'custom'; return monta(); }
    }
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


    /* sellers em queda: período atual x período anterior de mesmo tamanho (até 35 dias) */
    const n = dias.length, pAnt = [addDias(F.ini, -n), addDias(F.ini, -1)], atual = porSel, antes = new Map();
    if (n <= 35) for (const r of todas) if (r.d >= pAnt[0] && r.d <= pAnt[1]) antes.set(r.s, (antes.get(r.s) || 0) + r.q);
    const queda = [...antes].filter(([, a]) => a >= 10).map(([id, a]) => { const c = atual.get(id) || 0; return { id, a, c, v: (c - a) / a * 100, d: c - a }; }).filter(x => x.v <= -25).sort((x, y) => x.d - y.d).slice(0, 6);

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
        + x.sel.map(s => `<tr class="op-s" data-p="${i}"${aberto ? '' : ' hidden'}><td style="padding-left:18px"><b>${esc(s.nome)}</b><br><small class="mut">${esc([s.end, s.bairro, s.cidade, s.cep && 'CEP ' + s.cep].filter(Boolean).join(' · '))}</small></td><td class="num r">${f.n(s.t)}</td>${celDias(s.m)}</tr>`).join(''); }).join('');
    /* comparativo: período atual x anterior de mesmo tamanho, por seller/motorista/cliente/região; altas ou quedas, top 10 */
    const DIM = { s: r => r.s, m: r => nomeOp(r.o), c: r => r.c, r: regiao };
    const comparativo = () => { if (n > 35) return []; const k = DIM[cmpK], A = new Map(), B = new Map();
      for (const r of todas) { if (r.d >= pAnt[0] && r.d <= pAnt[1]) A.set(k(r), (A.get(k(r)) || 0) + r.q); else if (r.d >= F.ini && r.d <= F.fim) B.set(k(r), (B.get(k(r)) || 0) + r.q); }
      return [...new Set([...A.keys(), ...B.keys()])].map(id => { const a = A.get(id) || 0, c = B.get(id) || 0; return { id, nome: cmpK === 's' ? info(id).nome : id, sub: cmpK === 's' ? info(id).motorista : '', a, c, d: c - a }; })
        .filter(x => cmpT === 'up' ? x.d > 0 : x.d < 0).sort((x, y) => cmpT === 'up' ? y.d - x.d : x.d - y.d).slice(0, 10); };
    const linhasCmp = () => comparativo().map(x => `<tr><td><b>${esc(x.nome)}</b>${x.sub ? `<br><small class="mut">${esc(x.sub)}</small>` : ''}</td><td class="num r">${f.n(x.a)}</td><td class="num r">${f.n(x.c)}</td><td class="r"><span class="delta ${cmpT}">${cmpT === 'up' ? '▲ +' : '▼ '}${f.n(x.d)}</span></td></tr>`).join('') || '<tr><td colspan="4" class="vazio">Nada nesse recorte.</td></tr>';
    const botoes = (id, op, at) => `<div class="seg" id="${id}">${op.map(([k, t]) => `<button type="button" class="btn${k === at ? ' pri' : ''}" data-k="${k}">${t}</button>`).join('')}</div>`;
    const cli = new Map(), cliSel = new Map(); for (const r of rows) { let x = cli.get(r.c); if (!x) cli.set(r.c, x = new Map()); x.set(r.d, (x.get(r.d) || 0) + r.q); (cliSel.get(r.c) || cliSel.set(r.c, new Set()).get(r.c)).add(r.s); }
    const clis = [...cli].map(([nome, m]) => ({ nome, m, t: soma([...m.values()], v => v), s: cliSel.get(nome).size })).sort((a, b) => b.t - a.t);
    const linhasCli = clis.map(x => `<tr><td><b>${esc(x.nome)}</b> <span class="mut">${x.s} sellers · ${f.n1(x.t / (total || 1) * 100)}%</span></td><td class="num r"><b>${f.n(x.t)}</b></td>${celDias(x.m)}</tr>`).join('');
    const linhasQueda = queda.map(x => `<tr><td><b>${esc(info(x.id).nome)}</b><br><small class="mut">${esc(info(x.id).motorista)}</small></td><td class="num r">${f.n(x.a)}</td><td class="num r">${f.n(x.c)}</td><td class="r"><span class="delta dn">▼ ${f.n1(Math.abs(x.v))}%</span></td></tr>`).join('');

    el.innerHTML = faixaDemo(ds) + (aviso ? `<p class="note" role="status">${esc(aviso)}</p>` : '') + `<div class="kpis k6">${kpi('Pacotes coletados', f.n(total), 'no período filtrado')}${kpi('Receita gerada', brl(total * TARIFA), f.n(total) + ' × ' + brl(TARIFA))}${kpi('Sellers atendidos', f.n(porSel.size), 'com ao menos 1 pacote')}${kpi('Motoristas ativos', f.n(motoristas.filter(m => m.nome !== 'Sem nome no iMile').length), 'com coleta no período')}${kpi('Média por dia', ativos ? f.n(Math.round(total / ativos)) : '—', ativos + ' dia(s) com coleta')}${kpi('Ritmo do mês', ritmo == null ? '—' : (ritmo >= 0 ? '+' : '') + f.n1(ritmo) + '%', 'vs mesmo ponto do mês anterior')}</div>`
      + grid(
        card('Pacotes por dia', melhor ? 'Melhor dia: ' + br(melhor[0]) + ' com ' + f.n(melhor[1]) : 'Coletado', '<div id="c-d"></div>', 'g6'),
        card('Ritmo do mês', 'Acumulado dia a dia, este mês x mês anterior', '<div id="c-a"></div>', 'g6'),
        card('Ritmo do dia', `Acumulado hora a hora, ${br(F.fim)} x ${br(addDias(F.fim, -7))} (mesmo dia da semana anterior)`, '<div id="c-hr"></div>', 'g12'),
        card('Comparativo', n <= 35 ? `Maiores altas e quedas de pacotes x ${br(pAnt[0])}–${br(pAnt[1])} (período anterior de mesmo tamanho)` : 'Disponível para períodos de até 35 dias', n <= 35 ? `<div class="cmp-f">${botoes('cmp-t', [['up', 'Maiores altas'], ['dn', 'Maiores quedas']], cmpT)}${botoes('cmp-k', [['s', 'Sellers'], ['m', 'Motoristas'], ['c', 'Clientes'], ['r', 'Região']], cmpK)}</div><div class="tw tw-x" id="t-cmp"><table><thead><tr><th>Nome</th><th class="r">Antes</th><th class="r">Agora</th><th class="r">Diferença</th></tr></thead><tbody>${linhasCmp()}</tbody></table></div>` : '<p class="vazio">Escolha um período de até 35 dias.</p>', 'g12', n <= 35 ? botaoExcel('t-cmp', 'Comparativo') : ''),
        card('Sellers em queda', n <= 35 ? 'Mais de 25% abaixo do período anterior de mesmo tamanho' : 'Disponível para períodos de até 35 dias', n <= 35 ? `<div class="tw tw-x" id="t-queda"><table><thead><tr><th>Seller</th><th class="r">Antes</th><th class="r">Agora</th><th class="r">Variação</th></tr></thead><tbody>${linhasQueda || '<tr><td colspan="4" class="vazio">Nenhum seller em queda relevante.</td></tr>'}</tbody></table></div>` : '<p class="vazio">Escolha um período de até 35 dias.</p>', 'g6', n <= 35 ? botaoExcel('t-queda', 'Sellers em queda') : ''),
        card('Maiores', 'Top 10 do período', '<div id="c-s"></div>', 'g6', `<div class="seg" id="top-k">${[['s', 'Sellers'], ['m', 'Motoristas'], ['c', 'Clientes'], ['r', 'Região']].map(([k, t]) => `<button type="button" class="btn${k === topK ? ' pri' : ''}" data-k="${k}">${t}</button>`).join('')}</div>`),
        card('Coletado por motorista e dia', 'Quem bipou no iMile · clique no motorista para ver os sellers coletados (endereço, bairro, CEP e dia)', `<div class="tw tw-fit" id="t-op"><table><thead><tr><th>Motorista</th><th class="r">Total</th>${diasCol.map(d => `<th class="r">${d.slice(8)}<br><small>${d.slice(5, 7)}</small></th>`).join('')}</tr></thead><tbody>${linhasOp || '<tr><td colspan="2" class="vazio">Sem coletas no período.</td></tr>'}</tbody></table></div>`, 'g12', botaoExcel('t-op', 'Coletado por motorista e dia')),
        card('Coletado por cliente e dia', 'Clientes do iMile agrupados por marca (Marisa, TikTok, Kwai, Shein) · total, sellers, participação e cada dia', `<div class="tw tw-fit" id="t-cli"><table><thead><tr><th>Cliente</th><th class="r">Total</th>${diasCol.map(d => `<th class="r">${d.slice(8)}<br><small>${d.slice(5, 7)}</small></th>`).join('')}</tr></thead><tbody>${linhasCli || '<tr><td colspan="2" class="vazio">Sem coletas no período.</td></tr>'}</tbody></table></div>`, 'g12', botaoExcel('t-cli', 'Coletado por cliente e dia')),
        card('Por dia', 'Pacotes, sellers e receita', `<div class="tw tw-x" id="t-dia"><table><thead><tr><th>Dia</th><th class="r">Pacotes</th><th class="r">Sellers</th><th class="r">Receita</th></tr></thead><tbody>${linhasDia || '<tr><td colspan="4" class="vazio">Sem coletas.</td></tr>'}</tbody></table></div>`, 'g12', botaoExcel('t-dia', 'Coletas por dia')));

    Ch.limpa();
    const hm = new Map(); for (const r of ds.hora) if (r.d >= F.ini && r.d <= F.fim) hm.set(r.h, (hm.get(r.h) || 0) + r.q);
    Ch.barras(document.getElementById('c-d'), { labels: dias.map(br), series: [{ name: 'Coletado', color: C.c1, data: dias.map(d => porDia.get(d) || 0) }], fmt: f.n, minX: 36, h: 190, legend: false, rotulos: true, aria: 'Pacotes por dia' });
    Ch.linha(document.getElementById('c-a'), { labels: Array.from({ length: Math.max(diaFim, nAnt) }, (_, i) => String(i + 1)), series: [{ name: 'Este mês', color: C.c1, data: cur.slice(0, diaFim), area: true }, { name: 'Mês anterior', color: C.c4, data: ant, dash: true }], fmt: f.n, minX: 20, h: 190, aria: 'Acumulado do mês' });
    const acH = d => { const p = new Map(); for (const r of ds.hora) if (r.d === d) p.set(r.h, (p.get(r.h) || 0) + r.q); let a = 0; return H.map(h => (a += p.get(h) || 0)); };
    const hAgora = F.fim === iso(new Date()) ? new Date().getHours() : 99, hj = acH(F.fim).filter((_, i) => H[i] <= hAgora);
    Ch.linha(document.getElementById('c-hr'), { labels: H.map(h => String(h).padStart(2, '0') + 'h'), series: [{ name: br(F.fim), color: C.c1, data: hj, area: true }, { name: br(addDias(F.fim, -7)), color: C.c4, data: acH(addDias(F.fim, -7)), dash: true }], fmt: f.n, minX: 28, h: 190, aria: 'Acumulado por hora' });
    const desenhaTop = () => {
      const m = new Map(), chave = r => topK === 'm' ? nomeOp(r.o) : topK === 'c' ? r.c : topK === 'r' ? regiao(r) : r.s;
      for (const r of rows) m.set(chave(r), (m.get(chave(r)) || 0) + r.q);
      Ch.hbarras(document.getElementById('c-s'), { items: [...m].sort((a, b) => b[1] - a[1]).slice(0, 10).map(([k, q]) => ({ label: topK === 's' ? info(k).nome : k, value: q, extra: topK === 's' ? info(k).motorista : f.n1(q / (total || 1) * 100) + '% do total' })), fmt: f.n, color: C.c1 });
      el.querySelectorAll('#top-k button').forEach(b => b.classList.toggle('pri', b.dataset.k === topK));
    };
    desenhaTop(); el.querySelector('#top-k').onclick = e => { const b = e.target.closest('button'); if (b) { topK = b.dataset.k; desenhaTop(); } };
    aviso = '';
    const to = el.querySelector('#t-op'); const abre = tr => { const v = tr.getAttribute('aria-expanded') !== 'true'; tr.setAttribute('aria-expanded', v); tr.querySelector('.seta').textContent = v ? '▾' : '▸'; to.querySelectorAll(`.op-s[data-p="${tr.dataset.i}"]`).forEach(s => { s.hidden = !v; }); };
    if (to) { to.onclick = e => { const tr = e.target.closest('.op'); if (tr) abre(tr); }; to.onkeydown = e => { const tr = e.target.closest('.op'); if (tr && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); abre(tr); } }; }
    EXPORTA.set('t-op', () => ({ cab: ['Motorista', 'Seller', 'ID seller', 'Endereço', 'Bairro', 'Cidade', 'CEP', 'Total', ...diasCol],
      linhas: ops.flatMap(x => [[x.nome, '(total do motorista)', '', '', '', '', '', x.t, ...diasCol.map(d => x.m.get(d) || 0)],
        ...x.sel.map(s => [x.nome, s.nome, String(s.id), s.end || '', s.bairro || '', s.cidade || '', String(s.cep || ''), s.t, ...diasCol.map(d => s.m.get(d) || 0)])]) }));
    EXPORTA.set('t-cmp', () => ({ cab: ['Nome', 'Detalhe', 'Antes', 'Agora', 'Diferença'], linhas: comparativo().map(x => [x.nome, x.sub, x.a, x.c, x.d]) }));
    const cf = el.querySelector('.cmp-f'); if (cf) cf.onclick = e => { const b = e.target.closest('button'); if (!b) return; if (b.parentElement.id === 'cmp-t') cmpT = b.dataset.k; else cmpK = b.dataset.k;
      cf.querySelectorAll('button').forEach(x => x.classList.toggle('pri', x.dataset.k === (x.parentElement.id === 'cmp-t' ? cmpT : cmpK))); el.querySelector('#t-cmp tbody').innerHTML = linhasCmp(); };
    EXPORTA.set('t-cli', () => ({ cab: ['Cliente', 'Sellers', 'Total', ...diasCol], linhas: clis.map(x => [x.nome, x.s, x.t, ...diasCol.map(d => x.m.get(d) || 0)]) }));
    EXPORTA.set('t-dia', () => ({ cab: ['Data', 'Dia', 'Pacotes', 'Sellers', 'Receita (R$)'], linhas: dias.filter(d => porDia.has(d)).map(d => [d, DOW[paraData(d).getDay()], porDia.get(d), sellersDia.get(d).size, { v: porDia.get(d) * TARIFA, t: 'brl' }]) }));
  }
  return '<div id="cl"><p class="vazio">Carregando…</p></div>';
};
