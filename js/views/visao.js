import * as f from '../fmt.js';
import * as Ch from '../charts.js';
import { carregaPeriodo, addDias, horario, soma, hoje } from '../coleta.js';
import { calcula } from '../modelo.js';
import { F, barraFiltros, ligaFiltros } from '../filtros.js';
import { TARIFA, META } from '../config.js';
import { card, grid, faixaDemo, prog } from '../ui.js';

const H = Array.from({ length: 16 }, (_, i) => i + 6);
const vazios = () => ({ motoristas: new Set(), sellers: new Set(), cidades: new Set(), bairros: new Set(), clientes: new Set() });
const pct = v => v == null ? '—' : f.n1(v) + '%';
const hhmm = h => { if (h == null) return '—'; const m = Math.round(h * 60); return String(Math.floor(m / 60)).padStart(2, '0') + ':' + String(m % 60).padStart(2, '0'); };

let solta = () => {};
export const sai = () => solta();

export default ({ S, C, depois, atualizado }) => {
  depois(() => { solta = ligaFiltros(document.getElementById('vz'), ['periodo'], pinta); pinta(); });

  async function pinta() {
    const el = document.getElementById('res'); if (!el) return;
    const mesIni = F.fim.slice(0, 8) + '01', ds = await carregaPeriodo(S, F.ini < mesIni ? F.ini : mesIni, F.fim);
    if (!document.getElementById('res')) return;
    atualizado(ds);
    const m = calcula(S, ds, { ini: F.ini, fim: F.fim, ...vazios() }), t = m.tot;
    const pacMes = soma(ds.dia.filter(r => r.d >= mesIni && r.d <= F.fim), r => r.q), pacPeriodo = t.pacCol;
    const horas = ds.hora.filter(r => r.d >= F.ini && r.d <= F.fim), hm = horario(horas);
    const meta = META, corTaxa = v => v == null ? C.c4 : v >= meta ? C.c3 : C.c4;
    const progresso = t.pacPrev > 0 ? Math.min(100, pacPeriodo / t.pacPrev * 100) : 0;
    el.innerHTML = faixaDemo(ds) + `<div class="kpis k3">
<div class="card kpi"><small>Pacotes coletados</small><b>${f.n(pacPeriodo)}<em> de ${t.pacPrev ? f.n(Math.round(t.pacPrev)) : '—'} previstos</em></b>${prog(progresso, progresso >= meta ? C.c3 : '')}<div class="row"><span class="delta ${progresso >= meta ? 'up' : 'flat'}">${t.pacPrev ? f.n1(pacPeriodo / t.pacPrev * 100) + '% do previsto' : 'sem histórico para prever'}</span><span class="sub">${f.n(t.sellersCol)} de ${f.n(t.sellersPrev)} sellers</span></div></div>
<div class="card kpi"><small>Horário médio da coleta</small><b>${hhmm(hm)}</b><div class="row"><span class="sub">média ponderada pelos pacotes do período</span></div></div>
<div class="card kpi"><small>Receita do mês</small><b>${f.brl2(pacMes * TARIFA)}</b><div class="row"><span class="sub">${f.n(pacMes)} pacotes × ${f.brl2(TARIFA)} · até ${f.dataBR(F.fim).slice(0, 5)}</span></div></div></div>`
    + grid(
      card('Coletas por hora', F.ini === F.fim ? 'Pacotes por hora, comparado à média do mesmo dia da semana' : 'Pacotes por hora no período', '<div id="c-h"></div>', 'g8'),
      card('Taxas de coleta', `Meta ${meta}%`, `<div class="duo"><div><div id="c-v"></div><small>Visit rate</small></div><div><div id="c-c"></div><small>Collect rate</small></div></div><p class="note">Visit rate: sellers coletados ÷ previstos. Collect rate: pacotes coletados ÷ previstos.${F.fim === hoje() ? ' Com o dia em andamento, o previsto é o dia completo.' : ''}</p>`, 'g4'));
    Ch.limpa();
    const por = new Map(); for (const r of horas) por.set(r.h, (por.get(r.h) || 0) + r.q);
    const agora = new Date().getHours(), corte = F.fim === hoje() ? H.filter(h => h <= agora).length : H.length;   // não desenha queda falsa nas horas que ainda não passaram
    const series = [{ name: 'Coletado', color: C.c1, data: H.slice(0, corte).map(h => por.get(h) || 0), area: true }];
    if (F.ini === F.fim) {
      const ref = [1, 2, 3, 4].map(k => addDias(F.ini, -7 * k)).filter(d => ds.hora.some(r => r.d === d)), mm = new Map();
      for (const r of ds.hora) if (ref.includes(r.d)) mm.set(r.h, (mm.get(r.h) || 0) + r.q);
      if (ref.length) series.push({ name: 'Média dos últimos ' + ref.length + ' mesmos dias', color: C.c4, data: H.map(h => Math.round((mm.get(h) || 0) / ref.length)), dash: true });
    }
    Ch.linha(document.getElementById('c-h'), { labels: H.map(h => String(h).padStart(2, '0') + 'h'), series, fmt: f.n, minX: 30, h: 210, aria: 'Pacotes coletados por hora' });
    for (const [id, v] of [['c-v', t.visit], ['c-c', t.collect]]) Ch.anel(document.getElementById(id), { size: 132, value: Math.min(v || 0, 100), max: 100, texto: pct(v), label: 'meta ' + meta + '%', color: corTaxa(v), aria: id === 'c-v' ? 'Visit rate' : 'Collect rate' });
  }
  return `<div id="vz">${barraFiltros(['periodo'], {})}<div id="res"><p class="vazio">Carregando…</p></div></div>`;
};
