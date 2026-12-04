/* Forecast – Atribuição (porte da extensão IMILE & WCOVALI): sellers do dia, motorista de cada um, alertas,
   leitura estratégica da carga por motorista e as ações no iMile (atribuir, trocar, desatribuir) pela nuvem. */
import * as f from '../fmt.js';
import { decifra } from '../auth.js';
import { executa, acompanha } from '../acoes.js';
import { esc, card, grid, prog, botaoExcel, EXPORTA } from '../ui.js';
import * as R from '../report.js';

const OVK = 'wc_fc_overrides';
const kpi = (l, v, s = '') => `<div class="card kpi"><small>${l}</small><b>${v}</b><div class="row"><span class="sub">${s}</span></div></div>`;
const $id = id => document.getElementById(id);
const lerOv = dia => { try { const o = JSON.parse(localStorage.getItem(OVK)); return o && o.dia === dia ? o.m : {}; } catch (e) { return {}; } };

export default ({ S }) => {
  let fc, ov = {}, busca = '', sel = new Set(), CAD = new Map(), fila = [], enviados = new Set();
  const salvaOv = () => localStorage.setItem(OVK, JSON.stringify({ dia: fc.hoje, m: ov }));
  const mot = s => ov[s.chave] || s.motorista;
  setTimeout(carrega);

  async function carrega() {
    const raiz = document.getElementById('fc'); if (!raiz) return;
    try { fc = await decifra('data/forecast.json'); } catch (e) { raiz.innerHTML = '<p class="vazio">O forecast ainda não foi publicado. Ele aparece aqui na próxima atualização do robô (a cada 30 min).</p>'; return; }
    if (fc.erro) { raiz.innerHTML = `<div class="aviso" role="alert"><b>Falha ao ler as planilhas:</b> ${esc(fc.erro)}</div>`; return; }
    ov = lerOv(fc.hoje); CAD = R.porNome(await R.cadastro()); pinta();
  }

  function calc() {
    const validos = new Set(fc.motoristas), L = fc.sellers.map(s => ({ ...s, m: mot(s), alt: !!ov[s.chave], auto: !ov[s.chave] && !s.base && !!s.sug }));
    const carga = new Map();
    for (const s of L) if (s.n && s.m) { const c = carga.get(s.m) || { m: s.m, pac: 0, sel: 0 }; c.pac += s.n; c.sel++; carga.set(s.m, c); }
    const C = [...carga.values()].sort((a, b) => b.pac - a.pac), media = C.length ? C.reduce((t, c) => t + c.pac, 0) / C.length : 0;
    return { L, C, media, validos, semMot: L.filter(s => s.n && !validos.has(s.m)), pac: L.reduce((t, s) => t + s.n, 0) };
  }

  function pinta() {
    const el = document.getElementById('fc'); if (!el) return;
    const k = calc(), verde = fc.hoje === fc.ultimaData && fc.totalHoje > 0, max = k.C[0]?.pac || 1;
    const sobre = k.C.filter(c => c.pac > k.media * 1.5), sub = k.C.filter(c => c.pac < k.media * 0.5);
    const alertas = [];
    if (!verde) alertas.push(['ruim', `A COLETA GERAL não tem a data de hoje (última: ${f.dataBR(fc.ultimaData || '----')}). A atribuição fica bloqueada até a planilha ser atualizada.`]);
    if (k.semMot.length) alertas.push(['ruim', `${k.semMot.length} seller(s) com pacotes sem motorista válido: ${k.semMot.slice(0, 8).map(s => s.vendedor).join('; ')}. Defina na tabela para liberar a atribuição.`]);
    const nAuto = k.L.filter(s => s.auto).length;
    if (nAuto) alertas.push(['wn', `${nAuto} seller(s) novo(s) roteirizado(s) pelo motorista do CEP mais próximo. Revise; ao atribuir, entram na base de roteirização.`]);
    if (fc.semSeller.length) alertas.push(['wn', `${fc.semSeller.length} pacote(s) da WAYBILL com vendedor fora da aba GERAL: ficam fora da atribuição.`]);
    if (fc.duplicados) alertas.push(['wn', `${fc.duplicados} pacote(s) repetido(s) na WAYBILL (considerados uma vez).`]);
    if (sobre.length) alertas.push(['wn', `Carga concentrada: ${sobre.map(c => `${c.m} (${f.n(c.pac)})`).join('; ')} acima de 1,5× a média (${f.n(Math.round(k.media))} pacotes). Avalie trocar sellers para ${sub.slice(0, 3).map(c => c.m).join(', ') || 'motoristas com menos carga'}.`]);
    if (!alertas.length) alertas.push(['ok', 'Tudo mapeado. Ao atribuir, os motoristas são validados no iMile antes de qualquer alteração.']);

    const q = busca.toLowerCase(), linhas = k.L.filter(s => !q || `${s.vendedor} ${s.id} ${s.endereco} ${s.bairro} ${s.cidade} ${s.cep} ${s.m}`.toLowerCase().includes(q))
      .sort((a, b) => (k.validos.has(a.m) ? 1 : 0) - (k.validos.has(b.m) ? 1 : 0) || b.n - a.n);
    const tr = s => `<tr><td><input type="checkbox" data-sel="${esc(s.chave)}"${sel.has(s.chave) ? ' checked' : ''} aria-label="Selecionar ${esc(s.vendedor)}"></td><td><b>${esc(s.vendedor)}</b>${s.novo ? ' <span class="chip warn">NOVO</span>' : ''}<br><small class="mut">${esc(s.id)}</small></td><td>${esc(s.endereco)}<br><small class="mut">${esc([s.bairro, s.cidade].filter(Boolean).join(' · '))}</small></td><td>${esc(s.cep)}</td><td class="num r">${f.n(s.n)}</td>
      <td><input class="inp" list="fc-mots" data-mot="${esc(s.chave)}" value="${esc(s.m)}" aria-label="Motorista de ${esc(s.vendedor)}">${!k.validos.has(s.m) && s.n ? '<small class="ruim">Fora da lista WCL</small>' : s.alt ? `<small class="mut">Base: ${esc(s.base || 'sem motorista')}</small>` : s.auto ? `<small class="wn">Por proximidade: ${esc(s.sug.de)}</small>` : ''}</td></tr>`;

    el.innerHTML = `<div class="kpis k6">${kpi('Sellers hoje', f.n(k.L.length))}${kpi('Pacotes', f.n(k.pac))}${kpi('Motoristas', f.n(k.C.length), 'média ' + f.n(Math.round(k.media)) + ' pac.')}${kpi('Sellers novos', f.n(k.L.filter(s => s.novo).length))}${kpi('Roteirizados auto', f.n(nAuto))}${kpi('Sem motorista', f.n(k.semMot.length))}</div>
      <div class="${verde ? 'demo' : 'aviso'}" role="status"><b>${verde ? 'Planilha atualizada hoje' : 'Sem atualização de hoje'}</b> (${f.dataBR(fc.hoje)}) · forecast gerado ${new Date(fc.atualizado).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })} <button class="btn xl" id="fc-atu">Atualizar agora</button></div>
      <div id="fc-run"></div>
      ${grid(
        card('Alertas e recomendações', 'Validação antes de mexer no iMile', `<ul class="avs">${alertas.map(([c, m]) => `<li><div><p class="${c}">${esc(m)}</p></div></li>`).join('')}</ul>`, 'g7'),
        card('Ações no iMile', 'Rodam na nuvem com o login do robô', `<div class="bsc" style="flex-wrap:wrap">
          <button class="btn pri" id="fc-atr"${!verde || k.semMot.length ? ' disabled' : ''}>Atribuir ${f.n(k.pac)} pacotes</button>
          <button class="btn" id="fc-des">Desatribuir tudo (21 dias)</button></div>
          <p class="mut">Trocar motorista: marque os sellers na tabela, escolha o novo motorista e clique em Trocar.</p>
          <div class="bsc"><input class="inp" list="fc-mots" id="fc-novo" placeholder="Novo motorista…" aria-label="Novo motorista"><button class="btn" id="fc-tro">Trocar (${sel.size})</button></div>`, 'g5'),
        card('Carga e envio de rota', 'Pacotes previstos hoje · 📋 copia o report · 💬 copia e abre o WhatsApp do motorista (cole com Ctrl+V)', `<div class="tw tw-c" id="fc-carga"><table><thead><tr><th>Motorista</th><th class="r">Sellers</th><th class="r">Pacotes</th><th>Carga</th><th>WhatsApp</th><th class="r">Report</th></tr></thead><tbody>${k.C.map(c => { const tel = R.telefone(R.acha(CAD, c.m) || {}); return `<tr data-m="${esc(c.m)}"><td>${enviados.has(c.m) ? '✅ ' : ''}${esc(c.m)}</td><td class="num r">${c.sel}</td><td class="num r"><b class="${c.pac > k.media * 1.5 ? 'ruim' : c.pac < k.media * 0.5 ? 'wn' : ''}">${f.n(c.pac)}</b></td><td>${prog(c.pac / max * 100)}</td><td>${tel ? `<small>${esc(tel)}</small>` : '<small class="wn">sem telefone</small>'}</td><td class="r" style="white-space:nowrap"><button class="btn xl" data-rep="copia" title="Copiar report">📋</button> <button class="btn xl" data-rep="wa" title="Enviar pelo WhatsApp"${tel ? '' : ' disabled'}>💬</button></td></tr>`; }).join('')}</tbody></table></div>`, 'g12', `<div class="bsc">${fila.length ? `<button class="btn pri xl" id="fc-prox">Próximo: ${esc(R.curto(fila[0]))} (${fila.length})</button><button class="btn xl" id="fc-parar">Parar</button>` : `<button class="btn pri xl" id="fc-todos">Enviar todos (${k.C.filter(c => R.telefone(R.acha(CAD, c.m) || {})).length})</button>`}${botaoExcel('fc-carga', 'Carga por motorista')}</div>`),
        card('Sellers do dia', 'Edite o motorista; a mudança vale para a atribuição de hoje', `<div class="bsc"><input id="fc-bs" class="inp" placeholder="Buscar vendedor, endereço, CEP ou motorista…" value="${esc(busca)}" aria-label="Buscar seller"><span class="mut">${f.n(linhas.length)} sellers</span></div>
          <div class="tw tw-b" id="fc-tab"><table><thead><tr><th></th><th>Vendedor</th><th>Endereço</th><th>CEP</th><th class="r">Pacotes</th><th>Motorista</th></tr></thead><tbody>${linhas.map(tr).join('') || '<tr><td colspan="6" class="vazio">Nada encontrado.</td></tr>'}</tbody></table></div>
          <datalist id="fc-mots">${fc.motoristas.map(m => `<option value="${esc(m)}">`).join('')}</datalist>`, 'g12', botaoExcel('fc-xl', 'Forecast do dia')))}`;
    EXPORTA.set('fc-xl', () => ({ cab: ['Vendedor', 'ID', 'Endereço', 'Bairro', 'Cidade', 'CEP', 'Pacotes', 'Motorista', 'Novo', 'Origem'], linhas: k.L.map(s => [s.vendedor, String(s.id), s.endereco, s.bairro, s.cidade, s.cep, s.n, s.m, s.novo ? 'SIM' : '', s.alt ? 'alterado no site' : s.auto ? 'proximidade' : 'base']) }));
    liga(k);
  }

  function roda(rotulo, fn) {
    const box = document.getElementById('fc-run');
    box.className = 'aviso'; box.textContent = rotulo + ': enviando…';
    fn(acompanha(box, rotulo)).catch(e => { box.className = 'aviso'; box.textContent = rotulo + ': ' + e.message; });
  }

  async function envia(m, wa) {
    const itens = calc().L.filter(s => s.m === m && s.n).sort((a, b) => String(a.cep).localeCompare(String(b.cep), 'pt-BR', { numeric: true }) || a.vendedor.localeCompare(b.vendedor, 'pt-BR'));
    const cad = R.acha(CAD, m) || {}, vei = cad.funcao === 'motorista' && cad.placa ? ` · ${cad.veiculo || ''} ${cad.placa}` : '';
    const copiou = await R.copia(R.desenha(m, itens, f.dataBR(fc.hoje), vei), m);
    if (wa) { R.whatsapp(R.telefone(cad), `Bom dia, ${R.curto(m).split(' ')[0]}! Sua rota de coleta de hoje (${f.dataBR(fc.hoje)}): ${itens.length} sellers, ${itens.reduce((t, s) => t + s.n, 0)} pacotes.${copiou ? '' : ' (imagem baixada: anexe o arquivo)'}`); enviados.add(m); }
    else if (!copiou) alert('O navegador não deixou copiar; a imagem foi baixada.');
  }

  function liga(k) {
    $id('fc-carga').onclick = async e => { const b = e.target.closest('[data-rep]'); if (!b) return; b.disabled = true; try { await envia(b.closest('tr').dataset.m, b.dataset.rep === 'wa'); } finally { b.disabled = false; } if (b.dataset.rep === 'wa') pinta(); };
    if ($id('fc-todos')) $id('fc-todos').onclick = () => { fila = k.C.map(c => c.m).filter(m => R.telefone(R.acha(CAD, m) || {})); pinta(); };
    if ($id('fc-prox')) $id('fc-prox').onclick = async () => { await envia(fila.shift(), true); pinta(); };
    if ($id('fc-parar')) $id('fc-parar').onclick = () => { fila = []; pinta(); };
    const $ = id => document.getElementById(id);
    let t; $('fc-bs').oninput = e => { clearTimeout(t); t = setTimeout(() => { busca = e.target.value; pinta(); $('fc-bs')?.focus(); }, 250); };
    $('fc-tab').onchange = e => {
      const c = e.target.dataset;
      if (c.sel) { e.target.checked ? sel.add(c.sel) : sel.delete(c.sel); $('fc-tro').textContent = `Trocar (${sel.size})`; }
      if (c.mot) { const s = fc.sellers.find(x => x.chave === c.mot), v = e.target.value.trim(); if (!v || v === s.motorista) delete ov[c.mot]; else ov[c.mot] = v; salvaOv(); pinta(); }
    };
    $('fc-atu').onclick = () => roda('Atualizar forecast', cb => executa('publicar.yml', {}, cb).then(() => setTimeout(carrega, 90000)));
    $('fc-atr').onclick = () => confirm(`Atribuir ${f.n(k.pac)} pacotes para ${k.C.length} motoristas no iMile?`) && roda('Atribuição', cb => executa('acoes.yml', { pedido: JSON.stringify({ acao: 'atribuir', overrides: ov, por: S.login }) }, cb));
    $('fc-des').onclick = () => confirm('Desatribuir TODOS os pacotes em Pickup In-Transit dos últimos 21 dias?') && roda('Desatribuição', cb => executa('acoes.yml', { pedido: JSON.stringify({ acao: 'desatribuir', por: S.login }) }, cb));
    $('fc-tro').onclick = () => {
      const m = $('fc-novo').value.trim();
      if (!sel.size || !fc.motoristas.includes(m)) return alert('Marque os sellers e escolha um motorista da lista.');
      if (confirm(`Trocar os pacotes já atribuídos de ${sel.size} seller(s) para ${m}?`)) roda('Troca de motorista', cb => executa('acoes.yml', { pedido: JSON.stringify({ acao: 'trocar', chaves: [...sel], motorista: m, por: S.login }) }, cb));
    };
  }
  return '<div id="fc"><p class="vazio">Carregando…</p></div>';
};
