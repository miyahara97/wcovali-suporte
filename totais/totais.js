/* Página pública: só totais (data/totais.json, gerado pelo robô). Sem login, sem sellers nem operadores. */
(async () => {
  const $ = id => document.getElementById(id), n = v => v.toLocaleString('pt-BR'), br = s => s.split('-').reverse().join('/');
  try {
    const t = await (await fetch('../data/totais.json', { cache: 'no-store' })).json();
    $('per').textContent = `Período ${br(t.de)} a ${br(t.ate)} · atualizado ${new Date(t.atualizado).toLocaleString('pt-BR')}`;
    const k = [['Pacotes coletados', n(t.pacotes)], ['Receita', t.receita.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })], ['Dias com dados', n(t.dias_com_dados)]];
    $('kpis').replaceChildren(...k.map(([r, v]) => { const d = document.createElement('div'); d.className = 'card kpi'; d.innerHTML = '<small></small><b></b>'; d.children[0].textContent = r; d.children[1].textContent = v; return d; }));
    const sem = [...(t.faltando || []), ...(t.falhas || [])].map(br);
    $('aviso').textContent = sem.length ? 'Sem dados ainda: ' + sem.join(', ') : 'Todos os dias capturados';
    $('dias').replaceChildren(...Object.entries(t.por_dia).map(([d, q]) => { const tr = document.createElement('tr'); tr.innerHTML = '<td></td><td style="text-align:right"></td>'; tr.children[0].textContent = br(d); tr.children[1].textContent = n(q); return tr; }));
    const dias = Object.keys(t.por_dia), cel = (tag, txt, r) => { const c = document.createElement(tag); c.textContent = txt; if (r) c.style.textAlign = 'right'; return c; };
    const hr = document.createElement('tr'); hr.append(cel('th', 'Motorista'), ...dias.map(d => cel('th', br(d).slice(0, 5), 1)), cel('th', 'Total', 1)); $('mh').replaceChildren(hr);
    $('mb').replaceChildren(...Object.entries(t.motoristas || {}).map(([m, q]) => { const tr = document.createElement('tr'); tr.append(cel('td', m), ...dias.map(d => cel('td', q[d] ? n(q[d]) : '–', 1)), cel('td', n(Object.values(q).reduce((a, b) => a + b, 0)), 1)); return tr; }));
  } catch (e) { $('per').textContent = 'Totais ainda não publicados.'; }
})();
