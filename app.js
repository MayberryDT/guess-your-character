// The online game: signs people in, keeps the room in shared storage, and draws it on every screen.
import { C, T, W, EMO, match, norm, from, setOurs, OURS } from './deck.js';
import { acts, newRoom, lim, slug, sees, inRound, openSeats, pickTarget, tally, themeKeys, themeText, freshen } from './engine.js';

const esc=s=>String(s??'').replace(/[&<>"']/g,c=>'&#'+c.charCodeAt(0)+';');
const app=document.getElementById('app');
const mem={get(k){try{return localStorage.getItem(k)}catch{return null}},set(k,v){try{localStorage.setItem(k,v)}catch{}}};
// S: what this screen is doing. R: what the room is doing (null until we are in one).
const S={name:mem.get('gyc-name')||'',join:'',code:'',err:'',sheet:'',draft:'',mute:mem.get('gyc-mute')==='1',cat:'',hpicks:{},hi:0,hstep:'cat',who:null,add:'',naming:false,hideMe:mem.get('gyc-hideme')==='1',filter:'',ours:null,...(self.claude?.hot?.data||{})};
let R=null,roomPics={};

// ---- animation and sound
const calm=matchMedia('(prefers-reduced-motion:reduce)').matches,wait=ms=>new Promise(r=>setTimeout(r,calm?0:ms)),$=q=>document.querySelector(q);

// Sound: everything is synthesised, nothing to download.
let ac;
const tone=(f,t=0,d=.15,type='square',to=f,v=.09)=>{if(S.mute)return;try{ac??=new AudioContext();if(ac.state=='suspended')ac.resume();const o=ac.createOscillator(),g=ac.createGain(),n=ac.currentTime+t;o.type=type;o.frequency.setValueAtTime(f,n);o.frequency.exponentialRampToValueAtTime(to,n+d);g.gain.setValueAtTime(v,n);g.gain.exponentialRampToValueAtTime(.001,n+d);o.connect(g).connect(ac.destination);o.start(n);o.stop(n+d)}catch{}};
const snd={tap:()=>tone(520,0,.06,'triangle',760),y:()=>{tone(523,0,.1);tone(784,.1,.2)},n:()=>{tone(220,0,.14,'sawtooth');tone(150,.14,.28,'sawtooth',110)},s:()=>tone(330,0,.4,'triangle',450,.14),slap:()=>{tone(170,0,.16,'triangle',45,.35);tone(900,0,.03)},whoosh:()=>tone(140,0,.4,'sine',520,.1),honk:()=>{tone(300,0,.11,'sawtooth',340);tone(230,.13,.18,'sawtooth',210)},win:()=>{for(let i=0;i<12;i++)tone(110,i*.05,.04,'triangle',90,.16);[523,523,523,698,880].forEach((f,i)=>tone(f,.65+i*.13,i>3?.6:.12))},sad:()=>[392,370,349,294].forEach((f,i)=>tone(f,i*.32,i>2?.8:.3,'sawtooth',i>2?270:f*.97,.07))};
const move=(el,fr,ms,o={})=>{if(el&&!calm)return el.animate(fr,{duration:ms,easing:'ease-out',...o})};
const stamp=(t,cls='',bg='#fff')=>{const b=document.createElement('b');b.textContent=t;b.className=cls;b.style.color=bg;$('#fx').append(b);if(calm)b.style.transform='translate(-50%,-50%)';
  move(b,[{transform:'translate(-50%,-50%) scale(3) rotate(14deg)',opacity:0},{transform:'translate(-50%,-50%) scale(.9) rotate(-9deg)',opacity:1,offset:.2},{transform:'translate(-50%,-50%) scale(1) rotate(-7deg)',opacity:1,offset:.75},{transform:'translate(-50%,-110%) scale(.7) rotate(-7deg)',opacity:0}],1000);setTimeout(()=>b.remove(),980)};
const boing=()=>move($('.head'),[{transform:'scale(1)'},{transform:'scale(1.12,.84) translateY(6%)'},{transform:'scale(.94,1.08)'},{transform:'scale(1)'}],450);
const slap=(el,d=0)=>{if(!el)return;move(el,[{transform:'translateY(-130cqi) rotate(-50deg)'},{transform:'translateY(0) scale(1.12,.86)',offset:.6},{transform:'scale(.96,1.06)',offset:.8},{transform:'none'}],620,{delay:d,fill:'backwards'});setTimeout(snd.slap,calm?0:d+330)};
const flip=(el,d=0)=>move(el,[{transform:'perspective(600px) rotateY(900deg) scale(.5)'},{transform:'perspective(600px) rotateY(0) scale(1.15)',offset:.8},{transform:'perspective(600px) rotateY(0) scale(1)'}],900,{delay:d,fill:'backwards'});
const party=()=>{if(calm)return;const c=$('#conf'),x=c.getContext('2d'),w=c.width=innerWidth,h=c.height=innerHeight,col=['#d92b3f','#159a9c','#fff','#2b1033','#3fae57'],p=Array.from({length:150},(_,i)=>({x:i%2?0:w,y:h*.75,a:(i%2?1:-1)*(3+Math.random()*w/70),b:-9-Math.random()*h/42,r:Math.random()*6,c:col[i%5],s:7+Math.random()*9}));let t0=performance.now();
  const f=t=>{x.clearRect(0,0,w,h);if(t-t0>4200)return;for(const k of p){k.x+=k.a;k.y+=k.b;k.b+=.42;k.a*=.985;if(k.b>4)k.b=4;k.r+=.15;x.save();x.translate(k.x,k.y);x.rotate(k.r);x.fillStyle=k.c;x.fillRect(-k.s/2,-k.s/2*Math.cos(k.r),k.s,k.s*Math.cos(k.r));x.restore()}requestAnimationFrame(f)};requestAnimationFrame(f)};

const HAT=['#d92b3f','#00757a','#7a3fb0','#c25a14','#2f8545','#2f66c4','#c43c86','#6b4a3a'];
const head=(p,inner,cls='',hide)=>`<div class="head" data-a="honk"><div class="bob"><svg viewBox="0 0 400 450" aria-hidden="true"><g stroke="#2b1033" stroke-width="5" stroke-linejoin="round">
<path d="M70 450 95 395 130 425 165 392 200 428 235 392 270 425 305 395 330 450Z" fill="${HAT[p^1]}"/>
<path d="M95 270C70 190 75 120 28 92 100 50 165 90 180 190Z" fill="${HAT[p]}"/><path d="M305 270C330 190 325 120 372 92 300 50 235 90 220 190Z" fill="${HAT[p]}"/>
<path d="M120 230C130 130 165 90 200 30 235 90 270 130 280 230Z" fill="#2b1033"/>
${[[28,98],[372,98],[200,30]].map(b=>`<g class="bell"><circle cx="${b[0]}" cy="${b[1]}" r="18" fill="#fff3b0"/><path d="M${b[0]-8} ${b[1]+6}h16" fill="none"/></g>`).join('')}
<path d="M88 250C80 360 130 410 200 410S320 360 312 250Z" fill="#f7c9a0"/></g>
<path d="M270 262C280 350 235 398 190 407 270 420 318 360 310 262Z" fill="#e5a679"/>
<path d="M84 232H316V262H84Z" fill="${HAT[p^1]}" stroke="#2b1033" stroke-width="5"/>
<g class="eye"><g fill="#fff" stroke="#2b1033" stroke-width="4"><ellipse cx="157" cy="306" rx="23" ry="26"/><ellipse cx="243" cy="306" rx="23" ry="26"/></g><g class="pup" fill="#2b1033"><circle cx="160" cy="294" r="10"/><circle cx="240" cy="294" r="10"/></g></g>
<path d="M145 348Q200 400 255 348Q200 366 145 348Z" fill="#fff" stroke="#2b1033" stroke-width="5" stroke-linejoin="round"/><circle cx="118" cy="342" r="12" fill="#ef8f7c"/><circle cx="282" cy="342" r="12" fill="#ef8f7c"/>
${hide?`<g fill="#fff" stroke="#2b1033" stroke-width="5" stroke-linejoin="round"><path d="M118 420C90 380 98 310 120 280 126 268 140 272 141 284 145 264 164 264 165 282 172 268 190 272 188 292 192 330 180 380 160 420Z"/><path d="M282 420C310 380 302 310 280 280 274 268 260 272 259 284 255 264 236 264 235 282 228 268 210 272 212 292 208 330 220 380 240 420Z"/></g>`:''}
<g class="nose"><circle cx="200" cy="333" r="15" fill="#d92b3f" stroke="#2b1033" stroke-width="4"/><circle cx="195" cy="328" r="4" fill="#fff"/></g></svg><div class="tag ${cls}">${inner}</div></div></div>`;

// ---- pictures
// Art that comes with the game: all public domain, via Wikimedia Commons.
const ART={'dracula':'Holloway, 1919 book cover','frankenstein\'s monster':'Theodor von Holst, 1831 (detail)','medusa':'Caravaggio, about 1598','zeus':'Jean-Auguste-Dominique Ingres, 1811 (detail)','robin hood':'Unknown artist, about 1475','king arthur':'Charles Ernest Butler, 1903','merlin':'Howard Pyle, 1903','cinderella':'Carl Offterdinger, 1800s','humpty dumpty':'John Tenniel, 1871 (detail)','peter pan':'F. D. Bedford, 1911 (detail)','captain hook':'F. D. Bedford, 1911','pinocchio':'Enrico Mazzanti, 1883','the cheshire cat':'John Tenniel, 1865 (detail)','the mad hatter':'John Tenniel, 1865','santa claus':'Thomas Nast, 1881','sun wukong':'Tsukioka Yoshitoshi, 1889'};
// Pictures the players add are kept in this browser only, one per character name. IndexedDB has room for the whole deck.
const key=n=>n.trim().toLowerCase(),pics=Object.create(null);
const pic=n=>{const k=key(n);return pics[k]||(Object.hasOwn(ART,k)?'art/'+k.replace(/[^a-z]+/g,'-')+'.jpg':'')};
const store=new Promise((y,n)=>{try{const q=indexedDB.open('guesschar',1);q.onupgradeneeded=()=>q.result.createObjectStore('pics');q.onsuccess=()=>y(q.result);q.onerror=()=>n(q.error)}catch(e){n(e)}});store.catch(()=>{});
const tx=async f=>{const t=(await store).transaction('pics','readwrite');f(t.objectStore('pics'));return new Promise((y,n)=>{t.oncomplete=y;t.onerror=t.onabort=()=>n(t.error)})};
const keep=async(k,d)=>{pics[k]=d;try{await tx(o=>d?o.put(d,k):o.delete(k));return true}catch{return false}};
const loadPics=async()=>{
  try{const o=(await store).transaction('pics').objectStore('pics');await new Promise((y,n)=>{const q=o.openCursor();q.onerror=n;q.onsuccess=()=>{const c=q.result;if(c){pics[c.key]??=c.value;c.continue()}else y()}})}catch{}
  if(Object.keys(pics).length&&!busy&&document.activeElement?.tagName!='INPUT')draw()};
const shrink=async f=>{const u=URL.createObjectURL(f);try{const i=new Image();i.src=u;await i.decode();const z=Math.min(1,520/Math.max(i.naturalWidth,i.naturalHeight)),c=document.createElement('canvas');c.width=Math.max(1,i.naturalWidth*z);c.height=Math.max(1,i.naturalHeight*z);const x=c.getContext('2d');x.fillStyle='#fff';x.fillRect(0,0,c.width,c.height);x.drawImage(i,0,0,c.width,c.height);return c.toDataURL('image/jpeg',.82)}finally{URL.revokeObjectURL(u)}};
// Bulk add
const missing=()=>C.filter(c=>!pic(c.n));
const bulkSay=t=>{const m=$('#bulkmsg');if(m)m.textContent=t};
let adding=false,bulkNote='';
const bulk=async fs=>{fs=fs.filter(f=>f.type.startsWith('image/'));if(adding)return;if(!fs.length)return bulkSay('No pictures in there. Try PNG, JPG, GIF or WebP files.');
  adding=true;let ok=0,sv=true;const no=[],bad=[];
  for(const[i,f]of fs.entries()){bulkSay(`Adding ${i+1} of ${fs.length}...`);const c=match(f.name);if(!c){no.push(f.name);continue}try{sv=await keep(key(c.n),await shrink(f))&&sv;ok++}catch{bad.push(f.name)}}
  adding=false;const few=a=>a.slice(0,12).join(', ')+(a.length>12?` and ${a.length-12} more`:'');
  bulkNote=`Added ${ok} ${ok==1?'picture':'pictures'}.`+(no.length?` No character matched: ${few(no)}.`:'')+(bad.length?` Could not open: ${few(bad)}.`:'')+(sv?'':' This browser would not save them, so they only last until you close the page.');
  if(S.sheet=='bulk')draw();if(ok){snd.y();party()}else snd.n()};
const bulkUI=()=>sheet(`<h2>Add lots of pictures</h2><p>Name each picture after its character, like Jinx.png or Goku.jpg, then pick them all at once. They stay in your browser. When one comes up in a game, a small copy is shared with that room, then deleted after the round.</p><div class="row">${B('files','Choose pictures','go')}${'webkitdirectory'in document.createElement('input')&&matchMedia('(pointer:fine)').matches?B('dir','Choose a folder','t'):''}</div><p id="bulkmsg" role="status">${esc(bulkNote)}</p><p><b>${C.length-missing().length} of ${C.length}</b> characters have a picture.</p>${missing().length?`<div class="row">${B('names','Copy the names still missing')}</div>`:''}`);

// ---- signing in. Your Claude account is the login; your player name and points are saved against it.
// auth: wait, out (no account here), read (can follow along), write (has own buttons)
let auth='wait',db=null,uid=null,person=null,people=[],rooms=[],s=null,ref=null,stop=null,lastEv=0,slow=false,ours=[];
const nap=ms=>new Promise(r=>setTimeout(r,ms));
const signIn=async()=>{
  const slowT=setTimeout(()=>{if(auth==='wait'){slow=true;if(!R)redraw()}},7000);
  let user=null;try{[db,user]=await Promise.all([self.claude?.use?.('db'),self.claude?.use?.('user')])}catch{}
  if(!db){clearTimeout(slowT);auth='out';return redraw()}
  clearTimeout(slowT);
  let can=null;try{can=await user?.can('data.write')??null;uid=await user?.id()??null}catch{}
  // Not told whether this person may save: try once on a throwaway document.
  if(can===null)try{await db.doc('probe/ping').set({ok:true});can=true}catch{can=false}
  auth=can?'write':'read';
  if(!uid||!/^[\w-]{3,80}$/.test(uid)){uid=mem.get('gyc-id');if(!uid){uid='d-'+crypto.randomUUID().slice(0,13);mem.set('gyc-id',uid)}}
  db.collection('people').onSnapshot(q=>{people=q.docs.map(d=>({id:d.id,...d.data()})).filter(p=>typeof p.name==='string');const p=people.find(p=>p.id===uid);if(p){person=p;if(!S.naming)S.name=p.name}if(!R||S.sheet==='board')redraw()},()=>{});
  db.collection('rooms').onSnapshot(q=>{rooms=q.docs.map(d=>({id:d.id,...d.data()})).filter(r=>r.v===2&&Date.now()-r.t<3*3600e3&&Array.isArray(r.players)).sort((a,b)=>b.t-a.t).slice(0,4);if(!R)redraw()},()=>{});
  db.doc('deck/ours').onSnapshot(q=>{const d=q.exists?q.data():{};ours=Array.isArray(d.cards)?d.cards.filter(c=>typeof c?.n==='string').slice(0,400):[];setOurs(ours)},()=>{});
  redraw();
  const c=mem.get('gyc-room');if(c&&/^[A-Z2-9]{5}$/.test(c))enterRoom(c,true);
  if(auth==='write')tidy()};
// Rooms untouched for 12 hours are cleared out, with any pictures shared in them.
const tidy=async()=>{try{const q=await db.collection('rooms').where('t','<',Date.now()-432e5).limit(20).get();for(const d of q.docs){const r=d.data();if(r.pic)await db.doc(`rooms/${d.id}/pics/r${r.pic}`).delete();await db.doc('rooms/'+d.id).delete()}}catch{}};
const savePerson=async name=>{const p=people.find(p=>p.id===uid);await db.doc('people/'+uid).set({pts:0,wins:0,rounds:0,...(p?{pts:p.pts,wins:p.wins,rounds:p.rounds,...(p.skip?{skip:p.skip}:{})}:{}),name})};

// ---- the room
const mySeat=()=>auth==='write'?uid:mem.get('gyc-seat-'+S.code);
let poll=0,polling=false;
const catchUp=async()=>{if(!ref||polling||document.hidden)return;polling=true;const at=ref;try{const q=await at.get();if(at===ref&&R&&q.exists){const d=q.data();if(d.v===2&&newer(d))hear(d)}if(R&&picRound){const r=picRound,p=await picDoc().get();if(r===picRound&&p.exists)gotPics(p.data())}}catch{}polling=false};
const newer=d=>!s||(d.rev||0)>(s.rev||0);
addEventListener('visibilitychange',()=>{if(!document.hidden)catchUp()});
const enterRoom=(code,quiet)=>{
  stop?.();clearInterval(poll);poll=setInterval(catchUp,5000);S.code=code;S.err='';s=null;R=null;lastEv=0;ref=db.doc('rooms/'+code);let first=true;
  const t=setTimeout(()=>{if(!s){leaveLocal(quiet?'':'Couldn\'t reach that room. Try again.')}},10000);
  stop=ref.onSnapshot(q=>{if(q.metadata.fromCache&&!q.metadata.hasPendingWrites)return;clearTimeout(t);
    const d=q.exists?q.data():null;
    if(!d||d.v!==2||!Array.isArray(d.players)){if(S.code===code&&(first||R))leaveLocal(quiet&&first?'':R?'That room has closed.':'That room isn\'t open. Check the code.');first=false;return}
    if(first&&auth==='write'&&!d.players.some(p=>p.id===uid)){first=false;s=d;if(quiet)return leaveLocal('');send({t:'join',name:S.name});return}
    first=false;if(R&&!newer(d)&&d.ev?.n===s.ev?.n)return;if(R&&(d.rev||0)<(s.rev||0))return;hear(d)},()=>{clearTimeout(t);leaveLocal('Lost the connection to that room. Reload the page to rejoin.')})};
const leaveLocal=why=>{clearInterval(poll);stop?.();stop=null;ref=null;s=null;const was=R;R=null;roomPics={};stopPics?.();stopPics=null;picRound=0;S.code='';S.sheet='';S.err=why||'';S.hpicks={};mem.set('gyc-room','');was?curtain():redraw()};

// One change at a time: hold a short lease, read the newest room, apply the rule, save.
let line=Promise.resolve(),pending=0;
const send=m=>{if(auth!=='write'||!ref)return;const at=ref,code=S.code;line=line.then(async()=>{
  try{
    for(let i=0;i<12;i++){let l;try{l=await at.acquire({holder:uid,ttlMs:1000})}catch{break}if(l.acquired)break;await nap(150+Math.random()*200)}
    const q=await at.get();if(!q.exists)return;const o={round:q.data().round,phase:q.data().phase},n=freshen(structuredClone(q.data())),before=tally(n),evn=n.ev?.n||0,ev=n.ev;
    const r=acts[m.t](n,uid,m);if(r===false)return;if(typeof r==='string')return toast(r);
    if(n.gone){if(n.pic)await db.doc(`rooms/${code}/pics/r${n.pic}`).delete().catch(()=>{});await at.delete();return}
    const banked=n.bank;delete n.bank;
    if(n.ev!==ev)n.ev={...n.ev,n:evn+1};
    const oldPic=n.round!==q.data().round||n.phase==='lobby'?n.pic:0;if(oldPic)n.pic=0;
    n.t=Date.now();n.rev=(n.rev||0)+1;await at.set(n);
    if(oldPic)db.doc(`rooms/${code}/pics/r${oldPic}`).delete().catch(()=>{});
    // A new round or a closed one never takes back points already counted.
    const moved=n.round!==o.round||n.phase==='lobby'||m.t==='drop'&&o.phase==='done';
    if(!moved)await score(before,tally(n));if(banked)await score({},banked);
    if(m.never)await neverAgain(m.id,m.n);
  }catch(e){toast(e?.code==='invalid_argument'?'You can only watch on this account.':'That didn\'t save. Try again.')}})};
// "They wouldn't know it": remembered against that person, in every room from now on.
const neverAgain=async(id,n)=>{const d=db.doc('people/'+id),q=await d.get(),p=q.exists?q.data():{name:pl(id)?.name||'',pts:0,wins:0,rounds:0};await d.set({...p,skip:[...new Set([...(p.skip||[]),n])].slice(-400)})};
const skips=()=>Object.fromEntries(people.filter(p=>Array.isArray(p.skip)).map(p=>[p.id,p.skip]));
// All-time points: add what a finished round earned, or take it back after an undo.
const score=async(a,b)=>{if(JSON.stringify(a)===JSON.stringify(b))return;for(const id of new Set([...Object.keys(a),...Object.keys(b)])){if(!/^[\w-]{1,80}$/.test(id))continue;const d=db.doc('people/'+id),q=await d.get(),p=q.exists?q.data():{pts:0,wins:0,rounds:0},n={...p,name:p.name||b[id]?.name||a[id]?.name};for(const k of['pts','wins','rounds'])n[k]=Math.max(0,(+p[k]||0)+(b[id]?.[k]||0)-(a[id]?.[k]||0));if(JSON.stringify(n)!==JSON.stringify(p))await d.set(n)}};

const look=d=>{const you=mySeat(),cards={};if(d.phase==='play'||d.phase==='done')for(const k of inRound(d))cards[k]=sees(d,you,k)?d.cards[k]:null;return{...d,you,cards,seats:inRound(d),ready:Object.keys(d.picks||{}),canUndo:!!d.undo,picksFor:d.phase==='pick'&&d.opts.mode==='pick'&&d.seats.includes(you)?pickTarget(d,you):null}};
const me=()=>R.you,pl=id=>R.players.find(p=>p.id===id),raw=id=>pl(id)?.name||'Someone',nm=id=>esc(raw(id)),hue=id=>pl(id)?.hue??0;
const playing=()=>R.seats.includes(me()),solved=id=>R.order.includes(id),out=id=>R.out.includes(id),mineOpen=()=>playing()&&!solved(me())&&!out(me());
const writer=()=>auth==='write',lead=()=>writer()&&R.leader===me(),place=id=>{const i=R.order.indexOf(id)+1;return['1st','2nd','3rd'][i-1]||i+'th'};

const hear=d=>{const old=R;s=d;
  if(auth==='write'&&!d.players.some(p=>p.id===uid))return old?leaveLocal('You were taken out of the room.'):undefined;
  R=look(d);mem.set('gyc-room',S.code);
  const ev=old&&d.ev?.n!==lastEv?d.ev:null;lastEv=d.ev?.n;
  if(!old)S.sheet='';
  if(old&&(old.round!==R.round||old.phase!==R.phase)){if(!['settings','bulk','board'].includes(S.sheet))S.sheet=''}
  if(!!R.claim!==!!old?.claim||S.sheet==='card'&&!pl(S.who))S.sheet='';
  if(R.phase==='pick'&&old?.phase!=='pick'){S.hpicks={};S.hi=0;S.hstep='cat';S.cat='';S.draft=''}
  watchPics();react(old,ev)};

// Pictures shared in a room live beside it for one round.
let stopPics=null,picRound=0;const offered=new Set;
const okPic=x=>typeof x==='string'&&/^data:image\/jpeg;base64,[A-Za-z0-9+/=]+$/.test(x)&&x.length<60000;
const picDoc=()=>db.doc(`rooms/${S.code}/pics/r${R.round}`);
const gotPics=d=>{const a=Object.fromEntries(Object.entries(d).filter(([,x])=>okPic(x)));if(JSON.stringify(Object.keys(a))===JSON.stringify(Object.keys(roomPics))&&Object.keys(a).every(k=>a[k]===roomPics[k]))return;roomPics=a;redraw()};
const pk=id=>id+'|'+(R.cards[id]?.n||'');
const watchPics=()=>{const r=R.phase==='play'||R.phase==='done'?R.round:0;if(r===picRound)return;stopPics?.();stopPics=null;picRound=r;roomPics={};offered.clear();if(!r)return;
  stopPics=picDoc().onSnapshot(q=>{if(picRound!==r)return;const d=q.exists?q.data():{};gotPics(d)},()=>{});setTimeout(offerPics,500+Math.random()*1500)};
const small=async d=>{const i=new Image();i.src=d;await i.decode();for(const[z,q]of[[300,.72],[240,.6],[170,.5]]){const k=Math.min(1,z/Math.max(i.naturalWidth,i.naturalHeight)),c=document.createElement('canvas');c.width=Math.max(1,i.naturalWidth*k);c.height=Math.max(1,i.naturalHeight*k);c.getContext('2d').drawImage(i,0,0,c.width,c.height);const o=c.toDataURL('image/jpeg',q);if(o.length<26000)return o}return''};
const sharePic=async(id,d)=>{if(!writer()||!R||!d)return;id=pk(id);const r=R.round,doc=picDoc(),o=await small(d);if(!o||R?.round!==r)return;
  try{const q=await doc.get();if(q.exists)await doc.update({[id]:o});else{await doc.set({[id]:o});line=line.then(async()=>{const q=await ref?.get();if(q?.exists&&q.data().round===r&&q.data().pic!==r)await ref.update({pic:r})}).catch(()=>{})}}catch{}};
// A card with no picture yet gets one from your own library, so the whole room sees it.
const offerPics=async()=>{if(!R||!writer()||!['play','done'].includes(R.phase))return;for(const id of R.seats){const c=R.cards[id];if(!c||roomPics[pk(id)]||offered.has(pk(id)))continue;const d=pics[key(c.n)];if(d){offered.add(pk(id));await sharePic(id,d)}}};

// What just happened, acted out on every screen.
const react=(old,ev)=>{const k=ev?.k,jester=()=>document.querySelector(`.head[data-id="${ev.id}"]`);
  if(k==='right'){snd.win();party();stamp(raw(ev.id)+' got it!'+(ev.pts?' +'+ev.pts:''),'turn');draw();move(jester(),[{transform:'none'},{transform:'translateY(-45%) rotate(-360deg) scale(1.15)',offset:.45},{transform:'translateY(0) scale(1.15,.8)',offset:.75},{transform:'none'}],1100);
    if(R.phase==='done')document.querySelectorAll('.head .tag').forEach((t,i)=>flip(t,900+i*120));return}
  if(k==='wrong'){snd.sad();stamp('Nope!','','#ff8090');draw();move(jester(),[0,-7,7,-7,7,0].map(x=>({transform:`translateX(${x}%) rotate(${x}deg)`})),700);return}
  if(!old||k==='round'||k==='lobby'||k==='vote'||k==='fives'&&!ev.id||old.phase!==R.phase&&k!=='undo'&&k!=='end')return curtain();
  redraw();if(k==='claim'){snd.y();move($('.dock'),[{transform:'translateY(100%)'},{transform:'none'}],350)}
  if(k==='join'){snd.slap();move(jester(),[{transform:'translateY(120%)'},{transform:'translateY(-12%)',offset:.6},{transform:'none'}],600)}
  if(k==='swap'){snd.whoosh();flip(document.querySelector(`.head[data-id="${ev.id}"] .tag`));toast(ev.id===me()?'You got a new card.':raw(ev.id)+' got a new card.');setTimeout(offerPics,900)}
  if(k==='fives'&&ev.id===me()){snd.slap();document.querySelectorAll('.cat').forEach((t,i)=>flip(t,i*80))}
  if(k==='picked'){snd.slap();if(ev.id!==me())toast(raw(ev.id)+' has picked.')}
  if(k==='more'||k==='vote'){snd.slap();document.querySelectorAll('.cat').forEach((t,i)=>flip(t,i*120))}
  if(k==='end')document.querySelectorAll('.head .tag').forEach((t,i)=>flip(t,i*120));
  if(k==='out')toast(raw(ev.id)+(ev.id===me()?', here\'s who you were.':' gave up and can see their card now.'));
  if(k==='undo')toast('Last move undone.')};
const toast=t=>{const b=$('#toast');b.textContent=t;b.hidden=false;move(b,[{transform:'translate(-50%,-80px)'},{transform:'translate(-50%,0)'}],300);clearTimeout(toast.t);toast.t=setTimeout(()=>b.hidden=true,4000)};

// ---- pieces
const B=(a,t,c='',x='')=>`<button id="b-${a.replace(/\W/g,'-')}" data-a="${a}" class="${c}" ${x}>${t}</button>`;
const P=(a,t,on)=>`<button id="b-${a.replace(/\W/g,'-')}" data-a="${a}" aria-pressed="${!!on}" class="${on?'on':''}">${t}</button>`;
const scene=h=>`<div class="scene">${h}</div>`,dock=h=>`<div class="dock">${h}</div>`,rib=t=>t?`<div class="rib">${esc(t)}</div>`:'';
const tools=(...x)=>`<div class="r4">${x.join('')}${B('mute',S.mute?'Sound on':'Sound off','plain')}</div>`;
const sheet=h=>`<div class="sheet" role="dialog">${B('sheet:','Close','x')}${h}</div>`;
const big=t=>`<span class="big">${esc(t)}</span>`;
const picOf=id=>{const c=R.cards[id];return c?roomPics[pk(id)]||pic(c.n):''};
// Every jester wears its player's name, so a card is never just "someone".
const dress=(h,id,note='')=>h.replace('<div class="head" data-a="honk">',`<div class="head ${solved(id)?'won':''}" data-id="${id}" data-a="tap:${id}" role="button" tabindex="0" aria-label="${nm(id)}">`).replace('<div class="bob">',`<div class="plate" style="background:${HAT[hue(id)]}"><span class="nm">${nm(id)}${id===me()?' (you)':''}</span>${note}${R.round?`<b class="pts" title="Points tonight">${pl(id)?.score||0}</b>`:''}</div><div class="bob" style="--k:${hue(id)}">`);
const cardHead=(p,name,src,i)=>head(p,`${i?`<img src="${esc(i)}" alt="${esc(name)}">`:emo(name)?`<span class="emo" aria-hidden="true">${emo(name)}</span>`:''}${big(name)}${src?`<span class="small">${esc(src)}</span>`:''}`,(name.length>13?'long ':'')+(i||emo(name)?'pic':''));
const emo=n=>Object.hasOwn(EMO,n)?EMO[n]:'';
// The jesters are the whole show, so names, places and points ride on them and there is no bar on top.
const jester=id=>{const c=R.cards[id],seat=R.seats.includes(id),round=R.phase==='play'||R.phase==='done',n=raw(id);
  if(!round||!seat)return dress(head(hue(id),big(round?(R.opts.mode==='host'&&id===R.leader?'Host':'In next round'):R.phase==='pick'&&seat?'?':n),round?'':n.length>9&&R.phase==='lobby'?'long':''),id);
  return dress(c?cardHead(hue(id),c.n,c.w===0?'League of Legends':c.s,picOf(id)):head(hue(id),big('Who am I?')),id,solved(id)?` ${place(id)}${R.rp[id]?' +'+R.rp[id]:''}`:R.first===id&&R.phase==='play'?' first':'')};
const stage=()=>`<div class="stage">${R.players.filter(p=>!(S.hideMe&&p.id===me()&&R.phase==='play'&&R.players.length>1)).map(p=>jester(p.id)).join('')}</div>`;
const word2=t=>t.split(' ').map((w,j)=>`<span>${[...w].map((c,i)=>`<i style="--i:${i+j*5}">${c}</i>`).join('')}</span>`).join(' ');
const find=n=>{const c=C.find(c=>c.n.toLowerCase()===n.trim().toLowerCase());return'https://www.google.com/search?udm=2&q='+encodeURIComponent(n+(c?' '+c.s.split(',')[0]+(c.w===0?' League of Legends':''):'')+' character')};
const say=t=>{const m=$('#picmsg');if(m)m.textContent=t};

const picking=()=>R?.phase==='pick'&&R.opts.mode==='host'&&lead()&&S.hstep==='who';
const target=()=>picking()?{n:S.draft.trim()}:R&&S.sheet==='card'&&['play','done'].includes(R.phase)&&R.cards[S.who]?{n:R.cards[S.who].n,id:S.who}:null;
const addPic=async f=>{const t=target();if(!t?.n)return say('Type a name first, then add the picture.');
  try{const d=await shrink(f);await keep(key(t.n),d);if(t.id)sharePic(t.id,d);S.sheet='';draw();slap(document.querySelector(t.id?`.head[data-id="${t.id}"] .tag`:'.tag'))}catch{say('That file could not be read as a picture. Try another one.')}};
const card=()=>{const p=pl(S.who);if(!p)return'';const open=R.phase==='play'&&openSeats(s).includes(p.id),can=writer()&&open&&!R.claim;
  if(!R.cards[p.id])return sheet(`<h2>This is you</h2><p>No peeking. If your friends say your card is a bad one, get a different one.</p><div class="row">${lead()&&open?B('swap:'+p.id,'Swap my card','t'):''}${writer()&&open?B('giveup','Give up and show it'):''}${B('hideme','Hide my jester')}${B('who:'+p.id,'My name and score')}</div>`);
  return info(`${lead()&&open&&!R.claim?B('got:'+p.id,nm(p.id)+' guessed it!','go'):''}${can?`<h3>Not a good one for ${nm(p.id)}?</h3><div class="r2">${B('swap:'+p.id,'Swap this card','t')}${B('never:'+p.id,'They don\'t know it','s')}</div><p style="font-size:14px">"They don't know it" also stops ${nm(p.id)} getting it again.</p>`:open&&!writer()?`<p>Not a good one for ${nm(p.id)}? Ask ${nm(R.leader)} to swap it.</p>`:''}<div class="row">${lead()&&open?B('giveup:'+p.id,'They give up'):''}${B('who:'+p.id,'Name and score')}</div>`)};
const info=(extra='')=>{const t=target(),c=t?.id&&R.cards[t.id],n=t?.n||'';return sheet(`${t?.id?`<p>${nm(t.id)} is</p>`:''}${c?`<h2>${esc(c.n)}</h2>${extra}${c.s?`<ul class="facts"><li>${esc('From '+W[c.w][0]+': '+c.s)}</li>${[...c.g].map(k=>`<li>${T[k][1]}</li>`).join('')}</ul>`:''}`:''}<h3>${n&&(c&&picOf(t.id)||pic(n))?'Change the picture':'Add a picture'}</h3><p>Find one, copy the image, then press Ctrl+V or Cmd+V here.${writer()?' Everyone who can see this card gets it.':' It shows on your screen only.'}</p><div class="row">${n?`<a class="btn t" href="${find(n)}" target="_blank" rel="noopener">Find a picture</a>`:''}${B('file','Choose a file')}</div><p id="picmsg" role="status"></p>${n&&!pics[key(n)]&&!(t.id&&roomPics[pk(t.id)])&&Object.hasOwn(ART,key(n))?`<p style="font-size:14px">Art: ${esc(ART[key(n)])}. Public domain, via Wikimedia Commons.</p>`:''}`)};
const settings=()=>{const o=R.opts;return sheet(`<h2>Game settings</h2><div class="names">${P('mode:pick','Pick for each other',o.mode==='pick')}${P('mode:deck','Deal from the deck',o.mode==='deck')}${P('mode:host','I\'ll host and pick',o.mode==='host')}</div><p>${{deck:'The game deals everyone a character.',pick:'Everyone gets five cards and picks one for a friend.',host:'You choose the shared category, the characters and the pictures. The others guess.'}[o.mode]}</p>
${o.mode!=='host'?`<h3>Category each round</h3><div class="chips">${P('cats:vote','We choose from three',o.thread&&o.vote!==false)}${P('cats:random','Surprise us',o.thread&&o.vote===false)}${P('cats:none','No category',!o.thread)}</div><h3>Who and what is in the deck</h3><div class="chips">${W.map((w,i)=>i===OURS&&!ours.length?'':P('w:'+i,w[0],o.worlds.includes(i))).join('')}${P('opt:deep','Obscure ones',o.deep)}</div><div class="row">${B('sheet:know','What we do and don\'t know','t')}${B('sheet:ours','Add our own cards','t')}</div>`:''}`)};
// Shows, games and so on with enough cards to be worth a switch.
const sources=()=>{const m=new Map;for(const c of C)if(c.w<12&&c.w>0)m.set(c.s,(m.get(c.s)||0)+1);return[...m].filter(([,n])=>n>1).map(([k])=>k).sort((a,b)=>a.localeCompare(b))};
const know=()=>{const no=new Set(R.opts.no||[]),f=S.filter.trim().toLowerCase();return sheet(`<h2>What does everyone know?</h2><p>Tap anything your group doesn't know and it won't be dealt.</p><input id="filter" autocomplete="off" aria-label="Find a show or game" placeholder="Find a show or game" value="${esc(S.filter)}"><div class="chips">${sources().filter(x=>!f||x.toLowerCase().includes(f)).map(x=>`<button data-a="src:${esc(x)}" aria-pressed="${!no.has(x)}" class="${no.has(x)?'':'on'}">${esc(x)}</button>`).join('')}</div><div class="row">${B('sheet:settings','Back to settings')}</div>`)};
const oursSheet=()=>sheet(`<h2>Our own cards</h2><p>Inside jokes, friends, your own champions, anything. One per line. Add where it's from after a dash if you like.</p><textarea id="ours" rows="9" placeholder="Wizard - Siege of Champions&#10;Trey's dog">${esc(S.ours??ours.map(c=>c.n+(c.s&&c.s!=='Our own cards'?' - '+c.s:'')).join('\n'))}</textarea><p style="font-size:14px">Anyone signed in with this page's link could look these up, so skip anything private.</p>${B('saveours','Save our cards','go')}<div class="row">${B('sheet:settings','Back to settings')}</div>`);
const notesKey=()=>'gyc-notes-'+S.code+'-'+R.round;
const notes=()=>sheet(`<h2>Your notes</h2><p>Only you can see these. They clear each round.</p><textarea id="notes" rows="7" placeholder="Human: yes&#10;From a movie: no&#10;Still not Jesus">${esc(mem.get(notesKey())||'')}</textarea>`);
// One tap per person, in the order they got it, is all the scoring there is.
const gotList=()=>`<div class="names">${openSeats(s).map(id=>`<button id="b-mark-${id}" data-a="mark:${id}" style="background:${HAT[hue(id)]};color:#fff">${id===me()?'I got mine':nm(id)}</button>`).join('')}</div>`;
const gotSheet=()=>sheet(`<h2>Who got theirs?</h2><p>Tap them in the order they guessed it. First scores the most.</p>${gotList()}`);
const skipRound=()=>{const a=openSeats(s);return sheet(lead()?`<h2>Did anyone get theirs?</h2><p>Tap them in the order they guessed it, so they get their points. Anyone you leave out scores nothing.</p>${gotList()}${B('next!','Next round','go')}`:`<h2>Still guessing: ${a.map(nm).join(', ')}</h2><p>Everyone keeps the points they've earned. Move on without them?</p><div class="r2">${B('sheet:','Keep playing','t')}${B('next!','Next round','go')}</div>`)};
const ownSheet=()=>sheet(`<h2>Type a character for ${nm(R.picksFor)}</h2><div class="q"><input id="ownin" maxlength="40" autocomplete="off" aria-label="Character" placeholder="Anyone you like" value="${esc(S.draft)}">${B('lock','Use it','go')}</div>`);
const pickCat=()=>{const f=S.filter.trim().toLowerCase();return sheet(`<h2>Pick any category</h2><input id="filter" autocomplete="off" aria-label="Find a category" placeholder="Find a category" value="${esc(S.filter)}"><div class="chips">${themeKeys(s).map(k=>[k,themeText(k)]).filter(([,t])=>!f||t.toLowerCase().includes(f)).map(([k,t])=>`<button data-a="choose:${k}">${esc(t[0].toUpperCase()+t.slice(1))}</button>`).join('')}</div>`)};
const lastSheet=()=>sheet(`<h2>Last round</h2>${R.last?.length?`<ol class="board">${R.last.map(x=>`<li><b>${esc(x.p)}</b><span>${esc(x.n)}${x.s?', '+esc(x.s):''}</span></li>`).join('')}</ol>`:'<p>Nothing yet.</p>'}`);
const rules=`<ol class="rules"><li>You see everybody's character <b>except your own</b>.</li><li>Go left to right, starting with whoever asks first. That moves along one person each round.</li><li>On your turn, ask <b>one</b> yes or no question <b>or</b> make <b>one</b> guess. Not both.</li><li>Keep going until everyone gets theirs. First to guess scores the most, but everyone who gets it scores.</li><li>Stuck? Ask for hints before you look anything up. Friends can tap your jester for facts to hint with.</li><li>Not sure of an answer? Say so. A wrong yes ruins a round.</li><li>If someone would never know their card, swap it before you start.</li></ol>`;
const how=()=>sheet(`<h2>How to play</h2>${rules}`);
const board=()=>{const a=[...people].sort((x,y)=>(y.pts||0)-(x.pts||0)||(y.wins||0)-(x.wins||0)).filter(p=>p.rounds||p.id===uid).slice(0,30);return sheet(`<h2>All-time scoreboard</h2>${a.length?`<ol class="board">${a.map(p=>`<li class="${p.id===uid&&auth==='write'?'me':''}"><b>${esc(p.name)}</b><span>${+p.wins||0} won of ${+p.rounds||0}</span><strong>${+p.pts||0}</strong></li>`).join('')}</ol>`:'<p>Nobody has finished a round yet.</p>'}`)};
const whoSheet=()=>{const p=pl(S.who);if(!p)return'';const self=p.id===me(),a=people.find(x=>x.id===p.id);return sheet(`<h2>${esc(p.name)}${self?' (you)':''}</h2><p>${p.score} ${p.score===1?'point':'points'} tonight${a?.rounds?`, ${+a.pts||0} all time`:''}.${p.id===R.leader?' Runs the room.':''}${p.m?` ${nm(R.leader)} marks their guesses.`:''}</p>${writer()&&(self||lead()&&p.m)?`<label>Change name<input id="rename" maxlength="16" value="${esc(p.name)}"></label>${B('rename:'+p.id,'Save name','t')}`:''}${lead()?`<h3>Fix their score</h3><div class="row">${B('pts:-1','Take a point')}${B('pts:1','Give a point')}</div>`:''}<div class="row">${lead()&&!self?(p.m?'':B('lead:'+p.id,'Let them run the room','t'))+B('drop:'+p.id,'Remove from room'):''}${self&&writer()&&!lead()?B('lead:'+p.id,'Run the room myself','t'):''}</div>`)};
const inviteHelp=()=>sheet(`<h2>Get your friends in</h2><ol class="rules"><li>Send them this page's link. They sign in to Claude, which is their login.</li><li>Your room shows up on their front page. The code is <b>${esc(S.code)}</b>.</li></ol><h3>Give a friend their own buttons</h3><p>Press Share here and invite them by email as an <b>Editor</b>. Then they can tap their own guesses and keep their own name. Editors can also change this page, so only invite people you trust.</p><claude-share style="--claude-background:#159a9c;--claude-color:#fff;--claude-height:50px;--claude-radius:16px"></claude-share><h3>Without an invite</h3><p>Type their name in the lobby. They open the room and tap it, and when they guess right, you tap their jester to mark it.</p>`);
const chooser=(title,p,btn,extra='')=>scene(S.draft.trim()?cardHead(p,S.draft,'',pic(S.draft)):head(p,big('?'),'back'))+dock(`<h2>${title}</h2><div class="q"><input id="pickin" maxlength="40" autocomplete="off" aria-label="Character" placeholder="Type any character" value="${esc(S.draft)}">${B('rand','Suggest','t')}</div><div class="r2">${B('sheet:info','Add picture','s')}${btn}</div>${tools(extra)}`);

// ---- screens
const sheets=()=>({info,card,settings,know,ours:oursSheet,notes,next:skipRound,got:gotSheet,own:ownSheet,cats:pickCat,last:lastSheet,who:whoSheet,bulk:bulkUI,how,board,invite:inviteHelp}[S.sheet]?.()||'');
const title=()=>`<h1 class="ttl" aria-label="Guess your character">${word2('Guess your character')}</h1>`;
const front=()=>{
  const foot=tools(auth==='out'?'':B('one','Play on one screen','plain'),db?B('sheet:board','Scoreboard','plain'):'',B('sheet:how','How to play','plain'),B('sheet:bulk','Add pictures','plain')),err=S.err?`<p role="alert" class="err">${esc(S.err)}</p>`:'';
  if(auth==='wait')return title()+scene(head(0,big('Who goes there?')))+dock(`<h2>${slow?'Still signing you in...':'Signing you in...'}</h2>${slow?'<p>If you aren\'t signed in to Claude, sign in and open this page again.</p>':''}${foot}`);
  if(auth==='out')return title()+scene(head(0,big('Who am I?')))+dock(`<h2>Pass one screen with 2–8 friends</h2><p>Everyone sees every character except their own. Deal from 1,500+ cards, pick for each other, or let one player host.</p>${B('one','Play on one screen','go')}${foot}`);
  if(auth==='write'&&(!person||S.naming))return title()+scene(head(2,big(S.name||'Your name?'),S.name.length>13?'long':''))+dock(`<h2>What should we call you?</h2><div class="q"><input id="name" maxlength="16" autocomplete="nickname" aria-label="Your player name" placeholder="Your player name" value="${esc(S.name)}">${B('setname','That\'s me','go')}</div><p>Your friends see this name, and your points are saved to it.</p>${err}${foot}`);
  const open=rooms.map(r=>B('open:'+r.id,`Join ${esc(r.players.find(p=>p.id===r.leader)?.name||'the')}'s room (${r.players.length})`,'t')).join('');
  return title()+scene(head(0,big(auth==='write'?'Hi, '+person.name+'!':'Who am I?'),person&&person.name.length>8?'long':''))+dock(`${err}${open||(auth==='read'?'<h2>Waiting for a room to open</h2><p>It will show up right here.</p>':'')}${auth==='write'?B('new','Make a room','go'):''}<div class="q"><input id="join" maxlength="12" autocomplete="off" autocapitalize="characters" aria-label="Room code" placeholder="Or type a room code" value="${esc(S.join)}">${B('join','Join','s')}</div>${auth==='write'?`<p>${+person.pts||0} points all time. <button class="link" data-a="naming">Change name</button></p>`:''}${foot}`)};
const view=()=>{
  if(!R)return front();
  const h='',L=nm(R.leader),leave=B('leave','Leave','plain');
  // Following along without own buttons: you have to say which name is yours first.
  if(!pl(me())){const a=R.players.filter(p=>p.m);return h+`<div class="set"><h2>Which one are you?</h2>${a.length?`<div class="names">${a.map(p=>`<button data-a="seat:${p.id}" id="b-seat-${p.id}" style="background:${HAT[p.hue]};color:#fff">${esc(p.name)}</button>`).join('')}</div><p>Only tap your own name. Your character is hidden from you once you do.</p>`:''}<p>${a.length?'Not there? ':''}Ask ${L} to type your name in the lobby. It will show up here.</p></div>`+dock(tools(leave))}
  if(R.phase==='lobby'){const n=R.players.length-(R.opts.mode==='host'?1:0);return h+stage()+dock(lead()?`<h2>${R.players.length<2?'Get your friends in':R.players.length+' in the room'}</h2><p>Room code ${esc(S.code)}</p><div class="q"><input id="add" maxlength="16" autocomplete="off" aria-label="Friend's name" placeholder="Add a friend by name" value="${esc(S.add)}">${B('add','Add','t')}</div><div class="r2">${B('sheet:settings','Settings','s')}${B('start','Curtain up','go',n<2?'disabled':'')}</div>${tools(B('sheet:invite','How friends join','plain'),B('sheet:how','How to play','plain'),B('sheet:bulk','Add pictures','plain'),leave)}`:`<h2>You're in, ${nm(me())}. ${L} starts the game.</h2>${rules}${tools(B('sheet:bulk','Add pictures','plain'),leave)}`)}
  if(R.phase==='vote'){const o=R.vote.o,v=R.vote.v,say=o.map(k=>Object.keys(v).filter(id=>v[id]===k&&pl(id)));
    return h+`<div class="cats">${o.map((k,i)=>`<button class="cat" style="background:${HAT[i]}" data-a="${lead()?'choose':'vote'}:${k}" ${writer()?'':'disabled'} aria-pressed="${v[me()]===k}"><small>${(R.seats.length>2?'You all ':'You both ')}</small>${esc(themeText(k))}${say[i].length?`<em>${say[i].map(nm).join(', ')}</em>`:''}</button>`).join('')}</div>`+dock(lead()?`<h2>Which category?</h2><p>Ask the room, then tap the winner.</p><div class="r2">${B('more','Three more','t')}${B('sheet:cats','Pick any','s')}</div>${tools(R.last?.length?B('sheet:last','Last round','plain'):'',B('tolobby','Back to lobby','plain'))}`:`<h2>${writer()?'Vote for a category':'Which category?'}</h2><p>${writer()?`${L} makes the final call.`:`Tell ${L} which one you want.`}</p>${tools(R.last?.length?B('sheet:last','Last round','plain'):'',leave)}`)}
  if(R.phase==='pick'){
    // Everyone sees only their own five. Friends with no buttons call out a number.
    if(R.opts.mode!=='host'){const o=s.offers?.[me()]||[],mine=playing()&&!R.ready.includes(me()),w=writer(),wait=R.seats.filter(i=>!R.ready.includes(i)),calls=lead()?wait.filter(i=>pl(i).m):[];
      return h+rib(R.theme)+(mine?`<div class="cats fives">${o.map((c,i)=>`<button class="cat" style="background:${HAT[i]}" ${w?`data-a="five:${i}"`:'disabled'}><b class="no">${i+1}</b>${emo(c.n)?`<span class="emo">${emo(c.n)}</span>`:''}<span>${esc(c.n)}</span><small>${esc(c.s)}</small></button>`).join('')}</div>`:stage())+dock(`${mine?`<h2>Pick one for ${nm(R.picksFor)}</h2>${w?'':`<p>Say your number out loud, just the number. ${L} taps it for you.</p>`}`:`<h2>Waiting for ${wait.map(nm).join(', ')}</h2>`}${calls.length?`<div class="calls">${calls.map(id=>`<div><b>${nm(id)}'s number</b>${(s.offers?.[id]||[]).map((c,i)=>B(`call:${i}:${id}`,i+1,'t')).join('')}${B('fresh:'+id,'New cards','plain')}${B('call:any:'+id,'Any','plain')}</div>`).join('')}</div>`:''}${tools(mine&&w?B('fresh','New cards','plain')+B('sheet:own','Type my own','plain'):'',lead()?B('tolobby','Back to lobby','plain'):leave)}`)}
    if(R.opts.mode==='host'&&lead()){if(S.hstep==='cat')return h+scene(head(0,`<span class="big" id="catc">${esc(S.cat||'What do they share?')}</span>`,'long'))+dock(`<h2>What do all the characters have in common?</h2><div class="q"><input id="cat" maxlength="60" autocomplete="off" aria-label="Shared category" placeholder="${all()}can't swim" value="${esc(S.cat)}">${B('catidea','Ideas','t')}</div>${B('catnext','Next, pick characters','go')}${tools(B('tolobby','Back to lobby','plain'))}`);
      const id=R.seats[S.hi];return h+rib(S.cat)+chooser(`Who is ${nm(id)}?`,hue(id),B('hlock',S.hi<R.seats.length-1?`Next (${S.hi+1} of ${R.seats.length})`:'Deal the round','go'),B('hback','Back','plain'))}
    return h+rib(R.theme)+stage()+dock(`<h2>${L} is picking your characters</h2>${tools(leave)}`)}
  // The round: every jester on stage, no turns. Done is the same stage with every card showing.
  const c=R.claim,over=R.phase==='done',deals=lead()||writer()&&R.opts.mode!=='host',nextB=deals?B(over||!openSeats(s).length?'again':'sheet:next','Next round',over||!mineOpen()?'go':'t'):'';const pals=lead()&&R.players.some(p=>p.m&&openSeats(s).includes(p.id));let d;
  if(c){const mine=c.id===me(),can=writer()&&(!mine||lead());d=`<h2>${mine?can?'Say who you are! Were you right?':'Say who you are!':nm(c.id)+' says they know!'}</h2>${mine?`<p>${can?'Let your friends tell you.':'Your friends are deciding.'}</p>`:`<p>They are <b>${esc(R.cards[c.id]?.n)}</b>. Did they get it?</p>`}${can?`<div class="r2">${B('judge:1',mine?'Yes, I got it!':'They got it!','y')}${B('judge:0','Nope','n')}</div>`:''}${writer()&&(mine||lead())?`<div class="r4">${B('unclaim','Cancel','plain')}</div>`:''}`}
  else if(over)d=`<h2>${R.order.length?nm(R.order[0])+(R.seats.length>2?' got it first!':' guessed it!'):'Here\'s who everyone was'}</h2>${nextB||`<p>${L} draws the next round.</p>`}`;
  else if(!writer())d=`<h2>${solved(me())?`You got it ${place(me())}!`:mineOpen()?'Who are you?':'Help them guess!'}</h2><p>${mineOpen()?`Ask questions out loud. Think you know? Say it, and ${L} marks it for you.`:'Answer their questions. Don\'t say the names!'}</p>`;
  else d=`${mineOpen()?'':`<h2>${solved(me())?`You got it ${place(me())}! Help the others.`:'Help them guess!'}</h2>`}<div class="${pals||mineOpen()&&nextB?'r2':''}">${pals?B('sheet:got','Someone got it!','go'):mineOpen()?B('claim','I guessed mine!','go'):''}${nextB}</div>${R.seats.length&&!R.order.length&&lead()?'<p>Bad card? Tap that jester to swap it.</p>':''}`;
  return h+rib(R.theme)+stage()+dock(d+(c?'':tools(over?B('sheet:board','Scoreboard','plain'):playing()?B('sheet:notes','Notes','plain'):'',!over&&lead()&&R.opts.mode!=='host'?B('recat','New category','plain'):'',writer()&&R.canUndo?B('undo','Undo','plain'):'',S.hideMe&&playing()?B('hideme','Show me','plain'):'',B('sheet:more','More','plain'))))
  +(S.sheet==='more'?sheet(`<h2>Round ${R.round}, room ${esc(S.code)}</h2>${rules}${lead()?`<h3>Add a friend to the next round</h3><div class="q"><input id="add" maxlength="16" autocomplete="off" aria-label="Friend's name" placeholder="Their name" value="${esc(S.add)}">${B('add','Add','t')}</div>`:''}<div class="row">${!over&&writer()&&mineOpen()?B('giveup','Give up and show my card'):''}${playing()&&!S.hideMe?B('hideme','Hide my jester'):''}${R.last?.length?B('sheet:last','Who was everyone last round?'):''}${B('refresh','Refresh')}${lead()&&!over?B('end','Show everyone\'s card'):''}${lead()?B('tolobby','Back to lobby'):''}${B('sheet:board','Scoreboard')}${lead()?B('sheet:invite','How friends join'):''}${B('leave','Leave room')}</div>`):'')};
const all=()=>R&&R.seats.length>2?'You all ':'You both ';

const draw=()=>{const a=document.activeElement,f=a?.id,sel=/INPUT|TEXTAREA/.test(a?.tagName)?[a.selectionStart,a.selectionEnd]:null,sc=$('.sheet')?.scrollTop,sl=$('.strip')?.scrollLeft;app.style.setProperty('--now',-performance.now()/1000+'s');app.innerHTML=view()+sheets();if(sc&&$('.sheet'))$('.sheet').scrollTop=sc;if(sl&&$('.strip'))$('.strip').scrollLeft=sl;const n=f&&document.getElementById(f);fit();if(n){n.focus({preventScroll:true});if(sel&&n.setSelectionRange)try{n.setSelectionRange(...sel)}catch{}}};
// Biggest jesters that fit, however many there are.
const fit=()=>{const g=$('.stage');if(!g)return;const n=g.children.length,w=g.clientWidth-2*parseFloat(getComputedStyle(g).paddingLeft),h=g.clientHeight-14;const size=c=>Math.min((w-(c-1)*8)/c,(h/Math.ceil(n/c)-8)/1.24);let best=60;for(let c=1;c<=n;c++)best=Math.max(best,size(c));if(size(n)>best*.72)best=size(n);g.style.setProperty('--w',Math.floor(Math.min(best,460))+'px')};
addEventListener('resize',fit);
// Now and then a jester does something silly.
const antics=[[{transform:'none'},{transform:'translateY(-22%) scale(.96,1.06)'},{transform:'scale(1.08,.88)'},{transform:'none'}],[{transform:'rotate(0)'},{transform:'rotate(-16deg)'},{transform:'rotate(16deg)'},{transform:'rotate(0)'}],[{transform:'scaleX(1)'},{transform:'scaleX(-1)'},{transform:'scaleX(-1)'},{transform:'scaleX(1)'}],[{transform:'none'},{transform:'scale(1.1,.8)'},{transform:'translateY(-35%) rotate(360deg)'},{transform:'rotate(360deg)'}]];
setInterval(()=>{const a=document.querySelectorAll('.stage .head');if(!a.length||busy||document.hidden||S.sheet)return;const h=a[Math.random()*a.length|0],k=Math.random()*antics.length|0;move(h.querySelector(k===2?'svg':'.bob'),antics[k],k===2?1100:800,{easing:'ease-in-out'})},1700);
const enter=()=>{
  move($('.dock'),[{transform:'translateY(110%)'},{transform:'translateY(-4%)',offset:.7},{transform:'none'}],480);
  document.querySelectorAll('.scene .head,.stage .head').forEach((h,i)=>move(h,[{transform:'translateY(90%)'},{transform:'translateY(-4%) scale(.97,1.05)',offset:.6},{transform:'none'}],560,{delay:i*70,fill:'backwards'}));
  if(R?.phase==='play')document.querySelectorAll('.stage .tag').forEach((t,i)=>slap(t,450+i*160));else if(!R||R.phase==='pick')slap($('.tag'),380);else if(R.phase==='vote')document.querySelectorAll('.cat').forEach((t,i)=>flip(t,300+i*150));
  if(R?.phase==='play')move($('.rib'),[{transform:'scaleX(0)'},{transform:'scaleX(1.08)',offset:.7},{transform:'none'}],500,{delay:200,fill:'backwards'})};
// While something is being acted out, later updates wait so the moment is not cut short.
let busy=false,pend=null;
const curtain=()=>{if(calm){draw();enter();return}if(busy){pend=curtain;return}busy=true;const c=document.body.classList;c.add('front');snd.whoosh();setTimeout(()=>c.add('shut'),20);setTimeout(()=>{$('#toast').hidden=true;draw();c.remove('shut');enter()},490);setTimeout(()=>{c.remove('front');busy=false;const p=pend;pend=null;p?.()},920)};
const shake=()=>move($('.dock'),[0,-12,12,-8,8,0].map(x=>({transform:`translateX(${x}px)`})),350);
const redraw=()=>{if(busy)pend??=draw;else draw()};

// ---- taps
const themes=()=>[...Object.values(T).map(t=>all()+t[0]),...W.map((w,i)=>all()+from(i))];
const themePool=t=>{t=t.replace(/^you (all|both) /i,'').toLowerCase();const k=Object.keys(T).find(x=>T[x][0]===t),w=W.findIndex((w,i)=>t===from(i).toLowerCase());return C.filter(c=>k?c.g.includes(k):w<0||c.w===w)};
const A='ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
// Your deck choices carry over to the next room you make.
const savedOpts=()=>{try{const o=JSON.parse(mem.get('gyc-opts')||'{}'),r={};if(Array.isArray(o.worlds)&&o.worlds.length)r.worlds=o.worlds.filter(i=>W[i]);if(Array.isArray(o.no))r.no=o.no;for(const k of['deep','thread','vote'])if(typeof o[k]==='boolean')r[k]=o[k];if(['deck','pick','host'].includes(o.mode))r.mode=o.mode;return r}catch{return{}}};
const saveOpts=o=>mem.set('gyc-opts',JSON.stringify({...savedOpts(),...o}));
const go=async(k,v)=>{
  if(k==='honk'){snd.honk();boing();return}
  if(['file','files','dir'].includes(k)){$('#'+k).click();return}
  if(k==='names'){const t=missing().map(c=>c.n).join('\n');navigator.clipboard?.writeText(t).then(()=>bulkSay('Copied. Paste the list anywhere.'),()=>bulkSay('Your browser blocked copying.'));return}
  if(busy&&k!=='mute')return;
  snd.tap();
  if(k==='mute'){S.mute=!S.mute;mem.set('gyc-mute',S.mute?'1':'0');return draw()}
  if(k==='sheet'){S.sheet=v;S.filter='';if(!v)bulkNote='';draw();move($('.sheet'),[{transform:'translateY(100%)'},{transform:'none'}],300);return}
  if(k==='one'){openOne();return}
  if(k==='naming'){S.naming=true;draw();$('#name').focus();return}
  if(k==='setname'){const n=lim(S.name,16);if(!n){$('#name').focus();return shake()}
    if(people.some(p=>p.id!==uid&&norm(p.name)===norm(n))){S.err='Someone already plays as '+n+'. Pick another name.';draw();return shake()}
    S.name=n;S.err='';S.naming=false;mem.set('gyc-name',n);person={...(person||{pts:0,wins:0,rounds:0}),id:uid,name:n};draw();try{await savePerson(n)}catch{S.err='That name didn\'t save. Try again.';S.naming=true;draw()}return}
  if(k==='new'){const c=Array.from({length:5},()=>A[crypto.getRandomValues(new Uint8Array(1))[0]&31]).join('');try{await db.doc('rooms/'+c).set({...newRoom(c,{id:uid,name:person.name},savedOpts()),t:Date.now()});enterRoom(c)}catch{S.err='Couldn\'t make a room. Try again.';draw()}return}
  if(k==='open')return enterRoom(v);
  if(k==='join'){const c=S.join.toUpperCase().replace(/[^A-Z2-9]/g,'');if(c.length!==5){S.err='A room code is five letters and numbers.';draw();return shake()}return enterRoom(c)}
  if(!R)return;
  if(k==='leave'){if(writer())send({t:'drop'});return leaveLocal('')}
  if(k==='seat'){mem.set('gyc-seat-'+S.code,v);R=look(s);return curtain()}
  if(k==='who'){S.who=v;S.sheet='who';return draw()}
  if(k==='rename'){const n=lim($('#rename').value,16);if(n){S.sheet='';if(v===uid){mem.set('gyc-name',n);savePerson(n).catch(()=>{})}send({t:'rename',id:v,name:n});draw()}return}
  if(k==='add'){const n=lim(S.add,16);if(!n){$('#add').focus();return shake()}S.add='';send({t:'add',name:n});draw();$('#add')?.focus();return}
  if(k==='lead'||k==='drop'){S.sheet='';send({t:k,id:v});return draw()}
  if(k==='hideme'){S.hideMe=!S.hideMe;mem.set('gyc-hideme',S.hideMe?'1':'0');S.sheet='';draw();return toast(S.hideMe?'Your jester is hidden on your screen. Tap Show me to bring it back.':'Your jester is back.')}
  if(k==='refresh'){S.sheet='';draw();await catchUp();draw();return toast('Up to date.')}
  if(k==='swap'||k==='never'){const n=s.cards[v]?.n,sk=skips();S.sheet='';draw();if(k==='never')sk[v]=[...(sk[v]||[]),n];return send({t:'swap',id:v,n,round:R.round,skips:sk,never:k==='never'})}
  if(k==='recat'){S.sheet='';draw();return send({t:'recat',round:R.round,skips:skips()})}
  if(k==='vote')return send({t:'vote',key:v});
  if(k==='more')return send({t:'more'});
  if(k==='choose'){S.sheet='';S.filter='';return send({t:'choose',key:v,round:R.round,skips:skips()})}
  if(k==='next!'){S.sheet='';return send({t:'again',round:R.round,skips:skips()})}
  if(k==='pts')return send({t:'points',id:S.who,by:+v});
  if(k==='cats'){saveOpts({thread:v!=='none',vote:v==='vote'});return send({t:'opts',o:{thread:v!=='none',vote:v==='vote'}})}
  if(k==='src'){const no=R.opts.no||[],o={no:no.includes(v)?no.filter(x=>x!==v):[...no,v]};saveOpts(o);return send({t:'opts',o})}
  if(k==='saveours'){const a=$('#ours').value.split('\n').map(l=>{const[n,...r]=l.split(/\s+-\s+/);return{n:lim(n,40),s:lim(r.join(' - '),40)}}).filter(c=>c.n).slice(0,400);try{await db.doc('deck/ours').set({cards:a});S.ours=null;S.sheet='settings';draw();toast(a.length+(a.length===1?' card saved.':' cards saved.'))}catch{toast('That didn\'t save. Try again.')}return}
  if(k==='mode')saveOpts({mode:v});if(k==='mode')return send({t:'opts',o:{mode:v}});
  if(k==='opt'){const o={[v]:!R.opts[v]};saveOpts(o);return send({t:'opts',o})}
  if(k==='w'){v=+v;const w=R.opts.worlds;const o={worlds:w.includes(v)?w.filter(x=>x!==v):[...w,v]};if(o.worlds.length)saveOpts(o);return send({t:'opts',o})}
  if(k==='tolobby')return send({t:'lobby'});
  if(['start','again','undo','unclaim','end'].includes(k)){S.sheet='';return send({t:k,round:R.round,skips:skips()})}
  if(k==='giveup'){S.sheet='';return send({t:k,id:v})}
  if(k==='claim')return send({t:k});
  if(k==='mark')return send({t:'got',id:v,round:R.round});
  if(k==='five')return send({t:'pick',i:+v,round:R.round});
  if(k==='call'){const j=v.indexOf(':'),i=v.slice(0,j);return send({t:'pick',id:v.slice(j+1),i:i==='any'?i:+i,round:R.round})}
  if(k==='fresh')return send({t:'five',id:v,round:R.round,skips:skips()});
  if(k==='got'){S.sheet='';draw();return send({t:k,id:v,round:R.round})}
  if(k==='tap'){if(['play','done'].includes(R.phase)&&(R.cards[v]||v===me()&&R.phase==='play'&&openSeats(s).includes(v))){S.who=v;S.sheet='card';draw();move($('.sheet'),[{transform:'translateY(100%)'},{transform:'none'}],300);return}if(R.phase==='lobby'||R.phase==='play'){S.who=v;S.sheet='who';draw();return}snd.honk();move(document.querySelector(`.head[data-id="${v}"] .bob`),[{transform:'scale(1)'},{transform:'scale(1.14,.8)'},{transform:'scale(.94,1.1)'},{transform:'scale(1)'}],450);return}
  if(k==='judge')return send({t:'judge',ok:v==='1',id:R.claim?.id});
  if(k==='rand'){const taken=Object.values(S.hpicks).map(x=>x.n),p=themePool(R.opts.mode==='host'?S.cat:R.theme).filter(c=>c.n!==S.draft&&!taken.includes(c.n));S.draft=(p.length?p:C)[Math.random()*(p.length||C.length)|0].n;draw();return flip($('.tag'))}
  if(k==='lock'){const n=S.draft.trim();if(!n){$('#ownin').focus();return}S.draft='';S.sheet='';draw();return send({t:'pick',n,round:R.round})}
  if(k==='catidea'){const p=themes().filter(t=>t!==S.cat);S.cat=p[Math.random()*p.length|0];draw();return flip($('.tag'))}
  if(k==='catnext'){S.hstep='who';S.hi=0;S.draft=S.hpicks[R.seats[0]]?.n||'';draw();return slap($('.tag'))}
  if(k==='hback'||k==='hlock'){const id=R.seats[S.hi],n=S.draft.trim();S.sheet='';if(k==='hlock'&&!n){$('#pickin').focus();return shake()}if(n)S.hpicks[id]={n};
    if(k==='hback'){if(S.hi)S.hi--;else S.hstep='cat'}else if(S.hi<R.seats.length-1)S.hi++;else{send({t:'host',theme:S.cat,cards:Object.fromEntries(Object.entries(S.hpicks).map(([k,x])=>[k,x.n]))});return}
    S.draft=S.hpicks[R.seats[S.hi]]?.n||'';draw();slap($('.tag'))}
};
app.addEventListener('click',e=>{const b=e.target.closest('[data-a]');if(!b)return;const i=b.dataset.a.indexOf(':'),a=b.dataset.a;go(i<0?a:a.slice(0,i),i<0?undefined:a.slice(i+1))});
app.addEventListener('input',e=>{const i=e.target.id,v=e.target.value;if(i==='name'){S.name=v;const t=$('.tag');t.className='tag '+(v.length>13?'long':'');t.innerHTML=big(v||'Your name?')}if(i==='add')S.add=v;if(i==='ownin')S.draft=v;if(i==='notes')mem.set(notesKey(),v);if(i==='ours')S.ours=v;if(i==='filter'){S.filter=v;draw()}if(i==='join')S.join=v;if(i==='cat'){S.cat=v;$('#catc').textContent=v||'What do they share?'}
  if(i==='pickin'){S.draft=v;const t=$('.tag');if(!t.matches('.pic')){t.className='tag '+(v.trim()?v.length>13?'long':'':'back');t.innerHTML=big(v||'?')}}});
addEventListener('keydown',e=>{const id=e.target.id;if(e.target.matches?.('.head')&&(e.key==='Enter'||e.key===' ')){e.preventDefault();return e.target.click()}if(e.key==='Escape'&&S.sheet)return go('sheet','');
  if(e.target.tagName==='INPUT'&&e.key==='Enter'){if(id==='rename')return $('[data-a^="rename:"]').click();const k={name:'setname',join:'join',add:'add',pickin:'hlock',ownin:'lock',cat:'catnext'}[id];if(k)go(k)}});
const filei=$('#file');
filei.addEventListener('change',()=>{const f=filei.files[0];if(f)addPic(f);filei.value=''});
for(const i of['files','dir'])$('#'+i).addEventListener('change',e=>{const f=[...e.target.files];e.target.value='';bulk(f)});
const img=d=>[...(d?.files||[])].find(f=>f.type.startsWith('image/'));
addEventListener('paste',e=>{if(!target())return;const f=img(e.clipboardData);if(f){e.preventDefault();addPic(f)}else if(!/INPUT|TEXTAREA/.test(e.target.tagName))say('That was text or a link. Use Copy image, then paste again.')});
addEventListener('dragover',e=>e.preventDefault());
addEventListener('drop',e=>{e.preventDefault();const fs=[...e.dataTransfer.files];if(!R||S.sheet==='bulk'||R.phase==='lobby'){if(fs.length){if(S.sheet!=='bulk'){S.sheet='bulk';draw()}bulk(fs)}return}const f=img(e.dataTransfer);if(f&&target())addPic(f);else say('That page shared a link, not a picture. Use Copy image and paste.')});
// Pass-and-play lives on its own page inside this one.
const openOne=()=>{const f=document.createElement('iframe');f.id='onef';f.src='one.html';f.title='One-screen game';document.body.append(f)};
addEventListener('message',e=>{const f=$('#onef');if(f&&e.source===f.contentWindow&&e.data?.gyc==='exit')f.remove()});
self.claude?.hot?.snapshot?.(()=>({name:S.name,join:S.join,add:S.add,draft:S.draft,cat:S.cat,hpicks:S.hpicks,hi:S.hi,hstep:S.hstep}));
draw();enter();loadPics().then(offerPics);signIn();
