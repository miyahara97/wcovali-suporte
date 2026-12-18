/* Localização por CEP (BrasilAPI). Cache no aparelho: cada CEP é consultado uma única vez.
   Só o CEP sai do navegador, nunca o nome do seller. 3 consultas em paralelo; erro de rede/limite repete, "não achei" não.
   A AwesomeAPI saiu: ela não responde mais a navegadores (CORS) e cada CEP gastava uma chamada perdida.
   A BrasilAPI devolve o CENTRO DA CIDADE quando não conhece o CEP (o mesmo ponto para centenas de CEPs): coordenada
   repetida em MAX_IGUAIS CEPs ou mais é tratada como "sem localização precisa" e nunca vira pino no mapa. */
const GK = 'wc_geo2', MAX_IGUAIS = 8, cache = {}, usos = new Map();
const chaveLL = g => g[0].toFixed(5) + ',' + g[1].toFixed(5);
const guarda = (cep, g) => { cache[cep] = g; if (g) usos.set(chaveLL(g), (usos.get(chaveLL(g)) || 0) + 1); };
try {   // migra o cache antigo (wc_geo): as coordenadas boas ficam, as repetidas do centro da cidade caem no filtro
  for (const k of [GK, 'wc_geo']) { const g = JSON.parse(localStorage.getItem(k)) || {}; for (const c in g) if (g[c] && cache[c] === undefined) guarda(c, g[c]); }
  localStorage.removeItem('wc_geo');
} catch (e) { /* sem cache */ }
const salva = () => { try { const g = {}; for (const c in cache) if (cache[c]) g[c] = cache[c]; localStorage.setItem(GK, JSON.stringify(g)); } catch (e) { /* cheio */ } };
const dorme = ms => new Promise(r => setTimeout(r, ms));

const preciso = g => !!g && (usos.get(chaveLL(g)) || 0) < MAX_IGUAIS;
export const coord = cep => preciso(cache[cep]) ? cache[cep] : null;
/* o CEP só tem o centro da cidade (coordenada repetida): serve para mostrar a região, nunca a rota */
export const aprox = cep => cache[cep] && !preciso(cache[cep]) ? cache[cep] : null;
export const cepValido = v => { const d = String(v || '').replace(/\D/g, ''); return d.length === 8 ? d : ''; };
/* CEPs (da lista) já consultados que continuam sem posição precisa */
export const semPosicao = ceps => new Set(ceps.filter(c => c && cache[c] !== undefined && !coord(c))).size;

const finito = (a, b) => Number.isFinite(a) && Number.isFinite(b) && a && b ? [a, b] : null;
async function acha(cep) {
  for (let t = 0; t < 3; t++) {
    try {
      const r = await fetch('https://brasilapi.com.br/api/cep/v2/' + cep);
      if (r.status === 404) return null;
      if (r.ok) { const c = (await r.json()).location?.coordinates; return c ? finito(+c.latitude, +c.longitude) : null; }
    } catch (e) { /* rede: tenta de novo */ }
    await dorme(600 * (t + 1));
  }
  return undefined;   // falhou por rede/limite: não grava, tenta na próxima visita
}
let rodada = 0;
/* localiza os CEPs que ainda não estão no cache; chama `tick` a cada 20 e ao final. Uma nova chamada cancela a anterior. */
export async function localiza(ceps, tick) {
  const id = ++rodada, fila = [...new Set(ceps.filter(c => c && cache[c] === undefined))], total = fila.length; let feito = 0;
  if (!total) return;
  const w = async () => { while (fila.length && id === rodada) { const c = fila.shift(), g = await acha(c); if (g !== undefined) guarda(c, g); feito++; if (feito % 20 === 0) { salva(); tick(feito, total); } } };
  await Promise.all([w(), w(), w()]);
  if (id === rodada) { salva(); tick(feito, total); }
}
