/* Área do Funcionário — "Torre de controle". Todos os números são fictícios (assets/dados.js). */
(()=>{
const {f,dias,horas,calor,regioes,motoristas,clientes,meses,previsao,rotas,ocorrencias,servicos,alertas,kpis}=WC;
const {esc}=WCH;const $=(s,r=document)=>r.querySelector(s);
const ICON={
 visao:'<path d="M3 11 12 4l9 7"/><path d="M5 10v10h14V10"/>',operacao:'<path d="M3 17h2a2 2 0 1 0 4 0h6a2 2 0 1 0 4 0h1v-5l-3-4h-5v9"/><path d="M3 7h9v10"/>',
 performance:'<path d="M4 20V10M10 20V4M16 20v-7M22 20H2"/>',forecast:'<path d="M3 17l5-5 4 4 8-9"/><path d="M15 7h5v5"/>',
 clientes:'<path d="M4 21V5a1 1 0 0 1 1-1h9a1 1 0 0 1 1 1v16"/><path d="M15 10h4a1 1 0 0 1 1 1v10M8 8h3M8 12h3M8 16h3M3 21h18"/>',
 financeiro:'<circle cx="12" cy="12" r="9"/><path d="M14.5 9.2c-.5-.8-1.4-1.2-2.5-1.2-1.5 0-2.5.8-2.5 2s1 1.7 2.5 2 2.5.8 2.5 2-1 2-2.5 2c-1.2 0-2.1-.5-2.6-1.3M12 6.5V8m0 8v1.5"/>',
 equipe:'<circle cx="9" cy="8" r="3.5"/><path d="M2.5 20c.8-3.6 3.2-5.5 6.5-5.5s5.7 1.9 6.5 5.5M16 4.5a3.5 3.5 0 0 1 0 7M18 14.8c2 .6 3.2 2.4 3.5 5.2"/>',
 ocorrencias:'<path d="M12 3 2 20h20z"/><path d="M12 10v4M12 17v.5"/>',avisos:'<path d="M6 9a6 6 0 0 1 12 0c0 6 2 7 2 7H4s2-1 2-7M10 20a2 2 0 0 0 4 0"/>',
 validacao:'<path d="M9 11l3 3 8-8"/><path d="M20 12v7a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h9"/>',rotas:'<path d="M12 21s-6-5.2-6-10a6 6 0 0 1 12 0c0 4.800-6 10-6 10z"/><circle cx="12" cy="11" r="2.200"/>',usuarios:'<circle cx="12" cy="8" r="4"/><path d="M4 21c1.6-4 4.5-6 8-6s6.4 2 8 6"/>'};
const NAV=[['visao','Visão geral'],['operacao','Operação'],['rotas','Rotas'],['validacao','Validação de rota'],['performance','Performance'],['forecast','Previsão'],['clientes','Clientes'],['financeiro','Financeiro'],['equipe','Equipe'],['ocorrencias','Ocorrências'],['avisos','Avisos'],['usuarios','Acessos']];
const ACC={admin:NAV.map(x=>x[0]),colaborador:['visao','operacao','rotas','validacao','performance','forecast','clientes','equipe','ocorrencias','avisos'],ajudante:['operacao','equipe','avisos'],motorista:['performance','avisos']};
const ROLE={admin:'Administrador',colaborador:'Colaborador',ajudante:'Ajudante',motorista:'Motorista',fornecedor:'Cliente'};
let S=null,view=(V0=>V0||'visao')(location.hash.slice(1)),N=14,post=[];
const ic=k=>`<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ICON[k]}</svg>`;
const dl=(a,b,inv)=>{const d=WC.f.delta(a,b),c=d===0?'flat':(d>0)!==!!inv?'up':'dn';return`<span class="delta ${c}">${d>0?'▲':d<0?'▼':'■'} ${Math.abs(d).toLocaleString('pt-BR',{minimumFractionDigits:1,maximumFractionDigits:1})}%</span>`};
const dpp=(a,b)=>{const d=+(a-b).toFixed(1),c=d===0?'flat':d>0?'up':'dn';return`<span class="delta ${c}">${d>0?'▲':d<0?'▼':'■'} ${Math.abs(d).toLocaleString('pt-BR',{minimumFractionDigits:1})} p.p.</span>`};
const kpi=(l,v,d,sub)=>`<div class="card kpi"><small>${l}</small><b>${v}</b><div class="row">${d||''}<span class="sub">${sub||''}</span></div></div>`;
const card=(t,s,b,c='g6',extra='')=>`<section class="card ${c}"><header><div><h3>${t}</h3>${s?`<p>${s}</p>`:''}</div>${extra}</header>${b}</section>`;
const chip=s=>{const m={'Em rota':'inf','Concluída':'ok','Atrasada':'bad','Aguardando saída':'warn','Aberta':'bad','Em tratativa':'warn','Resolvida':'ok','Alta':'bad','Média':'warn','Baixa':'ok'};return`<span class="chip ${m[s]||''}">${esc(s)}</span>`};
const pr=(v,max=100,cor)=>`<span class="prog"><i style="width:${Math.min(100,v/max*100).toFixed(0)}%${cor?`;background:${cor}`:''}"></i></span>`;
const tbl=(cols,rows,id)=>`<div class="tw" ${id?`id="${id}"`:''}><table><thead><tr>${cols.map(c=>`<th class="${c[1]||''}">${c[0]}</th>`).join('')}</tr></thead><tbody>${rows.join('')}</tbody></table></div>`;
const when=(id,fn)=>post.push(()=>{const el=document.getElementById(id);if(el)fn(el)});
const C=n=>getComputedStyle(document.body).getPropertyValue('--'+n).trim()||'#7b88ff';

/* ---------- telas ---------- */
const V={
validacao(){when('vr-root',e=>WC_VR.mount(e,S));return'<div id="vr-root"></div>'},
visao(){const k=kpis(N),m=meses[meses.length-1],mp=meses[meses.length-2],dd=WC.ult(N);
 when('c-vol',e=>WCH.linha(e,{labels:dd.map(x=>x.rot),series:[{name:'Entregues',color:C('c1'),data:dd.map(x=>x.entregues),area:true},{name:'Previsto',color:C('c4'),data:dd.map(x=>x.previsto),dash:true}],fmt:f.n,aria:'Volume diário entregue e previsto'}));
 when('c-sla',e=>WCH.anel(e,{size:190,value:k.sla-80,max:20,texto:f.p(k.sla),label:'meta 96,0%',color:k.sla>=96?C('c3'):C('c4'),aria:'SLA de entrega'}));
 when('c-hora',e=>WCH.barras(e,{labels:horas.map(x=>x.rot),series:[{name:'Média 30 dias',color:C('c1'),data:horas.map(x=>x.media)},{name:'Hoje',color:C('c2'),data:horas.map(x=>x.hoje)}],fmt:f.n,minX:30,aria:'Entregas por hora'}));
 when('c-mix',e=>WCH.rosca(e,{items:servicos.map((s,i)=>({label:s.nome,value:s.volume,color:[C('c1'),C('c2'),C('c3'),C('c4'),C('c5'),C('c6')][i]})),centro:f.k(servicos.reduce((a,s)=>a+s.volume,0)),sub:'entregas/mês',fmt:f.n}));
 when('c-reg',e=>WCH.hbarras(e,{items:[...regioes].sort((a,b)=>b.volume-a.volume).slice(0,8).map(r=>({label:r.nome,value:r.volume,extra:'SLA '+f.p(r.sla)})),fmt:f.k,color:C('c1')}));
 return`<div class="kpis">${kpi('Entregas',f.n(k.entregas),dl(k.entregas,k.entregasAnt),'vs período anterior')}${kpi('SLA de entrega',f.p(k.sla),dpp(k.sla,k.slaAnt),'meta 96,0%')}${kpi('Tempo médio',k.tempo.toLocaleString('pt-BR',{minimumFractionDigits:1})+' h',dl(k.tempo,k.tempoAnt,true),'coleta → entrega')}${kpi('Ocorrências',f.n(k.ocorr),dl(k.ocorr,k.ocorrAnt,true),f.p(k.taxaOcorr)+' das entregas')}${kpi('Receita do mês',f.brl(m.receita),dl(m.receita,mp.receita),'mês anterior '+f.brl(mp.receita))}${kpi('Margem',f.p(m.margem),dpp(m.margem,mp.margem),'lucro '+f.brl(m.lucro))}</div>
 <div class="grid">${card('Volume diário','Entregues x previsto · últimos '+N+' dias','<div id="c-vol"></div>','g8')}${card('SLA no período','Entregas dentro do prazo','<div id="c-sla" class="center"></div><div class="mm"><div><small>No prazo</small><b class="num">'+f.n(Math.round(k.entregas*k.sla/100))+'</b></div><div><small>Fora do prazo</small><b class="num">'+f.n(k.entregas-Math.round(k.entregas*k.sla/100))+'</b></div></div><p class="note">Meta contratual: 96,0%. '+(k.sla>=96?'Meta atingida.':'Abaixo da meta em '+(96-k.sla).toFixed(1).replace('.',',')+' p.p.')+'</p>','g4')}
 ${card('Entregas por hora','Hoje x média dos últimos 30 dias','<div id="c-hora"></div>','g7')}${card('Mix de serviços','Participação no volume mensal','<div id="c-mix"></div>','g5')}
 ${card('Volume por região','Entregas nos últimos 30 dias · passe o mouse para o SLA','<div id="c-reg"></div>','g5')}${card('Alertas operacionais','Priorizados por impacto no SLA','<ul class="alr">'+alertas.map(a=>`<li><span class="chip ${a.nivel==='alta'?'bad':a.nivel==='media'?'warn':'ok'}">${a.nivel==='alta'?'Alta':a.nivel==='media'?'Média':'Baixa'}</span><div><b>${a.titulo}</b><p>${a.txt}</p></div></li>`).join('')+'</ul>','g7')}</div>`},

operacao(){const st=['Em rota','Concluída','Atrasada','Aguardando saída'].map(s=>({s,n:rotas.filter(r=>r.status===s).length}));
 const tp=rotas.reduce((a,r)=>a+r.total,0),tf=rotas.reduce((a,r)=>a+r.feitas,0);
 when('c-st',e=>WCH.rosca(e,{items:st.map((x,i)=>({label:x.s,value:x.n,color:[C('c5'),C('c3'),C('c2'),C('c4')][i]})),centro:String(rotas.length),sub:'rotas hoje'}));
 when('c-heat',e=>WCH.calor(e,{rows:WC.DIAS,cols:horas.map(h=>h.rot),data:calor,fmt:f.n}));
 const rows=rotas.map(r=>`<tr><td><b>${r.id}</b></td><td>${esc(r.motorista)}</td><td>${r.veiculo}</td><td>${r.regiao}</td><td>${pr(r.feitas/r.total*100,100,r.status==='Atrasada'?C('c2'):'')} <span class="num">${r.feitas}/${r.total}</span></td><td class="num">${r.saida}</td><td class="num">${r.eta}</td><td class="num r">${r.km} km</td><td>${chip(r.status)}</td></tr>`);
 return`<div class="kpis">${kpi('Rotas hoje',String(rotas.length),'','em '+new Set(rotas.map(r=>r.regiao)).size+' regiões')}${kpi('Paradas concluídas',f.n(tf),'<span class="delta up">'+(tf/tp*100).toFixed(0)+'%</span>','de '+f.n(tp)+' paradas')}${kpi('Rotas atrasadas',String(st[2].n),'<span class="delta dn">atenção</span>','ETA acima de 20 min')}${kpi('Veículos em operação',String(rotas.filter(r=>r.status!=='Concluída').length),'','de '+motoristas.filter(m=>m.ativo).length+' ativos')}${kpi('Km rodados',f.n(rotas.reduce((a,r)=>a+r.km,0)),'','hoje, toda a frota')}</div>
 <div class="grid">${card('Status das rotas','Situação em tempo real','<div id="c-st"></div>','g4')}${card('Intensidade de volume','Entregas por dia da semana e hora (média)','<div id="c-heat"></div>','g8')}
 ${card('Rotas do dia','Progresso de paradas por motorista','<label class="sr" for="f-rot">Filtrar rotas</label><input id="f-rot" class="inp" placeholder="Filtrar por motorista, região ou status…" style="margin-bottom:12px">'+tbl([['Rota'],['Motorista'],['Veículo'],['Região'],['Progresso'],['Saída'],['ETA'],['Km','r'],['Status']],rows,'t-rot'),'g12')}</div>`},

rotas(){const D=S.sellers;
 if(!D||!D.rows)return`<div class="grid">${card('Rotas dos sellers','Base de endereços','<p>A base de sellers ainda não foi publicada para este acesso. Gere <code>data/sellers.json</code> com <code>tools/gerar_sellers.py</code>.</p>','g12')}</div>`;
 const R=D.rows.map(r=>({id:r[0],v:r[1],e:r[2],c:r[3],ci:r[4],b:r[5],cep:r[6],rg:r[7],p:r[8],m:r[9],s:r[10],q:r[11],a:r[12]}));
 const uniq=k=>[...new Set(R.map(x=>x[k]))].sort((a,b)=>a.localeCompare(b,'pt-BR'));
 const cnt=(k,L=R)=>{const o={};L.forEach(x=>o[x[k]]=(o[x[k]]||0)+1);return Object.entries(o).sort((a,b)=>b[1]-a[1])};
 const alta=R.filter(x=>x.q==='ALTA').length,rev=R.filter(x=>x.a).length;
 const pm=cnt('m'),pc=cnt('ci');
 when('c-rm',e=>WCH.hbarras(e,{items:pm.slice(0,12).map(([n,v])=>({label:n,value:v,extra:cnt('ci',R.filter(x=>x.m===n)).slice(0,2).map(z=>z[0]).join(', ')})),fmt:v=>v+' sellers',color:C('c1')}));
 when('c-rc',e=>WCH.rosca(e,{items:pc.map(([n,v],i)=>({label:n,value:v,color:[C('c1'),C('c2'),C('c3'),C('c4'),C('c5'),C('c6')][i%6]})),centro:String(R.length),sub:'sellers'}));
 const opt=(id,l,a)=>`<label class="sr" for="${id}">${l}</label><select class="inp" id="${id}"><option value="">${l}</option>${a.map(x=>`<option>${esc(x)}</option>`).join('')}</select>`;
 const qc={ALTA:'ok',MEDIA:'warn',BAIXA:'bad'},ql={ALTA:'Alta',MEDIA:'Média',BAIXA:'Baixa'};
 const rows=R.map(x=>`<tr data-ci="${esc(x.ci)}" data-rg="${esc(x.rg)}" data-m="${esc(x.m)}" data-q="${x.q}"><td><b>${esc(x.v)}</b><br><small class="mut">${x.id}</small></td><td>${esc(x.e)}${x.c?`<br><small class="mut">${esc(x.c)}</small>`:''}</td><td>${esc(x.b)}</td><td>${esc(x.ci)}</td><td class="num">${esc(x.cep)}</td><td>${esc(x.rg)}</td><td>${esc(x.m)}</td><td>${esc(x.p)}</td><td><span class="chip ${qc[x.q]}" title="${esc(x.a||'Sem alertas')}">${ql[x.q]} · ${x.s}</span></td></tr>`);
 post.push(()=>{const t=document.getElementById('t-sel');if(!t)return;const ids={ci:'f-ci',rg:'f-rg',m:'f-m',q:'f-q'},bx=document.getElementById('f-sel'),n=document.getElementById('n-sel');
  const ap=()=>{const q=bx.value.toLowerCase();let k=0;t.querySelectorAll('tbody tr').forEach(r=>{const ok=Object.entries(ids).every(([a,i])=>!document.getElementById(i).value||r.dataset[a]===document.getElementById(i).value)&&(!q||r.textContent.toLowerCase().includes(q));r.hidden=!ok;if(ok)k++});n.textContent=k+' de '+R.length+' sellers'};
  [bx,...Object.values(ids).map(i=>document.getElementById(i))].forEach(el=>el.addEventListener('input',ap));ap()});
 return`<div class="kpis">${kpi('Sellers mapeados',f.n(R.length),'','base de '+D.atualizado.split('-').reverse().join('/'))}${kpi('Motoristas',String(pm.length),'','com rota atribuída')}${kpi('Cidades · bairros',pc.length+' · '+uniq('b').length,'','Grande São Paulo Leste')}${kpi('Endereços confiáveis',(alta/R.length*100).toFixed(0)+'%','<span class="delta '+(rev?'dn':'up')+'">'+rev+' a revisar</span>','validados por CEP')}</div>
 <div class="grid">${card('Sellers por motorista','12 maiores rotas · cidades principais ao lado','<div id="c-rm"></div>','g7')}${card('Sellers por cidade','Distribuição da base','<div id="c-rc"></div>','g5')}
 ${card('Base de sellers e endereços','Filtre por cidade, região, motorista ou qualidade do endereço','<div class="flt"><input id="f-sel" class="inp" placeholder="Buscar vendedor, rua, bairro ou CEP…">'+opt('f-ci','Cidade',uniq('ci'))+opt('f-rg','Região',uniq('rg'))+opt('f-m','Motorista',uniq('m'))+'<select class="inp" id="f-q"><option value="">Qualidade</option><option value="ALTA">Alta</option><option value="MEDIA">Média</option><option value="BAIXA">Baixa</option></select></div><p class="mut" id="n-sel" role="status" aria-live="polite" style="margin:10px 0"></p>'+tbl([['Vendedor'],['Endereço'],['Bairro'],['Cidade'],['CEP'],['Região'],['Motorista'],['Prioridade'],['Qualidade']],rows,'t-sel'),'g12')}</div>`},

performance(){const top=[...motoristas].filter(m=>m.ativo).sort((a,b)=>b.entregasDia-a.entregasDia).slice(0,8);
 when('c-top',e=>WCH.hbarras(e,{items:top.map(m=>({label:m.nome,value:m.entregasDia,extra:'SLA '+f.p(m.sla)})),fmt:v=>v+' ent./dia',color:C('c1')}));
 when('c-sc',e=>WCH.dispersao(e,{pontos:motoristas.filter(m=>m.ativo).map(m=>({nome:m.nome,x:m.paradasHora,y:m.sla,color:m.sla>=96?C('c3'):C('c2')})),xLabel:'Paradas por hora',yLabel:'SLA (%)',aria:'Produtividade x SLA'}));
 when('c-rsla',e=>WCH.hbarras(e,{items:[...regioes].sort((a,b)=>b.sla-a.sla).map(r=>({label:r.nome,value:r.sla,color:r.sla>=96?C('c3'):C('c2')})),max:100,ref:96,fmt:f.p}));
 const rows=[...motoristas].filter(m=>m.ativo).sort((a,b)=>b.sla-a.sla).slice(0,12).map((m,i)=>`<tr><td class="num">${i+1}</td><td><b>${esc(m.nome)}</b></td><td>${m.veiculo}</td><td>${m.regiao}</td><td class="num r">${m.entregasDia}</td><td class="num r">${f.p(m.sla)}</td><td class="num r">${f.n1(m.paradasHora)}</td><td class="num r">${f.n1(m.nota)}</td><td class="num r">${m.ocorr}</td></tr>`);
 const ativos=motoristas.filter(m=>m.ativo);
 return`<div class="kpis">${kpi('Entregas por motorista',f.n1(ativos.reduce((a,m)=>a+m.entregasDia,0)/ativos.length),'','média diária')}${kpi('SLA médio da frota',f.p(ativos.reduce((a,m)=>a+m.sla,0)/ativos.length),'','meta 96,0%')}${kpi('Paradas por hora',f.n1(ativos.reduce((a,m)=>a+m.paradasHora,0)/ativos.length),'','produtividade média')}${kpi('Nota dos clientes',f.n1(ativos.reduce((a,m)=>a+m.nota,0)/ativos.length)+' / 5','','avaliação média')}</div>
 <div class="grid">${card('Maiores volumes','Top 8 motoristas por entregas/dia','<div id="c-top"></div>','g6')}${card('SLA por região','Verde = acima da meta de 96%','<div id="c-rsla"></div>','g6')}
 ${card('Produtividade x SLA','Cada ponto é um motorista ativo','<div id="c-sc"></div>','g5')}${card('Ranking por SLA','Top 12 motoristas','' +tbl([['#'],['Motorista'],['Veículo'],['Região'],['Ent./dia','r'],['SLA','r'],['Par./h','r'],['Nota','r'],['Ocorr.','r']],rows),'g7')}</div>`},

forecast(){const p=previsao,ult=WC.ult(14);
 when('c-prev',e=>WCH.barras(e,{labels:p.map(x=>x.rot),series:[{name:'Previsto',color:C('c1'),data:p.map(x=>x.previsto)}],line:{name:'Capacidade',color:C('c4'),data:p.map(x=>x.capacidade)},fmt:f.n,minX:44,aria:'Previsão de volume x capacidade'}));
 when('c-real',e=>WCH.barras(e,{labels:ult.map(x=>x.rot),series:[{name:'Previsto',color:C('c1'),data:ult.map(x=>x.previsto)},{name:'Realizado',color:C('c3'),data:ult.map(x=>x.entregues)}],fmt:f.n,minX:44}));
 const pico=[...p].sort((a,b)=>b.previsto-a.previsto)[0],uso=p.reduce((a,x)=>a+x.previsto/x.capacidade,0)/p.length*100;
 const rows=p.slice(0,7).map(x=>`<tr><td><b>${x.rot}</b> <span class="mut">${x.dow}</span></td><td class="num r">${f.n(x.previsto)}</td><td class="num r">${f.n(x.min)} – ${f.n(x.max)}</td><td class="num r">${f.n(x.capacidade)}</td><td>${pr(x.previsto/x.capacidade*100,100,x.previsto/x.capacidade>.9?C('c2'):'')} <span class="num">${(x.previsto/x.capacidade*100).toFixed(0)}%</span></td><td class="num r">${x.conf}%</td></tr>`);
 const acc=ult.reduce((a,x)=>a+(1-Math.abs(x.entregues-x.previsto)/x.previsto),0)/ult.length*100;
 return`<div class="kpis">${kpi('Volume previsto (14 dias)',f.n(p.reduce((a,x)=>a+x.previsto,0)),'','entregas')}${kpi('Pico previsto',f.n(pico.previsto),'<span class="delta dn">'+pico.rot+'</span>',pico.dow)}${kpi('Uso médio da capacidade',uso.toFixed(0)+'%','','próximos 14 dias')}${kpi('Acurácia recente',f.p(acc),'','previsto x realizado')}</div>
 <div class="grid">${card('Volume previsto x capacidade','Próximos 14 dias','<div id="c-prev"></div>','g8')}${card('Próximos 7 dias','Faixa de confiança e utilização','' +tbl([['Dia'],['Previsto','r'],['Faixa','r'],['Capac.','r'],['Uso'],['Conf.','r']],rows),'g4')}
 ${card('Previsto x realizado','Últimos 14 dias','<div id="c-real"></div>','g12')}</div>`},

clientes(){const tot=clientes.reduce((a,c)=>a+c.volume,0);
 when('c-cv',e=>WCH.hbarras(e,{items:clientes.map(c=>({label:c.nome,value:c.volume,extra:'SLA '+f.p(c.sla)})),fmt:f.n,color:C('c1')}));
 when('c-cd',e=>WCH.rosca(e,{items:clientes.slice(0,6).map((c,i)=>({label:c.nome,value:c.volume,color:[C('c1'),C('c2'),C('c3'),C('c4'),C('c5'),C('c6')][i]})),centro:String(clientes.length),sub:'contas ativas',fmt:f.n}));
 const rows=clientes.map(c=>`<tr><td><b>${esc(c.nome)}</b></td><td class="num r">${f.n(c.volume)}</td><td class="num r">${(c.volume/tot*100).toFixed(1).replace('.',',')}%</td><td class="num r">${f.p(c.sla)}</td><td class="r"><span class="delta ${c.cresc>=0?'up':'dn'}">${c.cresc>=0?'▲':'▼'} ${Math.abs(c.cresc).toLocaleString('pt-BR',{minimumFractionDigits:1})}%</span></td><td class="num r">${f.brl(c.receita)}</td><td class="r">${WCH.mini(c.serie,c.cresc>=0?C('c3'):C('c2'))}</td></tr>`);
 return`<div class="kpis">${kpi('Contas ativas',String(clientes.length),'','com entregas nos últimos 30 dias')}${kpi('Volume (30 dias)',f.n(tot),'','entregas')}${kpi('Receita (30 dias)',f.brl(clientes.reduce((a,c)=>a+c.receita,0)),'','soma das contas')}${kpi('Maior conta',clientes[0].nome,'',(clientes[0].volume/tot*100).toFixed(0)+'% do volume')}</div>
 <div class="grid">${card('Volume por conta','Últimos 30 dias','<div id="c-cv"></div>','g6')}${card('Concentração','Participação das 6 maiores contas','<div id="c-cd"></div>','g6')}
 ${card('Carteira de clientes','Volume, SLA, crescimento e tendência de 12 meses',tbl([['Conta'],['Volume','r'],['Share','r'],['SLA','r'],['Cresc.','r'],['Receita','r'],['Tendência','r']],rows),'g12')}</div>`},

financeiro(){const m=meses,u=m[m.length-1],p=m[m.length-2],r12=WC.soma(m,x=>x.receita),l12=WC.soma(m,x=>x.lucro);
 when('c-rc',e=>WCH.barras(e,{labels:m.map(x=>x.rot),series:[{name:'Receita',color:C('c1'),data:m.map(x=>x.receita)},{name:'Custo',color:C('c2'),data:m.map(x=>x.custo)}],line:{name:'Lucro',color:C('c3'),data:m.map(x=>x.lucro)},fmt:f.brl,yFmt:f.k,minX:36,aria:'Receita, custo e lucro'}));
 when('c-mg',e=>WCH.linha(e,{labels:m.map(x=>x.rot),series:[{name:'Margem',color:C('c3'),data:m.map(x=>x.margem),area:true}],fmt:f.p,min:0,max:25,ticks:[0,5,10,15,20,25],yFmt:v=>v+'%',legend:false,h:210}));
 when('c-cc',e=>WCH.rosca(e,{items:[['Pessoal',u.pess,C('c1')],['Combustível',u.comb,C('c2')],['Manutenção',u.man,C('c4')],['Seguros',u.seg,C('c5')],['Outros',u.out,C('c6')]].map(x=>({label:x[0],value:x[1],color:x[2]})),centro:f.k(u.custo),sub:'custo no mês',fmt:f.brl}));
 const rows=[...m].reverse().slice(0,6).map(x=>`<tr><td><b>${x.rot}</b></td><td class="num r">${f.brl(x.receita)}</td><td class="num r">${f.brl(x.custo)}</td><td class="num r">${f.brl(x.lucro)}</td><td class="num r">${f.p(x.margem)}</td><td class="num r">${f.n(x.entregas)}</td><td class="num r">${f.brl2(x.custo/x.entregas)}</td></tr>`);
 return`<div class="kpis">${kpi('Receita (12 meses)',f.brl(r12),dl(u.receita,p.receita),'mês atual vs anterior')}${kpi('Lucro (12 meses)',f.brl(l12),dl(u.lucro,p.lucro),'resultado operacional')}${kpi('Margem do mês',f.p(u.margem),dpp(u.margem,p.margem),'meta 14,0%')}${kpi('Custo por entrega',f.brl2(u.custo/u.entregas),dl(u.custo/u.entregas,p.custo/p.entregas,true),'mês atual')}</div>
 <div class="grid">${card('Receita, custo e lucro','Últimos 12 meses','<div id="c-rc"></div>','g8')}${card('Composição do custo','Mês atual','<div id="c-cc"></div>','g4')}
 ${card('Margem operacional','% da receita','<div id="c-mg"></div>','g5')}${card('Últimos 6 meses','Resultado detalhado',tbl([['Mês'],['Receita','r'],['Custo','r'],['Lucro','r'],['Margem','r'],['Entregas','r'],['Custo/ent.','r']],rows),'g7')}</div>`},

equipe(){const ativos=motoristas.filter(m=>m.ativo),esc_=S.escalas&&S.escalas.length?S.escalas:[{nome:'Manhã',ent:'08:00',alm:'12:00',ret:'13:00',sai:'17:00',dias:[1,2,3,4,5]},{nome:'Tarde',ent:'13:00',alm:'17:00',ret:'18:00',sai:'22:00',dias:[1,2,3,4,5]}];
 const dn=['Dom','Seg','Ter','Qua','Qui','Sex','Sáb'];
 when('c-vei',e=>WCH.rosca(e,{items:[...new Set(motoristas.map(m=>m.veiculo))].map((v,i)=>({label:v,value:ativos.filter(m=>m.veiculo===v).length||1,color:[C('c1'),C('c2'),C('c3'),C('c4'),C('c5')][i%5]})),centro:String(ativos.length),sub:'motoristas ativos'}));
 const rows=motoristas.map(m=>`<tr><td class="num">${m.id}</td><td><b>${esc(m.nome)}</b></td><td>${m.veiculo}</td><td>${m.regiao}</td><td>${m.turno}</td><td class="num r">${m.entregasDia}</td><td class="num r">${f.p(m.sla)}</td><td>${m.ativo?'<span class="chip ok">Ativo</span>':'<span class="chip warn">Folga</span>'}</td></tr>`);
 return`<div class="kpis">${kpi('Motoristas ativos',String(ativos.length),'','de '+motoristas.length+' cadastrados')}${kpi('Ajudantes',String(14),'','em operação hoje')}${kpi('Disponibilidade',(ativos.length/motoristas.length*100).toFixed(0)+'%','','equipe escalada hoje')}${kpi('Escalas ativas',String(esc_.length),'','modelos de jornada')}</div>
 <div class="grid">${card('Frota por tipo de veículo','Motoristas ativos por categoria','<div id="c-vei"></div>','g4')}${card('Escalas de trabalho','Modelos de jornada cadastrados','<div class="esc">'+esc_.map(e=>`<div class="esc-i"><b>${esc(e.nome)}</b><span class="num">${e.ent} – ${e.sai}</span><small>${e.alm&&e.ret?'Almoço '+e.alm+' – '+e.ret:'Sem intervalo'}</small><div class="dias">${dn.map((d,i)=>`<i class="${(e.dias||[]).includes(i)?'on':''}">${d.slice(0,1)}</i>`).join('')}</div></div>`).join('')+'</div>','g8')}
 ${card('Motoristas','Cadastro e desempenho','<label class="sr" for="f-eq">Filtrar motoristas</label><input id="f-eq" class="inp" placeholder="Filtrar por nome, veículo ou região…" style="margin-bottom:12px">'+tbl([['ID'],['Nome'],['Veículo'],['Região'],['Turno'],['Ent./dia','r'],['SLA','r'],['Situação']],rows,'t-eq'),'g12')}</div>`},

ocorrencias(){const tp={};ocorrencias.forEach(o=>tp[o.tipo]=(tp[o.tipo]||0)+1);const ab=ocorrencias.filter(o=>o.status!=='Resolvida').length;const d30=WC.ult(30);
 when('c-ot',e=>WCH.hbarras(e,{items:Object.entries(tp).sort((a,b)=>b[1]-a[1]).map(([l,v])=>({label:l,value:v})),fmt:v=>v+' casos',color:C('c2')}));
 when('c-od',e=>WCH.linha(e,{labels:d30.map(x=>x.rot),series:[{name:'Ocorrências',color:C('c2'),data:d30.map(x=>x.ocorr),area:true}],fmt:f.n,legend:false,h:210}));
 const rows=[...ocorrencias].sort((a,b)=>b.data.localeCompare(a.data)).slice(0,12).map(o=>`<tr><td><b>${o.id}</b></td><td class="num">${f.d(o.data)}</td><td>${o.tipo}</td><td>${esc(o.cliente)}</td><td>${o.regiao}</td><td>${chip(o.prioridade)}</td><td>${chip(o.status)}</td></tr>`);
 const k=kpis(30);
 return`<div class="kpis">${kpi('Em aberto',String(ab),'<span class="delta dn">tratar hoje</span>','abertas ou em tratativa')}${kpi('Taxa de ocorrência',f.p(k.taxaOcorr),dl(k.ocorr,k.ocorrAnt,true),'sobre entregas')}${kpi('Tempo médio de solução',f.n1(6.4)+' h','<span class="delta up">▼ 8,0%</span>','vs 30 dias anteriores')}${kpi('Resolvidas',((ocorrencias.length-ab)/ocorrencias.length*100).toFixed(0)+'%','','dos casos recentes')}</div>
 <div class="grid">${card('Ocorrências por tipo','Últimos 7 dias','<div id="c-ot"></div>','g5')}${card('Evolução diária','Últimos 30 dias','<div id="c-od"></div>','g7')}
 ${card('Casos recentes','Prioridade e situação',tbl([['Caso'],['Data'],['Tipo'],['Cliente'],['Região'],['Prioridade'],['Status']],rows),'g12')}</div>`},

avisos(){const a=(S.avisos||[]).filter(x=>S.role==='admin'||x.para==='todos'||x.para==='tipo:'+S.role||x.para==='user:'+S.login).sort((x,y)=>String(y.em).localeCompare(String(x.em)));
 const lista=a.length?a:[{titulo:'Bem-vindo à Torre de controle',msg:'Este espaço reúne os comunicados da operação para o seu perfil.',em:new Date().toISOString(),para:'todos'}];
 return`<div class="grid">${card('Comunicados','Mais recentes primeiro','<ul class="avs">'+lista.map(x=>`<li><div><b>${esc(x.titulo)}</b><p>${esc(x.msg)}</p></div><span class="chip">${new Date(x.em).toLocaleDateString('pt-BR')}</span></li>`).join('')+'</ul>','g8')}${card('Seu perfil','Acesso atual','<dl class="perfil"><dt>Nome</dt><dd>'+esc(S.nome)+'</dd><dt>Usuário</dt><dd>'+esc(S.login)+'</dd><dt>Perfil</dt><dd>'+ROLE[S.role]+'</dd><dt>Telas liberadas</dt><dd>'+ACC[S.role].length+'</dd></dl>','g4')}</div>`},

usuarios(){const u=S.usuarios&&S.usuarios.length?S.usuarios:[{login:S.login,nome:S.nome,role:S.role,ativo:true}];
 const porRole={};u.forEach(x=>porRole[x.role]=(porRole[x.role]||0)+1);
 when('c-ur',e=>WCH.rosca(e,{items:Object.entries(porRole).map(([r,n],i)=>({label:ROLE[r]||r,value:n,color:[C('c1'),C('c2'),C('c3'),C('c4')][i%4]})),centro:String(u.length),sub:'acessos'}));
 const rows=u.map(x=>`<tr><td><b>${esc(x.login)}</b></td><td>${esc(x.nome)}</td><td>${ROLE[x.role]||x.role}</td><td>${x.ativo?'<span class="chip ok">Ativo</span>':'<span class="chip bad">Inativo</span>'}</td></tr>`);
 return`<div class="grid">${card('Acessos por perfil','Contas cadastradas','<div id="c-ur"></div>','g4')}${card('Contas de acesso','Somente leitura nesta demonstração',tbl([['Usuário'],['Nome'],['Perfil'],['Situação']],rows),'g8')}</div>`}
};

/* ---------- casca ---------- */
function shell(){const rs=($('.rail')||{}).scrollTop||0,ok=ACC[S.role]||['avisos'];if(!ok.includes(view))view=ok[0];
 $('#app').innerHTML=`<a class="skip" href="#view">Pular para o conteúdo</a><aside class="rail" aria-label="Navegação"><a class="rail-logo" href="/" title="Voltar ao site"><img src="/assets/icone-redondo-512.png" alt="WCOVALI" width="44" height="44"></a><nav>${NAV.filter(n=>ok.includes(n[0])).map(n=>`<button data-v="${n[0]}" ${n[0]===view?'aria-current="page"':''}>${ic(n[0])}<span>${n[1]}</span></button>`).join('')}</nav></aside>
 <div class="main"><header class="top"><div><div class="kicker">Torre de controle · ${esc(ROLE[S.role])}</div><h1 id="ttl"></h1></div><div class="top-r"><div class="seg" role="group" aria-label="Período">${[7,14,30].map(n=>`<button data-n="${n}" aria-pressed="${n===N}">${n} dias</button>`).join('')}</div><span class="upd"><i></i>Atualizado ${WC.atualizado}</span><div class="usr"><span class="av">${esc(S.nome.slice(0,1))}</span><div><b>${esc(S.nome)}</b><small>${esc(S.login)}</small></div><button class="btn" id="sair">Sair</button></div></div></header><main id="view" tabindex="-1"></main></div>`;
 $('#sair').onclick=()=>{WC_AUTH.sai();location.reload()};
 document.querySelectorAll('[data-v]').forEach(b=>b.onclick=()=>{view=b.dataset.v;try{history.replaceState(null,'','#'+view)}catch(e){}shell()});
 document.querySelectorAll('[data-n]').forEach(b=>b.onclick=()=>{N=+b.dataset.n;shell()});
 const rl=$('.rail');if(rl)rl.scrollTop=rs;
 draw()}
function draw(){const t=NAV.find(n=>n[0]===view)[1];$('#ttl').textContent=t;document.title=t+' | Área do Funcionário · WCOVALI';post=[];$('#view').innerHTML=V[view]();post.forEach(fn=>fn());
 const flt=(i,t)=>{const x=document.getElementById(i);if(x)x.addEventListener('input',()=>{const q=x.value.toLowerCase();document.querySelectorAll('#'+t+' tbody tr').forEach(r=>r.hidden=q&&!r.textContent.toLowerCase().includes(q))})};flt('f-rot','t-rot');flt('f-eq','t-eq')}

/* ---------- login ---------- */
function login(){$('#app').hidden=true;$('#login').hidden=false;
 const form=$('#lf'),msg=$('#msg'),go=$('#go');
 $('#eye').onclick=()=>{const p=$('#p');p.type=p.type==='password'?'text':'password'};
 form.onsubmit=async e=>{e.preventDefault();msg.textContent='';go.disabled=true;go.textContent='Verificando…';
  try{S=await WC_AUTH.entrar('portal',$('#u').value,$('#p').value);start()}
  catch(x){msg.textContent=x.message==='bloq'?'Muitas tentativas. Tente novamente em '+x.min+' min.':x.message==='rede'?'Sem conexão. Tente novamente.':'Usuário ou senha incorretos.';go.disabled=false;go.textContent='Entrar'}};
 $('#u').focus()}
function start(){$('#login').hidden=true;$('#app').hidden=false;shell()}
S=WC_AUTH.sessao();if(S&&S.role!=='fornecedor')start();else{if(S&&S.role==='fornecedor')location.replace('/cliente/');else login()}
})();
