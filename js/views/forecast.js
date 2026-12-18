/* Forecast – Atribuição (porte da extensão IMILE & WCOVALI): sellers do dia, motorista de cada um, alertas,
   leitura estratégica da carga por motorista e as ações no iMile (atribuir, trocar, desatribuir) pela nuvem. */
import * as f from '../fmt.js';
import { decifra } from '../auth.js';
import { executa, acompanha } from '../acoes.js';
import { norm, refoca, limpa, icone, esc, card, botaoExcel, EXPORTA } from '../ui.js';
import * as R from '../report.js';

const OVK = 'wc_fc_overrides';
const kpi = (l, v, s = '', c = '') => `<div class="card kpi ${c}"><small>${l}</small><b>${v}</b><div class="row"><span class="sub">${s}</span></div></div>`;
const $id = id => document.getElementById(id);
const lerOv = dia => { try { const o = JSON.parse(localStorage.getItem(OVK)); return o && o.dia === dia ? o.m : {}; } catch (e) { return {}; } };

export default ({ S }) => {
  let soNovos = false, fc, ov = {}, busca = '', sel = new Set(), CAD = new Map(), fila = [], enviados = new Set();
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
    const k = calc(), verde = fc.hoje === fc.ultimaData && fc.totalHoje > 0, nAuto = k.L.filter(s => s.auto).length;
    const bloqueio = !verde ? `A COLETA GERAL não tem a data de hoje (última: ${f.dataBR(fc.ultimaData || '----')}): atribuição bloqueada.`
      : k.semMot.length ? `${k.semMot.length} seller(s) com pacotes sem motorista válido (no topo da tabela): defina para liberar a atribuição.` : '';
    const comTel = new Set(k.C.map(c => c.m).filter(m => R.telefone(R.acha(CAD, m) || {})));
    const nNovos = k.L.filter(s => s.novo).length;
    const q = norm(busca), linhas = k.L.filter(s => (!soNovos || s.novo) && (!q || norm(`${s.vendedor} ${s.id} ${s.endereco} ${s.bairro} ${s.cidade} ${s.cep} ${s.m}`).includes(q)))
      .sort((a, b) => (k.validos.has(a.m) ? 1 : 0) - (k.validos.has(b.m) ? 1 : 0) || b.n - a.n);
    const tr = s => `<tr${s.novo ? ' class="novo"' : ''}><td><input type="checkbox" data-sel="${esc(s.chave)}"${sel.has(s.chave) ? ' checked' : ''} aria-label="Selecionar ${esc(s.vendedor)}"></td>
      <td>${s.novo ? '<span class="chip novo" title="Seller que ainda não está na base de roteirização">✦ Novo seller</span><br>' : ''}<b>${esc(s.vendedor)}</b><small class="mut">${esc(s.id)}</small></td>
      <td>${esc(s.endereco)}<small class="mut">${esc([s.bairro, s.cidade, s.cep].filter(Boolean).join(' · '))}</small></td>
      <td class="num r"><b>${f.n(s.n)}</b></td>
      <td><input class="inp" list="fc-mots" data-mot="${esc(s.chave)}" value="${esc(s.m)}" title="${esc(s.m)}" aria-label="Motorista de ${esc(s.vendedor)}">${!k.validos.has(s.m) && s.n ? '<small class="ruim">Fora da lista WCL</small>' : s.alt ? `<small class="mut">Base: ${esc(s.base || 'sem motorista')}</small>` : s.auto ? `<small class="wn">Por proximidade: ${esc(s.sug.de)}</small>` : ''}</td>
      <td class="r">${s.m && s.n ? `<button class="btn ic" data-wa="${esc(s.m)}" title="${comTel.has(s.m) ? 'Copiar a rota de ' + esc(s.m) + ' e abrir o WhatsApp dele' : 'Copiar a rota de ' + esc(s.m) + ' (sem telefone no cadastro)'}" aria-label="Rota de ${esc(s.m)}">${icone(enviados.has(s.m) ? 'feito' : comTel.has(s.m) ? 'enviar' : 'copiar')}</button>` : ''}</td></tr>`;

    el.innerHTML = `<div class="kpis k6">${kpi('Sellers hoje', f.n(k.L.length))}${kpi('Pacotes', f.n(k.pac))}${kpi('Motoristas', f.n(k.C.length), 'média ' + f.n(Math.round(k.media)) + ' pac.')}${kpi('✦ Sellers novos', f.n(nNovos), nNovos ? 'fora da base de roteirização' : 'nenhum hoje', 'novo')}${kpi('Roteirizados auto', f.n(nAuto))}${kpi('Sem motorista', f.n(k.semMot.length))}</div>
      <div class="${bloqueio ? 'aviso' : 'demo'}" role="status"><b>${verde ? 'Planilha atualizada hoje' : 'Sem atualização de hoje'}</b> (${f.dataBR(fc.hoje)}) · forecast gerado ${new Date(fc.atualizado).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })}${bloqueio ? ` · <b class="ruim">${esc(bloqueio)}</b>` : ''} <button class="btn xl" id="fc-atu">Atualizar agora</button></div>
      <div id="fc-run"></div>
      ${card('Sellers do dia', 'Edite o motorista na linha. Rota: copia a imagem do motorista e, com telefone cadastrado, abre o WhatsApp dele.', `<div class="fc-bar">
          <input id="fc-bs" class="inp" placeholder="Buscar vendedor, endereço, CEP ou motorista…" value="${esc(busca)}" aria-label="Buscar seller">${busca ? limpa('fc-bs') : ''}<span class="mut">${f.n(linhas.length)} sellers</span>
          <button class="btn xl${soNovos ? ' sel' : ''}" id="fc-nov" aria-pressed="${soNovos}" title="Mostrar só os sellers novos (fora da base de roteirização)"${nNovos || soNovos ? '' : ' disabled'}>✦ Só novos (${nNovos})</button>
          <span class="fc-sep" aria-hidden="true"></span>
          <button class="btn pri xl" id="fc-atr"${bloqueio ? ' disabled' : ''}>Atribuir ${f.n(k.pac)}</button>
          <span class="fc-sep" aria-hidden="true"></span>
          <input class="inp" list="fc-mots" id="fc-novo" placeholder="Trocar marcados para…" aria-label="Novo motorista dos sellers marcados"><button class="btn xl" id="fc-tro">Trocar (${sel.size})</button>
          <span class="fc-sep" aria-hidden="true"></span>
          ${fila.length ? `<button class="btn pri xl" id="fc-prox">${icone('enviar')}Próximo: ${esc(R.curto(fila[0]))} (${fila.length})</button><button class="btn xl" id="fc-parar">Parar</button>` : `<button class="btn xl" id="fc-todos"${comTel.size ? '' : ' disabled'}>${icone('enviar')}Enviar todos (${comTel.size})</button>`}
          <span class="fc-sep" aria-hidden="true"></span>
          <button class="btn xl" id="fc-des">Desatribuir (21 dias)</button></div>
          <div class="tw tw-b fc-t" id="fc-tab"><table><colgroup><col style="width:34px"><col style="width:24%"><col><col style="width:68px"><col style="width:27%"><col style="width:52px"></colgroup>
          <thead><tr><th></th><th>Vendedor</th><th>Endereço</th><th class="r">Pac.</th><th>Motorista</th><th class="r">Rota</th></tr></thead><tbody>${linhas.map(tr).join('') || '<tr><td colspan="6" class="vazio">Nada encontrado.</td></tr>'}</tbody></table></div>
          <datalist id="fc-mots">${fc.motoristas.map(m => `<option value="${esc(m)}">`).join('')}</datalist>`, 'g12', botaoExcel('fc-xl', 'Forecast do dia'))}`;
    EXPORTA.set('fc-xl', () => ({ cab: ['Vendedor', 'ID', 'Endereço', 'Bairro', 'Cidade', 'CEP', 'Pacotes', 'Motorista', 'Novo', 'Origem'], linhas: k.L.map(s => [s.vendedor, String(s.id), s.endereco, s.bairro, s.cidade, s.cep, s.n, s.m, s.novo ? 'SIM' : '', s.alt ? 'alterado no site' : s.auto ? 'proximidade' : 'base']) }));
    liga(k);
  }

  const aviso = t => { const b = document.getElementById('fc-run'); if (b) { b.className = 'demo'; b.textContent = t; } };
  function roda(rotulo, fn) {
    const box = document.getElementById('fc-run');
    box.className = 'aviso'; box.textContent = rotulo + ': enviando…';
    fn(acompanha(box, rotulo)).catch(e => { box.className = 'aviso'; box.textContent = rotulo + ': ' + e.message; });
  }

  const comTelefone = m => !!R.telefone(R.acha(CAD, m) || {});
  async function envia(m, wa) {
    const itens = calc().L.filter(s => s.m === m && s.n).sort((a, b) => String(a.cep).localeCompare(String(b.cep), 'pt-BR', { numeric: true }) || a.vendedor.localeCompare(b.vendedor, 'pt-BR'));
    const cad = R.acha(CAD, m) || {}, vei = cad.funcao === 'motorista' && cad.placa ? ` · ${cad.veiculo || ''} ${cad.placa}` : '';
    const copiou = await R.copia(R.desenha(m, itens, f.dataBR(fc.hoje), vei), m);
    if (wa) { R.whatsapp(R.telefone(cad), `Bom dia, ${R.curto(m).split(' ')[0]}! Sua rota de coleta de hoje (${f.dataBR(fc.hoje)}): ${itens.length} sellers, ${itens.reduce((t, s) => t + s.n, 0)} pacotes.${copiou ? '' : ' (imagem baixada: anexe o arquivo)'}`); enviados.add(m); }
    else { enviados.add(m); if (!copiou) alert('O navegador não deixou copiar; a imagem foi baixada.'); else aviso(`Rota de ${R.curto(m)} copiada: cole com Ctrl+V.`); }
  }

  function liga(k) {
    $id('fc-tab').onclick = async e => { const b = e.target.closest('[data-wa]'); if (!b) return; b.disabled = true; try { await envia(b.dataset.wa, comTelefone(b.dataset.wa)); } finally { b.disabled = false; } pinta(); };
    if ($id('fc-todos')) $id('fc-todos').onclick = () => { fila = k.C.map(c => c.m).filter(m => R.telefone(R.acha(CAD, m) || {})); pinta(); };
    if ($id('fc-prox')) $id('fc-prox').onclick = async () => { await envia(fila.shift(), true); pinta(); };
    if ($id('fc-parar')) $id('fc-parar').onclick = () => { fila = []; pinta(); };
    const $ = id => document.getElementById(id);
    $('fc-nov').onclick = () => { soNovos = !soNovos; pinta(); };
    let t; $('fc-bs').oninput = e => { clearTimeout(t); t = setTimeout(() => { busca = e.target.value; pinta(); refoca('fc-bs'); }, 250); };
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
