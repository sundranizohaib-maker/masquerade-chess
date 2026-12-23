// The rules and the computer player, shared by the page and the server.
// Squares 0 to 63, a8 is 0 and h1 is 63. Pieces: 1 pawn, 2 knight, 3 bishop, 4 rook, 5 queen, 6 king; Black is negative.
const HOME=[-4,-2,-3,-5,-6,-3,-2,-4,-1,-1,-1,-1,-1,-1,-1,-1,...Array(32).fill(0),1,1,1,1,1,1,1,1,4,2,3,5,6,3,2,4];
const KN=[[1,2],[2,1],[-1,2],[-2,1],[1,-2],[2,-1],[-1,-2],[-2,-1]],DG=[[1,1],[1,-1],[-1,1],[-1,-1]],ST=[[1,0],[-1,0],[0,1],[0,-1]],AL=[...DG,...ST];
const rays=ds=>Array.from({length:64},(_,s)=>ds.map(([a,b])=>{const o=[];let r=(s>>3)+a,f=(s&7)+b;while(r>=0&&r<8&&f>=0&&f<8){o.push(r*8+f);r+=a;f+=b}return o}).filter(o=>o.length));
const near=ds=>rays(ds).map(l=>l.map(o=>o[0]));
const RD=rays(DG),RS=rays(ST),RA=rays(AL),NN=near(KN),NK=near(AL);
const CR=new Uint8Array(64).fill(15);CR[60]=12;CR[63]=14;CR[56]=13;CR[4]=3;CR[7]=11;CR[0]=7; // 1 K, 2 Q, 4 k, 8 q
const attacked=(b,s,by)=>{ // is square s attacked by side by
  const r=s>>3,f=s&7,pr=r+by;
  if(pr>=0&&pr<8&&((f>0&&b[pr*8+f-1]===by)||(f<7&&b[pr*8+f+1]===by)))return true;
  for(const t of NN[s])if(b[t]===2*by)return true;
  for(const t of NK[s])if(b[t]===6*by)return true;
  for(const o of RD[s])for(const t of o)if(b[t]){if(b[t]===3*by||b[t]===5*by)return true;break}
  for(const o of RS[s])for(const t of o)if(b[t]){if(b[t]===4*by||b[t]===5*by)return true;break}
  return false};
const kingOf=(b,t)=>b.indexOf(6*t),inCheck=(S,t=S.t)=>attacked(S.b,kingOf(S.b,t),-t);
const pseudo=(S,caps)=>{
  const {b,t}=S,out=[],add=(a,z)=>out.push(a|z<<6);
  for(let s=0;s<64;s++){const p=b[s]*t;if(p<=0)continue;
    if(p===1){const r=s>>3,f=s&7,z=s-8*t,last=t>0?0:7,pw=(a,z)=>{if(z>>3===last)for(let q=5;q>1;q--)out.push(a|z<<6|q<<12);else add(a,z)};
      if(z<0||z>63)continue;
      if(!b[z]&&(!caps||z>>3===last)){pw(s,z);if(!caps&&r===(t>0?6:1)&&!b[z-8*t])add(s,z-8*t)}
      if(f>0&&(b[z-1]*t<0||z-1===S.e))pw(s,z-1);if(f<7&&(b[z+1]*t<0||z+1===S.e))pw(s,z+1)}
    else if(p===2||p===6){for(const z of(p===2?NN:NK)[s])if(caps?b[z]*t<0:b[z]*t<=0)add(s,z);
      if(p===6&&!caps){const k=t>0?S.c&1:S.c&4,q=t>0?S.c&2:S.c&8;
        if((k||q)&&!attacked(b,s,-t)){if(k&&!b[s+1]&&!b[s+2]&&!attacked(b,s+1,-t))add(s,s+2);if(q&&!b[s-1]&&!b[s-2]&&!b[s-3]&&!attacked(b,s-1,-t))add(s,s-2)}}}
    else for(const o of(p===3?RD:p===4?RS:RA)[s])for(const z of o){if(b[z]*t>0)break;if(b[z]||!caps)add(s,z);if(b[z])break}}
  return out};
const make=(S,m)=>{const {b,t}=S,a=m&63,z=m>>6&63,q=m>>12,p=b[a],u={p,x:b[z],a,z,c:S.c,e:S.e,h:S.h,ep:-1,rk:0};
  b[a]=0;b[z]=q?q*t:p;
  if(p===t&&z===S.e){u.ep=z+8*t;b[u.ep]=0}
  if(p===6*t&&Math.abs(z-a)===2){const [i,j]=z>a?[z+1,z-1]:[z-2,z+1];b[j]=b[i];b[i]=0;u.rk=1}
  S.c&=CR[a]&CR[z];S.e=p===t&&Math.abs(z-a)===16?(a+z)/2:-1;S.h=p===t||u.x?0:S.h+1;S.t=-t;return u};
const unmake=(S,u)=>{const b=S.b,t=S.t=-S.t;b[u.a]=u.p;b[u.z]=u.x;if(u.ep>=0)b[u.ep]=-t;
  if(u.rk){const [i,j]=u.z>u.a?[u.z+1,u.z-1]:[u.z-2,u.z+1];b[i]=b[j];b[j]=0}S.c=u.c;S.e=u.e;S.h=u.h};
const legal=S=>pseudo(S).filter(m=>{const u=make(S,m),ok=!inCheck(S,-S.t);unmake(S,u);return ok});
const VAL=[0,100,320,330,500,900,0];
const PST=(()=>{const T=[null];for(let k=1;k<7;k++)T.push(Array.from({length:64},(_,s)=>{const r=s>>3,f=s&7,c=3.5-Math.max(Math.abs(f-3.5),Math.abs(r-3.5)),fc=3.5-Math.abs(f-3.5);
  return k===1?(r===0?0:(6-r)*7+(r<6?fc*5:fc>2?-12:4)):k===2?c*14-28+(r===7?-8:0):k===3?c*7-8+(r===7?-6:0):k===4?(r===1?18:0)+fc*2:k===5?c*4-6:0}));return T})();
const evalu=S=>{const b=S.b;let v=0,big=0;const K=[0,0];
  for(let s=0;s<64;s++){const p=b[s];if(!p)continue;if(p>0){if(p===6)K[0]=s;else v+=VAL[p]+PST[p][s];if(p>1&&p<6)big+=VAL[p]}else{if(p===-6)K[1]=s^56;else v-=VAL[-p]+PST[-p][s^56];if(p<-1&&p>-6)big+=VAL[-p]}}
  K.forEach((s,i)=>{const r=s>>3,f=s&7,c=3.5-Math.max(Math.abs(f-3.5),Math.abs(r-3.5)),w=Math.min(1,big/5000);let k=w*((r-7)*22+(f>5||f<3?22:0))+(1-w)*c*12;
    if(w>.4)for(const z of NK[i?s^56:s])if(b[z]===(i?-1:1))k+=7;v+=i?-k:k});
  return v*S.t};
let end=0,nodes=0;class Out extends Error{}
const order=(S,l,h)=>{const b=S.b,g=m=>m===h?1e6:(b[m>>6&63]?VAL[Math.abs(b[m>>6&63])]*10-VAL[Math.abs(b[m&63])]+1000:0)+(m>>12)*100;return l.map(m=>[g(m),m]).sort((x,y)=>y[0]-x[0]).map(x=>x[1])};
const quiet=(S,a,z,d=0)=>{let v=evalu(S);if(v>=z||d>7)return v;if(v>a)a=v;
  for(const m of order(S,pseudo(S,true))){const u=make(S,m);if(inCheck(S,-S.t)){unmake(S,u);continue}const w=-quiet(S,-z,-a,d+1);unmake(S,u);if(w>=z)return w;if(w>a)a=w}return a};
const seek=(S,d,a,z,ply)=>{if(!(++nodes&255)&&Date.now()>end)throw new Out;const ch=inCheck(S);if(ch)d++;if(d<=0)return quiet(S,a,z);if(S.h>99)return 0;let any=false;
  for(const m of order(S,pseudo(S))){const u=make(S,m);if(inCheck(S,-S.t)){unmake(S,u);continue}any=true;let w;try{w=-seek(S,d-1,-z,-a,ply+1)}finally{unmake(S,u)}if(w>=z)return w;if(w>a)a=w}
  return any?a:ch?ply-1e5:0};
const LV={easy:[1,150,130],medium:[3,700,25],hard:[9,1500,0]};
const think=(S,level,seen={},roots,limit=1e9)=>{const [deep,ms,noise]=LV[level];end=Date.now()+Math.min(ms,limit);let l=order(S,roots||legal(S)),best=l[0];
  try{for(let d=1;d<=deep;d++){let a=-1e6,top=null;const sc=[];
    for(const m of l){const u=make(S,m),rep=seen[key(S)]||0;let w;try{w=rep?-15:-seek(S,d-1,-1e6,noise?1e6:-a,1)}finally{unmake(S,u)}w+=noise?(Math.random()-.5)*noise:0;sc.push([w,m]);if(w>a){a=w;top=m}}
    best=top;l=[top,...sc.filter(x=>x[1]!==top).sort((x,y)=>y[0]-x[0]).map(x=>x[1])];if(Math.abs(a)>9e4)break}}catch(e){if(!(e instanceof Out))throw e}
  return best};
const key=S=>S.b.join("")+S.t+S.c+S.e;
// The start: each side has a swap [square, square] or null
const setup=(w,k)=>{const b=Int8Array.from(HOME);for(const s of[w,k])if(s)[b[s[0]],b[s[1]]]=[b[s[1]],b[s[0]]];
  const S={b,t:1,c:0,e:-1,h:0};if(b[60]===6){if(b[63]===4)S.c|=1;if(b[56]===4)S.c|=2}if(b[4]===-6){if(b[7]===-4)S.c|=4;if(b[0]===-4)S.c|=8}
  if(inCheck(S,-1))S.t=-1;return S};
const canSwap=(a,z)=>a!==z&&HOME[a]*HOME[z]>0&&HOME[a]!==HOME[z];
const cpuSwap=(side,level)=>{const o=side>0?56:0,q=side>0?48:8;
  const good=[[1,2],[5,6],[1,5],[2,6],[0,1],[6,7],[3,2],[3,1]].map(([a,z])=>[o+a,o+z]).concat([[o+1,q+2],[o+6,q+5],[o+1,q+3],[o+2,q+1],[o+5,q+6]]);
  const wild=[[o+3,q+3],[o,q],[o+7,q+7],[o+4,o+6],[o+4,o+2]],l=level==="hard"?good:good.concat(wild);return l[Math.floor(Math.random()*l.length)]};
// What the other side sees: each hidden piece looks like the one that normally stands on its first square, wherever it goes.
// A hidden pair is {at: [square, square], as: [look, look]}
const hide=w=>w&&{at:[...w],as:w.map(s=>HOME[s])};
const veil=(b,pairs)=>{const v=Int8Array.from(b);for(const p of pairs)if(p)p.at.forEach((s,i)=>v[s]=p.as[i]);return v};
const name=s=>"abcdefgh"[s&7]+(8-(s>>3));
const san=(S,m)=>{const a=m&63,z=m>>6&63,p=Math.abs(S.b[a]),x=S.b[z]||(p===1&&z===S.e),all=legal(S);let s;
  if(p===6&&Math.abs(z-a)===2)s=z>a?"O-O":"O-O-O";
  else{s=p===1?(x?name(a)[0]:""):" NBRQK"[p-1];if(p>1){const o=all.filter(n=>n!==m&&(n>>6&63)===z&&S.b[n&63]===S.b[a]).map(n=>n&63);if(o.length)s+=!o.some(q=>(q&7)===(a&7))?name(a)[0]:!o.some(q=>q>>3===a>>3)?name(a)[1]:name(a)}s+=(x?"x":"")+name(z);if(m>>12)s+="="+" NBRQK"[(m>>12)-1]}
  const u=make(S,m);if(inCheck(S))s+=legal(S).length?"+":"#";unmake(S,u);return s};
const result=(S,seen)=>{if(!legal(S).length)return inCheck(S)?{win:-S.t,why:"Checkmate"}:{win:0,why:"Stalemate"};
  if(S.h>=100)return{win:0,why:"50 moves without a capture or pawn move"};if(seen[key(S)]>=3)return{win:0,why:"The same position came up three times"};
  const l=[...S.b].filter(p=>p&&Math.abs(p)<6).map(Math.abs);if(!l.length||(l.length===1&&(l[0]===2||l[0]===3)))return{win:0,why:"Not enough pieces to checkmate"};return null};

const who=t=>t>0?"White":"Black";
const few=l=>!l.length||(l.length===1&&(l[0]===2||l[0]===3));
// Plays a game through from its swaps and moves. Knows every secret, so never send this to a player: use `sight`.
const replay=({play,sw,sb,moves,flag,over})=>{
  const S=setup(sw,sb),first=S.t,seen={},log=[],took={1:[],"-1":[]},hid=play?{1:hide(sw),"-1":hide(sb)}:{1:null,"-1":null};let off=[];
  const mk=new Set([...(sw||[]),...(sb||[])]);seen[key(S)]=1;
  for(const m of moves){const a=m&63,z=m>>6&63,t=S.t;off=[];const h=hid[t],n=h?h.at.indexOf(a):-1,real=san(S,m);
    // To the other side the log names a piece by its looks. It also leaves out which of two like pieces moved, as that could expose a disguise
    const k=n<0?Math.abs(S.b[a]):Math.abs(h.as[n]),x0=S.b[z]||(Math.abs(S.b[a])===1&&z===S.e);
    log.push({t,real,look:n<0&&(k===1||real[0]==="O")?real:(k===1?(x0?name(a)[0]:""):" NBRQK"[k-1])+(x0?"x":"")+name(z)+(/[+#]$/.exec(real)?.[0]||"")});
    const u=make(S,m),gone=u.ep>=0?u.ep:u.x?z:-1;if(n>=0)h.at[n]=z;
    if(gone>=0&&hid[-t]?.at.includes(gone)){hid[-t]=null;off.push(-t)}if(u.ep>=0)mk.delete(u.ep);const x=u.ep>=0?1:Math.abs(u.x);if(x)took[-S.t].push(x*S.t);
    mk.delete(z);if(mk.delete(a))mk.add(z);if(u.rk){const [i,j]=z>a?[z+1,z-1]:[z-2,z+1];if(mk.delete(i))mk.add(j)}seen[key(S)]=(seen[key(S)]||0)+1}
  const only=t=>[...S.b].filter(p=>p*t>0&&p!==6*t).map(Math.abs);
  const end=!play?null:over||result(S,seen)||(flag?few(only(-flag))?{win:0,why:who(flag)+" ran out of time, but "+who(-flag)+" doesn't have enough pieces to checkmate"}:{win:-flag,why:who(flag)+" ran out of time"}:null);
  if(end)for(const t of[1,-1])if(hid[t]){hid[t]=null;off.push(t)}
  // open: this side's secret is out. While it isn't, nothing may show whether there was a swap at all
  const open={1:!!end||!!sw&&!hid[1],"-1":!!end||!!sb&&!hid[-1]};
  return{S,seen,log,took,mk,first,end,hid,off,open,play}};
// The same position as the player `eye` may see it.
const sight=(R,eye)=>{const {S,hid,open}=R,pairs=[1,-1].map(t=>t===eye?null:hid[t]),view=veil(S.b,pairs),mk=new Set(R.mk),chk=R.play&&inCheck(S);
  for(const p of pairs)if(p)for(const q of p.at)mk.delete(q);
  return{eye,view,mk,log:R.log.map(l=>l.t!==eye&&!open[l.t]?l.look:l.real),legal:R.play&&!R.end&&S.t===eye?legal(S):[],chk,
    ck:chk&&(S.t===eye||open[S.t])?kingOf(S.b,S.t):-1,sly:chk&&S.t===eye&&!attacked(view,kingOf(S.b,S.t),-S.t)}};
export{HOME,VAL,setup,legal,pseudo,make,inCheck,key,think,canSwap,cpuSwap,name,who,replay,sight};
