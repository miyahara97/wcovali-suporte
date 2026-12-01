/* Pagamento de motoristas: valor diário padrão + ajustes por dia. Fica salvo neste navegador (exportável em CSV). */
const K = 'wc_pagto';
const ler = () => { try { const o = JSON.parse(localStorage.getItem(K)); return { padrao: o && o.padrao || {}, ajustes: o && o.ajustes || [] }; } catch (e) { return { padrao: {}, ajustes: [] }; } };
let est = ler();
const grava = () => { try { localStorage.setItem(K, JSON.stringify(est)); } catch (e) { /* sem armazenamento */ } };
export const padrao = nome => est.padrao[nome] || 0;
export const defPadrao = (nome, v) => { est.padrao[nome] = v > 0 ? v : 0; grava(); };
export const ajustes = (ini, fim) => est.ajustes.filter(a => a.data >= ini && a.data <= fim);
export const addAjuste = a => { est.ajustes.push({ ...a, id: Date.now() + Math.random() }); grava(); };
export const delAjuste = id => { est.ajustes = est.ajustes.filter(a => a.id !== id); grava(); };
