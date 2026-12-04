/* Roteirização: base seller -> motorista (a mesma da extensão), com qualidade dos dados, cobertura por motorista
   e edição. As mudanças vão para a nuvem (workflow "Ações iMile", ação "base") e passam a valer no forecast. */
import * as f from '../fmt.js';
import { decifra } from '../auth.js';
import { executa, acompanha } from '../acoes.js';
import { esc, card, grid, prog, botaoExcel, EXPORTA } from '../ui.js';

const CAMPOS = ['id', 'vendedor', 'endereco', 'bairro', 'cidade', 'cep', 'motorista'];
const chave = r => r.id ? 'ID:' + r.id : 'N:' + String(r.vendedor).normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/\s+/g, ' ').trim().toUpperCase();
const kpi = (l, v, s = '') => `<div class="card kpi"><small>${l}</small><b>${v}</b><div class="row"><span class="sub">${s}</span></div></div>`;

export default ({ S }) => {
  let B, busca = '', filtroMot = '', alterados = new Map(), removidos = new Set(), mostrar = 200;
  setTimeout(carrega);

  async function carrega() {
    const el = document.getElementById('rz'); if (!el) return;
    try { B = await decifra('data/roteirizacao.json'); } catch (e) { el.innerHTML = '<p class="vazio">A base de roteirização ainda não foi enviada ao site (rode uma vez tools/semear_base.py).</p>'; return; }
    pinta();
  }
  const atual = () => B.sellers.filter(r => !removidos.has(chave(r))).map(r => alterados.get(chave(r)) || r)
    .concat([...alterados.values()].filter(r => !B.sellers.some(x => chave(x) === chave(r))));

  function pinta() {
    const el = document.getElementById('rz'); if (!el) return;
    const L = atual(), validos = new Set(B.motoristas), por = new Map();
    for (const r of L) { const c = por.get(r.motorista) || { m: r.motorista, n: 0, cid: new Set() }; c.n++; c.cid.add(r.cidade); por.set(r.motorista, c); }
    const cob = [...por.values()].sort((a, b) => b.n - a.n), max = cob[0]?.n || 1;
    const semCep = L.filter(r => !/^\d{5}-?\d{3}$/.test(String(r.cep || '').trim())), fora = L.filter(r => !validos.has(r.motorista));
    const nomes = new Map(); for (const r of L) { const k = chave({ vendedor: r.vendedor }); nomes.set(k, (nomes.get(k) || 0) + 1); }
    const dup = [...nomes].filter(([, n]) => n > 1).length, ociosos = B.motoristas.filter(m => !por.has(m));
    const pend = alterados.size + removidos.size;
    const q = busca.toLowerCase(), lista = L.filter(r => (!filtroMot || r.motorista === filtroMot) && (!q || CAMPOS.map(c => r[c]).join(' ').toLowerCase().includes(q)));
    const tr = r => `<tr data-k="${esc(chave(r))}"><td><b>${esc(r.vendedor)}</b><br><small class="mut">${esc(r.id)}</small></td><td>${esc(r.endereco)}<br><small class="mut">${esc(r.bairro)} · ${esc(r.cidade)}</small></td><td class="${semCep.includes(r) ? 'ruim' : ''}">${esc(r.cep) || '—'}</td>
      <td><input class="inp" list="rz-mots" data-mot value="${esc(r.motorista)}" aria-label="Motorista de ${esc(r.vendedor)}">${validos.has(r.motorista) ? '' : '<small class="ruim">Fora da lista WCL</small>'}</td><td><button class="btn xl" data-del title="Remover da base">Remover</button></td></tr>`;

    el.innerHTML = `<div class="kpis k6">${kpi('Sellers na base', f.n(L.length))}${kpi('Motoristas WCL', f.n(B.motoristas.length), f.n(ociosos.length) + ' sem seller')}${kpi('Sellers por motorista', f.n1(L.length / (cob.length || 1)))}${kpi('CEP inválido', f.n(semCep.length))}${kpi('Motorista fora da lista', f.n(fora.length))}${kpi('Nomes duplicados', f.n(dup))}</div>
      <div id="rz-run"></div>
      ${pend ? `<div class="aviso" role="status"><b>${pend} alteração(ões) não salvas.</b> <button class="btn pri xl" id="rz-salvar">Salvar na base</button> <button class="btn xl" id="rz-desf">Desfazer</button></div>` : ''}
      ${grid(
        card('Qualidade da base', 'O que corrigir para a roteirização automática acertar', `<ul class="avs">${[
          [semCep.length, `${semCep.length} seller(s) com CEP inválido: não entram na sugestão por proximidade.`],
          [fora.length, `${fora.length} seller(s) com motorista fora da lista WCL: travam a atribuição no dia em que tiverem pacotes.`],
          [dup, `${dup} nome(s) de vendedor repetidos: confira se são lojas diferentes (o ID decide).`],
          [ociosos.length, `Motoristas da lista sem nenhum seller: ${ociosos.slice(0, 8).join('; ')}${ociosos.length > 8 ? '…' : ''}.`],
        ].filter(x => x[0]).map(x => `<li><div><p class="wn">${esc(x[1])}</p></div></li>`).join('') || '<li><div><p class="ok">Base sem pendências.</p></div></li>'}</ul>`, 'g6'),
        card('Novo seller', 'Entra na base e passa a valer no forecast', `<form id="rz-novo" class="bsc" style="flex-wrap:wrap">${CAMPOS.map(c => `<input class="inp" name="${c}" placeholder="${c === 'id' ? 'ID do vendedor' : c[0].toUpperCase() + c.slice(1)}"${c === 'motorista' ? ' list="rz-mots"' : ''}${c === 'vendedor' || c === 'motorista' ? ' required' : ''} aria-label="${c}" style="max-width:190px">`).join('')}<button class="btn pri">Incluir</button></form>`, 'g6'),
        card('Cobertura por motorista', 'Clique para filtrar a base', `<div class="tw tw-c" id="rz-cob"><table><thead><tr><th>Motorista</th><th class="r">Sellers</th><th class="r">Cidades</th><th>Participação</th></tr></thead><tbody>${cob.map(c => `<tr class="mot${c.m === filtroMot ? ' sel' : ''}" data-m="${esc(c.m)}" tabindex="0"><td>${esc(c.m) || '<i>sem motorista</i>'}</td><td class="num r">${c.n}</td><td class="num r">${c.cid.size}</td><td>${prog(c.n / max * 100)}</td></tr>`).join('')}</tbody></table></div>`, 'g12', botaoExcel('rz-cob', 'Cobertura por motorista')),
        card('Base de roteirização', filtroMot ? `Filtrado: ${esc(filtroMot)}` : 'Edite o motorista direto na tabela', `<div class="bsc"><input id="rz-bs" class="inp" placeholder="Buscar vendedor, endereço, cidade, CEP ou motorista…" value="${esc(busca)}" aria-label="Buscar na base"><span class="mut">${f.n(lista.length)} sellers</span></div>
          <div class="tw tw-b" id="rz-tab"><table><thead><tr><th>Vendedor</th><th>Endereço</th><th>CEP</th><th>Motorista</th><th></th></tr></thead><tbody>${lista.slice(0, mostrar).map(tr).join('') || '<tr><td colspan="5" class="vazio">Nada encontrado.</td></tr>'}</tbody></table>${lista.length > mostrar ? `<button class="btn mais" id="rz-mais">Mostrar mais (${f.n(lista.length - mostrar)})</button>` : ''}</div>
          <datalist id="rz-mots">${B.motoristas.map(m => `<option value="${esc(m)}">`).join('')}</datalist>`, 'g12', botaoExcel('rz-xl', 'Base de roteirização')))}`;
    EXPORTA.set('rz-xl', () => ({ cab: ['ID', 'Vendedor', 'Endereço', 'Bairro', 'Cidade', 'CEP', 'Motorista'], linhas: L.map(r => CAMPOS.map(c => String(r[c] ?? ''))) }));
    liga(L);
  }

  function liga(L) {
    const $ = id => document.getElementById(id), achar = k => L.find(r => chave(r) === k);
    let t; $('rz-bs').oninput = e => { clearTimeout(t); t = setTimeout(() => { busca = e.target.value; mostrar = 200; pinta(); $('rz-bs')?.focus(); }, 250); };
    $('rz-cob').onclick = e => { const tr = e.target.closest('.mot'); if (tr) { filtroMot = filtroMot === tr.dataset.m ? '' : tr.dataset.m; pinta(); } };
    $('rz-tab').onchange = e => { if (!('mot' in e.target.dataset)) return; const k = e.target.closest('tr').dataset.k; alterados.set(k, { ...achar(k), motorista: e.target.value.trim() }); pinta(); };
    $('rz-tab').onclick = e => {
      if (e.target.id === 'rz-mais') { mostrar += 400; return pinta(); }
      if (!('del' in e.target.dataset)) return; const k = e.target.closest('tr').dataset.k;
      if (confirm(`Remover ${achar(k).vendedor} da base?`)) { alterados.delete(k); if (B.sellers.some(r => chave(r) === k)) removidos.add(k); pinta(); }
    };
    $('rz-novo').onsubmit = e => { e.preventDefault(); const r = Object.fromEntries(CAMPOS.map(c => [c, e.target[c].value.trim()])); if (!B.motoristas.includes(r.motorista)) return alert('Escolha um motorista da lista WCL.'); alterados.set(chave(r), r); removidos.delete(chave(r)); pinta(); };
    if ($('rz-desf')) $('rz-desf').onclick = () => { alterados.clear(); removidos.clear(); pinta(); };
    if ($('rz-salvar')) $('rz-salvar').onclick = () => {
      const pedido = JSON.stringify({ acao: 'base', set: [...alterados.values()], del: [...removidos], por: S.login });
      if (pedido.length > 60000) return alert('Alterações demais para um envio só: salve em partes.');
      const box = $('rz-run'); box.className = 'aviso'; box.textContent = 'Salvando…';
      executa('acoes.yml', { pedido }, acompanha(box, 'Salvar base')).then(run => { if (run?.conclusion === 'success') { alterados.clear(); removidos.clear(); box.innerHTML += ' · o site publica a base nova em ~2 min.'; } })
        .catch(e => { box.textContent = 'Salvar base: ' + e.message; });
    };
  }
  return '<div id="rz"><p class="vazio">Carregando…</p></div>';
};
