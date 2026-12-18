/* Login do portal. Mesmo esquema de cifra dos arquivos de /data:
   senha -> PBKDF2-SHA256 -> abre a chave do usuário (AES-GCM) -> abre o perfil e os dados compartilhados.
   Bloqueia o aparelho por 2 min após 5 erros. A sessão vale até 23:59 e não guarda a chave nem a senha.
   A sessão (pequena) fica separada da base de sellers (grande), que só é lida pelas telas que a usam.
   A chave dos dados fica guardada até 23:59 neste aparelho para abrir as coletas que o robô publica a cada 30 min. */
const enc = new TextEncoder(), dec = new TextDecoder();
const SK = 'wc_sessao', SELK = 'wc_sellers', KEYK = 'wc_chave', TK = 'wc_tentativas', VERSAO = 4, ROLES = ['admin', 'colaborador', 'ajudante', 'motorista'];

const b2u = b => Uint8Array.from(atob(b), c => c.charCodeAt(0));
const u2b = u => btoa(String.fromCharCode(...u));
const norm = s => String(s || '').replace(/\s+/g, '').toLowerCase();
const digitos = s => String(s || '').replace(/\D/g, '');
const ler = k => { try { return JSON.parse(localStorage.getItem(k)); } catch (e) { return null; } };
const gravar = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) { /* armazenamento bloqueado: segue sem sessão salva */ } };
const fimDoDia = () => { const d = new Date(); d.setHours(23, 59, 59, 999); return d.getTime(); };

async function getJSON(p) { const r = await fetch(p, { cache: 'no-store' }); if (!r.ok) throw new Error('http'); return r.json(); }
async function kek(pw, salt, iter) {
  const b = await crypto.subtle.importKey('raw', enc.encode(pw), 'PBKDF2', false, ['deriveKey']);
  return crypto.subtle.deriveKey({ name: 'PBKDF2', salt, iterations: iter, hash: 'SHA-256' }, b, { name: 'AES-GCM', length: 256 }, false, ['decrypt']);
}
async function abre(raw, o) {
  const k = await crypto.subtle.importKey('raw', raw, { name: 'AES-GCM' }, false, ['decrypt']);
  return JSON.parse(dec.decode(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: b2u(o.iv) }, k, b2u(o.ct))));
}
/* arquivo opcional: se faltar ou não abrir, a tela correspondente mostra o estado vazio */
const opcional = async (raw, p, vazio) => { try { return await abre(raw, await getJSON(p)); } catch (e) { return vazio; } };

export function sessao() {
  const o = ler(SK);
  return o && o.v === VERSAO && o.exp > Date.now() && localStorage.getItem(KEYK) ? o : null;
}
/* abre um arquivo cifrado de /data com a chave guardada no login */
export async function decifra(caminho) {
  const k = localStorage.getItem(KEYK);
  if (!k) throw new Error('sem chave');
  return abre(b2u(k), await getJSON(caminho));
}
export async function decifraGz(caminho) {
  const raw = localStorage.getItem(KEYK);
  if (!raw) throw new Error('sem chave');
  const o = await getJSON(caminho), k = await crypto.subtle.importKey('raw', b2u(raw), { name: 'AES-GCM' }, false, ['decrypt']);
  const gz = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: b2u(o.iv) }, k, b2u(o.ct));
  return new Response(new Blob([gz]).stream().pipeThrough(new DecompressionStream('gzip'))).json();
}
export const sellers = () => ler(SELK);

/* Cadastro de acesso feito no navegador do admin: perfil cifrado com a chave dos dados e, se houver senha,
   a chave dos dados embrulhada pela senha nova. Só o resultado cifrado vai para a nuvem. */
async function cifra(k, bytes) {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  return { iv: u2b(iv), ct: u2b(new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, k, bytes))) };
}
export async function cifraAcesso({ login, nome, tel, codigo, role, ativo, senha }) {
  const raw = b2u(localStorage.getItem(KEYK) || '');
  if (raw.length !== 32) throw new Error('Sessão sem chave dos dados: entre de novo.');
  if (!ROLES.includes(role)) throw new Error('Perfil inválido.');
  const dk = await crypto.subtle.importKey('raw', raw, { name: 'AES-GCM' }, false, ['encrypt']);
  const u = { login: norm(login), role, active: !!ativo, p: await cifra(dk, enc.encode(JSON.stringify({ name: nome, tel: digitos(tel), ...(codigo ? { codigo: String(codigo) } : {}) }))) };
  if (senha) {
    const D = await getJSON('data/users.json'), salt = crypto.getRandomValues(new Uint8Array(16));
    const b = await crypto.subtle.importKey('raw', enc.encode(senha), 'PBKDF2', false, ['deriveKey']);
    const kk = await crypto.subtle.deriveKey({ name: 'PBKDF2', salt, iterations: D.iter, hash: 'SHA-256' }, b, { name: 'AES-GCM', length: 256 }, false, ['encrypt']);
    const w = await cifra(kk, raw);
    Object.assign(u, { salt: u2b(salt), iv: w.iv, key: w.ct });
  }
  return u;
}
export function sai() { try { localStorage.removeItem(SK); localStorage.removeItem(SELK); localStorage.removeItem(KEYK); } catch (e) { /* nada a limpar */ } }

export async function entrar(login, pw) {
  const t = ler(TK) || { n: 0, ate: 0 };
  if (t.ate > Date.now()) throw Object.assign(new Error('bloq'), { min: Math.ceil((t.ate - Date.now()) / 60000) });
  try {
    const D = await getJSON('data/users.json');
    const u = D.users.find(x => x.login === norm(login));
    if (!u || u.active === false || !ROLES.includes(u.role)) throw 0;
    /* os arquivos cifrados baixam enquanto a senha é verificada (PBKDF2 é a parte lenta) */
    const raw = new Uint8Array(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: b2u(u.iv) }, await kek(pw, b2u(u.salt), D.iter), b2u(u.key)));
    const r = await monta(raw, u, D);
    gravar(TK, { n: 0, ate: 0 });
    return r;
  } catch (e) {
    if (e && e.message === 'http') throw new Error('rede');
    const t2 = ler(TK) || { n: 0, ate: 0 };
    if (++t2.n >= 5) { t2.ate = Date.now() + 2 * 60000; t2.n = 0; }
    gravar(TK, t2);
    throw new Error('cred');
  }
}

/* Acesso sem senha (pedido do dono): o robô publica a chave dos dados em data/aberto.json e o portal entra como o primeiro admin. */
export async function entrarAberto() {
  const D = await getJSON('data/users.json');
  const raw = b2u((await getJSON('data/aberto.json')).chave);
  const u = D.users.find(x => x.role === 'admin' && x.active !== false);
  if (!u) throw new Error('sem admin');
  return monta(raw, u, D);
}

async function monta(raw, u, D) {
    const baixa = ['avisos', 'sellers', 'escalas'].map(n => getJSON(`data/${n}.json`).catch(() => null));
    const [perfil, avisos, sel, escalas, usuarios] = await Promise.all([
      abre(raw, u.p),
      baixa[0].then(j => j ? abre(raw, j).catch(() => []) : []),
      baixa[1].then(j => j ? abre(raw, j).catch(() => null) : null),
      baixa[2].then(j => j ? abre(raw, j).catch(() => []) : []),
      u.role === 'admin' ? Promise.all(D.users.map(async x => {
        const base = { login: x.login, role: x.role, ativo: x.active !== false };
        try { const p = await abre(raw, x.p); return { ...base, nome: p.name || x.login, tel: p.tel || '', codigo: p.codigo || '' }; } catch (e) { return { ...base, nome: x.login, tel: '' }; }
      })) : [],
    ]);
    const s = { v: VERSAO, login: u.login, role: u.role, nome: perfil.name || u.login, avisos, escalas, usuarios, exp: fimDoDia() };
    gravar(SK, s);
    if (sel) gravar(SELK, sel);
    try { localStorage.setItem(KEYK, u2b(raw)); } catch (e) { /* sem armazenamento */ }
    return s;
}
