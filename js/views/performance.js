/* Performance: últimos N dias (até 30) realizados x mesmo número de dias anteriores. Só o que a diretoria decide: volume, receita, base de sellers, rotas. */
import * as f from '../fmt.js';
import * as Ch from '../charts.js';
import { carregaPeriodo, addDias, hoje, soma, paraData } from '../coleta.js';
import { baseRotas, opcoes } from '../modelo.js';
import { F, barraFiltros, ligaFiltros, CAMPOS_TODOS } from '../filtros.js';
import { TARIFA } from '../config.js';
import { card, grid, kpi, kpis, tabela, faixaDados, esc, botaoExcel, dl, dpp } from '../ui.js';

const CAMPOS = CAMPOS_TODOS.filter(k => k !== 'periodo' && k !== 'clientes'), MAXN = 30, br = s => s.slice(8) + '/' + s.slice(5, 7);
let solta = () => {};
export const sai = () => solta();

export default ({ S, C, depois, atualizado }) => {
  const base = baseRotas(S), opc = opcoes(S), info = id => base.get(id) || { nome: 'Seller ' + id, motorista: '(sem rota)' };
  depois(() => { const raiz = document.getElementById('pf'); raiz.innerHTML = barraFiltros(CAMPOS, opc) + '<div id="res"></div>'; solta = ligaFiltros(raiz, CAMPOS, pinta); pinta(); });
  const passa = id => { const i = base.get(id) || { motorista: '(sem rota)', cidade: '', bairro: '' }; return (!F.motoristas.size || F.motoristas.has(i.motorista)) && (!F.sellers.size || F.sellers.has(id)) && (!F.regioes.size || F.regioes.has(i.regiao)) && (!F.cidades.size || F.cidades.has(i.cidade)) && (!F.bairros.size || F.bairros.has(i.bairro)); };

  async function pinta() {
    const el = document.getElementById('res'); if (!el) return;
    const fim = addDias(hoje(), -1), ds = await carregaPeriodo(S, addDias(fim, -2 * MAXN + 1), fim); if (!document.getElementById('res')) return; atualizado(ds);
    // janela = metade do histórico contínuo (máx. 30 dias), para as duas metades terem dados reais
    let ini = fim; while (ds.porDia.has(addDias(ini, -1)) || ds.porDia.has(addDias(ini, -2))) ini = addDias(ini, ds.porDia.has(addDias(ini, -1)) ? -1 : -2);   // histórico contínuo (aceita 1 dia sem coleta, ex.: domingo)
    const N = Math.max(1, Math.min(MAXN, Math.floor(((paraData(fim) - paraData(ini)) / 864e5 + 1) / 2)));
    const dias = Array.from({ length: N }, (_, i) => addDias(fim, i - N + 1)), ant = dias.map(d => addDias(d, -N));
    // acumula por seller num bloco de dias; dia a dia para o gráfico
    const bloco = ds2 => { const m = new Map(), porDia = []; for (const d of ds2) { let t = 0; for (const [s, q] of ds.porDia.get(d) || []) if (passa(s)) { m.set(s, (m.get(s) || 0) + q); t += q; } porDia.push(t); } return { m, porDia, tot: soma(porDia, x => x), ativos: porDia.filter(x => x > 0).length }; };
    const A = bloco(dias), B = bloco(ant);
    if (!A.tot) { el.innerHTML = faixaDados(ds) + grid(card('Performance', 'Sem coletas', '<p class="vazio">Nenhuma coleta no período para os filtros escolhidos.</p>', 'g12')); return; }
    const top10 = [...A.m.values()].sort((a, b) => b - a).slice(0, 10), conc = soma(top10, x => x) / A.tot * 100;
    const concB = B.tot ? soma([...B.m.values()].sort((a, b) => b - a).slice(0, 10), x => x) / B.tot * 100 : 0;
    const novos = [...A.m.keys()].filter(s => !B.m.has(s)).length, perdidos = [...B.m.keys()].filter(s => !A.m.has(s)).length;
    // por motorista (rota)
    const rota = m => { const r = new Map(); for (const [s, q] of m) { const k = info(s).motorista; r.set(k, (r.get(k) || 0) + q); } return r; };
    const RA = rota(A.m), RB = rota(B.m);
    const linhasRota = [...RA].sort((a, b) => b[1] - a[1]).map(([k, q]) => `<tr><td>${esc(k)}</td><td class="num r">${f.n(q)}</td><td class="num r">${f.p(q / A.tot * 100)}</td><td class="num r">${dl(q, RB.get(k) || 0)}</td></tr>`);
    // maiores variações de seller (ganho e queda), onde a diretoria age
    const varia = [...new Set([...A.m.keys(), ...B.m.keys()])].map(s => ({ s, a: A.m.get(s) || 0, b: B.m.get(s) || 0 })).map(x => ({ ...x, d: x.a - x.b }));
    const linVar = arr => arr.map(x => `<tr><td>${esc(info(x.s).nome)}</td><td class="num r">${f.n(x.a)}</td><td class="num r">${f.n(x.b)}</td><td class="num r">${x.d > 0 ? '+' : ''}${f.n(x.d)}</td></tr>`);
    const cols = [['Seller'], [N + ' dias', 'r'], ['Anterior', 'r'], ['Variação', 'r']];
    const media = A.tot / (A.ativos || 1), mediaB = B.tot / (B.ativos || 1);

    el.innerHTML = faixaDados(ds) + kpis(
      kpi(`Volume (${N} dias)`, f.n(A.tot), dl(A.tot, B.tot), `vs ${N} dias anteriores`),
      kpi(`Receita (${N} dias)`, f.brl(A.tot * TARIFA), dl(A.tot, B.tot), 'pacotes × ' + f.brl2(TARIFA)),
      kpi('Média por dia operado', f.n(Math.round(media)), dl(media, mediaB), A.ativos + ' dias com coleta'),
      kpi('Sellers ativos', f.n(A.m.size), dl(A.m.size, B.m.size), `+${novos} novos · −${perdidos} perdidos`),
      kpi('Concentração top 10', f.p(conc), dpp(conc, concB), 'do volume em 10 sellers'))
    + grid(
      card('Volume diário', `${br(dias[0])} a ${br(fim)} x período anterior`, '<div id="c-vol"></div>', 'g7'),
      card('Por rota', 'Volume, participação e variação', tabela([['Motorista'], ['Volume', 'r'], ['Part.', 'r'], ['Var.', 'r']], linhasRota, 't-rota'), 'g5', botaoExcel('t-rota', 'Performance por rota')),
      card('Maiores quedas', 'Sellers que mais perderam volume', tabela(cols, linVar(varia.filter(x => x.d < 0).sort((a, b) => a.d - b.d).slice(0, 8)), 't-queda'), 'g6', botaoExcel('t-queda', 'Performance quedas')),
      card('Maiores ganhos', 'Sellers que mais cresceram', tabela(cols, linVar(varia.filter(x => x.d > 0).sort((a, b) => b.d - a.d).slice(0, 8)), 't-ganho'), 'g6', botaoExcel('t-ganho', 'Performance ganhos')));
    Ch.limpa();
    Ch.linha(document.getElementById('c-vol'), { labels: dias.map(br), series: [{ name: `Últimos ${N} dias`, color: C.c1, data: A.porDia, area: true }, { name: `${N} dias anteriores`, color: C.c4, data: B.porDia, dash: true }], fmt: f.n, minX: 40, h: 220, aria: 'Volume diário' });
  }
  return '<div id="pf"></div>';
};
