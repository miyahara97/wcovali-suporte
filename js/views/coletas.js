/* Pacotes coletados: análise do que foi coletado no período, com os mesmos filtros da Rotas e exportação em CSV. */
import * as f from '../fmt.js';
import * as Ch from '../charts.js';
import { carregaPeriodo, previsaoDia, soma, diasEntre } from '../coleta.js';
import { opcoes, baseRotas } from '../modelo.js';
import { F, barraFiltros, ligaFiltros } from '../filtros.js';
import { esc, card, grid, kpi, kpis, tabela, faixaDemo } from '../ui.js';

const CAMPOS = ['periodo', 'motoristas', 'sellers', 'cidades', 'bairros', 'clientes'], H = Array.from({ length: 16 }, (_, i) => i + 6), br = s => s.slice(8) + '/' + s.slice(5, 7);
const vazio = s => s.size === 0;
let solta = () => {};
export const sai = () => solta();

export default ({ S, C, depois, atualizado }) => {
  const opc = opcoes(S), base = baseRotas(S);
  depois(async () => {
    const raiz = document.getElementById('cl'), ds0 = await carregaPeriodo(S, F.ini, F.fim); if (!raiz) return;
    opc.clientes = [...new Set(ds0.dia.map(r => r.c))].sort();
    raiz.innerHTML = barraFiltros(CAMPOS, opc) + '<div id="res"></div>'; solta = ligaFiltros(raiz, CAMPOS, pinta); pinta();
  });
  async function pinta() {
    const el = document.getElementById('res'); if (!el) return;
    const ds = await carregaPeriodo(S, F.ini, F.fim); if (!document.getElementById('res')) return; atualizado(ds);
    const info = id => base.get(id) || { nome: 'Seller ' + id, motorista: '(sem rota)', cidade: '', bairro: '' };
    const ok = r => { const i = info(r.s); return r.d >= F.ini && r.d <= F.fim && (vazio(F.clientes) || F.clientes.has(r.c)) && (vazio(F.motoristas) || F.motoristas.has(i.motorista)) && (vazio(F.sellers) || F.sellers.has(r.s)) && (vazio(F.cidades) || F.cidades.has(i.cidade)) && (vazio(F.bairros) || F.bairros.has(i.bairro)); };
    const rows = ds.dia.filter(ok), dias = diasEntre(F.ini, F.fim), porDia = new Map(), porSel = new Map(), porCli = new Map(), sellersDia = new Map();
    for (const r of rows) { porDia.set(r.d, (porDia.get(r.d) || 0) + r.q); porSel.set(r.s, (porSel.get(r.s) || 0) + r.q); porCli.set(r.c, (porCli.get(r.c) || 0) + r.q); (sellersDia.get(r.d) || sellersDia.set(r.d, new Set()).get(r.d)).add(r.s); }
    const total = soma(rows, r => r.q), ativos = porDia.size, melhor = [...porDia].sort((a, b) => b[1] - a[1])[0], hm = new Map();
    for (const r of ds.hora) if (r.d >= F.ini && r.d <= F.fim) hm.set(r.h, (hm.get(r.h) || 0) + r.q);
    const nomeSel = id => info(id).nome, top = [...porSel].sort((a, b) => b[1] - a[1]).slice(0, 10);
    const linhas = dias.filter(d => porDia.has(d)).reverse().map(d => { const p = vazio(F.motoristas) && vazio(F.sellers) && vazio(F.cidades) && vazio(F.bairros) && vazio(F.clientes) && ds.temHistorico ? soma([...previsaoDia(ds, d).values()], x => x) : 0, q = porDia.get(d); return `<tr><td><b>${br(d)}</b></td><td class="num r">${f.n(q)}</td><td class="num r">${f.n(sellersDia.get(d).size)}</td><td class="num r">${p ? f.n(Math.round(p)) : '—'}</td><td class="num r">${p ? f.n1(q / p * 100) + '%' : '—'}</td></tr>`; });
    el.innerHTML = faixaDemo(ds) + kpis(
      kpi('Pacotes coletados', f.n(total), '', 'no período filtrado'),
      kpi('Sellers atendidos', f.n(porSel.size), '', 'com ao menos 1 pacote'),
      kpi('Média por dia', ativos ? f.n(Math.round(total / ativos)) : '—', '', ativos + ' dia(s) com coleta'),
      kpi('Melhor dia', melhor ? f.n(melhor[1]) : '—', '', melhor ? br(melhor[0]) : ''))
    + grid(
      card('Pacotes por dia', 'Coletado', '<div id="c-d"></div>', 'g6'),
      card('Pacotes por hora', 'Coletado', '<div id="c-h"></div>', 'g6'),
      card('Maiores sellers', 'Top 10 do período', '<div id="c-s"></div>', 'g5'),
      card('Por cliente', 'Participação', '<div id="c-c"></div>', 'g3'),
      card('Por dia', 'Coletado x previsto', `${tabela([['Dia'], ['Coletado', 'r'], ['Sellers', 'r'], ['Previsto', 'r'], ['% prev.', 'r']], linhas.length ? linhas : ['<tr><td colspan="5" class="vazio">Sem coletas.</td></tr>'])}<button class="btn mais" id="cl-csv">Exportar CSV</button>`, 'g4'));
    Ch.limpa();
    Ch.barras(document.getElementById('c-d'), { labels: dias.map(br), series: [{ name: 'Coletado', color: C.c1, data: dias.map(d => porDia.get(d) || 0) }], fmt: f.n, minX: 36, h: 170, legend: false, aria: 'Pacotes por dia' });
    Ch.linha(document.getElementById('c-h'), { labels: H.map(h => String(h).padStart(2, '0') + 'h'), series: [{ name: 'Coletado', color: C.c2, data: H.map(h => hm.get(h) || 0), area: true }], fmt: f.n, minX: 30, h: 170, legend: false, aria: 'Pacotes por hora' });
    Ch.hbarras(document.getElementById('c-s'), { items: top.map(([id, q]) => ({ label: nomeSel(id), value: q })), fmt: f.n, color: C.c1 });
    Ch.rosca(document.getElementById('c-c'), { items: [...porCli].sort((a, b) => b[1] - a[1]).map(([l, v], i) => ({ label: l, value: v, color: C.ciclo[i % 6] })), centro: f.k(total), sub: 'pacotes', fmt: f.n });
    const csv = document.getElementById('cl-csv'); if (csv) csv.onclick = () => {
      const l = [['Data', 'Seller ID', 'Seller', 'Motorista', 'Cidade', 'Cliente', 'Pacotes'], ...rows.map(r => { const i = info(r.s); return [r.d, r.s, i.nome, i.motorista, i.cidade, r.c, r.q]; })].map(r => r.map(c => `"${String(c).replace(/"/g, '""')}"`).join(';')).join('\n');
      const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob(['﻿' + l], { type: 'text/csv;charset=utf-8' })); a.download = `coletas_${F.ini}_${F.fim}.csv`; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 2000);
    };
  }
  return '<div id="cl"><p class="vazio">Carregando…</p></div>';
};
