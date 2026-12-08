/* Financeiro: receita (pacotes × tarifa), carteira de clientes por receita e pagamento de motoristas. */
import * as f from '../fmt.js';
import * as Ch from '../charts.js';
import { carregaPeriodo, addDias, diasEntre, soma, REGIAO_MARISA } from '../coleta.js';
import { baseRotas, opcoes } from '../modelo.js';
import { F, barraFiltros, ligaFiltros, CAMPOS_TODOS } from '../filtros.js';
import * as P from '../pagto.js';
import { TARIFA } from '../config.js';
import { hhmm } from '../modelo.js';
import { extra, botaoMais, esc, cor, prog, card, grid, kpi, kpis, tabela, faixaDados, botaoExcel, EXPORTA } from '../ui.js';

const CAMPOS = CAMPOS_TODOS;
let solta = () => {};
export const sai = () => solta();
const br = s => s.slice(8) + '/' + s.slice(5, 7);

export default ({ S, C, depois, atualizado }) => {
  const opc = opcoes(S);
  depois(() => monta());
  async function monta() {
    const raiz = document.getElementById('fn'); if (!raiz) return;
    const ds = await carregaPeriodo(S, F.ini, F.fim); if (!document.getElementById('fn')) return;
    raiz.innerHTML = barraFiltros(CAMPOS, opc) + '<div id="res"></div>';
    solta(); solta = ligaFiltros(raiz, CAMPOS, pinta); pinta();
  }
  async function pinta() {
    const el = document.getElementById('res'); if (!el) return;
    const ds = await carregaPeriodo(S, F.ini, F.fim); if (!document.getElementById('res')) return; atualizado(ds);
    const base = baseRotas(S), rows = ds.dia.filter(r => { const i = base.get(r.s) || { motorista: '(sem rota)', regiao: r.c === 'Marisa' ? REGIAO_MARISA : '' }; return r.d >= F.ini && r.d <= F.fim && (!F.motoristas.size || F.motoristas.has(i.motorista)) && (!F.sellers.size || F.sellers.has(r.s)) && (!F.cidades.size || F.cidades.has(i.cidade)) && (!F.bairros.size || F.bairros.has(i.bairro)) && (!F.regioes.size || F.regioes.has(i.regiao)) && (!F.clientes.size || F.clientes.has(r.c)); }), pacotes = soma(rows, r => r.q), receita = pacotes * TARIFA;
    /* clientes */
    const cli = new Map(); for (const r of rows) cli.set(r.c, (cli.get(r.c) || 0) + r.q);
    const ult = diasEntre(addDias(F.fim, -13), F.fim), serie = new Map(); for (const r of ds.dia) if (r.d >= ult[0] && r.d <= F.fim) { const a = serie.get(r.c) || {}; a[r.d] = (a[r.d] || 0) + r.q; serie.set(r.c, a); }
    const carteira = [...cli].sort((a, b) => b[1] - a[1]).map(([c, q]) => `<tr><td><b>${esc(c)}</b></td><td class="num r">${f.n(q)}</td><td class="num r">${f.brl2(q * TARIFA)}</td><td class="num r">${f.n1(q / pacotes * 100)}%</td><td class="r">${(() => { const s = ult.map(d => (serie.get(c) || {})[d] || 0); return s.some(Boolean) ? Ch.mini(s, C.c1) : ''; })()}</td></tr>`);
    /* motoristas: dias trabalhados = dias com coleta em algum seller da rota dele */
    const dias = new Map(); for (const r of rows) { const m = (base.get(r.s) || {}).motorista || '(sem rota)'; (dias.get(m) || dias.set(m, new Set()).get(m)).add(r.d); }
    const nomes = [...new Set([...[...base.values()].map(x => x.motorista), ...dias.keys()])].filter(m => !F.motoristas.size || F.motoristas.has(m)).sort((a, b) => (dias.get(b) ? dias.get(b).size : 0) - (dias.get(a) ? dias.get(a).size : 0) || a.localeCompare(b, 'pt-BR'));   // quem trabalhou primeiro
    const nomeOp = o => String(o || '').replace(/^CWL/, 'WCL').trim() || 'Sem nome no iMile';
    const regras = P.regras(F.ini, F.fim), porHora = P.extraPorHorario(ds.hora.filter(r => r.d >= F.ini && r.d <= F.fim), regras);
    const chaves = new Set(nomes.map(P.chaveNome));
    for (const k of porHora.keys()) if (!chaves.has(k) && (!F.motoristas.size || [...F.motoristas].some(m => P.chaveNome(m) === k))) nomes.push(k);
    const horario = m => porHora.get(P.chaveNome(m)) || { pacotes: 0, valor: 0 };
    const aj = P.ajustes(F.ini, F.fim), ajPor = new Map(); for (const a of aj) ajPor.set(a.motorista, (ajPor.get(a.motorista) || 0) + a.valor);
    const total = m => P.padrao(m) * (dias.get(m) ? dias.get(m).size : 0) + (ajPor.get(m) || 0) + horario(m).valor;
    const custo = soma(nomes, total), resultado = receita - custo;
    const linhas = nomes.map((m, i) => `<tr class="${extra(i)}"><td><b>${esc(m)}</b></td><td class="r"><input class="inp val" type="number" min="0" step="0.01" inputmode="decimal" data-m="${esc(m)}" value="${P.padrao(m) || ''}" placeholder="0,00" aria-label="Valor diário de ${esc(m)}"></td><td class="num r">${dias.get(m) ? dias.get(m).size : 0}</td><td class="num r">${ajPor.get(m) ? f.brl2(ajPor.get(m)) : '—'}</td><td class="num r">${horario(m).pacotes ? f.n(horario(m).pacotes) + ' pac. · ' + f.brl2(horario(m).valor) : '—'}</td><td class="num r"><b>${f.brl2(total(m))}</b></td></tr>`).join('');
    /* motoristas (quem bipou no iMile; CWL e WCL são o mesmo): dias, pacotes, receita */
    const mot = new Map();
    for (const r of rows) { const k = nomeOp(r.o); let x = mot.get(k); if (!x) mot.set(k, x = { nome: k, dias: new Set(), pac: 0, sellers: new Set(), ult: null }); x.dias.add(r.d); x.pac += r.q; x.sellers.add(r.s); if (r.u != null && (x.ult == null || r.u > x.ult)) x.ult = r.u; }
    const mots = [...mot.values()].sort((a, b) => b.pac - a.pac);
    const linhasMot = mots.map((m, i) => `<tr class="${extra(i)}"><td><i class="dot" style="background:${cor(i)}"></i><b>${esc(m.nome)}</b></td><td class="num r">${m.dias.size}</td><td class="num r">${f.n(m.pac)}</td><td class="num r">${f.n(Math.round(m.pac / m.dias.size))}</td><td class="num r">${m.sellers.size}</td><td class="num r"><b>${f.brl2(m.pac * TARIFA)}</b></td><td class="num r">${hhmm(m.ult)}</td><td class="barra">${prog(m.pac / (mots[0].pac || 1) * 100, cor(i))}</td></tr>`).join('');
    const listaAj = aj.length ? `<ul class="aj">${aj.sort((a, b) => b.data.localeCompare(a.data)).map(a => `<li><span>${br(a.data)} · <b>${esc(a.motorista)}</b>${a.obs ? ' · ' + esc(a.obs) : ''}</span><b class="num">${f.brl2(a.valor)}</b><button class="btn" data-del="${a.id}" aria-label="Remover ajuste">Remover</button></li>`).join('')}</ul>` : '<p class="mut">Nenhum ajuste no período.</p>';
    el.innerHTML = faixaDados(ds) + kpis(
      kpi('Receita', f.brl2(receita), '', f.n(pacotes) + ' pacotes × ' + f.brl2(TARIFA)),
      kpi('Pagamento de motoristas', f.brl2(custo), '', 'valor diário × dias + ajustes + preço por horário'),
      kpi('Resultado', f.brl2(resultado), `<span class="delta ${resultado >= 0 ? 'up' : 'dn'}">${receita ? f.n1(resultado / receita * 100) + '%' : '—'}</span>`, 'receita − motoristas'))
    + grid(
      card('Ajuste do dia', 'Adicione um valor extra (ou desconto, com sinal negativo)', `<form id="aj-f" class="ajf"><select class="inp" id="aj-m" required aria-label="Motorista">${nomes.map(m => `<option>${esc(m)}</option>`).join('')}</select><input class="inp" type="date" id="aj-d" value="${F.fim}" required aria-label="Data"><input class="inp" type="number" step="0.01" id="aj-v" placeholder="Valor (R$)" required aria-label="Valor"><input class="inp" id="aj-o" placeholder="Observação (opcional)" aria-label="Observação"><button class="btn pri" type="submit">Adicionar</button></form>${listaAj}`, 'g6'),
      card('Preço por pacote a partir de um horário', 'Cada pacote bipado a partir da hora escolhida soma este valor ao pagamento', `<form id="rg-f" class="ajf"><select class="inp" id="rg-m" aria-label="Motorista da regra"><option value="">Todos os motoristas</option>${nomes.map(m => `<option>${esc(m)}</option>`).join('')}</select><input class="inp" type="date" id="rg-d" value="${F.fim}" required aria-label="Data da regra"><select class="inp" id="rg-h" aria-label="A partir de">${Array.from({ length: 24 }, (_, h) => `<option value="${h}"${h === 18 ? ' selected' : ''}>a partir das ${String(h).padStart(2, '0')}h</option>`).join('')}</select><input class="inp" type="number" min="0.01" step="0.01" id="rg-v" placeholder="R$ por pacote" required aria-label="Valor por pacote"><button class="btn pri" type="submit">Adicionar</button></form>${regras.length ? `<ul class="aj">${regras.map(r => `<li><span>${br(r.data)} a partir das ${String(r.hora).padStart(2, '0')}h · <b>${esc(r.motorista || 'Todos')}</b></span><b class="num">${f.brl2(r.valor)}</b><button class="btn" data-delr="${r.id}" aria-label="Remover regra">Remover</button></li>`).join('')}</ul>` : '<p class="mut">Nenhuma regra no período.</p>'}`, 'g6'),
      card('Carteira de clientes', 'Receita por cliente no período', tabela([['Cliente'], ['Pacotes', 'r'], ['Receita', 'r'], ['Share', 'r'], ['14 dias', 'r']], carteira.length ? carteira : ['<tr><td colspan="5" class="vazio">Sem coletas no período.</td></tr>'], 't-cart'), 'g12', botaoExcel('t-cart', 'Carteira de clientes')),
      card('Pagamento de motoristas', 'Valor diário padrão por motorista · salvo neste navegador', `<div class="tw tw-x" id="t-pag"><table><thead><tr><th>Motorista</th><th class="r">Valor/dia (R$)</th><th class="r">Dias</th><th class="r">Ajustes</th><th class="r">Por horário</th><th class="r">Total</th></tr></thead><tbody id="pg-b">${linhas || '<tr><td colspan="6" class="vazio">Sem motoristas na base de rotas.</td></tr>'}</tbody></table></div>${botaoMais('t-pag', nomes.length)}`, 'g12', botaoExcel('t-pag', 'Pagamento de motoristas')),
      card('Motoristas', 'Dias coletados, pacotes e receita gerada', `<div class="tw tw-x" id="t-mot"><table><thead><tr><th>Motorista</th><th class="r">Dias</th><th class="r">Pacotes</th><th class="r">Média/dia</th><th class="r">Sellers</th><th class="r">Receita</th><th class="r">Último bip</th><th>Receita relativa</th></tr></thead><tbody>${linhasMot || '<tr><td colspan="8" class="vazio">Sem coletas nos filtros.</td></tr>'}</tbody></table></div>${botaoMais('t-mot', mots.length)}`, 'g12', botaoExcel('t-mot', 'Coletas por motorista')));
    el.querySelector('#pg-b').onchange = e => { if (e.target.dataset.m) { P.defPadrao(e.target.dataset.m, parseFloat(e.target.value)); pinta(); } };
    const f1 = el.querySelector('#aj-f'); if (f1) f1.onsubmit = e => { e.preventDefault(); P.addAjuste({ motorista: el.querySelector('#aj-m').value, data: el.querySelector('#aj-d').value, valor: parseFloat(el.querySelector('#aj-v').value), obs: el.querySelector('#aj-o').value.trim() }); pinta(); };
    el.querySelector('#rg-f').onsubmit = e => { e.preventDefault(); P.addRegra({ motorista: el.querySelector('#rg-m').value, data: el.querySelector('#rg-d').value, hora: +el.querySelector('#rg-h').value, valor: parseFloat(el.querySelector('#rg-v').value) }); pinta(); };
    el.querySelectorAll('[data-delr]').forEach(b => { b.onclick = () => { P.delRegra(+b.dataset.delr); pinta(); }; });
    el.querySelectorAll('[data-del]').forEach(b => { b.onclick = () => { P.delAjuste(+b.dataset.del); pinta(); }; });
    EXPORTA.set('t-mot', () => ({ cab: ['Motorista', 'Dias coletados', 'Pacotes', 'Média por dia', 'Sellers', 'Receita (R$)', 'Último bip'], linhas: mots.map(m => [m.nome, m.dias.size, m.pac, Math.round(m.pac / m.dias.size), m.sellers.size, { v: m.pac * TARIFA, t: 'brl' }, hhmm(m.ult)]) }));
    EXPORTA.set('t-pag', () => ({ cab: ['Motorista', 'Valor por dia (R$)', 'Dias trabalhados', 'Ajustes (R$)', 'Pacotes por horário', 'Valor por horário (R$)', 'Total (R$)'], linhas: nomes.map(m => [m, { v: P.padrao(m), t: 'brl' }, dias.get(m) ? dias.get(m).size : 0, { v: ajPor.get(m) || 0, t: 'brl' }, horario(m).pacotes, { v: horario(m).valor, t: 'brl' }, { v: total(m), t: 'brl' }]) }));
  }
  return '<div id="fn"><p class="vazio">Carregando…</p></div>';
};
