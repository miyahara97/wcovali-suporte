/* Leitor mínimo de .xlsx (zip + XML) sem biblioteca. Lê só a primeira aba, no navegador. */
const dec = new TextDecoder();
const xml = s => new DOMParser().parseFromString(s, 'application/xml');
const colIdx = r => { let n = 0; for (const ch of r.replace(/\d/g, '')) n = n * 26 + ch.charCodeAt(0) - 64; return n - 1; };
const NS_REL = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships';

/* devolve uma função (nome do arquivo) => texto, lendo o diretório central do zip */
function abreZip(buf) {
  const dv = new DataView(buf), u = new Uint8Array(buf);
  let e = u.length - 22;
  while (e >= 0 && dv.getUint32(e, true) !== 0x06054b50) e--;
  if (e < 0) throw new Error('zip');
  const total = dv.getUint16(e + 10, true), idx = {};
  let p = dv.getUint32(e + 16, true);
  for (let i = 0; i < total; i++) {
    const nl = dv.getUint16(p + 28, true), xl = dv.getUint16(p + 30, true), cl = dv.getUint16(p + 32, true);
    idx[dec.decode(u.subarray(p + 46, p + 46 + nl))] = { meth: dv.getUint16(p + 10, true), csz: dv.getUint32(p + 20, true), off: dv.getUint32(p + 42, true) };
    p += 46 + nl + xl + cl;
  }
  return async nome => {
    const f = idx[nome]; if (!f) return null;
    const o = f.off, ini = o + 30 + dv.getUint16(o + 26, true) + dv.getUint16(o + 28, true), c = u.subarray(ini, ini + f.csz);
    if (f.meth === 0) return dec.decode(c);
    return dec.decode(await new Response(new Blob([c]).stream().pipeThrough(new DecompressionStream('deflate-raw'))).arrayBuffer());
  };
}

export async function leXlsx(buf) {
  const le = abreZip(buf);
  const [wbX, relX, ssX] = await Promise.all([le('xl/workbook.xml'), le('xl/_rels/workbook.xml.rels'), le('xl/sharedStrings.xml')]);
  const aba = xml(wbX).getElementsByTagName('sheet')[0], rid = aba.getAttribute('r:id') || aba.getAttributeNS(NS_REL, 'id');
  let alvo = [...xml(relX).getElementsByTagName('Relationship')].find(r => r.getAttribute('Id') === rid).getAttribute('Target').replace(/^\//, '');
  if (!alvo.startsWith('xl/')) alvo = 'xl/' + alvo;
  const ss = ssX ? [...xml(ssX).getElementsByTagName('si')].map(si => [...si.getElementsByTagName('t')].map(t => t.textContent).join('')) : [];
  const rows = [];
  for (const r of xml(await le(alvo)).getElementsByTagName('row')) {
    const a = [];
    for (const c of r.getElementsByTagName('c')) {
      const t = c.getAttribute('t'), v = c.getElementsByTagName('v')[0], is = c.getElementsByTagName('is')[0];
      a[colIdx(c.getAttribute('r'))] = t === 's' && v ? ss[+v.textContent] : t === 'inlineStr' && is ? is.textContent : v ? v.textContent : '';
    }
    rows.push(a);
  }
  return { nomeAba: aba.getAttribute('name'), rows };
}
