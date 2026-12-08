/* Pagamento de motoristas: valor diário padrão + ajustes por dia. Fica salvo neste navegador (exportável em CSV). */
const K = 'wc_pagto';
const ler = () => { try { const o = JSON.parse(localStorage.getItem(K)); return { padrao: o && o.padrao || {}, ajustes: o && o.ajustes || [], regras: o && o.regras || [] }; } catch (e) { return { padrao: {}, ajustes: [] }; } };
let est = ler();
const grava = () => { try { localStorage.setItem(K, JSON.stringify(est)); } catch (e) { /* sem armazenamento */ } };
export const padrao = nome => est.padrao[nome] || 0;
export const defPadrao = (nome, v) => { est.padrao[nome] = v > 0 ? v : 0; grava(); };
export const ajustes = (ini, fim) => est.ajustes.filter(a => a.data >= ini && a.data <= fim);
export const addAjuste = a => { est.ajustes.push({ ...a, id: Date.now() + Math.random() }); grava(); };
export const delAjuste = id => { est.ajustes = est.ajustes.filter(a => a.id !== id); grava(); };
export const chaveNome = s => String(s || '').replace(/^\s*(WCL|CWL)\s*-\s*/i, '').trim().toUpperCase();
export const regras = (ini, fim) => (est.regras || []).filter(r => r.data >= ini && r.data <= fim);
export const addRegra = r => { (est.regras ||= []).push({ ...r, id: Date.now() + Math.random() }); grava(); };
export const delRegra = id => { est.regras = (est.regras || []).filter(r => r.id !== id); grava(); };
export function extraPorHorario(horas, lista) {
  const total = new Map();
  for (const h of horas) {
    const nome = chaveNome(h.o);
    const r = lista.filter(r => r.data === h.d && h.h >= r.hora && (!r.motorista || chaveNome(r.motorista) === nome))
      .sort((a, b) => !!b.motorista - !!a.motorista || b.hora - a.hora)[0];
    if (!r || !nome) continue;
    const t = total.get(nome) || { pacotes: 0, valor: 0 };
    t.pacotes += h.q; t.valor += h.q * r.valor; total.set(nome, t);
  }
  return total;
}
