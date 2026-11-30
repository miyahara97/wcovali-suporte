/* Login das áreas do Funcionário e do Cliente. Mesmo esquema de cifra dos arquivos de /data:
   senha -> PBKDF2-SHA256 -> abre a chave do usuário (AES-GCM) -> abre o perfil e os dados compartilhados.
   Bloqueia o aparelho por 2 min após 5 erros. A sessão vale até 23:59 e não guarda a chave nem a senha. */
(()=>{
const enc=new TextEncoder(),dec=new TextDecoder();
const b2u=b=>{const s=atob(b),u=new Uint8Array(s.length);for(let i=0;i<s.length;i++)u[i]=s.charCodeAt(i);return u};
const norm=s=>String(s||'').replace(/\s+/g,'').toLowerCase();
const SK='wc_sessao',TK='wc_tentativas';
const getJSON=async p=>{const r=await fetch(p+'?t='+Date.now(),{cache:'no-store'});if(!r.ok)throw new Error('http');return r.json()};
async function kek(pw,salt,iter){const b=await crypto.subtle.importKey('raw',enc.encode(pw),'PBKDF2',false,['deriveKey']);return crypto.subtle.deriveKey({name:'PBKDF2',salt,iterations:iter,hash:'SHA-256'},b,{name:'AES-GCM',length:256},false,['decrypt'])}
async function abre(raw,o){const k=await crypto.subtle.importKey('raw',raw,{name:'AES-GCM'},false,['decrypt']);return JSON.parse(dec.decode(await crypto.subtle.decrypt({name:'AES-GCM',iv:b2u(o.iv)},k,b2u(o.ct))))}
const trv=()=>{try{return JSON.parse(localStorage.getItem(TK))||{n:0,ate:0}}catch(e){return{n:0,ate:0}}};
const trvSet=o=>{try{localStorage.setItem(TK,JSON.stringify(o))}catch(e){}};
const fimDoDia=()=>{const d=new Date();d.setHours(23,59,59,999);return d.getTime()};
function sessao(){try{const o=JSON.parse(localStorage.getItem(SK));return o&&o.exp>Date.now()?o:null}catch(e){return null}}
function sai(){try{localStorage.removeItem(SK)}catch(e){}}
async function entrar(area,login,pw){
  const t=trv();if(t.ate>Date.now())throw Object.assign(new Error('bloq'),{min:Math.ceil((t.ate-Date.now())/60000)});
  try{
    const D=await getJSON('/data/users.json');const u=D.users.find(x=>x.login===norm(login));
    if(!u||u.active===false)throw 0;
    if(area==='portal'&&u.role==='fornecedor')throw 0;
    if(area==='cliente'&&!['fornecedor','admin'].includes(u.role))throw 0;
    const k=await kek(pw,b2u(u.salt),D.iter);
    const raw=new Uint8Array(await crypto.subtle.decrypt({name:'AES-GCM',iv:b2u(u.iv)},k,b2u(u.key)));
    const p=await abre(raw,u.p);
    let avisos=[],escalas=[],usuarios=[],sellers=null;
    if(u.role!=='fornecedor'){
      try{avisos=await abre(raw,await getJSON('/data/avisos.json'))}catch(e){}
      try{sellers=await abre(raw,await getJSON('/data/sellers.json'))}catch(e){}
      try{escalas=await abre(raw,await getJSON('/data/escalas.json'))}catch(e){}
      if(u.role==='admin'){for(const x of D.users){try{const pp=await abre(raw,x.p);usuarios.push({login:x.login,role:x.role,ativo:x.active!==false,nome:pp.name||x.login,tel:pp.tel||''})}catch(e){usuarios.push({login:x.login,role:x.role,ativo:x.active!==false,nome:x.login,tel:''})}}}
    }
    trvSet({n:0,ate:0});
    const s={login:u.login,role:u.role,nome:p.name||u.login,cliente:p.cliente||'',avisos,escalas,usuarios,sellers,exp:fimDoDia()};
    try{localStorage.setItem(SK,JSON.stringify(s))}catch(e){}
    return s;
  }catch(e){
    if(e&&e.message==='http')throw new Error('rede');
    const t2=trv();t2.n++;if(t2.n>=5){t2.ate=Date.now()+2*60000;t2.n=0}trvSet(t2);throw new Error('cred')}
}
window.WC_AUTH={entrar,sessao,sai,norm};
})();
