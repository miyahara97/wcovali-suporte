/* Alternador de tema claro/escuro. Guarda a escolha neste aparelho; padrão: claro. */
(()=>{const K='wc_tema',b=document.body;
const get=()=>{try{return localStorage.getItem(K)==='dark'?'dark':'light'}catch(e){return'light'}};
const SUN='<path d="M12 3v2M12 19v2M3 12h2M19 12h2M5.6 5.6 7 7M17 17l1.4 1.4M5.6 18.4 7 17M17 7l1.4-1.4"/><circle cx="12" cy="12" r="4"/>',MOON='<path d="M20 14.5A8 8 0 0 1 9.5 4a8 8 0 1 0 10.5 10.5z"/>';
const btn=document.createElement('button');btn.id='tema-btn';btn.type='button';
function aplica(t){b.classList.remove('t-dark','t-light');b.classList.add('t-'+t);
 const m=document.querySelector('meta[name=theme-color]');if(m)m.content=t==='dark'?'#11173c':'#f2f4fa';
 const dark=t==='dark';btn.setAttribute('aria-label',dark?'Mudar para o tema claro':'Mudar para o tema escuro');btn.title=btn.getAttribute('aria-label');
 btn.innerHTML='<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">'+(dark?SUN:MOON)+'</svg>'}
btn.onclick=()=>{const t=get()==='dark'?'light':'dark';try{localStorage.setItem(K,t)}catch(e){}aplica(t);document.dispatchEvent(new CustomEvent('wc-tema',{detail:t}))};
aplica(get());b.appendChild(btn);window.WC_TEMA={get};
})();
