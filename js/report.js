/* Report de rota (imagem igual à da extensão) e envio pelo WhatsApp.
   O WhatsApp Web não aceita anexo por link: o site copia a imagem e abre a conversa do motorista; é só colar (Ctrl+V) e enviar. */
import { decifra } from './auth.js';

const norm = s => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/\s+/g, ' ').trim().toUpperCase();
export const curto = m => String(m).replace(/^WCL - /, '');

/* telefone para o WhatsApp: o do site vence; o do iMile só se não vier mascarado */
export const telefone = m => { const t = m.telefone || (String(m.telefone_imile || '').includes('*') ? '' : m.telefone_imile || ''); return t.replace(/\D/g, ''); };
export async function cadastro() { try { return (await decifra('data/motoristas.json')).motoristas; } catch (e) { return []; } }
export const porNome = lista => new Map(lista.map(m => [norm(m.nome), m]));
export const acha = (mapa, nome) => mapa.get(norm(nome));

function ajusta(g, t, w) { if (g.measureText(t).width <= w) return t; let f = t.length; while (f > 1 && g.measureText(t.slice(0, f) + '…').width > w) f--; return t.slice(0, f) + '…'; }

/* até 14 sellers: 1 coluna (boa no celular); acima disso 2 colunas para não virar uma imagem comprida */
export function desenha(motorista, itens, data, extra = '') {
  const COL = 720, LIN = 82, TOPO = 138, ROD = 96, cols = itens.length <= 14 ? 1 : 2, porCol = Math.ceil(itens.length / cols), L = COL * cols, H = TOPO + porCol * LIN + ROD;
  const e = Math.min(1.5, 4096 / H, 8192 / L), cv = document.createElement('canvas'); cv.width = Math.round(L * e); cv.height = Math.round(H * e);
  const g = cv.getContext('2d'), tot = itens.reduce((t, s) => t + s.n, 0); g.scale(e, e);
  g.fillStyle = '#fff'; g.fillRect(0, 0, L, H); g.fillStyle = '#2b3180'; g.fillRect(0, 0, L, 100);
  g.fillStyle = '#fff'; g.font = '700 30px Arial,sans-serif'; g.fillText(ajusta(g, curto(motorista), L - 48), 24, 44);
  g.font = '400 19px Arial,sans-serif'; g.fillText(`Rota de coleta ${data} · ${itens.length} sellers · ${tot} pacotes${extra}`, 24, 78);
  for (let c = 0; c < cols; c++) {
    const x = c * COL; g.fillStyle = '#eef2f7'; g.fillRect(x, 100, COL, 38); g.fillStyle = '#3a4654'; g.font = '700 15px Arial,sans-serif';
    g.textAlign = 'left'; g.fillText('SELLER / ENDEREÇO', x + 24, 125); g.textAlign = 'right'; g.fillText('PACOTES / CEP', x + COL - 24, 125);
    if (c) { g.fillStyle = '#c9d2dc'; g.fillRect(x, 100, 2, H - 100); }
  }
  itens.forEach((s, i) => {
    const x = Math.floor(i / porCol) * COL, y = TOPO + (i % porCol) * LIN;
    if ((i % porCol) % 2) { g.fillStyle = '#f6f8fb'; g.fillRect(x + (x ? 2 : 0), y, COL - (x ? 2 : 0), LIN); }
    g.textAlign = 'left'; g.fillStyle = '#16202b'; g.font = '700 23px Arial,sans-serif'; g.fillText(ajusta(g, s.vendedor, 500), x + 24, y + 32);
    g.font = '400 18px Arial,sans-serif'; g.fillStyle = '#3a4654'; g.fillText(ajusta(g, [s.endereco, s.bairro].filter(Boolean).join(' · '), 520), x + 24, y + 61);
    g.textAlign = 'right'; g.fillStyle = '#16202b'; g.font = '700 30px Arial,sans-serif'; g.fillText(String(s.n), x + COL - 24, y + 34);
    g.fillStyle = '#3a4654'; g.font = '400 18px Arial,sans-serif'; g.fillText(s.cep, x + COL - 24, y + 61);
  });
  const yr = TOPO + porCol * LIN; g.textAlign = 'left'; g.fillStyle = '#2b3180'; g.fillRect(0, yr, L, 3);
  g.font = '700 22px Arial,sans-serif'; g.fillText(`TOTAL: ${tot} pacotes em ${itens.length} sellers`, 24, yr + 44);
  return cv;
}

/* copia a imagem (ou baixa, se o navegador não deixar copiar); devolve true se copiou */
export async function copia(cv, nome) {
  const blob = new Promise(r => cv.toBlob(r, 'image/png'));
  try { await navigator.clipboard.write([new ClipboardItem({ 'image/png': blob })]); return true; }
  catch (e) { const a = document.createElement('a'); a.href = URL.createObjectURL(await blob); a.download = `ROTA ${curto(nome)}.png`; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 5000); return false; }
}

/* abre a conversa do motorista (sempre a mesma aba, para não empilhar janelas) */
export const whatsapp = (tel, texto) => open(`https://wa.me/55${tel.replace(/^55(?=\d{10,11}$)/, '')}?text=${encodeURIComponent(texto)}`, 'wc-whatsapp');
