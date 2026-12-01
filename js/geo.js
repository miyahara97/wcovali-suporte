/* Localização por CEP (AwesomeAPI, depois BrasilAPI). Cache no aparelho: cada CEP é consultado uma única vez.
   Só o CEP sai do navegador, nunca o nome do seller. 3 consultas em paralelo; erro de rede/limite repete, "não achei" não. */
const GK = 'wc_geo', cache = {};
try { const g = JSON.parse(localStorage.getItem(GK)) || {}; for (const c in g) if (g[c]) cache[c] = g[c]; } catch (e) { /* sem cache */ }
const salva = () => { try { const g = {}; for (const c in cache) if (cache[c]) g[c] = cache[c]; localStorage.setItem(GK, JSON.stringify(g)); } catch (e) { /* cheio */ } };
const dorme = ms => new Promise(r => setTimeout(r, ms));

export const coord = cep => cache[cep] || null;
export const cepValido = v => { const d = String(v || '').replace(/\D/g, ''); return d.length === 8 ? d : ''; };

const finito = (a, b) => Number.isFinite(a) && Number.isFinite(b) && a && b ? [a, b] : null;
async function consulta(url, extrai) {
  try { const r = await fetch(url); if (r.status === 404) return { nao: true }; if (!r.ok) return { erro: true }; const g = extrai(await r.json()); return g ? { g } : { nao: true }; }
  catch (e) { return { erro: true }; }
}
async function acha(cep) {
  for (let t = 0; t < 4; t++) {
    const a = await consulta('https://cep.awesomeapi.com.br/json/' + cep, j => finito(+j.lat, +j.lng)); if (a.g) return a.g;
    const b = await consulta('https://brasilapi.com.br/api/cep/v2/' + cep, j => { const c = j.location && j.location.coordinates; return c ? finito(+c.latitude, +c.longitude) : null; }); if (b.g) return b.g;
    if (!a.erro && !b.erro) return null;
    await dorme(600 * (t + 1));
  }
  return null;
}
let rodada = 0;
/* localiza os CEPs que ainda não estão no cache; chama `tick` a cada 20 e ao final. Uma nova chamada cancela a anterior. */
export async function localiza(ceps, tick) {
  const id = ++rodada, fila = [...new Set(ceps.filter(c => c && cache[c] === undefined))], total = fila.length; let feito = 0;
  if (!total) return;
  const w = async () => { while (fila.length && id === rodada) { const c = fila.shift(); cache[c] = await acha(c); feito++; if (feito % 20 === 0) { salva(); tick(feito, total); } } };
  await Promise.all([w(), w(), w()]);
  if (id === rodada) { salva(); tick(feito, total); }
}
export const naoAchados = ceps => ceps.filter(c => cache[c] === null).length;
