import * as f from '../fmt.js';
import * as Ch from '../charts.js';
import { esc, kpi, kpis, card, grid, tabela } from '../ui.js';

const QC = { ALTA: 'ok', MEDIA: 'warn', BAIXA: 'bad' }, QL = { ALTA: 'Alta', MEDIA: 'Média', BAIXA: 'Baixa' };
const contagem = (L, k) => { const o = {}; for (const x of L) o[x[k]] = (o[x[k]] || 0) + 1; return Object.entries(o).sort((a, b) => b[1] - a[1]); };
const unicos = (L, k) => [...new Set(L.map(x => x[k]))].sort((a, b) => a.localeCompare(b, 'pt-BR'));
const lista = (id, rotulo, a) => `<label class="sr" for="${id}">${rotulo}</label><select class="inp" id="${id}"><option value="">${rotulo}</option>${a.map(x => `<option>${esc(x)}</option>`).join('')}</select>`;

export default ({ S, when, depois, C }) => {
  const D = S.sellers;
  if (!D || !D.rows) return grid(card('Rotas dos sellers', 'Base de endereços', '<p>A base de sellers ainda não foi publicada para este acesso. Gere <code>data/sellers.json</code> com <code>tools/gerar_sellers.py</code>.</p>', 'g12'));
  const R = D.rows.map(r => ({ id: r[0], v: r[1], e: r[2], c: r[3], ci: r[4], b: r[5], cep: r[6], rg: r[7], p: r[8], m: r[9], s: r[10], q: r[11], a: r[12] }));
  const porMot = contagem(R, 'm'), porCid = contagem(R, 'ci');
  const cidadesDe = new Map(); for (const x of R) { const o = cidadesDe.get(x.m) || {}; o[x.ci] = (o[x.ci] || 0) + 1; cidadesDe.set(x.m, o); }
  const topCid = m => Object.entries(cidadesDe.get(m)).sort((a, b) => b[1] - a[1]).slice(0, 2).map(z => z[0]).join(', ');
  const alta = R.filter(x => x.q === 'ALTA').length, rev = R.filter(x => x.a).length;
  when('c-rm', e => Ch.hbarras(e, { items: porMot.slice(0, 12).map(([n, v]) => ({ label: n, value: v, extra: topCid(n) })), fmt: v => v + ' sellers', color: C.c1 }));
  when('c-rc', e => Ch.rosca(e, { items: porCid.map(([n, v], i) => ({ label: n, value: v, color: C.ciclo[i % 6] })), centro: String(R.length), sub: 'sellers' }));
  depois(() => {
    const t = document.getElementById('t-sel'), box = document.getElementById('f-sel'), cont = document.getElementById('n-sel');
    const filtros = [['ci', 'f-ci'], ['rg', 'f-rg'], ['m', 'f-m'], ['q', 'f-q']].map(([a, i]) => [a, document.getElementById(i)]);
    const linhas = [...t.querySelectorAll('tbody tr')], txt = linhas.map(r => r.textContent.toLowerCase());
    const aplica = () => {
      const q = box.value.toLowerCase(), ativos = filtros.filter(([, el]) => el.value);
      let n = 0;
      linhas.forEach((r, i) => { const ok = ativos.every(([a, el]) => r.dataset[a] === el.value) && (!q || txt[i].includes(q)); r.hidden = !ok; if (ok) n++; });
      cont.textContent = n + ' de ' + R.length + ' sellers';
    };
    let tm; box.addEventListener('input', () => { clearTimeout(tm); tm = setTimeout(aplica, 90); });
    filtros.forEach(([, el]) => el.addEventListener('input', aplica));
    aplica();
  });
  const rows = R.map(x => `<tr data-ci="${esc(x.ci)}" data-rg="${esc(x.rg)}" data-m="${esc(x.m)}" data-q="${x.q}"><td><b>${esc(x.v)}</b><br><small class="mut">${esc(x.id)}</small></td><td>${esc(x.e)}${x.c ? `<br><small class="mut">${esc(x.c)}</small>` : ''}</td><td>${esc(x.b)}</td><td>${esc(x.ci)}</td><td class="num">${esc(x.cep)}</td><td>${esc(x.rg)}</td><td>${esc(x.m)}</td><td>${esc(x.p)}</td><td><span class="chip ${QC[x.q]}" title="${esc(x.a || 'Sem alertas')}">${QL[x.q]} · ${x.s}</span></td></tr>`);
  const filtro = `<div class="flt"><input id="f-sel" class="inp" placeholder="Buscar vendedor, rua, bairro ou CEP…" aria-label="Buscar">${lista('f-ci', 'Cidade', unicos(R, 'ci'))}${lista('f-rg', 'Região', unicos(R, 'rg'))}${lista('f-m', 'Motorista', unicos(R, 'm'))}<select class="inp" id="f-q" aria-label="Qualidade"><option value="">Qualidade</option><option value="ALTA">Alta</option><option value="MEDIA">Média</option><option value="BAIXA">Baixa</option></select></div><p class="mut" id="n-sel" role="status" aria-live="polite" style="margin:10px 0"></p>`;
  return kpis(
    kpi('Sellers mapeados', f.n(R.length), '', 'base de ' + f.dataBR(D.atualizado)),
    kpi('Motoristas', String(porMot.length), '', 'com rota atribuída'),
    kpi('Cidades · bairros', porCid.length + ' · ' + unicos(R, 'b').length, '', 'Grande São Paulo Leste'),
    kpi('Endereços confiáveis', (alta / R.length * 100).toFixed(0) + '%', `<span class="delta ${rev ? 'dn' : 'up'}">${rev} a revisar</span>`, 'validados por CEP')
  ) + grid(
    card('Sellers por motorista', '12 maiores rotas · cidades principais ao lado', '<div id="c-rm"></div>', 'g7'),
    card('Sellers por cidade', 'Distribuição da base', '<div id="c-rc"></div>', 'g5'),
    card('Base de sellers e endereços', 'Filtre por cidade, região, motorista ou qualidade do endereço', filtro + tabela([['Vendedor'], ['Endereço'], ['Bairro'], ['Cidade'], ['CEP'], ['Região'], ['Motorista'], ['Prioridade'], ['Qualidade']], rows, 't-sel'), 'g12'));
};
