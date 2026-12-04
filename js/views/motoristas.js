/* Cadastro de motoristas: nome, código, telefone e CPF vêm do Driver management do iMile (botão Sincronizar);
   o site completa função (motorista/ajudante), placa e modelo do veículo — só pedidos para motorista. */
import * as f from '../fmt.js';
import { decifra } from '../auth.js';
import { executa, acompanha } from '../acoes.js';
import { telefone } from '../report.js';
import { esc, card, botaoExcel, EXPORTA } from '../ui.js';

const PLACA = /^[A-Z]{3}\d[A-Z0-9]\d{2}$/;
const VEICULOS = ['Moto', 'Carro', 'Fiorino', 'Van', 'VUC', 'HR', '3/4', 'Toco', 'Truck'];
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
  const falta = m => { const r = []; if (telefone(m).length < 10) r.push('telefone'); if (m.funcao === 'motorista' && !PLACA.test(m.placa || '')) r.push('placa'); if (m.funcao === 'motorista' && !m.veiculo) r.push('veículo'); return r; };

  function pinta() {
    const el = document.getElementById('mt'); if (!el) return;
    const L = C.motoristas.filter(m => m.ativo !== false).map(reg), pend = L.filter(m => falta(m).length);
    const q = busca.toLowerCase(), lista = L.filter(m => (!soPend || falta(m).length) && (!q || `${m.nome} ${m.codigo} ${m.placa}`.toLowerCase().includes(q)));
    const tr = m => { const fl = falta(m), mot = m.funcao === 'motorista';
      return `<tr data-c="${esc(m.codigo)}"><td><b>${esc(m.nome)}</b><br><small class="mut">${esc(m.codigo)}</small></td><td><small>${esc(m.cpf || '—')}</small></td>
      <td><input class="inp" data-k="telefone" inputmode="tel" value="${esc(foneBR(telefone(m)))}" placeholder="${m.telefone_imile ? esc(m.telefone_imile) : 'DDD + número'}" aria-label="Telefone de ${esc(m.nome)}"></td>
      <td><select class="inp" data-k="funcao" aria-label="Função de ${esc(m.nome)}"><option value="motorista"${mot ? ' selected' : ''}>Motorista</option><option value="ajudante"${mot ? '' : ' selected'}>Ajudante</option></select></td>
      <td>${mot ? `<input class="inp" data-k="placa" value="${esc(m.placa || '')}" placeholder="ABC1D23" maxlength="8" aria-label="Placa">` : '<span class="mut">—</span>'}</td>
      <td>${mot ? `<input class="inp" data-k="veiculo" list="mt-vei" value="${esc(m.veiculo || m.veiculo_imile || '')}" placeholder="Modelo" aria-label="Veículo">` : '<span class="mut">—</span>'}</td>
      <td>${fl.length ? `<small class="wn">Falta ${fl.join(', ')}</small>` : '<small class="ok">Completo</small>'}</td></tr>`; };

    el.innerHTML = `<div class="kpis k6">${kpi('Ativos no iMile', f.n(L.length))}${kpi('Motoristas', f.n(L.filter(m => m.funcao === 'motorista').length))}${kpi('Ajudantes', f.n(L.filter(m => m.funcao === 'ajudante').length))}${kpi('Com WhatsApp', f.n(L.filter(m => telefone(m).length >= 10).length))}${kpi('Cadastro incompleto', f.n(pend.length))}${kpi('Sincronizado', C.atualizado ? new Date(C.atualizado).toLocaleDateString('pt-BR') : '—')}</div>
      <div id="mt-run"></div>
      ${ed.size ? `<div class="aviso" role="status"><b>${ed.size} alteração(ões) não salvas.</b> <button class="btn pri xl" id="mt-salvar">Salvar</button> <button class="btn xl" id="mt-desf">Desfazer</button></div>` : ''}
      ${card('Cadastro de motoristas', 'Nome, código, telefone e CPF vêm do iMile. Placa e veículo só para motorista.', `<div class="bsc" style="flex-wrap:wrap"><input id="mt-bs" class="inp" placeholder="Buscar nome, código ou placa…" value="${esc(busca)}" aria-label="Buscar motorista">
          <label class="mut"><input type="checkbox" id="mt-pend"${soPend ? ' checked' : ''}> Só incompletos (${pend.length})</label><button class="btn" id="mt-sync">Sincronizar com iMile</button></div>
        <div class="tw tw-b" id="mt-tab"><table><thead><tr><th>Nome</th><th>CPF</th><th>WhatsApp</th><th>Função</th><th>Placa</th><th>Veículo</th><th>Situação</th></tr></thead><tbody>${lista.map(tr).join('') || `<tr><td colspan="7" class="vazio">${C.motoristas.length ? 'Nada encontrado.' : 'Clique em "Sincronizar com iMile" para trazer os motoristas.'}</td></tr>`}</tbody></table></div>
        <datalist id="mt-vei">${VEICULOS.map(v => `<option value="${v}">`).join('')}</datalist>`, 'g12', botaoExcel('mt-xl', 'Cadastro de motoristas'))}`;
    EXPORTA.set('mt-xl', () => ({ cab: ['Nome', 'Código', 'CPF', 'Telefone', 'Função', 'Placa', 'Veículo'], linhas: L.map(m => [m.nome, m.codigo, m.cpf || '', telefone(m), m.funcao, m.placa || '', m.veiculo || '']) }));
    liga();
  }

  function liga() {
    const $ = id => document.getElementById(id);
    let t; $('mt-bs').oninput = e => { clearTimeout(t); t = setTimeout(() => { busca = e.target.value; pinta(); $('mt-bs')?.focus(); }, 250); };
    $('mt-pend').onchange = e => { soPend = e.target.checked; pinta(); };
    $('mt-tab').onchange = e => {
      const k = e.target.dataset.k; if (!k) return;
      const c = e.target.closest('tr').dataset.c, v = k === 'placa' ? e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, '') : k === 'telefone' ? e.target.value.replace(/\D/g, '') : e.target.value.trim();
      if (k === 'placa' && v && !PLACA.test(v)) { e.target.setCustomValidity('Placa no formato ABC1234 ou ABC1D23'); e.target.reportValidity(); return; }
      ed.set(c, { ...ed.get(c), [k]: v }); pinta();
    };
    const roda = (rot, p, ok) => { const box = $('mt-run'); box.className = 'aviso'; box.textContent = rot + ': enviando…';
      executa('acoes.yml', { pedido: JSON.stringify({ ...p, por: S.login }) }, acompanha(box, rot)).then(r => { if (r?.conclusion === 'success') { ok?.(); box.innerHTML += ' · o site publica os dados novos em ~2 min.'; } }).catch(e => { box.textContent = rot + ': ' + e.message; }); };
    $('mt-sync').onclick = () => roda('Sincronizar com iMile', { acao: 'motoristas' });
    if ($('mt-desf')) $('mt-desf').onclick = () => { ed.clear(); pinta(); };
    if ($('mt-salvar')) $('mt-salvar').onclick = () => roda('Salvar cadastro', { acao: 'cadastro', set: [...ed].map(([codigo, x]) => ({ ...reg(C.motoristas.find(m => m.codigo === codigo)), ...x, codigo })) }, () => ed.clear());
  }
  return '<div id="mt"><p class="vazio">Carregando…</p></div>';
};
