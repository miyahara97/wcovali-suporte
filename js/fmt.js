/* Formatadores pt-BR. Os Intl.NumberFormat são criados uma única vez (toLocaleString recria um por chamada). */
const nf = (min, max) => { const x = new Intl.NumberFormat('pt-BR', { minimumFractionDigits: min, maximumFractionDigits: max }); return v => x.format(v); };

export const n = nf(0, 3);
export const n1 = nf(1, 1);
export const n2 = nf(2, 2);
const n0 = nf(0, 0);
const n0m = nf(0, 1);

export const p = v => n1(v) + '%';
export const brl = v => 'R$ ' + n0(v);
export const brl2 = v => 'R$ ' + n2(v);
export const k = v => v >= 1e6 ? n0m(v / 1e6) + ' mi' : v >= 1e3 ? n0(v / 1e3) + ' mil' : String(v);
export const dataBR = s => s.split('-').reverse().join('/');
export const delta = (a, b) => b ? +(((a - b) / b) * 100).toFixed(1) : 0;
