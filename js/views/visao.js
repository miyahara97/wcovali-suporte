/* Visão geral: só o dia de hoje. Coletado x previsto, receita do dia, visitas e a situação de cada motorista. */
import * as f from '../fmt.js';
import * as Ch from '../charts.js';
import { carregaPeriodo, addDias, hoje, horaPassa } from '../coleta.js';
import { calcula, hhmm } from '../modelo.js';
import { TARIFA, META } from '../config.js';
import { F, barraFiltros, ligaFiltros, CAMPOS_TODOS } from '../filtros.js';
import { opcoes } from '../modelo.js';
import { esc, card, grid, faixaDados, prog, chip, botaoExcel } from '../ui.js';

const CAMPOS = CAMPOS_TODOS.filter(k => k !== 'periodo');
let solta = () => {};
export const sai = () => solta();
const H = Array.from({ length: 16 }, (_, i) => i + 6);
const pct = v => v == null ? '—' : f.n1(v) + '%';
const kpi = (l, v, s, extra) => `<div class="card kpi"><small>${l}</small><b>${v}</b>${extra || ''}<div class="row"><span class="sub">${s || ''}</span></div></div>`;
const status = m => m.sellersPrev === 0 ? '<span class="mut">—</span>' : m.pendentes === 0 ? chip('Concluída') : m.sellersCol === 0 ? chip('Sem coleta') : chip('Em andamento');

export default ({ S, C, depois, atualizado }) => {
  depois(() => { const raiz = document.getElementById('vg'); if (!raiz) return; raiz.innerHTML = barraFiltros(CAMPOS, opcoes(S)) + '<div id="res"></div>'; solta(); solta = ligaFiltros(raiz, CAMPOS, pinta); pinta(); });
  async function pinta() {
    const el = document.getElementById('res'), h = hoje(), ds = await carregaPeriodo(S, h, h); if (!document.getElementById('res')) return;
    atualizado(ds);
    const M = calcula(S, ds, { ...F, ini: h, fim: h }), t = M.tot, hp = horaPassa(F), horas = ds.hora.filter(r => r.d === h && hp(r));
    const prog_ = t.pacPrev > 0 ? t.pacCol / t.pacPrev * 100 : 0, corTaxa = v => v == null ? C.c4 : v >= META ? C.c3 : C.c4;
    const mots = M.motoristas.filter(m => m.nome !== '(sem rota)' && m.sellersPrev > 0), pend = mots.filter(m => m.pendentes > 0).length;
    const lista = [...mots].sort((a, b) => b.pendentes - a.pendentes || a.nome.localeCompare(b.nome, 'pt-BR'));
    const linhas = lista.map(m => `<tr><td><b>${esc(m.nome)}</b></td><td>${status(m)}</td><td class="num r">${m.sellersPrev}</td><td class="num r">${m.sellersCol}</td><td class="num r">${m.pendentes ? `<b class="ruim">${m.pendentes}</b>` : '0'}</td><td class="num r">${f.n(m.pacCol)}</td><td class="num r">${pct(m.visit)}</td><td class="num r">${pct(m.collect)}</td><td class="num r">${hhmm(m.ult)}</td></tr>`).join('');
    el.innerHTML = faixaDados(ds) + `<div class="kpis k4">
${kpi('Pacotes coletados', `${f.n(t.pacCol)}<em> de ${t.pacPrev ? f.n(Math.round(t.pacPrev)) : '—'} previstos</em>`, t.pacPrev ? f.n1(prog_) + '% do previsto' : 'sem histórico para prever', prog(Math.min(100, prog_), prog_ >= META ? C.c3 : ''))}
${kpi('Receita do dia', f.brl2(t.pacCol * TARIFA), t.pacPrev ? 'prevista ' + f.brl2(t.pacPrev * TARIFA) : f.n(t.pacCol) + ' × ' + f.brl2(TARIFA))}
${kpi('Sellers visitados', `${f.n(t.sellersCol)}<em> de ${f.n(t.sellersPrev)}</em>`, `${f.n(t.pendentes)} ainda pendentes`)}
${kpi('Motoristas pendentes', `${pend}<em> de ${mots.length}</em>`, `${mots.length - pend} já concluíram a rota`)}</div>`
    + grid(
      card('Coletas por hora', 'Hoje, comparado à média do mesmo dia da semana', '<div id="c-h"></div>', 'g8'),
      card('Taxas do dia', `Meta ${META}%`, `<div class="duo"><div><div id="c-v"></div><small>Visit rate</small></div><div><div id="c-c"></div><small>Collect rate</small></div></div><p class="note">Visit: sellers visitados ÷ previstos. Collect: pacotes ÷ previstos (dia completo).</p>`, 'g4'),
      card('Performance por motorista', `${pend} de ${mots.length} com sellers pendentes · mais pendentes primeiro`, `<div class="tw tw-x" id="t-perf"><table><thead><tr><th>Motorista</th><th>Situação</th><th class="r">Previstos</th><th class="r">Visitados</th><th class="r">Pendentes</th><th class="r">Pacotes</th><th class="r">Visit</th><th class="r">Collect</th><th class="r">Último bip</th></tr></thead><tbody>${linhas || '<tr><td colspan="9" class="vazio">Sem rotas previstas para hoje.</td></tr>'}</tbody></table></div>`, 'g12', botaoExcel('t-perf', 'Performance por motorista')));
    Ch.limpa();
    const por = new Map(); for (const r of horas) por.set(r.h, (por.get(r.h) || 0) + r.q);
    const agora = new Date().getHours(), corte = H.filter(x => x <= agora).length;       // sem queda falsa nas horas que ainda não passaram
    const series = [{ name: 'Coletado hoje', color: C.c1, data: H.slice(0, corte).map(x => por.get(x) || 0), area: true }];
    const ref = [1, 2, 3, 4].map(k => addDias(h, -7 * k)).filter(d => ds.hora.some(r => r.d === d)), mm = new Map();
    for (const r of ds.hora) if (ref.includes(r.d) && hp(r)) mm.set(r.h, (mm.get(r.h) || 0) + r.q);
    if (ref.length) series.push({ name: 'Média dos últimos ' + ref.length + ' mesmos dias', color: C.c4, data: H.map(x => Math.round((mm.get(x) || 0) / ref.length)), dash: true });
    Ch.linha(document.getElementById('c-h'), { labels: H.map(x => String(x).padStart(2, '0') + 'h'), series, fmt: f.n, minX: 30, h: 220, aria: 'Pacotes coletados por hora' });
    for (const [id, v] of [['c-v', t.visit], ['c-c', t.collect]]) Ch.anel(document.getElementById(id), { size: 132, value: Math.min(v || 0, 100), max: 100, texto: pct(v), label: 'meta ' + META + '%', color: corTaxa(v), aria: id === 'c-v' ? 'Visit rate' : 'Collect rate' });
  }
  return '<div id="vg"><p class="vazio">Carregando…</p></div>';
};
