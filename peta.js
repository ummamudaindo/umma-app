"use strict";
/* Peta Umma: data jalan dan tempat dari OpenStreetMap (ODbL), satu berkas per kota di folder aset.
   Semua koordinat dalam meter dari sudut barat laut wilayah layanan kotanya, ditambah off. */
let G=null;
/* Tiap kota punya petanya sendiri. off menggeser koordinat x supaya titik kota yang satu tidak pernah tertukar dengan kota lain;
   batas ini harus sama dengan privat.kota_titik dan privat.di_wilayah di Supabase. */
const KOTA={
 banda:{n:'Banda Aceh',f:'aset/peta.json',lat:5.592,lon:95.305,cos:5.565,off:0,x:9200,y:6300,v:[7150,2050,.13],lihat:[[900,3700],[7700,1300]],hub:[1351,4244],plat:'BL 1234 AB',awal:['Universitas Syiah Kuala','UIN Ar-Raniry','Masjid Raya Baiturrahman']},
 pekanbaru:{n:'Pekanbaru',f:'aset/peta-pekanbaru.json',lat:.545,lon:101.335,cos:.4875,off:100000,x:15900,y:13000,v:[5100,7500,.11],lihat:[[2300,9000],[6500,6300]],hub:[5900,8200],plat:'BM 1234 AB',awal:['Universitas Riau (UNRI), Bina Widya','UIN Sultan Syarif Kasim (UIN Suska)','Universitas Islam Riau (UIR)']},
 jambi:{n:'Jambi',f:'aset/peta-jambi.json',lat:-1.575,lon:103.49,cos:1.62,off:200000,x:19200,y:10250,v:[3194,4088,.11],lihat:[[1800,4600],[4800,3200]],hub:[12600,4300],plat:'BH 1234 AB',awal:['Universitas Jambi (UNJA), Mendalo','UIN Sulthan Thaha Saifuddin','Universitas Batanghari']}};
let kota='banda';
const kotaDari=x=>x<50000?'banda':x<150000?'pekanbaru':'jambi';
const kx=q=>111320*Math.cos(q.cos*Math.PI/180),KY=110600;
const keXY=(lat,lon)=>{const q=KOTA[kota];return{x:q.off+Math.round((lon-q.lon)*kx(q)),y:Math.round((q.lat-lat)*KY)}};
const keLatLon=(x,y)=>{const q=KOTA[kotaDari(x)];return(q.lat-y/KY).toFixed(6)+','+(q.lon+(x-q.off)/kx(q)).toFixed(6)};
const diWilayah=p=>{const q=KOTA[kota],x=p.x-q.off;return x>-300&&x<q.x&&p.y>-300&&p.y<q.y};
const kmt=m=>(m/1000).toLocaleString('id-ID',{maximumFractionDigits:1,minimumFractionDigits:1})+' km';
/* jalan dibagi per petak 1,5 km supaya menggeser peta kota besar tetap ringan di HP */
const PETAK=1500,petak=()=>({m:new Map(),all:new Path2D()});
function build(J,k){
 const o=KOTA[k].off,id=new Map(),X=[],Y=[],A=[],R=[],roads=[petak(),petak(),petak()],named=[];
 const node=(x,y)=>{const k=x*1e5+y;let i=id.get(k);if(i===undefined){i=X.length;id.set(k,i);X.push(x);Y.push(y);A.push([]);R.push([])}return i};
 for(const w of J.w){let x=o,y=0,q=-1;const L=[];for(let i=3;i<w.length;i+=2){x+=w[i];y+=w[i+1];const n=node(x,y);L.push(x,y);
   if(q>=0&&q!==n){const d=Math.hypot(X[q]-x,Y[q]-y);if(w[1]>=0){A[q].push(n,d);R[n].push(q,d)}if(w[1]<=0){A[n].push(q,d);R[q].push(n,d)}}
   q=n}
  let a=1e9,b=1e9,c=-1e9,d=-1e9;for(let i=0;i<L.length;i+=2){a=Math.min(a,L[i]);c=Math.max(c,L[i]);b=Math.min(b,L[i+1]);d=Math.max(d,L[i+1])}
  const r=roads[w[0]];let t=r.all;if(c-a<PETAK&&d-b<PETAK){const h=Math.floor((a+c)/2/PETAK)+','+Math.floor((b+d)/2/PETAK);t=r.m.get(h);if(!t)r.m.set(h,t=new Path2D())}
  for(let i=0;i<L.length;i+=2)i?t.lineTo(L[i],L[i+1]):t.moveTo(L[i],L[i+1]);
  if(w[2]>=0)named.push([J.n[w[2]],L])}
 const poly=(L,close)=>{const p=new Path2D();for(const g of L){for(let i=0;i<g.length;i+=2)i?p.lineTo(g[i]+o,g[i+1]):p.moveTo(g[i]+o,g[i+1]);if(close)p.closePath()}return p};
 const Pt=J.p.map(p=>[p[0],p[1]+o,p[2],p[3]]);
 G={X,Y,A,R,roads,named,water:poly(J.water,1),riv:poly(J.riv),P:Pt,ok:null};
 const hub=near(KOTA[k].hub[0]+o,KOTA[k].hub[1]),a=dij(hub,A).D,b=dij(hub,R).D;G.ok=X.map((_,i)=>a[i]<1e9&&b[i]<1e9);
 const seen=new Map();for(const [n,L] of named){const c=seen.get(n);if(!c||L.length>c.length)seen.set(n,L)}
 G.S=[...Pt.map(p=>({n:p[0],x:p[1],y:p[2],k:p[3]})),...[...seen].map(([n,L])=>{const i=L.length>>2<<1;return{n,x:L[i],y:L[i+1],k:'Jalan'}})];
 return G;
}
function near(x,y){let b=1e18,j=0;for(let i=0;i<G.X.length;i++){if(G.ok&&!G.ok[i])continue;const d=(G.X[i]-x)**2+(G.Y[i]-y)**2;if(d<b){b=d;j=i}}return j}
function dij(s,E,t=-1){const D=new Float64Array(G.X.length).fill(1e18),V=new Int32Array(G.X.length).fill(-1),H=[[0,s]];D[s]=0;
 while(H.length){const [d,u]=H[0],l=H.pop();if(H.length){let i=0;for(;;){let c=2*i+1;if(c>=H.length)break;if(c+1<H.length&&H[c+1][0]<H[c][0])c++;if(H[c][0]>=l[0])break;H[i]=H[c];i=c}H[i]=l}
  if(d>D[u])continue;if(u===t)break;const e=E[u];
  for(let k=0;k<e.length;k+=2){const v=e[k],n=d+e[k+1];if(n<D[v]){D[v]=n;V[v]=u;let i=H.length;H.push(0);while(i){const p=(i-1)>>1;if(H[p][0]<=n)break;H[i]=H[p];i=p}H[i]=[n,v]}}}
 return{D,V}}
function way(a,b){const s=near(a.x,a.y),t=near(b.x,b.y),r=dij(s,G.A,t),L=[];for(let u=t;u>=0;u=r.V[u])L.push([G.X[u],G.Y[u]]);L.reverse();
 return{L:[[a.x,a.y],...L,[b.x,b.y]],m:Math.round(r.D[t]+Math.hypot(a.x-G.X[s],a.y-G.Y[s])+Math.hypot(b.x-G.X[t],b.y-G.Y[t]))}}
const rc=new Map();const path=(a,b)=>{if(!G||kotaDari(a.x)!==kota||kotaDari(b.x)!==kota)return{L:[[a.x,a.y],[b.x,b.y]],m:0};const k=[a.x,a.y,b.x,b.y].join();if(!rc.has(k))rc.set(k,way(a,b));return rc.get(k)};
function label(x,y){let b=1e9,n='';for(const p of G.P){const d=Math.hypot(p[1]-x,p[2]-y);if(d<b){b=d;n=p[0]}}if(b<25)return n;if(b<120)return'Dekat '+n;
 let c=1e9,m='';for(const [q,L] of G.named)for(let i=0;i<L.length;i+=2){const d=Math.hypot(L[i]-x,L[i+1]-y);if(d<c){c=d;m=q}}return c<200?m:b<1000?'Dekat '+n:'Titik di peta'}
/* menggambar: v={x,y,k} pusat dan piksel per meter */
function paint(c,v,rs,ps){const w=c.clientWidth,h=c.clientHeight,r=devicePixelRatio||1;if(!w||!G)return;if(c.width!==Math.round(w*r)||c.height!==Math.round(h*r)){c.width=Math.round(w*r);c.height=Math.round(h*r)}
 const g=c.getContext('2d'),k=v.k;g.setTransform(1,0,0,1,0,0);g.fillStyle='#f3ece6';g.fillRect(0,0,c.width,c.height);
 g.setTransform(r*k,0,0,r*k,r*(w/2-v.x*k),r*(h/2-v.y*k));g.lineJoin=g.lineCap='round';
 const st=(p,col,px)=>{g.strokeStyle=col;g.lineWidth=px/k;g.stroke(p)};
 g.fillStyle='#a9d3e6';g.fill(G.water);st(G.riv,'#a9d3e6',Math.max(2,30*k));
 const gx=w/2/k+PETAK/2,gy=h/2/k+PETAK/2,sr=(r,col,px)=>{for(const[h,p]of r.m){const[a,b]=h.split(',').map(Number);if(Math.abs((a+.5)*PETAK-v.x)<gx+PETAK/2&&Math.abs((b+.5)*PETAK-v.y)<gy+PETAK/2)st(p,col,px)}st(r.all,col,px)};
 const z=Math.max(1,k*9);if(k>.035)sr(G.roads[2],'#fff',Math.max(.8,z*.8));sr(G.roads[1],'#d9b9c4',z*1.3+1.2);sr(G.roads[1],'#fff',z*1.3);sr(G.roads[0],'#d99a35',z*1.8+1.4);sr(G.roads[0],'#ffd67a',z*1.8);
 for(const o of rs){const p=new Path2D();o.L.forEach((q,i)=>i?p.lineTo(...q):p.moveTo(...q));st(p,'#fff',8);st(p,o.c||'#a3195b',5)}
 g.setTransform(r,0,0,r,0,0);const T=(x,y)=>[(x-v.x)*k+w/2,(y-v.y)*k+h/2],box=ps.map(p=>{const [x,y]=T(p.x,p.y);return[x-16,y-36,x+16,y+4]});
 g.font='600 13px "Plus Jakarta Sans",system-ui,sans-serif';g.textAlign='center';g.lineWidth=3;g.strokeStyle='#fffc';g.fillStyle='#5a3a48';
 const big=/Kampus|Rumah sakit|Mal|Pasar/;let n=0;
 for(const big1 of[1,0]){if(!big1&&k<.16)break;for(const p of G.P){if(big.test(p[3])!=big1&&!(big1&&p[0]==='Masjid Raya Baiturrahman'))continue;const [x,y]=T(p[1],p[2]);if(x<0||y<0||x>w||y>h||n>40)continue;const t=p[0].length>26?p[0].slice(0,25)+'…':p[0],m=g.measureText(t).width/2+4,b=[x-m,y-6,x+m,y+22];
  if(b[0]<0||b[2]>w||box.some(q=>q[0]<b[2]&&q[2]>b[0]&&q[1]<b[3]&&q[3]>b[1]))continue;box.push(b);n++;g.beginPath();g.arc(x,y,3,0,7);g.fill();g.strokeText(t,x,y+17);g.fillText(t,x,y+17)}}
 for(const p of ps){const [x,y]=T(p.x,p.y);g.fillStyle=p.c;g.strokeStyle='#fff';g.lineWidth=2;g.beginPath();g.moveTo(x,y);g.lineTo(x-9,y-14);g.arc(x,y-21,12,2.4,.74);g.closePath();g.fill();g.stroke();g.fillStyle=p.i||'#fff';g.font='800 13px sans-serif';g.fillText(p.t,x,y-16)}}
function fit(c,L,pad=44){let a=1e9,b=1e9,x=-1e9,y=-1e9;for(const [p,q] of L){a=Math.min(a,p);b=Math.min(b,q);x=Math.max(x,p);y=Math.max(y,q)}const w=c.clientWidth||300,h=c.clientHeight||200;
 return{x:(a+x)/2,y:(b+y)/2-8/Math.max(.02,(h-2*pad)/(y-b+1)),k:Math.min(.35,Math.max(.02,Math.min((w-2*pad)/(x-a+1),(h-2*pad)/(y-b+1))))}}
function mk(el,tap){const c=el.querySelector('canvas'),m={c,v:{x:KOTA[kota].off+KOTA[kota].v[0],y:KOTA[kota].v[1],k:KOTA[kota].v[2]},rs:[],ps:[]},at=new Map();let mv=0,q=0;
 m.draw=()=>{if(!q)q=requestAnimationFrame(()=>{q=0;paint(c,m.v,m.rs,m.ps)})};
 const zoom=(f,x=c.clientWidth/2,y=c.clientHeight/2)=>{const v=m.v,k=Math.min(1.2,Math.max(.03,v.k*f)),dx=x-c.clientWidth/2,dy=y-c.clientHeight/2;v.x+=dx/v.k-dx/k;v.y+=dy/v.k-dy/k;v.k=k;m.draw()};
 const [a,b]=el.querySelectorAll('.z button');a.onclick=()=>zoom(1.6);b.onclick=()=>zoom(1/1.6);
 c.onpointerdown=e=>{c.setPointerCapture(e.pointerId);if(!at.size)mv=0;at.set(e.pointerId,[e.offsetX,e.offsetY])};
 c.onpointermove=e=>{const o=at.get(e.pointerId);if(!o)return;const n=[e.offsetX,e.offsetY];
  if(at.size===1){const d=Math.hypot(n[0]-o[0],n[1]-o[1]);if(mv+d<5&&!m.go){return}m.go=1;mv+=d;m.v.x-=(n[0]-o[0])/m.v.k;m.v.y-=(n[1]-o[1])/m.v.k;m.draw()}
  else{const z=[...at].find(p=>p[0]!==e.pointerId)[1];zoom(Math.hypot(n[0]-z[0],n[1]-z[1])/(Math.hypot(o[0]-z[0],o[1]-z[1])||1),z[0],z[1]);mv=99}
  at.set(e.pointerId,n)};
 c.onpointerup=e=>{if(at.delete(e.pointerId)&&!at.size){if(!m.go&&mv<5&&tap)tap((e.offsetX-c.clientWidth/2)/m.v.k+m.v.x,(e.offsetY-c.clientHeight/2)/m.v.k+m.v.y);m.go=0}};
 c.onpointercancel=e=>{at.delete(e.pointerId);m.go=0};
 c.addEventListener('wheel',e=>{if(!e.ctrlKey&&document.activeElement!==c&&el.dataset.halaman)return;e.preventDefault();zoom(e.deltaY<0?1.2:1/1.2,e.offsetX,e.offsetY)},{passive:false});
 const ro=new ResizeObserver(()=>{if(m.need&&c.clientWidth){m.v=fit(c,m.need);m.need=null}m.draw()});ro.observe(c);
 m.fit=L=>{if(c.clientWidth)m.v=fit(c,L);else m.need=L;m.draw()};return m}
const AB=(a,b)=>[a&&{...a,t:'A',c:'#1d6b57'},b&&{...b,t:'B',c:'#a3195b'}].filter(Boolean);
