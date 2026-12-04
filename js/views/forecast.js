/* Previsão: média dos mesmos dias da semana nas últimas semanas, só dos sellers que costumam coletar naquele dia. */
import * as f from '../fmt.js';
import * as Ch from '../charts.js';
import { carregaPeriodo, previsaoDia, faixaDia, addDias, hoje, soma } from '../coleta.js';
import { baseRotas, opcoes } from '../modelo.js';
import { F, barraFiltros, ligaFiltros, CAMPOS_TODOS } from '../filtros.js';
import { TARIFA } from '../config.js';
import { card, grid, kpi, kpis, tabela, faixaDemo, esc, botaoExcel } from '../ui.js';

const CAMPOS = CAMPOS_TODOS.filter(k => k !== 'periodo' && k !== 'clientes'), DOW = ['dom', 'seg', 'ter', 'qua', 'qui', 'sex', 'sáb'], br = s => s.slice(8) + '/' + s.slice(5, 7);
const dow = s => DOW[new Date(+s.slice(0, 4), +s.slice(5, 7) - 1, +s.slice(8), 12).getDay()];
let solta = () => {};
export const sai = () => solta();

export default ({ S, C, depois, atualizado }) => {
  const base = baseRotas(S), opc = opcoes(S), nome = id => (base.get(id) || {}).nome || ('Seller ' + id);
  depois(() => { const raiz = document.getElementById('fc'); raiz.innerHTML = barraFiltros(CAMPOS, opc) + '<div id="res"></div>'; solta = ligaFiltros(raiz, CAMPOS, pinta); pinta(); });
  const passa = id => { const i = base.get(id) || { motorista: '(sem rota)', cidade: '', bairro: '' }; return (!F.motoristas.size || F.motoristas.has(i.motorista)) && (!F.sellers.size || F.sellers.has(id)) && (!F.regioes.size || F.regioes.has(i.regiao)) && (!F.cidades.size || F.cidades.has(i.cidade)) && (!F.bairros.size || F.bairros.has(i.bairro)); };
  const filtra = m => new Map([...m].filter(([id]) => passa(id)));

  async function pinta() {
    const el = document.getElementById('res'); if (!el) return;
    const h = hoje(), ds = await carregaPeriodo(S, addDias(h, -15), h); if (!document.getElementById('res')) return; atualizado(ds);
    if (!ds.temHistorico) { el.innerHTML = faixaDemo(ds) + grid(card('Previsão', 'Histórico insuficiente', '<p class="vazio">A previsão usa as últimas semanas de coleta. Assim que houver pelo menos 7 dias exportados, ela aparece aqui.</p>', 'g12')); return; }
    const prox = Array.from({ length: 14 }, (_, i) => addDias(h, i + 1)).filter(d => dow(d) !== 'dom');
    const P = prox.map(d => { const m = filtra(previsaoDia(ds, d)), tot = soma([...m.values()], x => x), fx = faixaDia(ds, d); return { d, m, tot, n: m.size, min: fx[0], max: fx[1] }; });
    const p7 = P.slice(0, 7), pico = P.reduce((a, x) => x.tot > a.tot ? x : a, P[0]);
    const [topId, topQ] = [...pico.m].sort((a, b) => b[1] - a[1])[0] || ['', 0];
    const real = Array.from({ length: 15 }, (_, i) => addDias(h, -i - 1)).filter(d => ds.porDia.has(d)).reverse();
    const R = real.map(d => ({ d, prev: soma([...filtra(previsaoDia(ds, d)).values()], x => x), real: soma([...filtra(ds.porDia.get(d)).values()], x => x) })).filter(x => x.prev > 0);
    const acc = R.length ? R.reduce((a, x) => a + Math.max(0, 1 - Math.abs(x.real - x.prev) / x.prev), 0) / R.length * 100 : null;
    const rows = p7.map(x => `<tr><td><b>${br(x.d)}</b> <span class="mut">${dow(x.d)}</span></td><td class="num r">${f.n(Math.round(x.tot))}</td><td class="num r">${f.brl2(x.tot * TARIFA)}</td><td class="num r">${x.max ? f.n(x.min) + ' – ' + f.n(x.max) : '—'}</td><td class="num r">${f.n(x.n)}</td></tr>`);
    el.innerHTML = faixaDemo(ds) + '<div class="demo" role="note"><b>Em desenvolvimento.</b> Esta previsão usa a média dos mesmos dias da semana e ainda será refinada.</div>' + kpis(
      kpi('Volume previsto (próx. 7 dias)', f.n(Math.round(soma(p7, x => x.tot))), '', 'pacotes'),
      kpi('Receita prevista (7 dias)', f.brl2(soma(p7, x => x.tot) * TARIFA), '', 'pacotes × ' + f.brl2(TARIFA)),
      kpi('Pico previsto', f.n(Math.round(pico.tot)), `<span class="delta dn">${br(pico.d)}</span>`, dow(pico.d)),
      kpi('Seller de maior volume no pico', esc(nome(topId)), '', f.n(Math.round(topQ)) + ' pacotes previstos'),
      kpi('Acurácia recente', acc == null ? '—' : f.p(acc), '', 'previsto x realizado'))
    + grid(
      card('Volume previsto', 'Próximos dias de operação', '<div id="c-prev"></div>', 'g7'),
      card('Próximos 7 dias', 'Faixa = menor e maior volume nos mesmos dias da semana', tabela([['Dia'], ['Previsto', 'r'], ['Receita', 'r'], ['Faixa', 'r'], ['Sellers', 'r']], rows, 't-prox'), 'g5', botaoExcel('t-prox', 'Previsao proximos 7 dias')),
      card('Previsto x realizado', 'Últimos 15 dias', '<div id="c-real"></div>', 'g12'));
    Ch.limpa();
    Ch.barras(document.getElementById('c-prev'), { labels: P.map(x => br(x.d)), series: [{ name: 'Previsto', color: C.c1, data: P.map(x => Math.round(x.tot)) }], fmt: f.n, minX: 40, h: 200, legend: false, aria: 'Volume previsto por dia' });
    Ch.barras(document.getElementById('c-real'), { labels: R.map(x => br(x.d)), series: [{ name: 'Previsto', color: C.c1, data: R.map(x => Math.round(x.prev)) }, { name: 'Realizado', color: C.c3, data: R.map(x => x.real) }], fmt: f.n, minX: 40, h: 200, aria: 'Previsto x realizado' });
  }
  return '<div id="fc"></div>';
};
