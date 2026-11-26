(()=>{
const h=document.querySelector('.site-header');
const onScroll=()=>h&&h.classList.toggle('scrolled',scrollY>8);
addEventListener('scroll',onScroll,{passive:true});onScroll();
const t=document.querySelector('.menu-toggle'),m=document.getElementById('menu');
if(t&&m)t.addEventListener('click',()=>{const o=m.classList.toggle('open');t.setAttribute('aria-expanded',o)});
const WA='5511970134703';
const send=(lines,num)=>{const txt=lines.filter(Boolean).join('\n').slice(0,1500);open('https://wa.me/'+(/^\d{10,15}$/.test(num||'')?num:WA)+'?text='+encodeURIComponent(txt),'_blank','noopener')};
document.querySelectorAll('form[data-wa]').forEach(f=>{
f.addEventListener('submit',e=>{
e.preventDefault();
if(!f.reportValidity())return;
const d=new FormData(f);const title=f.dataset.wa;
const lines=[title,''];
f.querySelectorAll('[name]').forEach(el=>{if(el.type==='checkbox'||el.closest('[hidden]'))return;const v=(d.get(el.name)||'').toString().trim();if(v){const lb=f.querySelector('label[for="'+el.id+'"]');lines.push((lb?lb.textContent:el.name)+': '+v)}});
send(lines,f.dataset.num);
});
});
const tabs=document.querySelectorAll('[role=tab]');
tabs.forEach(b=>b.addEventListener('click',()=>{
tabs.forEach(x=>{const on=x===b;x.setAttribute('aria-selected',on);const p=document.getElementById(x.getAttribute('aria-controls'));if(p)p.hidden=!on;p&&p.querySelectorAll('input,select,textarea').forEach(i=>i.disabled=!on)});
}));
const fv=document.getElementById('funcao'),veh=document.getElementById('veiculo-wrap');
if(fv&&veh){const u=()=>{const on=fv.value==='Motorista';veh.hidden=!on;veh.querySelector('select').required=on};fv.addEventListener('change',u);u()}
const y=document.getElementById('ano');if(y)y.textContent=new Date().getFullYear();
const hs=document.querySelector('.hero-slider');
if(hs){const sl=[...hs.querySelectorAll('.slide')],dt=[...hs.querySelectorAll('.hs-dots button')];let i=0,t=null;const rm=matchMedia('(prefers-reduced-motion: reduce)').matches;
const go=n=>{i=(n+sl.length)%sl.length;sl.forEach((s,k)=>{const on=k===i;s.classList.toggle('on',on);s.setAttribute('aria-hidden',!on);s.querySelectorAll('a,button').forEach(a=>a.tabIndex=on?0:-1)});dt.forEach((d,k)=>d.setAttribute('aria-current',k===i));hs.dataset.i=i};
const play=()=>{stop();if(!rm)t=setInterval(()=>go(i+1),7500)},stop=()=>{if(t){clearInterval(t);t=null}};
hs.querySelector('.hs-prev').onclick=()=>{go(i-1);play()};hs.querySelector('.hs-next').onclick=()=>{go(i+1);play()};dt.forEach((d,k)=>d.onclick=()=>{go(k);play()});
hs.addEventListener('mouseenter',stop);hs.addEventListener('mouseleave',play);hs.addEventListener('focusin',stop);hs.addEventListener('focusout',play);go(0);play()}
document.addEventListener('pointermove',e=>{const t=e.target.closest&&e.target.closest('.card,.steps li,.portal-link');if(!t)return;const r=t.getBoundingClientRect();t.style.setProperty('--mx',(e.clientX-r.left)+'px');t.style.setProperty('--my',(e.clientY-r.top)+'px')},{passive:true});
})();
