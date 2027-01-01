// The rules of the game. Each action takes the saved room and changes it; the page saves the result and every screen follows.
import { C, T, W, SETS, norm, from } from './deck.js';
const rnd=n=>crypto.getRandomValues(new Uint32Array(1))[0]%n;
export const lim=(x,n)=>typeof x==='string'?x.replace(/[\u0000-\u001f]/g,' ').trim().slice(0,n):'';
export const slug=n=>'g-'+(norm(n).replace(/ /g,'-')||'guest');
export const MAX=8;

export const newRoom=(code,p,keep={})=>{const r={v:2,code,phase:'lobby',round:0,leader:p.id,opts:{mode:'pick',worlds:W.map((_,i)=>i),deep:false,thread:true,vote:true,no:[],wv:3},players:[{...p,hue:0,score:0,m:false}],seats:[],order:[],out:[],cards:{},picks:{},theme:'',claim:null,undo:'',rp:{},used:[],recent:[],last:[],vote:null,ev:{k:'new',n:1}};acts.opts(r,p.id,{o:keep});return r};

const P=(s,id)=>s.players.find(p=>p.id===id);
export const inRound=s=>s.seats.filter(id=>P(s,id));
export const openSeats=s=>inRound(s).filter(id=>!s.order.includes(id)&&!s.out.includes(id));
export const sees=(s,me,id)=>me!==id||s.phase==='done'||s.order.includes(id)||s.out.includes(id);
// Who each person picks for. It moves along by one every round, so it isn't always the same friend.
export const pickTarget=(s,id)=>{const a=inRound(s),n=a.length;return a[(a.indexOf(id)+1+(Math.max(1,s.round)-1)%(n-1))%n]};
const say=(s,t)=>t?(inRound(s).length>2?'You all ':'You both ')+t:'';
// Rooms opened before the deck grew get the new categories switched on.
export const freshen=s=>{if(s.opts.wv!==3&&s.opts.wv!==2){s.opts.worlds=[...new Set([...s.opts.worlds,...W.map((_,i)=>i).slice(12)])];s.opts.wv=2;s.opts.vote??=true;s.opts.no??=[];s.recent??=[];s.last??=[]}if(s.opts.wv===2){s.opts.wv=3;if(s.opts.mode==='deck')s.opts.mode='pick'}return s};
const card=n=>{const c=C.find(c=>norm(c.n)===norm(n));return c?{n:c.n,s:c.s,g:c.g,w:c.w}:{n,s:'',g:'',w:-1}};
const clear=s=>Object.assign(s,{order:[],out:[],cards:{},picks:{},theme:'',claim:null,undo:'',rp:{},vote:null,offers:{}});
const hue=s=>[0,1,2,3,4,5,6,7].find(h=>!s.players.some(p=>p.hue===h))??0;
const freeName=(s,n,id)=>{let t=n,i=2;while(s.players.some(p=>p.id!==id&&norm(p.name)===norm(t)))t=n.slice(0,13)+' '+i++;return t};

// Every category this room could play, as a key such as "w:3" (from TV) or "t:B" (are bald).
const pool=(s,deep)=>{const o=s.opts,no=new Set(o.no||[]);return C.filter(c=>o.worlds.includes(c.w)&&(deep||o.deep||!c.d)&&!no.has(c.s))};
export const themeText=k=>!k?'':k[0]==='w'?from(+k.slice(2)):k[0]==='s'?SETS[k.slice(2)]?.[0]||'':T[k.slice(2)]?.[0]||'';
const fits=(k,c)=>!k||(k[0]==='w'?c.w===+k.slice(2):k[0]==='s'?!!SETS[k.slice(2)]?.[1](c):c.g.includes(k.slice(2)));
export const themeKeys=(s,n=inRound(s).length||s.players.length)=>{const p=pool(s),d=pool(s,true),need=s.opts.mode==='pick'?n*3:n+4;return[...s.opts.worlds.map(w=>'w:'+w),...Object.keys(SETS).filter(k=>k!=='lol').map(t=>'s:'+t),...Object.keys(T).map(t=>'t:'+t)].filter(k=>{let c=0;for(const x of k[0]==='s'?d:p)if(fits(k,x)&&++c>=need)return true;return false})};
const shuffle=a=>{for(let i=a.length-1;i>0;i--){const j=rnd(i+1);[a[i],a[j]]=[a[j],a[i]]}return a};
// A few categories to choose from, skipping the ones played lately.
const offer=(s,k)=>{const all=themeKeys(s),fresh=all.filter(x=>!(s.recent||[]).includes(x)),a=shuffle([...(fresh.length>=k?fresh:all)]),w=k>1?['w','s'].flatMap(t=>a.filter(x=>x[0]===t).slice(0,1)):[];return shuffle([...w,...a.filter(x=>!w.includes(x))].slice(0,k))};
// One card for one person: fits the category, not used lately, and not something they've said they don't know.
function draw(s,id,key,skips){const no=new Set(skips?.[id]||[]),taken=new Set(inRound(s).map(k=>s.cards[k]?.n)),p=pool(s,key[0]==='s').filter(c=>fits(key,c)&&!taken.has(c.n)&&!no.has(c.n));
  const a=p.filter(c=>!s.used.includes(c.n)),b=a.length?a:p;if(!b.length)return null;const{n,s:src,g,w}=b[rnd(b.length)];s.used.push(n);s.used=s.used.slice(-500);return{n,s:src,g,w}}
const dealAll=(s,key,skips)=>{s.cards={};s.key=key;s.theme=say(s,themeText(key));for(const id of s.seats){const c=draw(s,id,key,skips)||draw(s,id,'',skips);if(!c)return'There aren\'t enough cards switched on. Turn on more in Settings.';s.cards[id]=c}
  if(key)s.recent=[key,...(s.recent||[])].slice(0,12);play(s);s.ev={k:'round'}};
// Everyone gets their own five cards and picks one for a friend. No card is ever in two people's fives, so nobody sees their own coming.
const five=(s,id,skips,k=5)=>{const t=pickTarget(s,id),no=new Set(skips?.[t]||[]),seen=new Set(Object.entries(s.offers).flatMap(([,o])=>o.map(c=>c.n)).concat(Object.values(s.cards).map(c=>c.n)));
  const p=pool(s,s.key?.[0]==='s').filter(c=>fits(s.key,c)&&!seen.has(c.n)&&!no.has(c.n)),a=shuffle(p.filter(c=>!s.used.includes(c.n))),b=shuffle(p.filter(c=>s.used.includes(c.n)));return[...a,...b].slice(0,k).map(c=>({n:c.n,s:c.s}))};
const dealFives=(s,key,skips)=>{s.cards={};s.offers={};s.picks={};s.key=key;s.theme=say(s,themeText(key));
  const all=pool(s,key[0]==='s').filter(c=>fits(key,c)).length,k=Math.min(5,Math.floor(all/inRound(s).length));if(k<2)return'There aren\'t enough cards switched on. Turn on more in Settings.';
  for(const id of inRound(s)){const o=five(s,id,skips,k);s.offers[id]=o.length?o:five(s,id,null,k);if(!s.offers[id].length)return'There aren\'t enough cards switched on. Turn on more in Settings.'}
  if(key)s.recent=[key,...(s.recent||[])].slice(0,12);s.phase='pick';s.ev={k:'fives'}};
const deal=(s,key,skips)=>(s.opts.mode==='pick'?dealFives:dealAll)(s,key,skips);
const play=s=>{s.phase='play';s.picks={};s.offers={}};
const begin=(s,skips,keepLast=true)=>{
  const here=s.players.filter(p=>!(s.opts.mode==='host'&&p.id===s.leader));
  if(here.length<2)return'You need at least two people guessing.';
  if(keepLast&&Object.keys(s.cards).length)s.last=inRound(s).map(id=>({p:P(s,id).name,n:s.cards[id]?.n||'',s:s.cards[id]?.s||''}));
  clear(s);s.round++;s.seats=here.map(p=>p.id);s.first=s.seats[(s.round-1)%s.seats.length];
  if(s.opts.mode!=='host'){
    if(s.opts.thread&&s.opts.vote){s.phase='vote';s.vote={o:offer(s,3),v:{}};if(s.vote.o.length<2)return deal(s,s.vote.o[0]||'',skips);s.ev={k:'vote'};return}
    return deal(s,s.opts.thread?offer(s,1)[0]||'':'',skips)}
  s.phase='pick';s.ev={k:'round'}};
const remember=s=>{s.undo=JSON.stringify({phase:s.phase,order:s.order,out:s.out,rp:s.rp,score:s.players.map(p=>[p.id,p.score])})};
const maybeOver=s=>{const o=openSeats(s).length;if(s.phase==='play'&&(o===0||inRound(s).length===2&&s.order.length)){finish(s);return true}return false};
const finish=s=>{s.phase='done';s.claim=null};
const right=(s,id)=>{remember(s);s.claim=null;s.order.push(id);const pts=inRound(s).length-s.order.length+1;P(s,id).score+=pts;s.rp[id]=pts;
  maybeOver(s);s.ev={k:'right',id,pts}};

// Return a string to refuse with a message, false to ignore, anything else to save.
export const acts={
  join(s,me,m){const name=lim(m.name,16);if(!name)return false;const p=P(s,me);
    if(p){if(p.name===name&&!p.m)return false;p.name=freeName(s,name,me);p.m=false}
    else{
      // A name the host typed in earlier becomes this person's seat.
      const g=s.phase==='lobby'&&s.players.find(p=>p.m&&norm(p.name)===norm(name));
      if(g){g.id=me;g.m=false}
      else{if(s.players.length>=MAX)return'That room is full. Eight is the most.';s.players.push({id:me,name:freeName(s,name),hue:hue(s),score:0,m:false})}}
    if(s.phase==='vote'&&!s.seats.includes(me))s.seats.push(me);s.ev={k:'join',id:me}},
  add(s,me,m){if(me!==s.leader)return false;const name=lim(m.name,16);if(!name)return false;if(s.players.length>=MAX)return'That room is full. Eight is the most.';
    if(s.players.some(p=>norm(p.name)===norm(name)))return'There\'s already someone called '+name+'.';
    s.players.push({id:slug(name),name,hue:hue(s),score:0,m:true});if(s.phase==='vote')s.seats.push(slug(name));s.ev={k:'join',id:slug(name)}},
  rename(s,me,m){const id=m.id||me,p=P(s,id),n=lim(m.name,16);if(!p||!n||id!==me&&me!==s.leader)return false;p.name=freeName(s,n,id)},
  opts(s,me,m){const o=m.o||{};if(me!==s.leader)return false;if(['deck','pick','host'].includes(o.mode))s.opts.mode=o.mode;if(Array.isArray(o.no))s.opts.no=o.no.filter(x=>typeof x==='string').slice(0,400);for(const k of['deep','thread','vote'])if(typeof o[k]==='boolean')s.opts[k]=o[k];
    if(Array.isArray(o.worlds)){const w=W.map((_,i)=>i).filter(i=>o.worlds.includes(i));if(w.length)s.opts.worlds=w}},
  start(s,me,m){if(me!==s.leader||s.phase!=='lobby')return false;return begin(s,m.skips)},
  // Choosing the category: anyone with buttons can vote, and whoever runs the room has the final say.
  vote(s,me,m){if(s.phase!=='vote'||!s.vote.o.includes(m.key))return false;if(s.vote.v[me]===m.key)delete s.vote.v[me];else s.vote.v[me]=m.key;s.ev={k:'voted',id:me}},
  choose(s,me,m){if(s.phase!=='vote'||me!==s.leader||m.round!==s.round)return false;return deal(s,themeKeys(s).includes(m.key)?m.key:s.vote.o[rnd(s.vote.o.length)],m.skips)},
  more(s,me){if(s.phase!=='vote'||me!==s.leader)return false;s.recent=[...s.vote.o,...(s.recent||[])].slice(0,15);s.vote={o:offer(s,3),v:{}};s.ev={k:'more'}},
  // Swap one person's card, keeping the category. Anyone but the person wearing it can judge, and the room runner can do it for anybody.
  swap(s,me,m){const id=m.id;if(s.phase!=='play'||m.round!==s.round||!openSeats(s).includes(id)||s.claim)return false;if(me===id){if(me!==s.leader)return'Ask a friend to swap yours.';if(m.n!=null)return false}else if(m.n!==s.cards[id]?.n)return false;const c=draw(s,id,s.key||'',m.skips);if(!c)return'No other cards fit this category.';s.cards[id]=c;s.undo='';s.ev={k:'swap',id}},
  // New category, same round, if nobody has guessed yet.
  recat(s,me,m){if(s.phase!=='play'||me!==s.leader||m.round!==s.round||s.opts.mode==='host')return false;const keepLast=!!s.order.length;bank(s);if(!keepLast)s.round--;const v=s.opts.vote,t=s.opts.thread;s.opts.vote=s.opts.thread=true;const r=begin(s,m.skips,keepLast);s.opts.vote=v;s.opts.thread=t;return r},
  // Fix a mis-tap on the score.
  points(s,me,m){const p=P(s,m.id);if(!p||me!==s.leader||![1,-1].includes(m.by)||p.score+m.by<0)return false;p.score+=m.by;s.undo='';s.bank={[p.id]:{name:p.name,pts:m.by,wins:0,rounds:0}}},
  again(s,me,m){if(!['play','done'].includes(s.phase)||m.round!==s.round||s.opts.mode==='host'&&me!==s.leader)return false;bank(s);return begin(s,m.skips)},
  lobby(s,me){if(me!==s.leader)return false;bank(s);clear(s);s.phase='lobby';s.seats=[];s.ev={k:'lobby'}},
  // Friends with no buttons say their number out loud and whoever runs the room taps it, never seeing the card behind it.
  pick(s,me,m){const id=m.id||me;if(s.phase!=='pick'||s.opts.mode==='host'||m.round!==s.round||!inRound(s).includes(id)||s.picks[id]||id!==me&&me!==s.leader)return false;
    const o=s.offers?.[id]||[],i=m.i==='any'?rnd(o.length||1):m.i,n=id===me&&m.n?lim(m.n,40):o[i]?.n;if(!n)return false;
    if(Object.entries(s.cards).some(([k,c])=>k!==me&&norm(c.n)===norm(n)))return'Somebody already has that one. Pick another.';
    s.picks[id]=1;s.cards[pickTarget(s,id)]=card(n);s.used.push(n);s.used=s.used.slice(-500);if(inRound(s).every(x=>s.picks[x])){play(s);s.ev={k:'round'}}else s.ev={k:'picked',id}},
  five(s,me,m){const id=m.id||me;if(s.phase!=='pick'||s.opts.mode==='host'||m.round!==s.round||!s.offers?.[id]||s.picks[id]||id!==me&&me!==s.leader)return false;
    const o=five(s,id,m.skips);if(!o.length)return'There are no more cards in this category.';s.used.push(...s.offers[id].map(c=>c.n));s.used=s.used.slice(-500);s.offers[id]=o;s.ev={k:'fives',id}},
  host(s,me,m){if(s.phase!=='pick'||s.opts.mode!=='host'||me!==s.leader)return false;const a=inRound(s),n=a.map(k=>lim(m.cards?.[k],40));if(n.some(x=>!x))return false;a.forEach((k,i)=>s.cards[k]=card(n[i]));s.theme=lim(m.theme,60);play(s);s.ev={k:'round'}},
  // Anyone can guess at any time. The person running the room can mark it for friends who have no buttons.
  claim(s,me){if(s.phase!=='play'||s.claim||!openSeats(s).includes(me))return false;s.claim={id:me};s.ev={k:'claim',id:me}},
  got(s,me,m){if(s.phase!=='play'||m.round!==s.round||me!==s.leader||!openSeats(s).includes(m.id))return false;return right(s,m.id)},
  unclaim(s,me){if(!s.claim||s.claim.id!==me&&me!==s.leader)return false;s.claim=null},
  judge(s,me,m){const c=s.claim;if(!c||m.id!==c.id||c.id===me&&me!==s.leader)return false;if(m.ok)return right(s,c.id);
    s.claim=null;s.ev={k:'wrong',id:c.id}},
  giveup(s,me,m){const id=m.id||me;if(s.phase!=='play'||!openSeats(s).includes(id)||id!==me&&me!==s.leader)return false;remember(s);s.out.push(id);if(s.claim?.id===id)s.claim=null;maybeOver(s);s.ev={k:'out',id}},
  end(s,me){if(s.phase!=='play'||me!==s.leader)return false;remember(s);finish(s);s.ev={k:'end'}},
  undo(s){if(!s.undo)return false;const u=JSON.parse(s.undo);for(const[id,n]of u.score){const p=P(s,id);if(p)p.score=n}Object.assign(s,{phase:u.phase,order:u.order,out:u.out,rp:u.rp,claim:null,undo:''});s.ev={k:'undo'}},
  lead(s,me,m){const p=P(s,m.id);if(!p||p.m||s.phase==='pick'||s.phase==='vote')return false;if(me!==s.leader&&m.id!==me)return false;s.leader=p.id;s.ev={k:'lead',id:p.id}},
  drop(s,me,m){const id=m.id||me;if(!P(s,id)||id!==me&&me!==s.leader)return false;s.players=s.players.filter(p=>p.id!==id);s.undo='';
    if(s.leader===id){const l=s.players.find(p=>!p.m);if(!l){s.gone=true;return}s.leader=l.id}
    if(s.claim?.id===id)s.claim=null;
    if(s.phase==='pick'||s.phase==='vote'){clear(s);s.phase='lobby';s.seats=[]}
    else if(s.phase==='play'){s.order=s.order.filter(x=>x!==id);if(inRound(s).length<2){if(!s.order.length){clear(s);s.phase='lobby';s.seats=[]}else finish(s)}else maybeOver(s)}
    s.ev={k:'left'}}
};
// What each round adds to the all-time scoreboard.
const sum=s=>Object.fromEntries(inRound(s).map(id=>[id,{name:P(s,id).name,pts:s.rp[id]||0,wins:s.order[0]===id?1:0,rounds:1}]));
export const tally=s=>s.phase==='done'?sum(s):{};
// Leaving a round early still counts the points people earned in it.
function bank(s){if(s.phase==='play'&&s.order.length)s.bank=sum(s)}
