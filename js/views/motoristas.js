/* Cadastro de motoristas: nome, código, telefone e CPF vêm do Driver management do iMile (botão Sincronizar);
   o site completa função (motorista/ajudante), placa e modelo do veículo — só pedidos para motorista. */
import * as f from '../fmt.js';
import { decifra } from '../auth.js';
import { executa, acompanha } from '../acoes.js';
import { telefone } from '../report.js';
import { norm, refoca, limpa, esc, card, botaoExcel, EXPORTA } from '../ui.js';

const PLACA = /^[A-Z]{3}\d[A-Z0-9]\d{2}$/;
const VEICULOS = ['Fiorino', 'VAN', 'VUC', 'HR', '3/4', 'TOCO', 'Truck', 'CARRETA'];   // a lista oficial vem do iMile na sincronização
const kpi = (l, v, s = '') => `<div class="card kpi"><small>${l}</small><b>${v}</b><div class="row"><span class="sub">${s}</span></div></div>`;
const foneBR = t => t.length === 11 ? `(${t.slice(0, 2)}) ${t.slice(2, 7)}-${t.slice(7)}` : t.length === 10 ? `(${t.slice(0, 2)}) ${t.slice(2, 6)}-${t.slice(6)}` : t;

export default ({ S }) => {
  let C = null, busca = '', soPend = false, ed = new Map();
  setTimeout(carrega);

  async function carrega() {
    try { C = await decifra('data/motoristas.json'); } catch (e) { C = { motoristas: [] }; }
    pinta();
  }
  const reg = m => ({ ...m, ...ed.get(m.codigo) });
  const falta = m => { const r = []; if (telefone(m).length < 10) r.push(m.telefone_imile ? 'WhatsApp completo' : 'telefone'); if (m.funcao === 'motorista' && !PLACA.test(m.placa || '')) r.push('placa'); if (m.funcao === 'motorista' && !m.veiculo) r.push('veículo'); if (m.funcao === 'ajudante' && !m.ajudante_de) r.push('motorista do ajudante'); return r; };

  function pinta() {
    const el = document.getElementById('mt'); if (!el) return;
    const L = C.motoristas.filter(m => m.ativo !== false).map(reg), pend = L.filter(m => falta(m).length);
    const q = norm(busca), lista = L.filter(m => (!soPend || falta(m).length) && (!q || norm(`${m.nome} ${m.codigo} ${m.placa}`).includes(q)));
    const motoristas = L.filter(m => m.funcao === 'motorista');
    const tr = m => { const fl = falta(m), mot = m.funcao === 'motorista';
      return `<tr data-c="${esc(m.codigo)}"><td data-l="Nome"><input class="inp" data-k="nome" value="${esc(m.nome)}" aria-label="Nome no iMile"><small class="mt-cod">Código ${esc(m.codigo)}</small></td>
      <td data-l="CPF"><input class="inp" data-k="cpf" inputmode="numeric" placeholder="${esc(m.cpf || 'CPF')}" value="${esc(m.novo_cpf || '')}" maxlength="14" aria-label="Novo CPF de ${esc(m.nome)}" title="Preencha só para trocar o CPF no iMile"></td>
      <td data-l="WhatsApp"><input class="inp" data-k="telefone" inputmode="tel" value="${esc(foneBR(telefone(m)))}" placeholder="${m.telefone_imile ? esc(foneBR(m.telefone_imile)) : 'DDD + número'}" aria-label="Telefone de ${esc(m.nome)}"></td>
      <td data-l="Função"><select class="inp" data-k="funcao" aria-label="Função de ${esc(m.nome)}"><option value="motorista"${mot ? ' selected' : ''}>Motorista</option><option value="ajudante"${mot ? '' : ' selected'}>Ajudante</option></select>${mot ? '' : `<select class="inp" data-k="ajudante_de" aria-label="Motorista que ${esc(m.nome)} ajuda"><option value="">Ajuda qual motorista?</option>${motoristas.map(x => `<option value="${esc(x.codigo)}"${x.codigo === m.ajudante_de ? ' selected' : ''}>${esc(x.nome)}</option>`).join('')}</select>`}</td>
      <td data-l="Veículo">${mot ? `<input class="inp" data-k="placa" value="${esc(m.placa || '')}" placeholder="Placa ABC1D23" maxlength="8" aria-label="Placa"><input class="inp" data-k="veiculo" list="mt-vei" value="${esc(m.veiculo || m.veiculo_imile || '')}" placeholder="Tipo (iMile)" aria-label="Veículo">` : '<span class="mut">—</span>'}</td>
      <td data-l="Situação">${fl.length ? `<small class="wn">Falta ${fl.join(', ')}</small>` : '<small class="ok">Completo</small>'}</td></tr>`; };

    el.innerHTML = `<div class="kpis k6">${kpi('Ativos no iMile', f.n(L.length))}${kpi('Motoristas', f.n(L.filter(m => m.funcao === 'motorista').length))}${kpi('Ajudantes', f.n(L.filter(m => m.funcao === 'ajudante').length))}${kpi('Com WhatsApp', f.n(L.filter(m => telefone(m).length >= 10).length))}${kpi('Cadastro incompleto', f.n(pend.length))}${kpi('Sincronizado', C.atualizado ? new Date(C.atualizado).toLocaleDateString('pt-BR') : '—')}</div>
      <div id="mt-run"></div>
      ${ed.size ? `<div class="aviso" role="status"><b>${ed.size} alteração(ões) não salvas</b>${[...ed.values()].some(x => Object.keys(x).some(k => k.startsWith('novo_'))) ? ' (inclui mudanças que vão para o iMile)' : ''}. <button class="btn pri xl" id="mt-salvar">Salvar</button> <button class="btn xl" id="mt-desf">Desfazer</button></div>` : ''}
      ${card('Cadastro de motoristas', 'Sincroniza com o iMile às 12h e 20h. Nome, WhatsApp, veículo e CPF editados aqui são gravados no iMile; placa, função e "ajudante de" ficam no site.', `<div class="bsc" style="flex-wrap:wrap"><input id="mt-bs" class="inp" placeholder="Buscar nome, código ou placa…" value="${esc(busca)}" aria-label="Buscar motorista">${busca ? limpa('mt-bs') : ''}
          <label class="mut"><input type="checkbox" id="mt-pend"${soPend ? ' checked' : ''}> Só incompletos (${pend.length})</label><button class="btn" id="mt-sync">Sincronizar com iMile</button></div>
        <div class="tw tw-b" id="mt-tab"><table><colgroup><col style="width:25%"><col style="width:14%"><col style="width:15%"><col style="width:18%"><col style="width:16%"><col style="width:12%"></colgroup><thead><tr><th>Nome (iMile)</th><th>CPF</th><th>WhatsApp</th><th>Função</th><th>Placa e veículo</th><th>Situação</th></tr></thead><tbody>${lista.map(tr).join('') || `<tr><td colspan="6" class="vazio">${C.motoristas.length ? 'Nada encontrado.' : 'Clique em "Sincronizar com iMile" para trazer os motoristas.'}</td></tr>`}</tbody></table></div>
        <datalist id="mt-vei">${(C.veiculos?.length ? C.veiculos : VEICULOS).map(v => `<option value="${v}">`).join('')}</datalist>`, 'g12', botaoExcel('mt-xl', 'Cadastro de motoristas'))}`;
    EXPORTA.set('mt-xl', () => ({ cab: ['Nome', 'Código', 'CPF', 'Telefone', 'Função', 'Ajudante de', 'Placa', 'Veículo'], linhas: L.map(m => [m.nome, m.codigo, m.cpf || '', telefone(m), m.funcao, L.find(x => x.codigo === m.ajudante_de)?.nome || '', m.placa || '', m.veiculo || '']) }));
    liga();
  }

  function liga() {
    const $ = id => document.getElementById(id);
    let t; $('mt-bs').oninput = e => { clearTimeout(t); t = setTimeout(() => { busca = e.target.value; pinta(); refoca('mt-bs'); }, 250); };
    $('mt-pend').onchange = e => { soPend = e.target.checked; pinta(); };
    $('mt-tab').onchange = e => {
      const k = e.target.dataset.k; if (!k) return;
      const c = e.target.closest('tr').dataset.c, v = k === 'placa' ? e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, '') : k === 'telefone' || k === 'cpf' ? e.target.value.replace(/\D/g, '') : k === 'nome' ? e.target.value.trim().toUpperCase() : e.target.value.trim();
      const invalido = k === 'placa' && v && !PLACA.test(v) ? 'Placa no formato ABC1234 ou ABC1D23' : k === 'cpf' && v && v.length !== 11 ? 'CPF com 11 dígitos' : k === 'telefone' && v && !/^\d{10,11}$/.test(v) ? 'DDD + número (10 ou 11 dígitos)' : k === 'nome' && !v ? 'Nome obrigatório' : '';
      if (invalido) { e.target.setCustomValidity(invalido); e.target.reportValidity(); return; }
      const iMile = { nome: 'novo_nome', telefone: 'novo_telefone', veiculo: 'novo_veiculo', cpf: 'novo_cpf' }[k];   // estes também vão para o iMile
      ed.set(c, { ...ed.get(c), ...(k === 'cpf' ? {} : { [k]: v }), ...(iMile ? { [iMile]: v } : {}) }); pinta();
    };
    const roda = (rot, p, ok) => { const box = $('mt-run'); box.className = 'aviso'; box.textContent = rot + ': enviando…';
      executa('acoes.yml', { pedido: JSON.stringify({ ...p, por: S.login }) }, acompanha(box, rot)).then(r => { if (r?.conclusion !== 'success') return; const cls = box.className, html = box.innerHTML; ok?.(); const b = $('mt-run'); if (b) { b.className = cls; b.innerHTML = html + ' · o site publica os dados novos em ~2 min.'; } }).catch(e => { box.textContent = rot + ': ' + e.message; }); };
    $('mt-sync').onclick = () => roda('Sincronizar com iMile', { acao: 'motoristas' });
    if ($('mt-desf')) $('mt-desf').onclick = () => { ed.clear(); pinta(); };
    if ($('mt-salvar')) $('mt-salvar').onclick = () => {
      const ruim = $('mt-tab').querySelector(':invalid'); if (ruim) { ruim.reportValidity(); return; }
      const envio = [...ed], acha = c => C.motoristas.find(y => y.codigo === c);
      roda('Salvar cadastro', { acao: 'cadastro', set: envio.map(([codigo, x]) => { const m = acha(codigo); return { codigo, funcao: m.funcao, placa: m.placa, veiculo: m.veiculo, telefone: m.telefone, ...x }; }) }, () => {
        for (const [c, x] of envio) { Object.assign(acha(c) || {}, Object.fromEntries(Object.entries(x).filter(([k]) => !k.startsWith('novo_')))); if (ed.get(c) === x) ed.delete(c); }
        pinta();
      });
    };
  }
  return '<div id="mt"><p class="vazio">Carregando motoristas…</p></div>';
};
