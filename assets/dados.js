/* Dados 100% FICTÍCIOS para demonstração. Gerados de forma determinística (sempre os mesmos números),
   com datas relativas a hoje. Para usar dados reais, substitua window.WC por uma chamada à sua API. */
(()=>{
const rng=s=>()=>{s|=0;s=s+0x6D2B79F5|0;let t=Math.imul(s^s>>>15,1|s);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296};
const R=rng(20261127),rb=(a,b)=>a+R()*(b-a),ri=(a,b)=>Math.round(rb(a,b)),pick=a=>a[Math.floor(R()*a.length)];
const iso=d=>d.toISOString().slice(0,10);
const hoje=new Date();hoje.setHours(12,0,0,0);
const addDias=(d,n)=>{const x=new Date(d);x.setDate(x.getDate()+n);return x};
const MESES=['jan','fev','mar','abr','mai','jun','jul','ago','set','out','nov','dez'];
const DIAS=['dom','seg','ter','qua','qui','sex','sáb'];

const REGIOES=['Centro','Zona Norte','Zona Sul','Zona Leste','Zona Oeste','Guarulhos','Osasco','Santo André','Barueri','Alphaville'];
const PESO_REG=[.15,.12,.14,.16,.11,.08,.07,.07,.05,.05];
const CLIENTES=['Loja Aurora','Moda Central','Casa & Cia','Eletro Prime','Pet Mundo','Beleza Viva','Tech Store','Esporte Max'];
const NOMES=['Carlos Souza','Ana Lima','João Alves','Marcos Silva','Rafael Costa','Paula Rocha','Diego Nunes','Lucas Prado','Bruno Dias','Fernanda Melo','Thiago Ramos','Juliana Porto','Pedro Santos','Mariana Cruz','Vitor Moura','Camila Teixeira','André Barros','Larissa Pinto','Felipe Gomes','Aline Duarte','Rodrigo Faria','Patrícia Leal','Gustavo Reis','Renata Costa'];
const VEICULOS=['Fiorino','Van','VUC','Moto','Carro','Fiorino','Van','VUC'];
const SERVICOS=[['Last Mile',.42],['Carga fracionada',.24],['Entrega Full',.16],['Middle Mile',.1],['Cargas fechadas',.05],['Line Haul',.03]];

/* ---- série diária (60 dias) ---- */
const DIAS_N=60,fdia=[.34,1,1.04,1.02,1.06,1.08,.72];
const dias=[];
for(let i=DIAS_N-1;i>=0;i--){
  const d=addDias(hoje,-i),w=d.getDay();
  const tend=1+(DIAS_N-1-i)*.005;
  const prev=Math.round(5200*fdia[w]*tend*rb(.95,1.06));
  const sla=Math.min(99.4,Math.max(91,rb(94.2,98.2)-(w===1?.8:0)));
  const ent=Math.round(prev*rb(.955,.992));
  dias.push({data:iso(d),dow:w,rot:`${String(d.getDate()).padStart(2,'0')}/${MESES[d.getMonth()]}`,previsto:prev,entregues:ent,sla:+sla.toFixed(1),ocorr:Math.round(prev*rb(.012,.028)),tempoMedio:+rb(3.1,4.4).toFixed(1)});
}
/* ---- por hora (hoje x média) ---- */
const PERFIL_H=[.01,.03,.06,.09,.11,.1,.08,.07,.08,.1,.09,.07,.05,.03,.02,.01];
const horas=PERFIL_H.map((p,i)=>({h:6+i,rot:String(6+i).padStart(2,'0')+'h',media:Math.round(4900*p*rb(.97,1.03)),hoje:0}));
const agoraH=Math.min(21,Math.max(6,new Date().getHours()));
horas.forEach(x=>{x.hoje=x.h<=agoraH?Math.round(x.media*rb(.92,1.12)):0});
/* ---- calor hora x dia da semana ---- */
const calor=DIAS.map((_,w)=>PERFIL_H.map(p=>Math.round(4900*p*fdia[w]*rb(.9,1.1))));
/* ---- regiões ---- */
const regioes=REGIOES.map((n,i)=>({nome:n,share:PESO_REG[i],volume:Math.round(5200*30*PESO_REG[i]*rb(.97,1.03)),sla:+rb(93,98.6).toFixed(1),tempo:+rb(2.6,5.1).toFixed(1),cresc:+rb(-3,14).toFixed(1)}));
/* ---- motoristas ---- */
const motoristas=NOMES.map((n,i)=>{const regiao=REGIOES[i%REGIOES.length];const pd=ri(42,118);return{id:'M'+String(101+i),nome:n,veiculo:VEICULOS[i%VEICULOS.length],regiao,entregasDia:pd,sla:+rb(92,99.4).toFixed(1),paradasHora:+rb(7,16).toFixed(1),nota:+rb(4.3,5).toFixed(1),ocorr:ri(0,7),km:ri(60,190),turno:i%3===0?'Tarde':'Manhã',ativo:i%11!==7}});
/* ---- clientes (contas) ---- */
const clientes=CLIENTES.map((n,i)=>({nome:n,volume:Math.round(rb(9000,52000)),sla:+rb(94,98.9).toFixed(1),cresc:+rb(-4,22).toFixed(1),receita:Math.round(rb(38000,210000)),serie:Array.from({length:12},(_,k)=>Math.round(rb(.6,1)*(1+k*.03)*100))})).sort((a,b)=>b.volume-a.volume);
/* ---- financeiro (12 meses) ---- */
const meses=[];
for(let i=11;i>=0;i--){const d=new Date(hoje.getFullYear(),hoje.getMonth()-i,1);const k=11-i;const receita=Math.round(920000*(1+k*.028)*rb(.97,1.04));
  const comb=Math.round(receita*rb(.255,.285)),pess=Math.round(receita*rb(.385,.415)),man=Math.round(receita*rb(.085,.105)),seg=Math.round(receita*.04),out=Math.round(receita*rb(.05,.07));
  const custo=comb+pess+man+seg+out;
  meses.push({rot:MESES[d.getMonth()],receita,custo,lucro:receita-custo,margem:+(((receita-custo)/receita)*100).toFixed(1),comb,pess,man,seg,out,entregas:Math.round(receita/ rb(11.2,12.4))})}
/* ---- previsão (14 dias à frente) ---- */
const previsao=[];
for(let i=1;i<=14;i++){const d=addDias(hoje,i),w=d.getDay();const v=Math.round(5200*fdia[w]*(1+(DIAS_N-1+i)*.0042)*rb(.98,1.03));previsao.push({data:iso(d),rot:`${String(d.getDate()).padStart(2,'0')}/${MESES[d.getMonth()]}`,dow:DIAS[w],previsto:v,min:Math.round(v*.94),max:Math.round(v*1.07),capacidade:Math.round(6400*(w===0?.5:1)),conf:ri(86,97)})}
/* ---- rotas do dia ---- */
const STATUS_R=['Em rota','Em rota','Em rota','Concluída','Concluída','Atrasada','Aguardando saída'];
const rotas=motoristas.filter(m=>m.ativo).slice(0,22).map((m,i)=>{const total=ri(38,96),st=STATUS_R[i%STATUS_R.length];const feitas=st==='Concluída'?total:st==='Aguardando saída'?0:Math.round(total*rb(.25,.9));return{id:'R-'+(301+i),motorista:m.nome,veiculo:m.veiculo,regiao:m.regiao,total,feitas,status:st,saida:`${String(6+(i%4)).padStart(2,'0')}:${['00','15','30','45'][i%4]}`,eta:`${String(14+(i%6)).padStart(2,'0')}:${['10','40','25','55'][i%4]}`,km:ri(48,160)}});
/* ---- ocorrências ---- */
const TIPOS_O=[['Destinatário ausente',.34],['Endereço incorreto',.21],['Recusa do destinatário',.14],['Avaria',.09],['Atraso',.15],['Extravio',.02],['Área de risco',.05]];
const ocorrencias=[];
for(let i=0;i<48;i++){const r=R();let a=0,tipo=TIPOS_O[0][0];for(const [t,p] of TIPOS_O){a+=p;if(r<=a){tipo=t;break}}
  const d=addDias(hoje,-ri(0,6));ocorrencias.push({id:'OC-'+(8800+i),data:iso(d),tipo,cliente:pick(CLIENTES),regiao:pick(REGIOES),motorista:pick(NOMES),status:pick(['Aberta','Em tratativa','Resolvida','Resolvida','Resolvida']),prioridade:pick(['Alta','Média','Média','Baixa'])})}
/* ---- pedidos (visão do cliente) ---- */
const ST_P=[['Entregue',.74],['Em rota',.13],['Coletado',.05],['Ocorrência',.04],['Agendado',.04]];
const pedidos=[];
for(let i=0;i<260;i++){const r=R();let a=0,st=ST_P[0][0];for(const [t,p] of ST_P){a+=p;if(r<=a){st=t;break}}
  const d=addDias(hoje,-ri(0,20));pedidos.push({id:'WC'+String(740100+i*7),data:iso(d),cliente:pick(CLIENTES),regiao:pick(REGIOES),motorista:pick(NOMES),status:st,servico:pick(['Last Mile','Last Mile','Entrega Full','Carga fracionada']),peso:+rb(.3,18).toFixed(1),valor:+rb(9,48).toFixed(2),prazoOk:R()>.045})}
pedidos.sort((a,b)=>b.data.localeCompare(a.data)||b.id.localeCompare(a.id));
/* ---- mix de serviço ---- */
const servicos=SERVICOS.map(([nome,p])=>({nome,share:p,volume:Math.round(5200*30*p)}));
/* ---- avisos / alertas de exemplo ---- */
const alertas=[
 {nivel:'alta',titulo:'Zona Leste com SLA abaixo da meta',txt:'94,1% hoje contra meta de 96%. 3 rotas atrasadas.'},
 {nivel:'media',titulo:'Pico previsto na quinta-feira',txt:'Volume 12% acima da média. Capacidade em 91%.'},
 {nivel:'baixa',titulo:'Manutenção programada',txt:'2 veículos em revisão na sexta, sem impacto no SLA.'}];

/* ---- agregados ---- */
const soma=(a,f)=>a.reduce((s,x)=>s+f(x),0);
const ult=(n)=>dias.slice(-n),ant=(n)=>dias.slice(-2*n,-n);
function kpis(n){const a=ult(n),b=ant(n);
  const ent=soma(a,x=>x.entregues),entB=soma(b,x=>x.entregues);
  const sla=soma(a,x=>x.sla*x.entregues)/ent,slaB=soma(b,x=>x.sla*x.entregues)/entB;
  const oc=soma(a,x=>x.ocorr),ocB=soma(b,x=>x.ocorr);
  const tm=soma(a,x=>x.tempoMedio)/a.length,tmB=soma(b,x=>x.tempoMedio)/b.length;
  return{entregas:ent,entregasAnt:entB,sla:+sla.toFixed(1),slaAnt:+slaB.toFixed(1),ocorr:oc,ocorrAnt:ocB,tempo:+tm.toFixed(1),tempoAnt:+tmB.toFixed(1),taxaOcorr:+(oc/ent*100).toFixed(2)}}
const f={n:v=>Number(v).toLocaleString('pt-BR'),n1:v=>Number(v).toLocaleString('pt-BR',{minimumFractionDigits:1,maximumFractionDigits:1}),
  p:v=>Number(v).toLocaleString('pt-BR',{minimumFractionDigits:1,maximumFractionDigits:1})+'%',
  brl:v=>'R$ '+Number(v).toLocaleString('pt-BR',{maximumFractionDigits:0}),brl2:v=>'R$ '+Number(v).toLocaleString('pt-BR',{minimumFractionDigits:2,maximumFractionDigits:2}),
  k:v=>v>=1e6?(v/1e6).toLocaleString('pt-BR',{maximumFractionDigits:1})+' mi':v>=1e3?(v/1e3).toLocaleString('pt-BR',{maximumFractionDigits:0})+' mil':String(v),
  d:s=>s.split('-').reverse().join('/'),delta:(a,b)=>b?+(((a-b)/b)*100).toFixed(1):0};
window.WC={hoje,iso,dias,horas,calor,regioes,motoristas,clientes,meses,previsao,rotas,ocorrencias,pedidos,servicos,alertas,kpis,f,REGIOES,CLIENTES,DIAS,MESES,ult,ant,soma,
  atualizado:new Date().toLocaleString('pt-BR',{dateStyle:'short',timeStyle:'short'})};
})();
