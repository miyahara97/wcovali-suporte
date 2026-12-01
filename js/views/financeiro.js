/* Financeiro: receita (pacotes × tarifa), carteira de clientes por receita e pagamento de motoristas. */
import * as f from '../fmt.js';
import * as Ch from '../charts.js';
import { carregaPeriodo, addDias, diasEntre, soma } from '../coleta.js';
import { baseRotas, opcoes } from '../modelo.js';
import { F, barraFiltros, ligaFiltros } from '../filtros.js';
import * as P from '../pagto.js';
import { TARIFA } from '../config.js';
import { esc, card, grid, kpi, kpis, tabela, faixaDemo } from '../ui.js';

const CAMPOS = ['periodo', 'motoristas', 'clientes'];
let solta = () => {};
export const sai = () => solta();
const br = s => s.slice(8) + '/' + s.slice(5, 7);

export default ({ S, C, depois, atualizado }) => {
  const opc = opcoes(S);
  depois(() => monta());
  async function monta() {
    const raiz = document.getElementById('fn'); if (!raiz) return;
    const ds = await carregaPeriodo(S, F.ini, F.fim); if (!document.getElementById('fn')) return;
    opc.clientes = [...new Set(ds.dia.map(r => r.c))].sort();
    raiz.innerHTML = barraFiltros(CAMPOS, opc) + '<div id="res"></div>';
    solta(); solta = ligaFiltros(raiz, CAMPOS, pinta); pinta();
  }
  async function pinta() {
    const el = document.getElementById('res'); if (!el) return;
    const ds = await carregaPeriodo(S, F.ini, F.fim); if (!document.getElementById('res')) return; atualizado(ds);
    const base = baseRotas(S), rows = ds.dia.filter(r => r.d >= F.ini && r.d <= F.fim && (!F.clientes.size || F.clientes.has(r.c)) && (!F.motoristas.size || F.motoristas.has((base.get(r.s) || {}).motorista || '(sem rota)'))), pacotes = soma(rows, r => r.q), receita = pacotes * TARIFA;
    /* clientes */
    const cli = new Map(); for (const r of rows) cli.set(r.c, (cli.get(r.c) || 0) + r.q);
    const ult = diasEntre(addDias(F.fim, -13), F.fim), serie = new Map(); for (const r of ds.dia) if (r.d >= ult[0] && r.d <= F.fim) { const a = serie.get(r.c) || {}; a[r.d] = (a[r.d] || 0) + r.q; serie.set(r.c, a); }
    const carteira = [...cli].sort((a, b) => b[1] - a[1]).map(([c, q]) => `<tr><td><b>${esc(c)}</b></td><td class="num r">${f.n(q)}</td><td class="num r">${f.brl2(q * TARIFA)}</td><td class="num r">${f.n1(q / pacotes * 100)}%</td><td class="r">${(() => { const s = ult.map(d => (serie.get(c) || {})[d] || 0); return s.some(Boolean) ? Ch.mini(s, C.c1) : ''; })()}</td></tr>`);
    /* motoristas: dias trabalhados = dias com coleta em algum seller da rota dele */
    const dias = new Map(); for (const r of rows) { const m = (base.get(r.s) || {}).motorista || '(sem rota)'; (dias.get(m) || dias.set(m, new Set()).get(m)).add(r.d); }
    const nomes = [...new Set([...[...base.values()].map(x => x.motorista), ...dias.keys()])].filter(m => !F.motoristas.size || F.motoristas.has(m)).sort((a, b) => a.localeCompare(b, 'pt-BR'));
    const aj = P.ajustes(F.ini, F.fim), ajPor = new Map(); for (const a of aj) ajPor.set(a.motorista, (ajPor.get(a.motorista) || 0) + a.valor);
    const total = m => P.padrao(m) * (dias.get(m) ? dias.get(m).size : 0) + (ajPor.get(m) || 0);
    const custo = soma(nomes, total), resultado = receita - custo;
    const linhas = nomes.map(m => `<tr><td><b>${esc(m)}</b></td><td class="r"><input class="inp val" type="number" min="0" step="0.01" inputmode="decimal" data-m="${esc(m)}" value="${P.padrao(m) || ''}" placeholder="0,00" aria-label="Valor diário de ${esc(m)}"></td><td class="num r">${dias.get(m) ? dias.get(m).size : 0}</td><td class="num r">${ajPor.get(m) ? f.brl2(ajPor.get(m)) : '—'}</td><td class="num r"><b>${f.brl2(total(m))}</b></td></tr>`).join('');
    const listaAj = aj.length ? `<ul class="aj">${aj.sort((a, b) => b.data.localeCompare(a.data)).map(a => `<li><span>${br(a.data)} · <b>${esc(a.motorista)}</b>${a.obs ? ' · ' + esc(a.obs) : ''}</span><b class="num">${f.brl2(a.valor)}</b><button class="btn" data-del="${a.id}" aria-label="Remover ajuste">Remover</button></li>`).join('')}</ul>` : '<p class="mut">Nenhum ajuste no período.</p>';
    el.innerHTML = faixaDemo(ds) + kpis(
      kpi('Receita', f.brl2(receita), '', f.n(pacotes) + ' pacotes × ' + f.brl2(TARIFA)),
      kpi('Pagamento de motoristas', f.brl2(custo), '', 'valor diário × dias + ajustes'),
      kpi('Resultado', f.brl2(resultado), `<span class="delta ${resultado >= 0 ? 'up' : 'dn'}">${receita ? f.n1(resultado / receita * 100) + '%' : '—'}</span>`, 'receita − motoristas'))
    + grid(
      card('Carteira de clientes', 'Receita por cliente no período', tabela([['Cliente'], ['Pacotes', 'r'], ['Receita', 'r'], ['Share', 'r'], ['14 dias', 'r']], carteira.length ? carteira : ['<tr><td colspan="5" class="vazio">Sem coletas no período.</td></tr>']), 'g12'),
      card('Pagamento de motoristas', 'Valor diário padrão por motorista · salvo neste navegador', `<div class="tw tw-m"><table><thead><tr><th>Motorista</th><th class="r">Valor/dia (R$)</th><th class="r">Dias</th><th class="r">Ajustes</th><th class="r">Total</th></tr></thead><tbody id="pg-b">${linhas || '<tr><td colspan="5" class="vazio">Sem motoristas na base de rotas.</td></tr>'}</tbody></table></div><button class="btn mais" id="pg-csv">Exportar CSV</button>`, 'g7'),
      card('Ajuste do dia', 'Adicione um valor extra (ou desconto, com sinal negativo)', `<form id="aj-f" class="ajf"><select class="inp" id="aj-m" required aria-label="Motorista">${nomes.map(m => `<option>${esc(m)}</option>`).join('')}</select><input class="inp" type="date" id="aj-d" value="${F.fim}" required aria-label="Data"><input class="inp" type="number" step="0.01" id="aj-v" placeholder="Valor (R$)" required aria-label="Valor"><input class="inp" id="aj-o" placeholder="Observação (opcional)" aria-label="Observação"><button class="btn pri" type="submit">Adicionar</button></form>${listaAj}`, 'g5'));
    el.querySelector('#pg-b').onchange = e => { if (e.target.dataset.m) { P.defPadrao(e.target.dataset.m, parseFloat(e.target.value)); pinta(); } };
    const f1 = el.querySelector('#aj-f'); if (f1) f1.onsubmit = e => { e.preventDefault(); P.addAjuste({ motorista: el.querySelector('#aj-m').value, data: el.querySelector('#aj-d').value, valor: parseFloat(el.querySelector('#aj-v').value), obs: el.querySelector('#aj-o').value.trim() }); pinta(); };
    el.querySelectorAll('[data-del]').forEach(b => { b.onclick = () => { P.delAjuste(+b.dataset.del); pinta(); }; });
    const csv = el.querySelector('#pg-csv'); if (csv) csv.onclick = () => {
      const l = [['Motorista', 'Valor por dia', 'Dias trabalhados', 'Ajustes', 'Total'], ...nomes.map(m => [m, P.padrao(m), dias.get(m) ? dias.get(m).size : 0, ajPor.get(m) || 0, total(m)])].map(r => r.map(c => `"${String(c).replace(/"/g, '""')}"`).join(';')).join('\n');
      const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob(['﻿' + l], { type: 'text/csv;charset=utf-8' })); a.download = `pagamento-motoristas_${F.ini}_${F.fim}.csv`; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 2000);
    };
  }
  return '<div id="fn"><p class="vazio">Carregando…</p></div>';
};
