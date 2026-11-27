/* Área do Cliente — painel claro e direto. Todos os números são fictícios (assets/dados.js). */
(()=>{
const {t,loc}=WC_I18N;WCH.cfg.dec=WC_I18N.dec;
const {esc}=WCH;const $=(s,r=document)=>r.querySelector(s);
const nf=(o)=>new Intl.NumberFormat(loc,o);
const F={n:v=>nf().format(Math.round(v)),n1:v=>nf({minimumFractionDigits:1,maximumFractionDigits:1}).format(v),p:v=>nf({minimumFractionDigits:1,maximumFractionDigits:1}).format(v)+'%',
 brl:v=>'R$ '+nf({maximumFractionDigits:0}).format(v),brl2:v=>'R$ '+nf({minimumFractionDigits:2,maximumFractionDigits:2}).format(v),k:v=>v>=1e6?nf({maximumFractionDigits:1}).format(v/1e6)+'M':v>=1e3?nf({maximumFractionDigits:0}).format(v/1e3)+'k':String(Math.round(v))};
const dt=iso=>new Date(iso+'T12:00:00').toLocaleDateString(loc,{day:'2-digit',month:'short'});
const dfull=iso=>new Date(iso+'T12:00:00').toLocaleDateString(loc);
const ICON={resumo:'<path d="M4 20V10M10 20V4M16 20v-7M22 20H2"/>',entregas:'<path d="M21 8 12 3 3 8v8l9 5 9-5z"/><path d="m3 8 9 5 9-5M12 13v8"/>',desempenho:'<path d="M3 17l5-5 4 4 8-9"/><path d="M15 7h5v5"/>',ocorrencias:'<path d="M12 3 2 20h20z"/><path d="M12 10v4M12 17v.5"/>',relatorios:'<path d="M7 3h8l4 4v14H7z"/><path d="M15 3v4h4M10 12h6M10 16h6"/>',suporte:'<path d="M4 13v-1a8 8 0 0 1 16 0v1"/><rect x="3" y="13" width="4" height="6" rx="2"/><rect x="17" y="13" width="4" height="6" rx="2"/>'};
const NAV=['resumo','entregas','desempenho','ocorrencias','relatorios','suporte'];
const ic=k=>`<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ICON[k]}</svg>`;
let S=null,view='resumo',N=14,acct='',pg=1,q='',fst='',post=[];
const C=n=>getComputedStyle(document.body).getPropertyValue('--'+n).trim()||'#2A3280';
const when=(id,fn)=>post.push(()=>{const el=document.getElementById(id);if(el)fn(el)});
const card=(ti,s,b,c='g6',x='')=>`<section class="card ${c}"><header><div><h3>${ti}</h3>${s?`<p>${s}</p>`:''}</div>${x}</header>${b}</section>`;
const dl=(a,b,inv)=>{const d=b?+(((a-b)/b)*100).toFixed(1):0,c=d===0?'flat':(d>0)!==!!inv?'up':'dn';return`<span class="delta ${c}">${d>0?'▲':d<0?'▼':'■'} ${nf({minimumFractionDigits:1,maximumFractionDigits:1}).format(Math.abs(d))}%</span>`};
const chipSt=s=>{const m={Entregue:'ok','Em rota':'inf',Coletado:'inf',Ocorrência:'bad',Agendado:'warn',Alta:'bad','Média':'warn',Baixa:'ok',Aberta:'bad','Em tratativa':'warn',Resolvida:'ok'};return`<span class="chip ${m[s]||''}">${esc(t(s))}</span>`};
const tbl=(cols,rows)=>`<div class="tw"><table><thead><tr>${cols.map(c=>`<th class="${c[1]||''}">${c[0]}</th>`).join('')}</tr></thead><tbody>${rows.join('')}</tbody></table></div>`;
const baixa=(nome,cols,linhas)=>{const csv='﻿'+[cols,...linhas].map(r=>r.map(v=>`"${String(v).replace(/"/g,'""')}"`).join(';')).join('\r\n');const b=new Blob([csv],{type:'text/csv;charset=utf-8'});const a=document.createElement('a');a.href=URL.createObjectURL(b);a.download=nome+'.csv';document.body.appendChild(a);a.click();setTimeout(()=>{URL.revokeObjectURL(a.href);a.remove()},500)};

/* ---------- dados da conta ---------- */
function dados(){const todas=!acct;const lista=todas?WC.pedidos:WC.pedidos.filter(p=>p.cliente===acct);
 const tot=WC.clientes.reduce((a,c)=>a+c.volume,0),c=WC.clientes.find(x=>x.nome===acct),esc_=todas?1:(c?c.volume/tot:.1);
 const dias=WC.dias.map(d=>({...d,entregues:Math.round(d.entregues*esc_),previsto:Math.round(d.previsto*esc_),ocorr:Math.round(d.ocorr*esc_)}));
 const ult=dias.slice(-N),ant=dias.slice(-2*N,-N);const sm=(a,f)=>a.reduce((s,x)=>s+f(x),0);
 const ent=sm(ult,x=>x.entregues),entA=sm(ant,x=>x.entregues),sla=sm(ult,x=>x.sla*x.entregues)/ent,slaA=sm(ant,x=>x.sla*x.entregues)/entA;
 const ocs=WC.ocorrencias.filter(o=>todas||o.cliente===acct);
 return{lista,dias,ult,ant,ent,entA,sla,slaA,esc_,ocs,tempo:sm(ult,x=>x.tempoMedio)/ult.length,tempoA:sm(ant,x=>x.tempoMedio)/ant.length}}

/* ---------- telas ---------- */
const V={
resumo(d){const st=['Entregue','Em rota','Coletado','Ocorrência','Agendado'].map(s=>({s,n:d.lista.filter(p=>p.status===s).length}));
 const emRota=Math.round(WC.rotas.reduce((a,r)=>a+(r.total-r.feitas),0)*d.esc_);
 when('r-vol',e=>WCH.barras(e,{labels:d.ult.map(x=>dt(x.data)),series:[{name:t('Entregue'),color:C('c1'),data:d.ult.map(x=>x.entregues)}],fmt:F.n,legend:false,minX:44,destaqueUltimo:true,aria:t('volDia')}));
 when('r-st',e=>WCH.rosca(e,{items:st.filter(x=>x.n).map((x,i)=>({label:t(x.s),value:x.n,color:[C('c3'),C('c1'),C('c5'),C('c2'),C('c4')][['Entregue','Em rota','Coletado','Ocorrência','Agendado'].indexOf(x.s)]})),centro:F.n(d.lista.length),sub:t('pedido').toLowerCase()+'s',fmt:F.n}));
 when('r-reg',e=>WCH.hbarras(e,{items:[...WC.regioes].sort((a,b)=>b.volume-a.volume).slice(0,6).map(r=>({label:r.nome,value:Math.round(r.volume*d.esc_),extra:'SLA '+F.p(r.sla)})),fmt:F.n,color:C('c1')}));
 when('r-svc',e=>WCH.rosca(e,{items:WC.servicos.slice(0,4).map((s,i)=>({label:s.nome,value:s.volume,color:[C('c1'),C('c2'),C('c3'),C('c4')][i]})),centro:'4',sub:t('servico').toLowerCase()+'s',fmt:F.n}));
 const rec=d.lista.slice(0,6).map((p,i)=>`<li><span class="dot ${p.status==='Ocorrência'?'bad':p.status==='Entregue'?'ok':'inf'}"></span><div><b>${p.id}</b><p>${esc(p.regiao)} · ${esc(t(p.status))}</p></div><span class="mut">${dt(p.data)}</span></li>`).join('');
 return`<section class="hero-c"><div><div class="kicker">${esc(acct||t('todas'))}</div><h2>${t('ola')}, ${esc(S.nome.split(' ')[0])}.</h2><p>${t('resumoSub')}</p></div>
 <div class="hero-k">
  <div><small>${t('kEntregas')}</small><b>${F.n(d.ent)}</b>${dl(d.ent,d.entA)}</div>
  <div><small>${t('kPrazo')}</small><b>${F.p(d.sla)}</b><span class="mut">${t('meta')} 96,0%</span></div>
  <div><small>${t('kEmRota')}</small><b>${F.n(emRota)}</b><span class="mut">${t('Em rota').toLowerCase()}</span></div>
  <div><small>${t('kTempo')}</small><b>${F.n1(d.tempo)} h</b>${dl(d.tempo,d.tempoA,true)}</div>
 </div></section>
 <div class="grid">${card(t('volDia'),t('volDiaSub')+' · '+N+' '+t('dias'),'<div id="r-vol"></div>','g8')}${card(t('statusT'),t('statusSub'),'<div id="r-st"></div>','g4')}
 ${card(t('regT'),t('regSub'),'<div id="r-reg"></div>','g5')}${card(t('recT'),t('recSub'),'<ul class="tl">'+rec+'</ul>','g4')}${card(t('svcT'),t('svcSub'),'<div id="r-svc"></div>','g3')}</div>`},

entregas(d){const filt=d.lista.filter(p=>(!fst||p.status===fst)&&(!q||(p.id+p.regiao+p.motorista+p.servico).toLowerCase().includes(q.toLowerCase())));
 const por=12,pgs=Math.max(1,Math.ceil(filt.length/por));if(pg>pgs)pg=pgs;const fatia=filt.slice((pg-1)*por,pg*por);
 const rows=fatia.map(p=>`<tr><td><b>${p.id}</b></td><td class="num">${dfull(p.data)}</td><td>${esc(p.regiao)}</td><td>${esc(p.servico)}</td><td>${esc(p.motorista)}</td><td>${chipSt(p.status)}</td><td>${p.prazoOk?`<span class="chip ok">${t('noPrazo')}</span>`:`<span class="chip bad">${t('atrasado')}</span>`}</td><td class="num r">${F.n1(p.peso)} kg</td><td class="num r">${F.brl2(p.valor)}</td></tr>`).join('')||`<tr><td colspan="9" class="vazio">—</td></tr>`;
 post.push(()=>{$('#f-q').oninput=e=>{q=e.target.value;pg=1;redraw(true)};$('#f-s').onchange=e=>{fst=e.target.value;pg=1;redraw(true)};$('#p-a').onclick=()=>{pg--;redraw(true)};$('#p-n').onclick=()=>{pg++;redraw(true)};
  $('#exp').onclick=()=>baixa('entregas',[t('pedido'),t('data'),t('regiao'),t('servico'),t('motorista'),t('status'),t('prazo'),t('peso'),t('valor')],filt.map(p=>[p.id,p.data,p.regiao,p.servico,p.motorista,t(p.status),p.prazoOk?t('noPrazo'):t('atrasado'),p.peso,p.valor]));
  const qi=$('#f-q');if(document.activeElement===document.body&&q){qi.focus();qi.setSelectionRange(q.length,q.length)}});
 return`<div class="grid">${card(t('entregas'),F.n(filt.length)+' '+t('resultados'),`<div class="filt"><label class="sr" for="f-q">${t('buscar')}</label><input id="f-q" class="inp" value="${esc(q)}" placeholder="${esc(t('buscar'))}"><label class="sr" for="f-s">${t('status')}</label><select id="f-s" class="inp"><option value="">${t('todosSt')}</option>${['Entregue','Em rota','Coletado','Ocorrência','Agendado'].map(s=>`<option value="${s}"${fst===s?' selected':''}>${t(s)}</option>`).join('')}</select><button class="btn" id="exp" type="button">${t('exportar')}</button></div>`+tbl([[t('pedido')],[t('data')],[t('regiao')],[t('servico')],[t('motorista')],[t('status')],[t('prazo')],[t('peso'),'r'],[t('valor'),'r']],[rows])+`<div class="pg"><span>${t('pagina')} ${pg} ${t('de')} ${pgs}</span><div><button class="btn" id="p-a" type="button" ${pg<=1?'disabled':''}>${t('ant')}</button><button class="btn" id="p-n" type="button" ${pg>=pgs?'disabled':''}>${t('prox')}</button></div></div>`,'g12')}</div>`},

desempenho(d){const f30=[8,6,4,2].map(()=>0);const dist=[['< 2 h',.14],['2–4 h',.43],['4–6 h',.27],['6–8 h',.11],['> 8 h',.05]];
 when('d-sla',e=>WCH.linha(e,{labels:d.ult.map(x=>dt(x.data)),series:[{name:t('slaDia'),color:C('c3'),data:d.ult.map(x=>x.sla),area:true}],ref:96,min:88,max:100,ticks:[88,92,96,100],yFmt:v=>v+'%',fmt:F.p,legend:false,minX:54}));
 when('d-tmp',e=>WCH.barras(e,{labels:dist.map(x=>x[0]),series:[{name:t('pedido')+'s',color:C('c1'),data:dist.map(x=>Math.round(d.ent*x[1]))}],fmt:F.n,legend:false,minX:50,h:220}));
 when('d-reg',e=>WCH.hbarras(e,{items:[...WC.regioes].sort((a,b)=>b.sla-a.sla).map(r=>({label:r.nome,value:r.sla,color:r.sla>=96?C('c3'):C('c2')})),max:100,ref:96,fmt:F.p}));
 when('d-h',e=>WCH.barras(e,{labels:WC.horas.map(x=>x.rot),series:[{name:t('Entregue'),color:C('c2'),data:WC.horas.map(x=>Math.round(x.media*d.esc_))}],fmt:F.n,legend:false,minX:30,h:220}));
 return`<div class="grid">${card(t('slaDia'),t('slaDiaSub'),'<div id="d-sla"></div>','g8')}${card(t('tempoT'),t('tempoSub'),'<div id="d-tmp"></div>','g4')}${card(t('slaReg'),t('slaRegSub'),'<div id="d-reg"></div>','g5')}${card(t('horaT'),t('horaSub'),'<div id="d-h"></div>','g7')}</div>`},

ocorrencias(d){const tp={};d.ocs.forEach(o=>tp[o.tipo]=(tp[o.tipo]||0)+1);const ab=d.ocs.filter(o=>o.status!=='Resolvida').length;
 when('o-t',e=>WCH.hbarras(e,{items:Object.entries(tp).sort((a,b)=>b[1]-a[1]).map(([l,v])=>({label:l,value:v})),fmt:F.n,color:C('c2')}));
 const rows=[...d.ocs].sort((a,b)=>b.data.localeCompare(a.data)).slice(0,10).map(o=>`<tr><td><b>${o.id}</b></td><td class="num">${dfull(o.data)}</td><td>${o.tipo}</td><td>${esc(o.regiao)}</td><td>${chipSt(o.prioridade)}</td><td>${chipSt(o.status)}</td></tr>`).join('')||`<tr><td colspan="6" class="vazio">—</td></tr>`;
 return`<section class="hero-c slim"><div class="hero-k">
  <div><small>${t('kAbertas')}</small><b>${F.n(ab)}</b></div><div><small>${t('kTaxa')}</small><b>${F.p(d.ocs.length?d.ocs.length/Math.max(1,d.ent)*100*30:0.9)}</b></div><div><small>${t('kSolucao')}</small><b>6,4 h</b></div><div><small>${t('kResolvidas')}</small><b>${d.ocs.length?Math.round((d.ocs.length-ab)/d.ocs.length*100):100}%</b></div></div></section>
 <div class="grid">${card(t('ocT'),t('ocSub'),'<div id="o-t"></div>','g5')}${card(t('ocLista'),t('ocListaSub'),tbl([[t('caso')],[t('data')],[t('tipo')],[t('regiao')],[t('prioridade')],[t('status')]],[rows]),'g7')}</div>`},

relatorios(d){const fat=WC.meses.slice(-6).map((m,i)=>({n:'FT-'+(2026100+i*3),comp:m.rot,valor:Math.round(m.receita*d.esc_*0.9),ok:i<5}));const hoje=new Date();
 when('f-g',e=>WCH.barras(e,{labels:fat.map(x=>x.comp),series:[{name:t('valor'),color:C('c1'),data:fat.map(x=>x.valor)}],fmt:F.brl,yFmt:F.k,legend:false,minX:40,h:220}));
 post.push(()=>{document.querySelectorAll('[data-rel]').forEach(b=>b.onclick=()=>{const k=b.dataset.rel;
  if(k==='ent')baixa('entregas-periodo',[t('pedido'),t('data'),t('regiao'),t('servico'),t('status'),t('valor')],d.lista.map(p=>[p.id,p.data,p.regiao,p.servico,t(p.status),p.valor]));
  if(k==='reg')baixa('desempenho-regiao',[t('regiao'),'Volume','SLA %','h'],WC.regioes.map(r=>[r.nome,Math.round(r.volume*d.esc_),r.sla,r.tempo]));
  if(k==='oc')baixa('ocorrencias',[t('caso'),t('data'),t('tipo'),t('regiao'),t('prioridade'),t('status')],d.ocs.map(o=>[o.id,o.data,o.tipo,o.regiao,t(o.prioridade),t(o.status)]))})});
 const rel=[['ent','rEnt','rEntD'],['reg','rReg','rRegD'],['oc','rOc','rOcD']].map(([k,a,b])=>`<div class="rel"><span class="ri">${ic('relatorios')}</span><div><b>${t(a)}</b><p>${t(b)}</p></div><button class="btn" data-rel="${k}" type="button">${t('baixar')} · CSV</button></div>`).join('');
 const rows=fat.map((x,i)=>`<tr><td><b>${x.n}</b></td><td>${x.comp}</td><td class="num">${dfull(new Date(hoje.getFullYear(),hoje.getMonth()-5+i,10).toISOString().slice(0,10))}</td><td class="num r">${F.brl(x.valor)}</td><td>${x.ok?`<span class="chip ok">${t('paga')}</span>`:`<span class="chip warn">${t('aberta')}</span>`}</td></tr>`);
 return`<div class="grid">${card(t('relT'),t('relSub'),'<div class="rels">'+rel+'</div>','g7')}${card(t('gastoT'),t('gastoSub'),'<div id="f-g"></div>','g5')}${card(t('fatT'),t('fatSub'),tbl([[t('fatura')],[t('comp')],[t('venc')],[t('valor'),'r'],[t('status')]],rows),'g12')}</div>`},

suporte(){const faq=[1,2,3].map(n=>`<details><summary>${t('q'+n)}</summary><p>${t('a'+n)}</p></details>`).join('');
 return`<div class="grid">${card(t('supT'),t('supSub'),`<ul class="ct"><li><small>${t('tel')}</small><a href="tel:+551146101071">(11) 4610-1071</a></li><li><small>${t('wpp')}</small><a href="https://wa.me/5511970134703" target="_blank" rel="noopener">(11) 97013-4703</a></li><li><small>${t('mail')}</small><a href="mailto:comercial@wcovali.com.br">comercial@wcovali.com.br</a></li><li><small>${t('end')}</small><span>Calçada das Margaridas, 70 - CCA</span></li><li><small>${t('horario')}</small><span>${t('horarioV')}</span></li></ul>`,'g5')}
 ${card(t('contrT'),t('contrSub'),`<dl class="ctr"><dt>${t('cSla')}</dt><dd>96,0%</dd><dt>${t('cPrazo')}</dt><dd>${t('cPrazoV')}</dd><dt>${t('cCob')}</dt><dd>${t('cCobV')}</dd></dl>`,'g7')}
 ${card(t('faqT'),'','<div class="faq">'+faq+'</div>','g12')}</div>`}
};

/* ---------- casca ---------- */
function shell(){
 $('#app').innerHTML=`<a class="skip" href="#view">Skip</a><header class="bar"><div class="bar-in"><a class="brand" href="/" aria-label="WCOVALI"><img src="/assets/logo-wcovali.webp" alt="WCOVALI Transportes" width="48" height="49"></a>
 <nav class="tabs" aria-label="Menu">${NAV.map(k=>`<button data-v="${k}" ${k===view?'aria-current="page"':''}>${ic(k)}<span>${t(k)}</span></button>`).join('')}</nav>
 <div class="bar-r">${WC_I18N.btn('flags')}<div class="usr"><span class="av">${esc(S.nome.slice(0,1))}</span><span class="un"><b>${esc(S.nome)}</b></span></div><button class="btn" id="sair" type="button">${t('sair')}</button></div></div></header>
 <div class="sub"><div class="sub-in">${S.role==='admin'?`<label for="acc" class="sr">${t('conta')}</label><select id="acc" class="inp sm"><option value="">${t('todas')}</option>${WC.CLIENTES.map(c=>`<option${c===acct?' selected':''}>${esc(c)}</option>`).join('')}</select>`:`<span class="chip">${esc(acct)}</span>`}<div class="seg" role="group" aria-label="${t('dias')}">${[7,14,30].map(n=>`<button data-n="${n}" aria-pressed="${n===N}">${n} ${t('dias')}</button>`).join('')}</div><span class="mut upd">${t('atualizado')} ${WC.atualizado}</span></div></div>
 <main id="view" tabindex="-1"></main>`;
 $('#sair').onclick=()=>{WC_AUTH.sai();location.reload()};
 document.querySelectorAll('[data-v]').forEach(b=>b.onclick=()=>{view=b.dataset.v;pg=1;shell()});
 document.querySelectorAll('[data-n]').forEach(b=>b.onclick=()=>{N=+b.dataset.n;shell()});
 const a=$('#acc');if(a)a.onchange=()=>{acct=a.value;shell()};
 redraw()}
function redraw(keep){const d=dados();post=[];const y=scrollY;$('#view').innerHTML=V[view](d);document.title=t(view)+' | WCOVALI';post.forEach(fn=>fn());if(keep)scrollTo(0,y)}

/* ---------- login ---------- */
function login(){$('#app').hidden=true;$('#login').hidden=false;
 $('#login').innerHTML=`<div class="lgc"><div class="lg-top"><a href="/" class="back">← ${t('voltar')}</a>${WC_I18N.btn('flags')}</div>
 <div class="lg-card"><img src="/assets/logo-wcovali.webp" alt="WCOVALI Transportes" width="72" height="73"><h1>${t('login')}</h1><p>${t('loginSub')}</p>
 <form id="lf" novalidate><div class="field"><label for="u">${t('usuario')}</label><input class="inp" id="u" autocomplete="username" autocapitalize="none" spellcheck="false" required></div>
 <div class="field"><label for="p">${t('senha')}</label><div class="pw"><input class="inp" id="p" type="password" autocomplete="current-password" required><button type="button" id="eye" aria-label="${t('senha')}"><svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/></svg></button></div></div>
 <div class="msg" id="msg" role="status" aria-live="polite"></div><button class="btn pri" id="go" type="submit">${t('entrar')}</button></form>
 <ul class="sel"><li>${t('seg')}</li><li>${t('segD')}</li></ul></div></div>`;
 $('#eye').onclick=()=>{const p=$('#p');p.type=p.type==='password'?'text':'password'};
 $('#lf').onsubmit=async e=>{e.preventDefault();const msg=$('#msg'),go=$('#go');msg.textContent='';go.disabled=true;go.textContent=t('verif');
  try{S=await WC_AUTH.entrar('cliente',$('#u').value,$('#p').value);start()}
  catch(x){msg.textContent=x.message==='bloq'?t('bloq',{n:x.min}):x.message==='rede'?t('rede'):t('erro');go.disabled=false;go.textContent=t('entrar')}};
 $('#u').focus()}
function start(){acct=S.role==='admin'?'':(WC.CLIENTES.includes(S.cliente)?S.cliente:WC.CLIENTES[0]);$('#login').hidden=true;$('#app').hidden=false;shell()}
S=WC_AUTH.sessao();if(S&&['admin','fornecedor'].includes(S.role))start();else login();
})();
