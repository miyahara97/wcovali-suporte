/* Gera planilhas .xlsx no navegador, sem biblioteca: XML mínimo dentro de um zip sem compressão. Carregado só ao exportar. */
const enc = new TextEncoder();
const CRC = (() => { const t = new Uint32Array(256); for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xEDB88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; } return t; })();
const crc32 = b => { let c = -1; for (let i = 0; i < b.length; i++) c = CRC[(c ^ b[i]) & 255] ^ (c >>> 8); return (c ^ -1) >>> 0; };
const x = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c])).replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, '');

function zip(arquivos) {
  const partes = [], central = []; let pos = 0;
  const w16 = (v, n) => { v.push(n & 255, n >> 8 & 255); }, w32 = (v, n) => { v.push(n & 255, n >> 8 & 255, n >> 16 & 255, n >>> 24 & 255); };
  for (const [nome, dados] of arquivos) {
    const nb = enc.encode(nome), crc = crc32(dados), h = [];
    w32(h, 0x04034b50); w16(h, 20); w16(h, 0x0800); w16(h, 0); w16(h, 0); w16(h, 0x21); w32(h, crc); w32(h, dados.length); w32(h, dados.length); w16(h, nb.length); w16(h, 0);
    partes.push(new Uint8Array(h), nb, dados);
    const c = []; w32(c, 0x02014b50); w16(c, 20); w16(c, 20); w16(c, 0x0800); w16(c, 0); w16(c, 0); w16(c, 0x21); w32(c, crc); w32(c, dados.length); w32(c, dados.length); w16(c, nb.length); w16(c, 0); w16(c, 0); w16(c, 0); w16(c, 0); w32(c, 0); w32(c, pos);
    central.push(new Uint8Array(c), nb);
    pos += h.length + nb.length + dados.length;
  }
  const cdTam = central.reduce((a, b) => a + b.length, 0), f = [];
  w32(f, 0x06054b50); w16(f, 0); w16(f, 0); w16(f, arquivos.length); w16(f, arquivos.length); w32(f, cdTam); w32(f, pos); w16(f, 0);
  return new Blob([...partes, ...central, new Uint8Array(f)], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
}

const col = i => { let s = ''; for (i++; i > 0; i = Math.floor((i - 1) / 26)) s = String.fromCharCode(65 + (i - 1) % 26) + s; return s; };
/* estilos: 0 normal · 1 cabeçalho · 2 inteiro · 3 decimal · 4 R$ · 5 percentual (valor 0-1) */
const ESTILOS = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><numFmts count="1"><numFmt numFmtId="164" formatCode="&quot;R$&quot;\\ #,##0.00"/></numFmts><fonts count="2"><font><sz val="11"/><name val="Calibri"/></font><font><b/><sz val="11"/><color rgb="FFFFFFFF"/><name val="Calibri"/></font></fonts><fills count="3"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill><fill><patternFill patternType="solid"><fgColor rgb="FF2A3280"/></patternFill></fill></fills><borders count="1"><border/></borders><cellStyleXfs count="1"><xf/></cellStyleXfs><cellXfs count="6"><xf/><xf fontId="1" fillId="2" applyFont="1" applyFill="1"/><xf numFmtId="3" applyNumberFormat="1"/><xf numFmtId="4" applyNumberFormat="1"/><xf numFmtId="164" applyNumberFormat="1"/><xf numFmtId="10" applyNumberFormat="1"/></cellXfs></styleSheet>`;

/* cab: ['Coluna',...] · linhas: [[valor,...]] · valor: texto, número ou {v:número, t:'int'|'dec'|'brl'|'pct'} */
export function baixarXlsx(nomeArquivo, aba, cab, linhas) {
  const ST = { int: 2, dec: 3, brl: 4, pct: 5 }, larg = cab.map(c => String(c).length);
  const celula = (v, r, c) => {
    const ref = col(c) + (r + 1);
    if (v == null || v === '') return '';
    const num = typeof v === 'number' ? { v, t: Number.isInteger(v) ? 'int' : 'dec' } : typeof v === 'object' ? v : null;
    if (num) { larg[c] = Math.max(larg[c], String(num.v).length + 2); return `<c r="${ref}" s="${ST[num.t] || 0}"><v>${num.t === 'pct' ? num.v / 100 : num.v}</v></c>`; }
    larg[c] = Math.max(larg[c], Math.min(60, String(v).length)); return `<c r="${ref}" t="inlineStr"><is><t xml:space="preserve">${x(v)}</t></is></c>`;
  };
  const corpo = linhas.map((l, r) => `<row r="${r + 2}">${l.map((v, c) => celula(v, r + 1, c)).join('')}</row>`).join('');
  const cabecalho = `<row r="1">${cab.map((h, c) => `<c r="${col(c)}1" s="1" t="inlineStr"><is><t>${x(h)}</t></is></c>`).join('')}</row>`;
  const sheet = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheetViews><sheetView workbookViewId="0"><pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews><cols>${larg.map((w, i) => `<col min="${i + 1}" max="${i + 1}" width="${Math.min(60, Math.max(10, w + 3))}" customWidth="1"/>`).join('')}</cols><sheetData>${cabecalho}${corpo}</sheetData><autoFilter ref="A1:${col(cab.length - 1)}${linhas.length + 1}"/></worksheet>`;
  const T = s => enc.encode(s), nomeAba = x(String(aba).replace(/[\\/?*[\]:]/g, ' ').slice(0, 31) || 'Dados');
  const blob = zip([
    ['[Content_Types].xml', T('<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/></Types>')],
    ['_rels/.rels', T('<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>')],
    ['xl/workbook.xml', T(`<?xml version="1.0" encoding="UTF-8" standalone="yes"?><workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets><sheet name="${nomeAba}" sheetId="1" r:id="rId1"/></sheets></workbook>`)],
    ['xl/_rels/workbook.xml.rels', T('<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/><Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/></Relationships>')],
    ['xl/styles.xml', T(ESTILOS)],
    ['xl/worksheets/sheet1.xml', T(sheet)],
  ]);
  const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = nomeArquivo.endsWith('.xlsx') ? nomeArquivo : nomeArquivo + '.xlsx'; a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 3000);
}

/* lê uma <table> da tela: números pt-BR viram número (R$ e % com formato), IDs com zero à esquerda ficam texto */
export function daTabela(tabela) {
  const num = t => {
    const s = t.replace(/\s/g, '').replace('R$', '');
    if (/^-?\d{1,3}(\.\d{3})*(,\d+)?%?$|^-?\d+(,\d+)?%?$/.test(s) && !/^0\d/.test(s) && !/^\d+\/\d+/.test(t)) {
      const v = parseFloat(s.replace(/\./g, '').replace(',', '.').replace('%', ''));
      if (Number.isFinite(v)) return { v, t: t.includes('R$') ? 'brl' : s.endsWith('%') ? 'pct' : /,/.test(s) ? 'dec' : 'int' };
    }
    return null;
  };
  const cab = [...tabela.querySelectorAll('thead th')].map(th => th.textContent.trim());
  const linhas = [...tabela.querySelectorAll('tbody tr')].filter(tr => tr.children.length === cab.length && !tr.hidden).map(tr => [...tr.children].map(td => { const t = td.innerText.replace(/\s*\n\s*/g, ' ').trim(); return num(t) || t; }));
  return { cab, linhas };
}
