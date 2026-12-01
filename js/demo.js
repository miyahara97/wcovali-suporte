/* Dados de DEMONSTRAÇÃO (fictícios), no mesmo formato dos dados reais. Só aparecem enquanto não há coleta publicada.
   Usa os sellers e motoristas da base de rotas, quando existe, para as telas ficarem coerentes. */
const rng = s => () => { s |= 0; s = s + 0x6D2B79F5 | 0; let t = Math.imul(s ^ s >>> 15, 1 | s); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
const PERFIL_H = [0, 0, .01, .03, .07, .1, .12, .12, .1, .1, .1, .09, .07, .05, .03, .01];   // 6h..21h
const FDIA = [0, 1, 1.04, 1.02, 1.06, 1.08, .4];
import { CLIENTE_UNICO } from './config.js';
const CLIENTES = [CLIENTE_UNICO];
const dstr = d => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

export function gerarDemo(S, de, fim) {
  const R = rng(20261201), base = S && S.sellers && S.sellers.rows || null;
  const sellers = base ? base.slice(0, 700).map(r => ({ id: String(r[0]), motorista: r[9], peso: .4 + R() * 2.6, cli: CLIENTES[Math.floor(R() * CLIENTES.length)], freq: .55 + R() * .45 }))
    : Array.from({ length: 220 }, (_, i) => ({ id: String(1000 + i), motorista: 'MOTORISTA ' + (1 + i % 12), peso: .4 + R() * 2.6, cli: CLIENTES[i % 5], freq: .55 + R() * .45 }));
  const agora = new Date(), hojeS = dstr(agora), dia = [], hora = [];
  for (let d = new Date(+de.slice(0, 4), +de.slice(5, 7) - 1, +de.slice(8, 10), 12); dstr(d) <= fim; d.setDate(d.getDate() + 1)) {
    const w = d.getDay(), data = dstr(d), ehHoje = data === hojeS, corte = ehHoje ? Math.max(0, Math.min(1, (agora.getHours() - 7) / 13)) : 1;
    if (!FDIA[w]) continue;
    const porOp = {};
    for (const s of sellers) {
      if (R() > s.freq) continue;
      const q = Math.round(s.peso * FDIA[w] * (4 + R() * 5) * (ehHoje ? corte : 1));
      if (q <= 0) continue;
      dia.push({ d: data, c: s.cli, s: s.id, n: 'Seller ' + s.id, o: s.motorista, q, u: Math.round((ehHoje ? 7 * 60 + (agora.getHours() - 7) * 60 * R() : 8 * 60 + R() * 11 * 60)) });
      porOp[s.motorista] = (porOp[s.motorista] || 0) + q;
    }
    for (const [o, tot] of Object.entries(porOp)) PERFIL_H.forEach((p, i) => { const h = 6 + i; if (p && (!ehHoje || h <= agora.getHours())) hora.push({ d: data, h, o, q: Math.round(tot * p * (.85 + R() * .3)) }); });
  }
  return { dia, hora };
}
