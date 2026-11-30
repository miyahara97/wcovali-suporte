/* Validação de rota: envia a planilha de coleta (modelo "COLETA GERAL"), confere os dados e mostra no mapa.
   O arquivo é lido só no navegador. Só os CEPs são consultados (AwesomeAPI/BrasilAPI) para achar as coordenadas. */
(()=>{
const {esc}=WCH,dec=new TextDecoder(),GK='wc_geo';
const st={rows:[],nome:'',geo:{},busy:false,total:0,feito:0,motorista:''};
try{const g=JSON.parse(localStorage.getItem(GK))||{};for(const c in g)if(g[c])st.geo[c]=g[c]}catch(e){}
const salva=()=>{try{const g={};for(const c in st.geo)if(st.geo[c])g[c]=st.geo[c];localStorage.setItem(GK,JSON.stringify(g))}catch(e){}};
const norm=s=>String(s||'').split('|')[0].normalize('NFD').replace(/[̀-ͯ]/g,'').trim().toUpperCase();
const cepOf=v=>{const d=String(v||'').replace(/\D/g,'');return d.length===8?d:''};
const semMot=m=>!m||/^(#N\/A|-|—|N\/A|SEM.*)$/i.test(String(m).trim());
const cor=i=>`hsl(${Math.round(i*137.508)%360} 70% 48%)`;

/* ---- leitor de .xlsx (zip + XML), sem biblioteca ---- */
async function zipLe(buf){const dv=new DataView(buf),u=new Uint8Array(buf);let e=u.length-22;while(e>=0&&dv.getUint32(e,true)!==0x06054b50)e--;if(e<0)throw new Error('zip');
 const n=dv.getUint16(e+10,true);let p=dv.getUint32(e+16,true);const m={};
 for(let i=0;i<n;i++){const nl=dv.getUint16(p+28,true),xl=dv.getUint16(p+30,true),cl=dv.getUint16(p+32,true);m[dec.decode(u.subarray(p+46,p+46+nl))]={meth:dv.getUint16(p+10,true),csz:dv.getUint32(p+20,true),off:dv.getUint32(p+42,true)};p+=46+nl+xl+cl}
 return async nome=>{const f=m[nome];if(!f)return null;const o=f.off,d=u.subarray(o+30+dv.getUint16(o+26,true)+dv.getUint16(o+28,true));const c=d.subarray(0,f.csz);
  const raw=f.meth===0?c:new Uint8Array(await new Response(new Blob([c]).stream().pipeThrough(new DecompressionStream('deflate-raw'))).arrayBuffer());return dec.decode(raw)}}
const xml=s=>new DOMParser().parseFromString(s,'application/xml');
const col=r=>{let n=0;for(const ch of r.replace(/\d/g,''))n=n*26+ch.charCodeAt(0)-64;return n-1};
async function leXlsx(buf){const le=await zipLe(buf);
 const wb=xml(await le('xl/workbook.xml')),rel=xml(await le('xl/_rels/workbook.xml.rels'));
 const sh=wb.getElementsByTagName('sheet')[0],rid=sh.getAttribute('r:id')||sh.getAttributeNS('http://schemas.openxmlformats.org/officeDocument/2006/relationships','id');
 let alvo=[...rel.getElementsByTagName('Relationship')].find(r=>r.getAttribute('Id')===rid).getAttribute('Target').replace(/^\//,'');if(!alvo.startsWith('xl/'))alvo='xl/'+alvo;
 const ss=[];const sx=await le('xl/sharedStrings.xml');if(sx)for(const si of xml(sx).getElementsByTagName('si'))ss.push([...si.getElementsByTagName('t')].map(t=>t.textContent).join(''));
 const rows=[];for(const r of xml(await le(alvo)).getElementsByTagName('row')){const a=[];for(const c of r.getElementsByTagName('c')){const t=c.getAttribute('t'),v=c.getElementsByTagName('v')[0],i=c.getElementsByTagName('is')[0];
   a[col(c.getAttribute('r'))]=t==='s'&&v?ss[+v.textContent]:t==='inlineStr'&&i?i.textContent:v?v.textContent:''}rows.push(a)}
 return{nomeAba:sh.getAttribute('name'),rows}}

function prepara(rows){const h=(rows[0]||[]).map(norm),ix=k=>h.findIndex(x=>x===k);
 const I={mot:ix('MOTORISTA'),ven:ix('VENDEDOR'),id:ix('ID DO VENDEDOR'),end:ix('ENDERECO'),cid:ix('CIDADE'),bai:ix('BAIRRO'),cep:ix('CEP'),reg:ix('REGIAO'),pri:ix('TIPO PRIORIDADE'),hor:ix('HORARIO DA VISITA'),dia:ix('COLETA PREVISTA')};
 if(I.mot<0||I.ven<0||I.cep<0)throw new Error('Colunas MOTORISTA, VENDEDOR e CEP não encontradas. Use o modelo COLETA GERAL.');
 const g=(r,k)=>String(I[k]>=0?r[I[k]]??'':'').trim(),pt=s=>s.split('|')[0].trim();
 return rows.slice(1).filter(r=>r.some(x=>String(x||'').trim())).map((r,n)=>({n,dia:g(r,'dia'),id:g(r,'id'),mot:semMot(g(r,'mot'))?'':pt(g(r,'mot')).toUpperCase(),ven:g(r,'ven'),end:g(r,'end'),cid:g(r,'cid'),bai:g(r,'bai'),cep:cepOf(g(r,'cep')),cepRaw:g(r,'cep'),reg:g(r,'reg'),pri:pt(g(r,'pri')),hor:g(r,'hor')}))}

/* ---- análise ---- */
function analisa(base){const L=st.rows,porMot=new Map(),ids=new Map();
 for(const r of L){if(r.mot){if(!porMot.has(r.mot))porMot.set(r.mot,[]);porMot.get(r.mot).push(r)}if(r.id){if(!ids.has(r.id))ids.set(r.id,new Set());ids.get(r.id).add(r.mot||'(sem)')}}
 const media=L.length/Math.max(1,porMot.size),prob=[];
 const add=(tipo,r,det)=>prob.push({tipo,r,det});
 for(const r of L){if(!r.mot)add('Sem motorista',r,'Nenhum motorista atribuído');
  if(!r.cep)add('CEP inválido',r,'CEP "'+r.cepRaw+'" não tem 8 dígitos');
  else if(st.geo[r.cep]===null)add('CEP sem localização',r,'CEP '+r.cep+' não encontrado no mapa');
  if(r.id&&ids.get(r.id).size>1)add('Seller em 2+ motoristas',r,[...ids.get(r.id)].join(' / '));
  if(base&&r.id&&!base.has(r.id))add('Fora da base de sellers',r,'ID não existe na base cifrada')}
 const mots=[...porMot].map(([nome,rs])=>{const cids=[...new Set(rs.map(x=>x.cid).filter(Boolean))],regs=[...new Set(rs.map(x=>x.reg).filter(Boolean))];
  const a=[];if(rs.length>media*1.5)a.push('carga alta');if(rs.length<media*.5)a.push('carga baixa');if(cids.length>=4)a.push('rota dispersa ('+cids.length+' cidades)');
  return{nome,n:rs.length,cids,regs,a,cor:''}}).sort((x,y)=>y.n-x.n);
 mots.forEach((m,i)=>m.cor=cor(i));return{mots,prob,media}}

/* ---- geocodificação por CEP ---- */
async function achaUma(cep){try{const r=await fetch('https://cep.awesomeapi.com.br/json/'+cep);if(r.ok){const j=await r.json();if(j.lat&&j.lng)return[+j.lat,+j.lng]}}catch(e){}
 try{const r=await fetch('https://brasilapi.com.br/api/cep/v2/'+cep);if(r.ok){const c=(await r.json()).location?.coordinates;if(c&&c.latitude)return[+c.latitude,+c.longitude]}}catch(e){}return null}
const dorme=ms=>new Promise(r=>setTimeout(r,ms));
async function acha(cep){for(let t=0;t<4;t++){const g=await achaUma(cep);if(g)return g;await dorme(600*(t+1))}return null}
async function geocodifica(onTick){const fila=[...new Set(st.rows.map(r=>r.cep).filter(c=>c&&st.geo[c]===undefined))];st.total=fila.length;st.feito=0;st.busy=true;
 const w=async()=>{while(fila.length){const c=fila.shift();st.geo[c]=await acha(c);st.feito++;if(st.feito%8===0){salva();onTick()}}};
 await Promise.all([w(),w(),w()]);st.busy=false;salva();onTick()}

/* ---- tela ---- */
let mapa=null,camada=null,root=null,base=null;
function mount(el,S){root=el;base=S&&S.sellers?new Set(S.sellers.rows.map(r=>String(r[0]))):null;if(mapa){try{mapa.remove()}catch(e){}mapa=null}draw()}
function draw(){const R=root;if(!R||!document.body.contains(R))return;
 if(mapa){try{mapa.remove()}catch(e){}mapa=null}
 const up=`<section class="card g12"><header><div><h3>Enviar planilha de coleta</h3><p>Modelo COLETA GERAL (.xlsx). O arquivo é lido no seu navegador e não é enviado a servidor algum.</p></div></header>
 <label class="vr-drop" id="vr-dz" tabindex="0"><input type="file" id="vr-f" accept=".xlsx" hidden><b>${st.nome?esc(st.nome):'Clique aqui ou arraste a planilha'}</b><span>${st.nome?st.rows.length+' linhas lidas · clique para trocar':'Somente .xlsx · a primeira aba é usada'}</span></label><div class="msg" id="vr-msg" role="status"></div></section>`;
 if(!st.rows.length){R.innerHTML=`<div class="grid">${up}</div>`;liga();return}
 const A=analisa(base),L=st.rows,nGeo=L.filter(r=>st.geo[r.cep]).length,nSem=L.filter(r=>!r.mot).length,nCep=L.filter(r=>!r.cep).length;
 const k=(l,v,s,b)=>`<div class="card kpi"><small>${l}</small><b class="${b?'vr-bad':''}">${v}</b><div class="row"><span class="sub">${s}</span></div></div>`;
 const tipos={};A.prob.forEach(p=>tipos[p.tipo]=(tipos[p.tipo]||0)+1);
 R.innerHTML=`<div class="grid">${up}</div>
 <div class="kpis">${k('Coletas na planilha',L.length.toLocaleString('pt-BR'),'média de '+A.media.toFixed(0)+' por motorista')}${k('Motoristas',A.mots.length,'com sellers atribuídos')}${k('Sem motorista',nSem,'precisam de atribuição',nSem>0)}${k('CEP inválido',nCep,'não aparecem no mapa',nCep>0)}${k('No mapa',nGeo+' de '+L.length,st.busy?'localizando '+st.feito+'/'+st.total+'…':'posição aproximada pelo CEP')}</div>
 <div class="grid"><section class="card g12"><header><div><h3>Mapa das coletas</h3><p>Cada cor é um motorista. Posição aproximada pelo CEP.</p></div><select class="inp vr-sel" id="vr-m" aria-label="Filtrar motorista"><option value="">Todos os motoristas</option>${A.mots.map(m=>`<option value="${esc(m.nome)}" ${m.nome===st.motorista?'selected':''}>${esc(m.nome)} (${m.n})</option>`).join('')}</select></header>
 <div id="vr-map" role="img" aria-label="Mapa das coletas por motorista"></div></section>
 <section class="card g5"><header><div><h3>Motoristas</h3><p>Clique para ver só a rota dele no mapa</p></div></header><div class="tw vr-tw"><table><thead><tr><th>Motorista</th><th class="r">Sellers</th><th>Cidades</th><th>Atenção</th></tr></thead><tbody>${A.mots.map(m=>`<tr class="vr-mr" data-m="${esc(m.nome)}" tabindex="0"><td><i class="vr-dot" style="background:${m.cor}"></i><b>${esc(m.nome)}</b></td><td class="num r">${m.n}</td><td>${esc(m.cids.join(', '))}</td><td>${m.a.length?m.a.map(x=>`<span class="chip warn">${esc(x)}</span>`).join(' '):'<span class="chip ok">ok</span>'}</td></tr>`).join('')}</tbody></table></div></section>
 <section class="card g7"><header><div><h3>Pontos de atenção</h3><p>${A.prob.length?Object.entries(tipos).map(([t,n])=>esc(t)+': '+n).join(' · '):'Nenhum problema encontrado'}</p></div></header>${A.prob.length?`<div class="tw vr-tw"><table><thead><tr><th>Problema</th><th>Vendedor</th><th>Motorista</th><th>Detalhe</th></tr></thead><tbody>${A.prob.slice(0,300).map(p=>`<tr><td><span class="chip bad">${esc(p.tipo)}</span></td><td>${esc(p.r.ven)}</td><td>${esc(p.r.mot||'—')}</td><td>${esc(p.det)}</td></tr>`).join('')}</tbody></table></div>${A.prob.length>300?`<p class="vazio">Mostrando 300 de ${A.prob.length}.</p>`:''}`:'<p class="vazio">Tudo certo: todos os sellers têm motorista, CEP válido e aparecem no mapa.</p>'}</section></div>`;
 liga();desenhaMapa(A);
 R.querySelector('#vr-m').onchange=e=>{st.motorista=e.target.value;desenhaMapa(A)};
 R.querySelectorAll('.vr-mr').forEach(tr=>{const f=()=>{st.motorista=st.motorista===tr.dataset.m?'':tr.dataset.m;R.querySelector('#vr-m').value=st.motorista;desenhaMapa(A);R.querySelector('#vr-map').scrollIntoView({block:'nearest'})};tr.onclick=f;tr.onkeydown=e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();f()}}})}
function desenhaMapa(A){const el=root.querySelector('#vr-map');if(!el||typeof L==='undefined')return;
 if(!mapa){mapa=L.map(el,{scrollWheelZoom:false}).setView([-23.55,-46.4],10);L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png',{maxZoom:18,attribution:'© OpenStreetMap',referrerPolicy:'origin'}).addTo(mapa);camada=L.layerGroup().addTo(mapa)}
 camada.clearLayers();const corDe=Object.fromEntries(A.mots.map(m=>[m.nome,m.cor])),pts=[],vistos={};
 for(const r of st.rows){if(st.motorista&&r.mot!==st.motorista)continue;const g=st.geo[r.cep];if(!g)continue;const k=vistos[r.cep]=(vistos[r.cep]||0)+1,a=k*2.4,d=k>1?.00035*Math.sqrt(k):0;
  const ll=[g[0]+Math.sin(a)*d,g[1]+Math.cos(a)*d];pts.push(ll);
  L.circleMarker(ll,{radius:7,weight:2,color:'#fff',fillColor:corDe[r.mot]||'#888',fillOpacity:.95}).bindPopup(`<b>${esc(r.ven)}</b><br>Motorista: ${esc(r.mot||'sem motorista')}<br>${esc(r.end)}<br>${esc(r.bai)} · ${esc(r.cid)} · ${esc(r.cep)}`).addTo(camada)}
 if(pts.length)mapa.fitBounds(pts,{padding:[30,30],maxZoom:15});setTimeout(()=>mapa&&mapa.invalidateSize(),50)}
function liga(){const f=root.querySelector('#vr-f'),dz=root.querySelector('#vr-dz'),msg=root.querySelector('#vr-msg');
 const abre=async file=>{if(!file)return;msg.textContent='Lendo…';try{if(!/\.xlsx$/i.test(file.name))throw new Error('Envie um arquivo .xlsx.');const x=await leXlsx(await file.arrayBuffer());st.rows=prepara(x.rows);st.nome=file.name;st.motorista='';if(!st.rows.length)throw new Error('A planilha não tem linhas de dados.');draw();geocodifica(()=>{if(root&&document.body.contains(root))draw()})}catch(e){msg.textContent=e.message&&e.message.length<140?e.message:'Não consegui ler esta planilha. Use o modelo COLETA GERAL (.xlsx).'}};
 f.onchange=()=>abre(f.files[0]);dz.ondragover=e=>{e.preventDefault();dz.classList.add('on')};dz.ondragleave=()=>dz.classList.remove('on');dz.ondrop=e=>{e.preventDefault();dz.classList.remove('on');abre(e.dataTransfer.files[0])};
 dz.onkeydown=e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();f.click()}}}
window.WC_VR={mount};
})();
