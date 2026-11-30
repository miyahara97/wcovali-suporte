/* Biblioteca mínima de gráficos em SVG/HTML (sem dependências). Responsiva: redesenha ao mudar o tamanho.
   Regras de layout: legendas e rótulos ficam FORA da área do desenho; rótulos do eixo X são reduzidos para nunca se sobrepor. */
import { esc } from './ui.js';
import { n1 } from './fmt.js';
function escala(max,n=4){if(!(max>0))max=1;const e=Math.pow(10,Math.floor(Math.log10(max/n)));const f=max/n/e;const s=(f<=1?1:f<=2?2:f<=2.5?2.5:f<=5?5:10)*e;const t=[];for(let v=0;v<=s*n+1e-9;v+=s)t.push(+v.toFixed(6));return{max:s*n,ticks:t}}
const larg=(txt)=>String(txt).length*6.4+8;
const passo=(n,w,minPx)=>Math.max(1,Math.ceil(n/Math.max(1,Math.floor(w/minPx))));
/* tooltip: um único par de listeners no documento (delegação), em vez de um por gráfico */
let tip, atual = null;
const tipEl = () => tip || (tip = Object.assign(document.body.appendChild(document.createElement('div')), { className: 'wc-tip', role: 'tooltip' }));
const some = () => { if (tip) tip.style.display = 'none'; if (atual) { atual.classList.remove('on'); atual = null; } };
function move(e) {
  const t = e.target.closest && e.target.closest('[data-tip]');
  if (!t) return some();
  const el = tipEl();
  if (t !== atual) { if (atual) atual.classList.remove('on'); atual = t; t.classList.add('on'); el.innerHTML = t.dataset.tip; }
  el.style.display = 'block';
  const r = el.getBoundingClientRect();
  let l = e.clientX + 14, y = e.clientY + 14;
  if (l + r.width > innerWidth - 8) l = e.clientX - r.width - 14;
  if (y + r.height > innerHeight - 8) y = e.clientY - r.height - 14;
  el.style.left = Math.max(8, l) + 'px'; el.style.top = Math.max(8, y) + 'px';
}
document.addEventListener('pointermove', move, { passive: true });
document.addEventListener('pointerdown', move, { passive: true });
document.documentElement.addEventListener('pointerleave', some);

/* redesenha ao mudar a largura; os observadores são soltos ao trocar de tela (limpa) */
const obs = [];
function limpa() { obs.forEach(o => o.disconnect()); obs.length = 0; some(); }
function reativo(el, fn) {
  let w = 0, raf;
  const go = () => { const nw = Math.round(el.clientWidth); if (nw < 10) return; w = nw; fn(nw); };
  go();
  if (window.ResizeObserver) {
    const o = new ResizeObserver(() => { cancelAnimationFrame(raf); raf = requestAnimationFrame(() => { if (Math.round(el.clientWidth) !== w) go(); }); });
    o.observe(el); obs.push(o);
  }
}
const legenda=(ss)=>`<div class="ch-leg">${ss.map(s=>`<span><i style="background:${s.color}${s.dash?';opacity:.55':''}"></i>${esc(s.name)}</span>`).join('')}</div>`;
const tipLinha=(rot,ss,i,fmt)=>`<b>${esc(rot)}</b>`+ss.map(s=>`<div><i style="background:${s.color}"></i>${esc(s.name)}: <b>${esc(fmt(s.data[i]))}</b></div>`).join('');

/* ---- linhas / áreas ---- */
function linha(el,o){const h=o.h||240,ss=o.series,fmt=o.fmt||(v=>v);
  reativo(el,W=>{
    const todos=ss.flatMap(s=>s.data);const mx=Math.max(...todos),mn=o.min!=null?o.min:0;
    const es=o.max!=null?{max:o.max,ticks:o.ticks||[mn,(mn+o.max)/2,o.max]}:escala(mx,4);
    const ymax=es.max,ymin=mn;const yl=Math.max(...es.ticks.map(t=>larg(o.yFmt?o.yFmt(t):fmt(t))));
    const L=Math.max(34,yl),Rr=14,T=10,B=26,iw=W-L-Rr,ih=h-T-B,n=o.labels.length;
    const X=i=>L+(n===1?iw/2:i*iw/(n-1)),Y=v=>T+ih-(v-ymin)/(ymax-ymin)*ih;
    let s=`<svg viewBox="0 0 ${W} ${h}" width="${W}" height="${h}" role="img" aria-label="${esc(o.aria||'Gráfico de linhas')}">`;
    es.ticks.forEach(t=>{const y=Y(t);s+=`<line x1="${L}" x2="${W-Rr}" y1="${y}" y2="${y}" class="ch-grid"/><text x="${L-8}" y="${y+4}" text-anchor="end" class="ch-ax">${esc(o.yFmt?o.yFmt(t):fmt(t))}</text>`});
    const st=passo(n,iw,Math.max(o.minX||0,Math.max(...o.labels.map(l=>String(l).length))*6.4+16));o.labels.forEach((l,i)=>{if((n-1-i)%st===0)s+=`<text x="${X(i)}" y="${h-7}" text-anchor="${i===0?'start':i===n-1?'end':'middle'}" class="ch-ax">${esc(l)}</text>`});
    if(o.ref!=null)s+=`<line x1="${L}" x2="${W-Rr}" y1="${Y(o.ref)}" y2="${Y(o.ref)}" class="ch-ref"/>`;
    ss.forEach(se=>{const pts=se.data.map((v,i)=>[X(i),Y(v)]);const d=pts.map((p,i)=>(i?'L':'M')+p[0].toFixed(1)+' '+p[1].toFixed(1)).join('');
      if(se.area)s+=`<path d="${d}L${X(n-1)} ${T+ih}L${X(0)} ${T+ih}Z" fill="${se.color}" opacity=".14"/>`;
      s+=`<path d="${d}" fill="none" stroke="${se.color}" stroke-width="${se.dash?1.6:2.4}" ${se.dash?'stroke-dasharray="5 4" opacity=".7"':''} stroke-linejoin="round" stroke-linecap="round"/>`});
    const last=ss[0];s+=`<circle cx="${X(n-1)}" cy="${Y(last.data[n-1])}" r="4" fill="${last.color}" class="ch-dot"/>`;
    for(let i=0;i<n;i++){const bw=iw/Math.max(1,n-1);s+=`<rect x="${X(i)-bw/2}" y="${T}" width="${bw}" height="${ih}" fill="transparent" class="ch-hit" data-tip="${esc(tipLinha(o.labels[i],ss,i,fmt))}"/>`}
    s+='</svg>';el.innerHTML=(o.legend===false?'':legenda(ss))+s})}

/* ---- barras (agrupadas ou empilhadas) ---- */
function barras(el,o){const h=o.h||240,ss=o.series,fmt=o.fmt||(v=>v);
  reativo(el,W=>{
    const n=o.labels.length;const tot=i=>o.stacked?ss.reduce((a,s)=>a+s.data[i],0):Math.max(...ss.map(s=>s.data[i]));
    const mx=Math.max(...o.labels.map((_,i)=>tot(i)),o.line?Math.max(...o.line.data):0);const es=escala(mx,4);
    const yl=Math.max(...es.ticks.map(t=>larg(o.yFmt?o.yFmt(t):fmt(t))));const L=Math.max(34,yl),Rr=8,T=10,B=26,iw=W-L-Rr,ih=h-T-B,band=iw/n;
    const Y=v=>T+ih-v/es.max*ih;
    let s=`<svg viewBox="0 0 ${W} ${h}" width="${W}" height="${h}" role="img" aria-label="${esc(o.aria||'Gráfico de barras')}">`;
    es.ticks.forEach(t=>{const y=Y(t);s+=`<line x1="${L}" x2="${W-Rr}" y1="${y}" y2="${y}" class="ch-grid"/><text x="${L-8}" y="${y+4}" text-anchor="end" class="ch-ax">${esc(o.yFmt?o.yFmt(t):fmt(t))}</text>`});
    const k=o.stacked?1:ss.length,bw=Math.min(o.stacked?40:30,band*.7/k);
    o.labels.forEach((lab,i)=>{const cx=L+band*i+band/2;let acc=0;
      ss.forEach((se,j)=>{const v=se.data[i];const x=o.stacked?cx-bw/2:cx-(bw*k)/2+j*bw;const y0=o.stacked?Y(acc+v):Y(v),hh=Math.max(0,(o.stacked?Y(acc):Y(0))-y0);
        s+=`<rect x="${x.toFixed(1)}" y="${y0.toFixed(1)}" width="${(bw-(o.stacked?0:2)).toFixed(1)}" height="${hh.toFixed(1)}" rx="3" fill="${se.color}" ${o.destaqueUltimo&&i!==n-1?'opacity=".62"':''} class="ch-bar"/>`;acc+=v});
      s+=`<rect x="${L+band*i}" y="${T}" width="${band}" height="${ih}" fill="transparent" class="ch-hit" data-tip="${esc(tipLinha(lab,ss,i,fmt))}"/>`});
    const st=passo(n,iw,Math.max(o.minX||0,Math.max(...o.labels.map(l=>String(l).length))*6.4+14));o.labels.forEach((lab,i)=>{if((n-1-i)%st===0)s+=`<text x="${L+band*i+band/2}" y="${h-7}" text-anchor="middle" class="ch-ax">${esc(lab)}</text>`});
    if(o.line){const pts=o.line.data.map((v,i)=>[L+band*i+band/2,Y(v)]);s+=`<path d="${pts.map((p,i)=>(i?'L':'M')+p[0].toFixed(1)+' '+p[1].toFixed(1)).join('')}" fill="none" stroke="${o.line.color}" stroke-width="2.4" stroke-linejoin="round"/>`+pts.map(p=>`<circle cx="${p[0]}" cy="${p[1]}" r="2.8" fill="${o.line.color}"/>`).join('')}
    s+='</svg>';el.innerHTML=(o.legend===false?'':legenda(o.line?[...ss,{name:o.line.name,color:o.line.color}]:ss))+s})}

/* ---- barras horizontais (HTML, alinhadas em grade) ---- */
function hbarras(el,o){const it=o.items,mx=o.max||Math.max(...it.map(x=>x.value)),fmt=o.fmt||(v=>v);
  el.innerHTML=`<div class="hb">${it.map(x=>`<div class="hb-r" data-tip="${esc(`<b>${esc(x.label)}</b><div>${esc(fmt(x.value))}${x.extra?' · '+esc(x.extra):''}</div>`)}"><span class="hb-l" title="${esc(x.label)}">${esc(x.label)}</span><span class="hb-t"><i style="width:${Math.max(1.5,x.value/mx*100)}%;background:${x.color||o.color||'var(--c1)'}"></i>${o.ref!=null?`<u style="left:${o.ref/mx*100}%"></u>`:''}</span><b class="hb-v">${esc(fmt(x.value))}</b></div>`).join('')}</div>`}

/* ---- rosca ---- */
function rosca(el,o){const it=o.items,tot=it.reduce((a,x)=>a+x.value,0),S=164,r=62,w=22,c=S/2;let a0=-Math.PI/2,s=`<svg viewBox="0 0 ${S} ${S}" width="${S}" height="${S}" role="img" aria-label="${esc(o.aria||'Gráfico de rosca')}">`;
  it.forEach(x=>{const a=x.value/tot*Math.PI*2,a1=a0+a-(it.length>1?.02:0);const lg=a>Math.PI?1:0;const p=(ang,rr)=>[c+rr*Math.cos(ang),c+rr*Math.sin(ang)];const [x0,y0]=p(a0,r),[x1,y1]=p(a1,r);
    s+=`<path d="M${x0} ${y0}A${r} ${r} 0 ${lg} 1 ${x1} ${y1}" fill="none" stroke="${x.color}" stroke-width="${w}" class="ch-arc" data-tip="${esc(`<b>${esc(x.label)}</b><div>${(o.fmt||(v=>v))(x.value)} · ${n1(x.value/tot*100)}%</div>`)}"/>`;a0+=a});
  s+=`<text x="${c}" y="${c-2}" text-anchor="middle" class="ch-big">${esc(o.centro||'')}</text><text x="${c}" y="${c+16}" text-anchor="middle" class="ch-sm">${esc(o.sub||'')}</text></svg>`;
  el.innerHTML=`<div class="rosca">${s}<ul class="rl">${it.map(x=>`<li><i style="background:${x.color}"></i><span>${esc(x.label)}</span><b>${esc(n1(x.value/tot*100))}%</b></li>`).join('')}</ul></div>`}

/* ---- anel de meta (uma só medida) ---- */
function anel(el,o){const S=o.size||150,r=S/2-14,c=S/2,p=Math.max(0,Math.min(1,o.value/o.max)),L=2*Math.PI*r;
  el.innerHTML=`<svg viewBox="0 0 ${S} ${S}" width="${S}" height="${S}" role="img" aria-label="${esc(o.aria||o.label)}"><circle cx="${c}" cy="${c}" r="${r}" fill="none" class="ch-trk" stroke-width="12"/><circle cx="${c}" cy="${c}" r="${r}" fill="none" stroke="${o.color||'var(--c1)'}" stroke-width="12" stroke-linecap="round" stroke-dasharray="${(L*p).toFixed(1)} ${L}" transform="rotate(-90 ${c} ${c})"/><text x="${c}" y="${c+4}" text-anchor="middle" class="ch-big">${esc(o.texto)}</text><text x="${c}" y="${c+22}" text-anchor="middle" class="ch-sm">${esc(o.label)}</text></svg>`}

/* ---- mapa de calor ---- */
function calor(el,o){const mx=Math.max(...o.data.flat()),mn=Math.min(...o.data.flat());
  el.innerHTML=`<div class="heat" style="--cols:${o.cols.length}"><span></span>${o.cols.map((c,i)=>`<em>${i%2===0?esc(c):''}</em>`).join('')}${o.rows.map((r,i)=>`<strong>${esc(r)}</strong>${o.data[i].map((v,j)=>{const t=(v-mn)/(mx-mn||1);return`<i style="--t:${t.toFixed(3)}" data-tip="${esc(`<b>${r} · ${o.cols[j]}</b><div>${(o.fmt||(x=>x))(v)}</div>`)}"></i>`}).join('')}`).join('')}</div>`}

/* ---- linha de tendência minúscula ---- */
function mini(data,color,w=96,h=28){const mx=Math.max(...data),mn=Math.min(...data),n=data.length;const X=i=>2+i*(w-4)/(n-1),Y=v=>h-3-(v-mn)/(mx-mn||1)*(h-6);
  const d=data.map((v,i)=>(i?'L':'M')+X(i).toFixed(1)+' '+Y(v).toFixed(1)).join('');return`<svg class="mini" viewBox="0 0 ${w} ${h}" width="${w}" height="${h}" aria-hidden="true"><path d="${d}" fill="none" stroke="${color}" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/><circle cx="${X(n-1)}" cy="${Y(data[n-1])}" r="2.6" fill="${color}"/></svg>`}

/* ---- dispersão ---- */
function dispersao(el,o){const h=o.h||260;reativo(el,W=>{
  const xs=o.pontos.map(p=>p.x),ys=o.pontos.map(p=>p.y);const x0=Math.floor(Math.min(...xs)),x1=Math.ceil(Math.max(...xs)),y0=Math.floor(Math.min(...ys)),y1=Math.ceil(Math.max(...ys));
  const L=44,Rr=14,T=10,B=34,iw=W-L-Rr,ih=h-T-B,X=v=>L+(v-x0)/(x1-x0||1)*iw,Y=v=>T+ih-(v-y0)/(y1-y0||1)*ih;
  let s=`<svg viewBox="0 0 ${W} ${h}" width="${W}" height="${h}" role="img" aria-label="${esc(o.aria||'Dispersão')}">`;
  for(let i=0;i<=4;i++){const v=y0+(y1-y0)*i/4,y=Y(v);s+=`<line x1="${L}" x2="${W-Rr}" y1="${y}" y2="${y}" class="ch-grid"/><text x="${L-8}" y="${y+4}" text-anchor="end" class="ch-ax">${esc(v.toFixed(0))}</text>`}
  for(let i=0;i<=4;i++){const v=x0+(x1-x0)*i/4;s+=`<text x="${X(v)}" y="${h-16}" text-anchor="middle" class="ch-ax">${esc(v.toFixed(0))}</text>`}
  s+=`<text x="${L+iw/2}" y="${h-2}" text-anchor="middle" class="ch-sm">${esc(o.xLabel||'')}</text>`;
  o.pontos.forEach(p=>{s+=`<circle cx="${X(p.x)}" cy="${Y(p.y)}" r="6" fill="${p.color||'var(--c1)'}" opacity=".85" class="ch-pt" data-tip="${esc(`<b>${esc(p.nome)}</b><div>${o.xLabel}: ${n1(p.x)}</div><div>${o.yLabel}: ${n1(p.y)}</div>`)}"/>`});
  s+='</svg>';el.innerHTML=s})}

export { linha, barras, hbarras, rosca, anel, calor, mini, dispersao, limpa };
