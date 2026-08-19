const $ = (s) => document.querySelector(s);
const $$ = (s) => [...document.querySelectorAll(s)];
const profileStore=()=>{try{return JSON.parse(localStorage.getItem('linesbook_profile')||'null')}catch{return null}};
const state = { profile: profileStore(), sports: [], poly: [], kalshi: [], selected: null, league: 'all', market: 'h2h', search: '', history: new Map(), chartRange: '1W', chartLoading: false, lineArchive: new Map(), watchlist: new Set(JSON.parse(localStorage.getItem('linesbook_watchlist')||'[]')), alerts: JSON.parse(localStorage.getItem('linesbook_alerts')||'[]'), replayTimer:null, portfolio: JSON.parse(localStorage.getItem('linesbook_portfolio')||'null') || {cash:10000,positions:[],trades:[],realized:0}, signalEngine:{server:false,lastScan:0}, challengeIndex:0, challengeResults:JSON.parse(localStorage.getItem('linesbook_challenge_results')||'[]') };
const sportMap = { NFL:'americanfootball_nfl', NBA:'basketball_nba', MLB:'baseball_mlb', NHL:'icehockey_nhl' };
const demoSports = [
  ['MLB','2026-07-31T23:05:00Z','New York Yankees','Boston Red Sox',-142,-135,'FanDuel',1.9],
  ['MLB','2026-08-01T00:10:00Z','Los Angeles Dodgers','San Diego Padres',-118,-110,'DraftKings',-1.2],
  ['MLB','2026-08-01T01:40:00Z','Chicago Cubs','Milwaukee Brewers',125,132,'BetMGM',3.4],
  ['NFL','2026-08-08T00:00:00Z','Pittsburgh Steelers','Philadelphia Eagles',105,112,'Caesars',2.7],
  ['NFL','2026-08-09T23:00:00Z','New York Giants','Buffalo Bills',155,165,'Fanatics',-2.1],
  ['NBA','2026-10-21T23:30:00Z','New York Knicks','Boston Celtics',145,152,'DraftKings',4.8],
  ['NHL','2026-10-08T23:00:00Z','New York Rangers','New Jersey Devils',-105,102,'BetRivers',-0.8]
].map((d,i)=>({id:'demo'+i,league:d[0],commence:d[1],away:d[2],home:d[3],consensus:d[4],best:d[5],book:d[6],move:d[7],market:'Moneyline',demo:true}));
const demoPoly = [
  {id:'p1',source:'POLYMARKET',title:'Will the New York Yankees win tonight?',price:.61,volume:124380,move:2.3},
  {id:'p2',source:'POLYMARKET',title:'Will the Chiefs win the AFC Championship?',price:.28,volume:88210,move:-1.4},
  {id:'p3',source:'POLYMARKET',title:'Will the Dodgers win the World Series?',price:.19,volume:212400,move:0.9},
  {id:'p4',source:'POLYMARKET',title:'Will Boston win the NBA championship?',price:.24,volume:159800,move:-2.1}
];
const demoKalshi = [
  {id:'k1',source:'KALSHI',title:'New York to win today',price:.59,volume:79320,move:1.6},
  {id:'k2',source:'KALSHI',title:'Philadelphia to win pro football championship',price:.12,volume:188300,move:3.1},
  {id:'k3',source:'KALSHI',title:'Los Angeles to win baseball championship',price:.21,volume:110450,move:-0.7},
  {id:'k4',source:'KALSHI',title:'Boston to win basketball championship',price:.25,volume:97320,move:1.2}
];
function log(msg){const t=new Date().toLocaleTimeString([],{hour12:false}); $('#systemLog').insertAdjacentHTML('afterbegin',`<div class="log-line">${t} ${esc(msg)}</div>`);}
function esc(v=''){return String(v).replace(/[&<>"']/g,m=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[m]));}
function americanProb(o){return o<0?(-o)/((-o)+100):100/(o+100)}
function fmtOdds(o){if(o===null||o===undefined||Number.isNaN(o))return '—'; return o>0?`+${Math.round(o)}`:`${Math.round(o)}`}
function fmtPct(n){return `${n>=0?'+':''}${Number(n).toFixed(1)}%`}
function cls(n){return n>0?'up':n<0?'down':'flat'}
function formatVol(v){v=Number(v)||0;return v>=1e6?`$${(v/1e6).toFixed(1)}M`:v>=1e3?`$${(v/1e3).toFixed(0)}K`:`$${v.toFixed(0)}`}
function median(arr){const a=arr.filter(Number.isFinite).sort((x,y)=>x-y);if(!a.length)return null;const m=Math.floor(a.length/2);return a.length%2?a[m]:(a[m-1]+a[m])/2}
function oddsToDecimal(o){return o>0?1+o/100:1+100/Math.abs(o)}
function decimalToAmerican(d){return d>=2?(d-1)*100:-100/(d-1)}
function nowTime(){return new Date().toLocaleTimeString([],{hour:'2-digit',minute:'2-digit'})}
function seedHistory(item){if(!state.history.has(item.id)){const current=item.best ?? item.price*100;const delta=item.move||0;const now=Date.now();state.history.set(item.id,Array.from({length:18},(_,i)=>({t:now-(17-i)*3600000,v:current-(delta*(17-i)/17)+(Math.sin(i*1.7)*Math.max(.4,Math.abs(delta)*.18))})))}}
function getApiKey(){return localStorage.getItem('linesbook_odds_key')||''}
function archiveKey(id){return `linesbook_line_history_${id}`}
function getLineArchive(id){
  if(state.lineArchive.has(id))return state.lineArchive.get(id);
  let rows=[];try{rows=JSON.parse(localStorage.getItem(archiveKey(id))||'[]')}catch{}
  rows=Array.isArray(rows)?rows:[];state.lineArchive.set(id,rows);return rows;
}
function saveLineSnapshot(item,force=false){
  if(!item||item.source)return;
  const rows=getLineArchive(item.id),now=Date.now(),last=rows.at(-1);
  const snapshot={t:now,best:Number(item.best),consensus:Number(item.consensus),book:item.book||'—',offers:(item.offers||[]).map(o=>({book:o.book,price:Number(o.price),point:Number.isFinite(o.point)?Number(o.point):null}))};
  const changed=!last||last.best!==snapshot.best||last.consensus!==snapshot.consensus||last.book!==snapshot.book;
  if(force||changed||now-(last?.t||0)>15*60*1000){rows.push(snapshot);while(rows.length>500)rows.shift();localStorage.setItem(archiveKey(item.id),JSON.stringify(rows));state.lineArchive.set(item.id,rows)}
  state.history.set(item.id,rows.map(r=>({t:r.t,v:r.best})));
}
function seedDemoLineArchive(item){
  if(!item||item.source)return;const existing=getLineArchive(item.id);if(existing.length>10)return;
  const now=Date.now(),base=Number(item.best),books=['FanDuel','DraftKings','BetMGM','Caesars','Fanatics'];
  // Seed a realistic same-day tape so a recruiter can click any displayed line and inspect intraday movement.
  const rows=Array.from({length:33},(_,i)=>{const elapsed=i/32;const trend=(elapsed-1)*(item.move||1.8)*2.1;const wave=Math.sin(i*.82)*1.8+Math.sin(i*.27)*1.1;const best=Math.round(base+trend+wave);return {t:now-(32-i)*15*60*1000,best,consensus:Math.round(best+(i%3-1)*2),book:books[i%books.length],offers:books.slice(0,3+(i%3)).map((book,j)=>({book,price:best-(j%2)*3,point:null}))}});
  localStorage.setItem(archiveKey(item.id),JSON.stringify(rows));state.lineArchive.set(item.id,rows);state.history.set(item.id,rows.map(r=>({t:r.t,v:r.best})));
}
function renderLineArchive(item){
  const body=$('#lineHistoryRows'),summary=$('#lineSummary'),subtitle=$('#lineArchiveSubtitle');if(!body||!summary)return;
  if(!item||item.source){subtitle.textContent='SELECT A SPORTSBOOK MARKET';summary.innerHTML='<div><span>OPEN</span><strong>—</strong></div><div><span>CURRENT</span><strong>—</strong></div><div><span>HIGH</span><strong>—</strong></div><div><span>LOW</span><strong>—</strong></div><div><span>SNAPSHOTS</span><strong>0</strong></div>';body.innerHTML='<tr><td colspan="6">SELECT A SPORTSBOOK MARKET TO VIEW ITS LINE HISTORY</td></tr>';return}
  const rows=getLineArchive(item.id);subtitle.textContent=`${item.away} @ ${item.home} · ${item.market}`;
  if(!rows.length){body.innerHTML='<tr><td colspan="6">NO STORED HISTORY YET. REFRESHING THE FEED WILL BEGIN RECORDING CHANGES.</td></tr>';return}
  const vals=rows.map(r=>r.best),open=rows[0],last=rows.at(-1),high=Math.max(...vals),low=Math.min(...vals);
  summary.innerHTML=`<div><span>OPEN</span><strong>${fmtOdds(open.best)}</strong></div><div><span>CURRENT</span><strong>${fmtOdds(last.best)}</strong></div><div><span>HIGH</span><strong>${fmtOdds(high)}</strong></div><div><span>LOW</span><strong>${fmtOdds(low)}</strong></div><div><span>SNAPSHOTS</span><strong>${rows.length}</strong></div>`;
  body.innerHTML=rows.slice().reverse().map((r,i)=>`<tr class="${i===rows.length-1?'opening-row':''}" data-history-index="${rows.length-1-i}"><td>${i===rows.length-1?'OPEN · ':''}${new Date(r.t).toLocaleString([],{month:'short',day:'numeric',hour:'numeric',minute:'2-digit'})}</td><td class="price best"><button class="line-link best-line" data-history-line="best" data-history-index="${rows.length-1-i}">${fmtOdds(r.best)}</button></td><td><button class="line-link consensus-line" data-history-line="consensus" data-history-index="${rows.length-1-i}">${fmtOdds(r.consensus)}</button></td><td>${esc(r.book)}</td><td>${(americanProb(r.best)*100).toFixed(1)}%</td><td>${r.offers?.length||0}</td></tr>`).join('');
}
function exportLineHistory(){
  const item=state.selected;if(!item||item.source){toast('SELECT A SPORTSBOOK MARKET');return}const rows=getLineArchive(item.id);if(!rows.length){toast('NO LINE HISTORY TO EXPORT');return}
  const csv=['timestamp,event,market,best_line,consensus,best_book,implied_probability,books_tracked',...rows.map(r=>[new Date(r.t).toISOString(),`"${(`${item.away} @ ${item.home}`).replaceAll('"','""')}"`,`"${item.market}"`,r.best,r.consensus,`"${String(r.book).replaceAll('"','""')}"`,(americanProb(r.best)*100).toFixed(2),r.offers?.length||0].join(','))].join('\n');
  const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([csv],{type:'text/csv'}));a.download=`linesbook-${item.id}-line-history.csv`;a.click();URL.revokeObjectURL(a.href);toast('LINE HISTORY EXPORTED');
}

function intradayRows(item){
  const rows=getLineArchive(item.id);if(!rows.length)return [];
  const lastDay=new Date(rows.at(-1).t);return rows.filter(r=>{const d=new Date(r.t);return d.getFullYear()===lastDay.getFullYear()&&d.getMonth()===lastDay.getMonth()&&d.getDate()===lastDay.getDate()});
}
function intradayMarkup(item){
  const rows=intradayRows(item),vals=rows.map(r=>r.best),open=rows[0],last=rows.at(-1),high=vals.length?Math.max(...vals):null,low=vals.length?Math.min(...vals):null;
  return `<section class="inspector-section intraday-section"><div class="inspector-section-head"><span>INTRADAY LINE HISTORY</span><small>${rows.length?`${rows.length} SNAPSHOTS · ${new Date(last.t).toLocaleDateString()}`:'NO SNAPSHOTS'}</small></div>${rows.length?`<div class="intraday-metrics"><div><span>OPEN</span><b>${fmtOdds(open.best)}</b></div><div><span>HIGH</span><b>${fmtOdds(high)}</b></div><div><span>LOW</span><b>${fmtOdds(low)}</b></div><div><span>LAST</span><b>${fmtOdds(last.best)}</b></div></div><canvas id="lineDayChart" width="720" height="220" aria-label="Intraday line history chart"></canvas><div class="intraday-tape">${rows.slice().reverse().slice(0,12).map((r,i)=>`<button type="button" data-history-line="best" data-history-index="${getLineArchive(item.id).indexOf(r)}"><time>${new Date(r.t).toLocaleTimeString([],{hour:'numeric',minute:'2-digit'})}</time><b>${fmtOdds(r.best)}</b><small>${esc(r.book)}</small></button>`).join('')}</div><p class="inspector-note">Live sportsbook history begins when LinesBook first records the market and grows whenever the feed is refreshed. Demo markets use clearly labeled sample intraday data.</p>`:'<div class="empty-state">No line snapshots have been recorded for this day yet. Refresh the sportsbook feed to begin building the tape.</div>'}</section>`;
}
function drawIntradayChart(item){
  const c=$('#lineDayChart');if(!c)return;const pts=intradayRows(item);if(pts.length<2)return;const ctx=c.getContext('2d'),dpr=devicePixelRatio||1,w=c.clientWidth||680,h=210;c.width=w*dpr;c.height=h*dpr;ctx.setTransform(dpr,0,0,dpr,0,0);ctx.clearRect(0,0,w,h);
  const vals=pts.map(p=>p.best),pad={l:45,r:14,t:14,b:32};let min=Math.min(...vals),max=Math.max(...vals);const extra=Math.max(2,(max-min)*.2);min-=extra;max+=extra;const span=max-min||1;
  ctx.strokeStyle='#1e3a5f';ctx.lineWidth=1;for(let i=0;i<4;i++){const y=pad.t+(h-pad.t-pad.b)*i/3;ctx.beginPath();ctx.moveTo(pad.l,y);ctx.lineTo(w-pad.r,y);ctx.stroke();ctx.fillStyle='#7890a8';ctx.font='9px IBM Plex Mono';ctx.textAlign='right';ctx.fillText(fmtOdds(max-span*i/3),pad.l-7,y+3)}
  const xFor=i=>pad.l+(w-pad.l-pad.r)*i/(pts.length-1),yFor=v=>pad.t+(max-v)/span*(h-pad.t-pad.b);
  const grad=ctx.createLinearGradient(0,pad.t,0,h-pad.b);grad.addColorStop(0,'rgba(59,130,246,.28)');grad.addColorStop(1,'rgba(59,130,246,0)');ctx.beginPath();pts.forEach((p,i)=>i?ctx.lineTo(xFor(i),yFor(p.best)):ctx.moveTo(xFor(i),yFor(p.best)));ctx.lineTo(xFor(pts.length-1),h-pad.b);ctx.lineTo(xFor(0),h-pad.b);ctx.closePath();ctx.fillStyle=grad;ctx.fill();
  ctx.strokeStyle='#60a5fa';ctx.lineWidth=2.5;ctx.beginPath();pts.forEach((p,i)=>i?ctx.lineTo(xFor(i),yFor(p.best)):ctx.moveTo(xFor(i),yFor(p.best)));ctx.stroke();
  ctx.fillStyle='#8ba1b8';ctx.font='9px IBM Plex Mono';ctx.textAlign='center';[0,Math.floor((pts.length-1)/2),pts.length-1].forEach(i=>ctx.fillText(new Date(pts[i].t).toLocaleTimeString([],{hour:'numeric',minute:'2-digit'}),xFor(i),h-9));
  const last=pts.at(-1);ctx.fillStyle='#22c55e';ctx.beginPath();ctx.arc(xFor(pts.length-1),yFor(last.best),4,0,Math.PI*2);ctx.fill();
}


async function fetchSports(){
  const leagues=state.league==='all'?Object.keys(sportMap):[state.league];
  let rows=[]; let serverWorked=false; let failures=0;
  for(const league of leagues){
    try{
      const url=`/api/odds?sport=${encodeURIComponent(sportMap[league])}&market=${encodeURIComponent(state.market)}`;
      const res=await fetch(url,{cache:'no-store'});
      const payload=await res.json().catch(()=>({}));
      if(res.ok){
        const games=Array.isArray(payload.events)?payload.events:[];
        rows.push(...games.map(g=>normalizeOddsGame(g,league,state.market)).filter(Boolean));
        serverWorked=true;
        log(`${league} ODDS: ${games.length} EVENTS${payload.cached?' · CACHE':''}`);
        continue;
      }
      failures++;
      const detail=payload.detail||payload.error||`HTTP ${res.status}`;
      log(`${league} ODDS ERROR ${res.status} · ${detail}`);
      // Private/local development fallback only. Production should keep the key server-side.
      const localKey=getApiKey();
      if(localKey && location.hostname==='localhost' && res.status===503){
        const direct=`https://api.the-odds-api.com/v4/sports/${sportMap[league]}/odds?apiKey=${encodeURIComponent(localKey)}&regions=us&markets=${encodeURIComponent(state.market)}&oddsFormat=american&dateFormat=iso`;
        const directRes=await fetch(direct);
        const directPayload=await directRes.json().catch(()=>[]);
        if(!directRes.ok) throw new Error(`${directRes.status} ${directPayload?.message||directPayload?.error||'local API request failed'}`);
        rows.push(...(Array.isArray(directPayload)?directPayload:[]).map(g=>normalizeOddsGame(g,league,state.market)).filter(Boolean));
        serverWorked=true;
      }
    }catch(e){
      failures++;
      log(`${league} ODDS ERROR ${e.name==='AbortError'?'TIMEOUT':e.message||'NETWORK ERROR'}`);
    }
  }
  state.signalEngine.server=serverWorked;
  if(rows.length){
    state.sports=rows;
    $('#oddsDot').classList.add('connected');
    log(`SPORTSBOOK FEED: ${rows.length} EVENTS · ${serverWorked?'SERVER':'LOCAL'}`);
  }else{
    state.sports=demoSports;
    $('#oddsDot').classList.remove('connected');
    log(`SPORTSBOOK FEED: FALLBACK DEMO · ${failures} REQUESTS FAILED`);
  }
}
function normalizeOddsGame(g,league,market){
  const offers=[], outcomeGroups={};
  for(const b of g.bookmakers||[]){for(const m of b.markets||[]){if(m.key!==market)continue;for(const o of m.outcomes||[]){
    const raw={book:b.title,price:Number(o.price),point:Number.isFinite(Number(o.point))?Number(o.point):null,label:o.name};
    if(!outcomeGroups[o.name])outcomeGroups[o.name]=[];outcomeGroups[o.name].push(raw);
    if(market==='h2h' && o.name===g.home_team) offers.push({...raw,label:g.home_team});
    if(market==='spreads' && o.name===g.home_team) offers.push({...raw,label:`${g.home_team} ${Number(o.point)>0?'+':''}${o.point}`});
    if(market==='totals' && o.name==='Over') offers.push({...raw,label:`O ${o.point}`});
  }}}
  if(!offers.length)return null;
  let best=offers.reduce((a,b)=>oddsToDecimal(b.price)>oddsToDecimal(a.price)?b:a);
  let consensus=median(offers.map(x=>x.price));
  const old=JSON.parse(localStorage.getItem(`lb_${g.id}_${market}`)||'null');
  const move=old?((americanProb(old)-americanProb(best.price))*100):0;
  localStorage.setItem(`lb_${g.id}_${market}`,JSON.stringify(best.price));
  return {id:`${g.id}_${market}`,league,commence:g.commence_time,away:g.away_team,home:g.home_team,consensus,best:best.price,book:best.book,move,market:market==='h2h'?'Moneyline':market==='spreads'?`Spread ${best.point}`:`Total ${best.point}`,offers,outcomeGroups};
}
async function fetchPolymarket(){
  try{
    const res=await fetch('https://gamma-api.polymarket.com/events?active=true&closed=false&limit=40&order=volume24hr&ascending=false');
    if(!res.ok)throw new Error(res.status); const data=await res.json();
    state.poly=data.flatMap(e=>(e.markets||[]).map(m=>{
      let prices=[];try{prices=JSON.parse(m.outcomePrices||'[]').map(Number)}catch{}
      let tokenIds=[];try{tokenIds=Array.isArray(m.clobTokenIds)?m.clobTokenIds:JSON.parse(m.clobTokenIds||'[]')}catch{}
      return {id:`poly_${m.id}`,source:'POLYMARKET',title:m.question||e.title,price:(prices[0] ?? Number(m.lastTradePrice) ?? 0),volume:Number(m.volume24hr||m.volume||0),move:Number(m.oneDayPriceChange||0)*100,url:m.slug?`https://polymarket.com/event/${m.slug}`:'',tokenId:tokenIds[0]||''}
    })).filter(x=>x.price>0&&x.price<1).slice(0,20);
    if(!state.poly.length)throw new Error('empty'); $('#polyDot').classList.add('connected');$('#polyStatus').textContent='LIVE';log(`POLYMARKET: ${state.poly.length} MARKETS`);
  }catch(e){state.poly=demoPoly;$('#polyDot').classList.remove('connected');$('#polyStatus').textContent='DEMO';log(`POLYMARKET FALLBACK: ${e.message}`)}
}
async function fetchKalshi(){
  try{
    $('#kalshiStatus').textContent='CONNECTING';
    const res=await fetch('/api/kalshi/markets',{cache:'no-store'});
    if(!res.ok){const err=await res.json().catch(()=>({}));throw new Error(err.error||`HTTP ${res.status}`)}
    const d=await res.json();
    const toProbability=m=>{
      const dollar=m.yes_bid_dollars||m.last_price_dollars||m.yes_ask_dollars;
      if(dollar!==undefined&&dollar!==null&&dollar!=='')return Number(dollar);
      const cents=m.yes_bid??m.last_price??m.yes_ask??0;
      return Number(cents)/100;
    };
    state.kalshi=(d.markets||[]).map(m=>({
      id:`kalshi_${m.ticker}`,source:'KALSHI',title:m.title||m.subtitle||m.yes_sub_title||m.event_ticker||m.ticker,
      price:toProbability(m),volume:Number(m.volume_24h_fp||m.volume_24h||m.volume_fp||m.volume||0),
      move:Number(m.price_delta_dollars||m.price_delta||0)*(m.price_delta_dollars?100:1),ticker:m.ticker,eventTicker:m.event_ticker||''
    })).filter(x=>Number.isFinite(x.price)&&x.price>0&&x.price<1).sort((a,b)=>b.volume-a.volume).slice(0,30);
    if(!state.kalshi.length)throw new Error('No priced open markets returned');
    $('#kalshiDot').classList.add('connected');$('#kalshiStatus').textContent='LIVE';log(`KALSHI: ${state.kalshi.length} MARKETS`);
  }catch(e){
    state.kalshi=demoKalshi;$('#kalshiDot').classList.remove('connected');$('#kalshiStatus').textContent='DEMO';log(`KALSHI FALLBACK: ${e.message}`)
  }
}
function filteredSports(){return state.sports.filter(x=>(state.league==='all'||x.league===state.league)&&(`${x.away} ${x.home}`.toLowerCase().includes(state.search.toLowerCase())))}
function signalBreadth(x){
  if(x.source) return {count:0,total:0,ratio:0,label:'EVENT MARKET'};
  const offers=x.offers||[]; const total=offers.length;
  const prices=offers.map(o=>Number(o.price)).filter(Number.isFinite);
  const center=median(prices); const direction=Number(x.move)||0;
  const same=prices.filter(p=>Math.abs((americanProb(p)-americanProb(center))*100)>0.15 && Math.sign((americanProb(p)-americanProb(center))*100)===Math.sign(direction)).length;
  const ratio=total?Math.min(1,Math.max(0,same/total)):0;
  return {count:same,total,ratio,label:total?`${same}/${total} BOOKS`: 'NO BOOKS'};
}
function crossMarketSignal(x){
  if(x.source)return null;
  const d=divergenceFor(x); return d&&d.prediction?d:null;
}
function signalScore(x){
  const abs=Math.min(12,Math.abs(Number(x.move)||0));
  const magnitude=Math.min(40,abs/12*40);
  const breadth=signalBreadth(x);
  const breadthScore=x.source?12:breadth.ratio*28;
  const cross=crossMarketSignal(x);
  const crossScore=cross?Math.min(22,Math.abs(cross.diff)*2.5):0;
  const freshness=Math.min(10,Math.abs(Number(x.move)||0)>2?10:Math.abs(Number(x.move)||0)>1?7:4);
  const score=Math.round(Math.min(100,Math.max(0,magnitude+breadthScore+crossScore+freshness)));
  let type='MOMENTUM';
  if(cross && Math.abs(cross.diff)>=4) type='DIVERGENCE';
  else if(!x.source && breadth.ratio>=.65 && abs>=1.5) type='STEAM MOVE';
  else if(abs>=4) type='LARGE MOVE';
  return {score,type,breadth,cross};
}
function buildSignals(){
  return [...state.sports,...state.poly,...state.kalshi].map(x=>({...x,signal:signalScore(x)})).sort((a,b)=>b.signal.score-a.signal.score);
}
function signalLabel(x){return x.signal?.type||'WATCH'}
function renderWhyMoved(x){
  const el=$('#whyMovedPanel'),title=$('#whyMovedMarket'); if(!el||!title)return;
  if(!x){title.textContent='SELECT A SIGNAL';el.innerHTML='<div class="empty-state">Select a signal to inspect the evidence behind the move.</div>';return}
  const s=x.signal||signalScore(x),name=x.title||`${x.away} @ ${x.home}`,move=x.source?Math.round(x.price*100)+'¢':fmtOdds(x.best),breadth=s.breadth;
  const evidence=[];
  if(x.source) evidence.push({k:'SOURCE',v:`${x.source} event-contract price`});
  else evidence.push({k:'BOOK BREADTH',v:`${breadth.label} showing aligned pricing pressure`});
  if(Math.abs(Number(x.move)||0)>2) evidence.push({k:'MOVE SIZE',v:`${fmtPct(x.move)} is large relative to the current session`});
  if(s.cross) evidence.push({k:'CROSS-MARKET',v:`${s.cross.prediction.source} differs by ${Math.abs(s.cross.diff).toFixed(1)} probability points`});
  else evidence.push({k:'CONSENSUS',v:x.source?'No sportsbook comparison available':`Best ${fmtOdds(x.best)} vs median ${fmtOdds(x.consensus)}`});
  const interpretation=s.type==='DIVERGENCE'?'Different market populations are assigning meaningfully different probabilities.':s.type==='STEAM MOVE'?'Multiple books moved in the same direction, making an isolated quote adjustment less likely.':Math.abs(Number(x.move)||0)>3?'The market is repricing quickly; inspect the event timeline and source data before drawing a conclusion.':'The move is notable but needs more context before it becomes a high-conviction signal.';
  title.textContent=name;
  el.innerHTML=`<div class="why-score"><div><span>SIGNAL</span><strong>${esc(s.type)}</strong></div><div><span>CONFIDENCE</span><strong>${s.score}/100</strong></div><div><span>LAST</span><strong>${esc(move)}</strong></div></div><p class="why-lead">${esc(interpretation)}</p><div class="evidence-list">${evidence.map(e=>`<div><span>${esc(e.k)}</span><b>${esc(e.v)}</b></div>`).join('')}</div><button class="primary-cta signal-open-btn" data-signal-id="${esc(x.id)}">OPEN MARKET DETAIL</button>`;
}
function renderScanner(){
  const signals=buildSignals(),high=signals.filter(x=>x.signal.score>=75),steam=signals.filter(x=>x.signal.type==='STEAM MOVE'),divs=signals.filter(x=>x.signal.cross&&Math.abs(x.signal.cross.diff)>=3);
  $('#signalCount').textContent=high.length;$('#steamCount').textContent=steam.length;$('#scannerDivergenceCount').textContent=divs.length;$('#scannerDataMode').textContent=state.signalEngine.server?'LIVE SERVER':'DEMO / LOCAL';$('#scannerUpdated').textContent=`SCANNED ${nowTime()}`;
  const top=signals[0];$('#scannerTopScore').textContent=top?top.signal.score:'—';$('#scannerHeadline').textContent=top?`${signalLabel(top)}: ${top.title||`${top.away} @ ${top.home}`}`:'No markets available';$('#scannerSummary').textContent=top?`${top.signal.breadth.label}${top.signal.cross?` · ${top.signal.cross.prediction.source} gap ${Math.abs(top.signal.cross.diff).toFixed(1)} pts`:''} · ${top.signal.score}/100 signal strength.`:'Refresh the feed to begin scanning.';
  $('#signalList').innerHTML=signals.slice(0,6).map(x=>`<button class="signal-row" data-signal-id="${esc(x.id)}"><div><span>${esc(signalLabel(x))}</span><b>${esc(x.title||`${x.away} @ ${x.home}`)}</b><small>${esc(x.signal.breadth.label)}${x.signal.cross?` · ${Math.abs(x.signal.cross.diff).toFixed(1)}pt gap`:''}</small></div><strong>${x.signal.score}</strong></button>`).join('')||'<div class="empty-state">No signals yet.</div>';
  $('#scannerRows').innerHTML=signals.slice(0,14).map(x=>`<tr data-signal-id="${esc(x.id)}"><td><span class="signal-tag ${x.signal.type==='STEAM MOVE'?'steam':''}">${esc(x.signal.type)}</span></td><td>${esc(x.title||`${x.away} @ ${x.home}`)}</td><td class="${cls(x.move)}">${x.source?Math.round(x.price*100)+'¢':fmtPct(x.move)}</td><td>${esc(x.signal.breadth.label)}</td><td>${x.signal.cross?`${x.signal.cross.diff>=0?'+':''}${x.signal.cross.diff.toFixed(1)} pts`:'—'}</td><td><b class="signal-score">${x.signal.score}</b></td></tr>`).join('')||'<tr><td colspan="6">NO SIGNALS</td></tr>';
  $$('.signal-row,[data-signal-id]').forEach(el=>el.onclick=()=>{const x=signals.find(y=>y.id===el.dataset.signalId);if(x){renderWhyMoved(x);state.selected=x;renderDetail(x);}});
  if(top)renderWhyMoved(top); else renderWhyMoved(null);
}
function render(){
  const sports=filteredSports(); const predictions=[...state.poly,...state.kalshi].filter(x=>x.title.toLowerCase().includes(state.search.toLowerCase()));
  sports.forEach(x=>{if(x.demo&&getLineArchive(x.id).length<2)seedDemoLineArchive(x);saveLineSnapshot(x)});predictions.forEach(seedHistory);
  $('#eventsMetric').textContent=sports.length+predictions.length;$('#sourcesMetric').textContent=[state.signalEngine.server||getApiKey()?1:0,state.poly.length?1:0,state.kalshi.length?1:0].reduce((a,b)=>a+b,0)+'/3';$('#updatedMetric').textContent=nowTime();
  const allMoves=[...sports,...predictions].sort((a,b)=>Math.abs(b.move)-Math.abs(a.move));$('#moveMetric').textContent=allMoves.length?fmtPct(allMoves[0].move):'+0.0%';$('#moveMetric').className=allMoves[0]?cls(allMoves[0].move):'flat';
  $('#countAll').textContent=state.sports.length;for(const l of Object.keys(sportMap))$(`#count${l}`).textContent=state.sports.filter(x=>x.league===l).length;
  renderSports(sports);renderPredictions(predictions);renderMovers(allMoves);renderScanner();renderTicker(allMoves);renderMyTerminal();renderPersonalizedDashboard(allMoves);renderV9(allMoves);renderOpportunities();evaluateAlerts();$('#footerStatus').textContent=`${sports.length+predictions.length} MARKETS LOADED · ${nowTime()}`;
}
function sportsRow(x,full=false){const watched=state.watchlist.has(x.id);return `<tr data-id="${esc(x.id)}" data-type="sports"><td class="watch-cell"><button class="watch-btn ${watched?'active':''}" data-watch-id="${esc(x.id)}" title="${watched?'Remove from':'Add to'} watchlist">${watched?'★':'☆'}</button></td><td>${full?esc(x.league):new Date(x.commence).toLocaleTimeString([],{hour:'2-digit',minute:'2-digit'})}</td>${full?`<td>${new Date(x.commence).toLocaleString([],{month:'short',day:'numeric',hour:'numeric',minute:'2-digit'})}</td>`:''}<td class="event-cell">${esc(x.away)} @ ${esc(x.home)}</td>${full?`<td>${esc(x.market)}</td>`:''}<td class="price"><button class="line-link consensus-line" title="View today&apos;s line history" data-line-action="consensus" data-market-id="${esc(x.id)}">${fmtOdds(x.consensus)}</button></td><td class="price best"><button class="line-link best-line" title="View today&apos;s line history" data-line-action="best" data-market-id="${esc(x.id)}">${fmtOdds(x.best)}</button></td><td>${esc(x.book)}</td>${full?`<td>${(americanProb(x.best)*100).toFixed(1)}%</td>`:''}<td class="${cls(x.move)}">${fmtPct(x.move)}</td></tr>`}
function renderSports(sports){
  $('#overviewSportsRows').innerHTML=sports.slice(0,8).map(x=>sportsRow(x,false)).join('')||'<tr><td colspan="7">NO MARKETS</td></tr>';
  $('#sportsRows').innerHTML=sports.map(x=>sportsRow(x,true)).join('')||'<tr><td colspan="10">NO MARKETS MATCH FILTER</td></tr>';
  bindRows();
}
function contractHTML(x){return `<div class="contract-row" data-id="${esc(x.id)}" data-type="prediction"><div class="contract-top"><div class="contract-title">${esc(x.title)}</div><div class="contract-price">${Math.round(x.price*100)}¢</div></div><div class="prob-bar"><i style="width:${Math.max(1,Math.min(100,x.price*100))}%"></i></div><div class="contract-meta"><span>VOL ${formatVol(x.volume)}</span><span class="${cls(x.move)}">${fmtPct(x.move)}</span></div></div>`}
function renderPredictions(all){
  $('#polyMarkets').innerHTML=state.poly.filter(x=>x.title.toLowerCase().includes(state.search.toLowerCase())).map(contractHTML).join('')||'<div class="contract-row">NO MARKETS</div>';
  $('#kalshiMarkets').innerHTML=state.kalshi.filter(x=>x.title.toLowerCase().includes(state.search.toLowerCase())).map(contractHTML).join('')||'<div class="contract-row">NO MARKETS</div>';
  $('#predictionPreview').innerHTML=all.slice(0,8).map(x=>`<div class="preview-row" data-id="${esc(x.id)}" data-type="prediction"><span class="source-tag">${x.source==='POLYMARKET'?'POLY':'KAL'}</span><span>${esc(x.title)}</span><strong class="${cls(x.move)}">${Math.round(x.price*100)}¢</strong></div>`).join('');bindRows();
}
function renderMovers(moves){
  const small=moves.slice(0,7).map(x=>`<div class="mover-row" data-id="${esc(x.id)}" data-type="${x.source?'prediction':'sports'}"><span>${x.source||x.league}</span><small>${esc(x.title||`${x.away} @ ${x.home}`)}</small><strong class="${cls(x.move)}">${fmtPct(x.move)}</strong></div>`).join('');
  $('#moversList').innerHTML=small;$('#moversFull').innerHTML=moves.map(x=>`<div class="mover-row" data-id="${esc(x.id)}" data-type="${x.source?'prediction':'sports'}"><span>${x.source||x.league}</span><span>${esc(x.title||`${x.away} @ ${x.home}`)}</span><span>${x.source?Math.round(x.price*100)+'¢':fmtOdds(x.best)}</span><strong class="${cls(x.move)}">${fmtPct(x.move)}</strong></div>`).join('');bindRows();
}
function renderTicker(moves){$('#ticker').innerHTML=moves.slice(0,9).map(x=>`<div class="ticker-item"><b>${esc(x.source?x.source.slice(0,4):x.league)}</b><span>${x.source?Math.round(x.price*100)+'¢':fmtOdds(x.best)}</span><span class="${cls(x.move)}">${fmtPct(x.move)}</span></div>`).join('')}
function bindRows(){$$('[data-id]').forEach(el=>el.onclick=()=>selectMarket(el.dataset.id))}
async function selectMarket(id){
  const item=[...state.sports,...state.poly,...state.kalshi].find(x=>x.id===id);if(!item)return;
  state.selected=item;renderDetail(item);renderLineArchive(item);renderMyTerminal();setChartLoading(!!item.source);
  if(item.source){
    const loaded=await loadMarketHistory(item,state.chartRange);
    if(!loaded)seedHistory(item);
  }else {saveLineSnapshot(item,true);if(getLineArchive(item.id).length<2&&item.demo)seedDemoLineArchive(item);state.history.set(item.id,getLineArchive(item.id).map(r=>({t:r.t,v:r.best})));}
  setChartLoading(false);drawChart(item);
}
function renderDetail(x){const prediction=!!x.source,watched=state.watchlist.has(x.id);$('#detailPanel').innerHTML=`<span class="orange">${esc(prediction?x.source:x.league+' · '+x.market)}</span><h2>${esc(x.title||`${x.away} @ ${x.home}`)}</h2><p>${prediction?'Historical exchange prices are loaded into the chart when available. Event-contract prices represent market-implied probabilities.':'Best available sportsbook price compared with the market consensus.'}</p><div class="detail-actions"><button class="terminal-btn" data-watch-id="${esc(x.id)}">${watched?'★ WATCHING':'☆ ADD TO WATCHLIST'}</button><button class="terminal-btn" data-alert-for="${esc(x.id)}">CREATE ALERT</button></div><div class="detail-grid"><div><span>LAST</span><strong class="${cls(x.move)}">${prediction?Math.round(x.price*100)+'¢':fmtOdds(x.best)}</strong></div><div><span>MOVE</span><strong class="${cls(x.move)}">${fmtPct(x.move)}</strong></div><div><span>IMPLIED</span><strong>${prediction?(x.price*100).toFixed(1):(americanProb(x.best)*100).toFixed(1)}%</strong></div><div><span>${prediction?'VOLUME':'SOURCE'}</span><strong>${prediction?formatVol(x.volume):esc(x.book)}</strong></div></div>`}
function setChartLoading(on){state.chartLoading=on;const el=$('#chartStatus');if(el)el.textContent=on?'LOADING HISTORY…':(state.selected?.source?'EXCHANGE HISTORY':'STORED LINE HISTORY')}
function rangeConfig(range){
  const now=Math.floor(Date.now()/1000);
  if(range==='1D')return {start:now-86400,polyInterval:'1d',fidelity:5,kalshiPeriod:60};
  if(range==='1W')return {start:now-7*86400,polyInterval:'1w',fidelity:30,kalshiPeriod:60};
  if(range==='1M')return {start:now-30*86400,polyInterval:'1m',fidelity:240,kalshiPeriod:1440};
  return {start:now-180*86400,polyInterval:'max',fidelity:1440,kalshiPeriod:1440};
}
async function loadMarketHistory(item,range){
  try{
    const cfg=rangeConfig(range),end=Math.floor(Date.now()/1000);let points=[];
    if(item.source==='POLYMARKET'&&item.tokenId){
      const url=`https://clob.polymarket.com/prices-history?market=${encodeURIComponent(item.tokenId)}&startTs=${cfg.start}&endTs=${end}&interval=${cfg.polyInterval}&fidelity=${cfg.fidelity}`;
      const res=await fetch(url);if(!res.ok)throw new Error(`HTTP ${res.status}`);const data=await res.json();
      points=(data.history||[]).map(x=>({t:Number(x.t)*1000,v:Number(x.p)*100})).filter(x=>Number.isFinite(x.t)&&Number.isFinite(x.v));
    }
    if(item.source==='KALSHI'&&item.ticker){
      const params=new URLSearchParams({ticker:item.ticker,start:String(cfg.start),end:String(end),period:String(cfg.kalshiPeriod)});
      const res=await fetch(`/api/kalshi/candlesticks?${params}`,{cache:'no-store'});if(!res.ok){const err=await res.json().catch(()=>({}));throw new Error(err.error||`HTTP ${res.status}`)}const data=await res.json();
      const candles=(data.markets||[]).find(x=>x.market_ticker===item.ticker)?.candlesticks||[];
      points=candles.map(c=>{const raw=c.price?.close_dollars??c.price?.mean_dollars??c.yes_bid?.close_dollars??c.yes_ask?.close_dollars??c.previous_price;return {t:Number(c.end_period_ts)*1000,v:Number(raw)*100}}).filter(x=>Number.isFinite(x.t)&&Number.isFinite(x.v));
    }
    if(points.length>1){state.history.set(item.id,points.sort((a,b)=>a.t-b.t));log(`${item.source} HISTORY: ${points.length} POINTS (${range})`);return true}
    throw new Error('no historical points');
  }catch(e){log(`${item.source} HISTORY FALLBACK: ${e.message}`);return false}
}
function chartLabel(ts,range){const d=new Date(ts);return range==='1D'?d.toLocaleTimeString([],{hour:'numeric',minute:'2-digit'}):range==='1W'?d.toLocaleDateString([],{weekday:'short'}):d.toLocaleDateString([],{month:'short',day:'numeric'})}
function drawChart(item){
  const c=$('#priceChart'),ctx=c.getContext('2d'),dpr=devicePixelRatio||1,w=c.clientWidth||700,h=205;c.width=w*dpr;c.height=h*dpr;ctx.setTransform(dpr,0,0,dpr,0,0);ctx.clearRect(0,0,w,h);
  const raw=state.history.get(item.id)||[];const pts=raw.map((x,i)=>typeof x==='number'?{t:Date.now()-(raw.length-1-i)*3600000,v:x}:x).filter(x=>Number.isFinite(x.v));if(!pts.length)return;
  const vals=pts.map(x=>x.v),pad={l:42,r:14,t:15,b:28};let min=Math.min(...vals),max=Math.max(...vals);const extra=Math.max((max-min)*.12,item.source?1:.5);min-=extra;max+=extra;if(max===min){max++;min--}const range=max-min;
  ctx.strokeStyle='#1e3a5f';ctx.lineWidth=1;for(let i=0;i<5;i++){const y=pad.t+(h-pad.t-pad.b)*i/4;ctx.beginPath();ctx.moveTo(pad.l,y);ctx.lineTo(w-pad.r,y);ctx.stroke()}
  ctx.font='9px IBM Plex Mono';ctx.fillStyle='#7890a8';ctx.textAlign='right';for(let i=0;i<5;i++){const v=max-range*i/4;ctx.fillText(item.source?`${Math.round(v)}¢`:fmtOdds(v),pad.l-6,pad.t+(h-pad.t-pad.b)*i/4+3)}
  const count=Math.min(5,pts.length);ctx.textAlign='center';for(let i=0;i<count;i++){const idx=Math.round(i*(pts.length-1)/(count-1||1)),x=pad.l+(w-pad.l-pad.r)*idx/(pts.length-1||1);ctx.fillText(chartLabel(pts[idx].t,state.chartRange),x,h-8)}
  const gradient=ctx.createLinearGradient(0,pad.t,0,h-pad.b);gradient.addColorStop(0,'rgba(59,130,246,.28)');gradient.addColorStop(1,'rgba(59,130,246,0)');ctx.beginPath();pts.forEach((p,i)=>{const x=pad.l+(w-pad.l-pad.r)*i/(pts.length-1||1),y=pad.t+(max-p.v)/range*(h-pad.t-pad.b);i?ctx.lineTo(x,y):ctx.moveTo(x,y)});ctx.lineTo(w-pad.r,h-pad.b);ctx.lineTo(pad.l,h-pad.b);ctx.closePath();ctx.fillStyle=gradient;ctx.fill();
  ctx.strokeStyle='#3b82f6';ctx.lineWidth=2;ctx.beginPath();pts.forEach((p,i)=>{const x=pad.l+(w-pad.l-pad.r)*i/(pts.length-1||1),y=pad.t+(max-p.v)/range*(h-pad.t-pad.b);i?ctx.lineTo(x,y):ctx.moveTo(x,y)});ctx.stroke();
  const last=vals.at(-1),first=vals[0],change=item.source?last-first:((americanProb(last)-americanProb(first))*100);ctx.fillStyle=change>=0?'#22c55e':'#ef4444';ctx.beginPath();const lx=w-pad.r,ly=pad.t+(max-last)/range*(h-pad.t-pad.b);ctx.arc(lx,ly,4,0,Math.PI*2);ctx.fill();
  $('#chartHeading').textContent=item.source?`${item.source} PRICE HISTORY`:item.league;$('#chartSubheading').textContent=item.title||`${item.away} @ ${item.home}`;$('#chartOpen').textContent=item.source?`${first.toFixed(1)}¢`:fmtOdds(first);$('#chartLast').textContent=item.source?`${last.toFixed(1)}¢`:fmtOdds(last);$('#chartChange').textContent=item.source?`${change>=0?'+':''}${change.toFixed(1)}¢`:fmtPct(change);$('#chartChange').className=cls(change)
}
function setView(name){$$('.view').forEach(v=>v.classList.remove('active-view'));const view=$(`#${name}View`);if(!view)return;view.classList.add('active-view');$$('.fn').forEach(b=>b.classList.toggle('active',b.dataset.view===name));if(name==='scanner')renderScanner();if(name==='overview'&&state.selected)requestAnimationFrame(()=>drawChart(state.selected));if(name==='portfolio')renderPortfolio();if(name==='challenge')renderChallenge();if(name==='scenario')renderScenario();if(name==='research')renderResearch();if(name==='academy')renderAcademy();if(name==='opportunities')renderOpportunities();const hashName=name==='academy'?'learn':name;history.replaceState(null,'',`#${hashName}`);window.scrollTo({top:0,behavior:'smooth'})}
async function refreshAll(){$('#footerStatus').textContent='REFRESHING DATA FEEDS';await Promise.all([fetchSports(),fetchPolymarket(),fetchKalshi()]);render();if(!state.selected){const first=state.sports[0]||state.poly[0]||state.kalshi[0];if(first)selectMarket(first.id)}$('#footerStatus').textContent=`DATA REFRESH COMPLETE · ${nowTime()}`}
function updateClock(){const d=new Date();$('#clock').textContent=d.toLocaleString([],{month:'short',day:'2-digit',hour:'2-digit',minute:'2-digit',second:'2-digit',hour12:false}).toUpperCase()}

function toast(message){const old=document.querySelector('.toast');if(old)old.remove();const el=document.createElement('div');el.className='toast';el.textContent=message;document.body.appendChild(el);setTimeout(()=>el.remove(),2600)}
async function copyText(text,label='COPIED'){try{await navigator.clipboard.writeText(text);toast(label)}catch{const ta=document.createElement('textarea');ta.value=text;document.body.appendChild(ta);ta.select();document.execCommand('copy');ta.remove();toast(label)}}
function marketSnapshotText(){const x=state.selected;if(!x)return 'LinesBook — sports market intelligence across sportsbooks, Polymarket, and Kalshi.';const title=x.title||`${x.away} @ ${x.home}`;const price=x.source?`${Math.round(x.price*100)}¢`:fmtOdds(x.best);const implied=x.source?(x.price*100):(americanProb(x.best)*100);return `${title}\n${x.source||x.book}: ${price} (${implied.toFixed(1)}% implied)\nSession move: ${fmtPct(x.move)}\nTracked on LinesBook — the sports market intelligence terminal.`}
function exportSnapshot(){const x=state.selected||state.poly[0]||state.sports[0];if(!x){toast('SELECT A MARKET FIRST');return}const c=document.createElement('canvas');c.width=1200;c.height=630;const g=c.getContext('2d');const grad=g.createLinearGradient(0,0,1200,630);grad.addColorStop(0,'#07111f');grad.addColorStop(1,'#10294a');g.fillStyle=grad;g.fillRect(0,0,1200,630);g.strokeStyle='#25486d';g.lineWidth=2;g.strokeRect(52,52,1096,526);g.fillStyle='#3b82f6';g.fillRect(52,52,12,526);g.fillStyle='#f1f7ff';g.font='800 44px Inter, sans-serif';g.fillText('LINESBOOK',92,120);g.fillStyle='#7fa0c4';g.font='600 19px IBM Plex Mono, monospace';g.fillText('SPORTS MARKET INTELLIGENCE',92,154);const title=x.title||`${x.away} @ ${x.home}`;g.fillStyle='#f8fbff';g.font='800 48px Inter, sans-serif';wrapCanvasText(g,title,92,265,940,58);const price=x.source?`${Math.round(x.price*100)}¢`:fmtOdds(x.best);g.fillStyle=x.move>=0?'#22c55e':'#ef4444';g.font='700 72px IBM Plex Mono, monospace';g.fillText(price,92,425);g.font='700 28px IBM Plex Mono, monospace';g.fillText(`${fmtPct(x.move)} SESSION`,92,472);g.fillStyle='#8ba1b8';g.font='500 18px IBM Plex Mono, monospace';g.fillText(`${x.source||x.book}  •  ${new Date().toLocaleDateString()}`,92,535);g.fillStyle='#60a5fa';g.font='700 18px IBM Plex Mono, monospace';g.fillText('SEE THE MARKET, NOT JUST THE ODDS.',715,535);const a=document.createElement('a');a.download='linesbook-market-snapshot.png';a.href=c.toDataURL('image/png');a.click();toast('SOCIAL CARD EXPORTED')}
function wrapCanvasText(ctx,text,x,y,maxWidth,lineHeight){const words=text.split(' ');let line='';let row=0;for(const word of words){const test=line+word+' ';if(ctx.measureText(test).width>maxWidth&&line){ctx.fillText(line.trim(),x,y+row*lineHeight);line=word+' ';row++;if(row>2)break}else line=test}if(row<=2)ctx.fillText(line.trim(),x,y+row*lineHeight)}
function startDemo(){setView('overview');toast('DEMO STARTED: OVERVIEW');const steps=[['sportsbooks',3500,'LIVE ODDS MATRIX'],['prediction',7000,'POLYMARKET + KALSHI'],['movers',10500,'MARKET MOVERS'],['launch',14000,'PRODUCT STORY']];steps.forEach(([view,delay,msg])=>setTimeout(()=>{setView(view);toast(msg)},delay))}

function submitLead(payload){
  return fetch('/api/contact',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(payload)}).then(async r=>{
    const data=await r.json().catch(()=>({}));
    if(!r.ok) throw new Error(data.error||'Submission failed');
    return data;
  });
}

function setupSuggestionForm(){
  const form=$('#suggestionForm');if(!form)return;
  form.addEventListener('submit',async e=>{
    e.preventDefault();
    const payload={type:'feedback',category:$('#suggestionCategory').value,priority:$('#suggestionPriority').value,suggestion:$('#suggestionText').value.trim(),name:$('#suggestionName').value.trim(),email:$('#suggestionEmail').value.trim(),submittedAt:new Date().toISOString()};
    if(!payload.suggestion)return;
    const button=form.querySelector('button[type="submit"]'),msg=$('#suggestionMessage');
    button.disabled=true;button.textContent='SENDING...';msg.textContent='Sending your suggestion securely...';
    try{await submitLead(payload);msg.textContent='Suggestion received. Thanks for helping improve LinesBook.';form.reset();toast('SUGGESTION SENT')}
    catch(err){msg.textContent=err.message||'Could not send the suggestion. Please try again.';toast('SUGGESTION NOT SENT')}
    finally{button.disabled=false;button.textContent='SEND SUGGESTION'}
  });
}

function setupCofounderRecruiting(){
  const jumpToForm=()=>{setView('launch');setTimeout(()=>document.querySelector('#buildWithUs')?.scrollIntoView({behavior:'smooth',block:'start'}),120)};
  const buildBtn=$('#buildBtn');if(buildBtn)buildBtn.onclick=jumpToForm;
  const form=$('#cofounderForm');if(!form)return;
  form.onsubmit=async e=>{
    e.preventDefault();
    const application={
      type:'cofounder',submittedAt:new Date().toISOString(),
      name:$('#cfName').value.trim(),email:$('#cfEmail').value.trim(),organization:$('#cfOrg').value.trim(),
      linkedin:$('#cfLinkedIn').value.trim(),portfolio:$('#cfPortfolio').value.trim(),skill:$('#cfSkill').value,
      project:$('#cfProject').value.trim(),why:$('#cfWhy').value.trim(),notes:$('#cfElse').value.trim()
    };
    const msg=$('#cofounderMessage'),button=form.querySelector('button[type="submit"]');
    button.disabled=true;button.textContent='SENDING...';msg.textContent='Sending application securely...';msg.className='';
    try{
      await submitLead(application);
      msg.textContent=`Application sent. Daniel will receive an email notification.`;msg.className='application-success';
      form.reset();toast('APPLICATION SENT');log(`COFOUNDER APPLICATION: ${application.name.toUpperCase()}`);
    }catch(err){msg.textContent='Email delivery is not configured yet. Check the server email settings and try again.';msg.className='application-error';toast('APPLICATION NOT SENT')}
    finally{button.disabled=false;button.textContent='SUBMIT APPLICATION'}
  };
}

function setupMarketing(){
  const goLaunch=()=>setView('launch');$('#earlyAccessBtn').onclick=()=>{goLaunch();setTimeout(()=>$('#waitlistEmail')?.focus(),100)};$('#heroAccessBtn').onclick=()=>$('#waitlistEmail').focus();
  $('#copyPitchBtn').onclick=()=>copyText('LinesBook is a market intelligence platform for understanding how sports and prediction markets move.','ONE-LINE PITCH COPIED');
  $('#copySelectedBtn').onclick=()=>copyText(marketSnapshotText(),'MARKET SNAPSHOT COPIED');$('#downloadSnapshotBtn').onclick=exportSnapshot;$('#demoModeBtn').onclick=startDemo;
  $('#waitlistForm').onsubmit=async e=>{
    e.preventDefault();const email=$('#waitlistEmail').value.trim();if(!email)return;
    const button=e.target.querySelector('button'),msg=$('#waitlistMessage');button.disabled=true;button.textContent='SENDING...';
    try{await submitLead({type:'waitlist',email,submittedAt:new Date().toISOString()});msg.textContent='Request sent. You are on the LinesBook early-access list.';e.target.reset();toast('EARLY ACCESS REQUEST SENT')}
    catch{msg.textContent='Email delivery is not configured yet. Check the server settings.';toast('REQUEST NOT SENT')}
    finally{button.disabled=false;button.textContent='JOIN WAITLIST'}
  }
}


function lineProfit(odds,stake=100){return odds>0?stake*odds/100:stake*100/Math.abs(odds)}
function getOffersForLine(item,snapshot){
  let offers=(snapshot?.offers?.length?snapshot.offers:item.offers||[]).filter(o=>Number.isFinite(Number(o.price)));
  if(!offers.length){const names=['FanDuel','DraftKings','BetMGM','Caesars','Fanatics'];offers=names.map((book,i)=>({book,price:Math.round(Number(snapshot?.best??item.best)+(i%2?-(i+1)*2:i)),point:null}))}
  return offers.sort((a,b)=>oddsToDecimal(Number(b.price))-oddsToDecimal(Number(a.price)));
}
function lineMeaning(item,odds,consensus,snapshot){
  const prob=americanProb(odds)*100,consProb=americanProb(consensus)*100,diff=prob-consProb;
  const rows=getLineArchive(item.id),open=rows[0]?.best,prev=snapshot?rows[Math.max(0,rows.indexOf(snapshot)-1)]?.best:rows.at(-2)?.best;
  const openDelta=Number.isFinite(open)?prob-americanProb(open)*100:0;
  const prevDelta=Number.isFinite(prev)?prob-americanProb(prev)*100:0;
  const market=item.market||'Moneyline';let base='';
  if(market.startsWith('Moneyline'))base=odds<0?`The market prices ${item.home} as the favorite. A $100 stake would profit ${lineProfit(odds).toFixed(2)} if it wins.`:`The market prices ${item.home} as the underdog. A $100 stake would profit ${lineProfit(odds).toFixed(2)} if it wins.`;
  else if(market.startsWith('Spread'))base=`This price is attached to ${market.toLowerCase()}. The listed team must cover that point spread for the wager to win.`;
  else base=`This price is attached to ${market.toLowerCase()}. It reflects the cost of taking the over at the displayed total.`;
  const value=Math.abs(diff)<.15?'It is essentially in line with the market consensus.':diff<0?`It implies ${Math.abs(diff).toFixed(1)} percentage points less probability than consensus, making it a more bettor-friendly price.`:`It implies ${diff.toFixed(1)} percentage points more probability than consensus, making it more expensive than the market average.`;
  const movement=Math.abs(openDelta)<.15?'It is near its opening level.':openDelta>0?`Implied probability has risen ${openDelta.toFixed(1)} points from the open, indicating movement toward this outcome.`:`Implied probability has fallen ${Math.abs(openDelta).toFixed(1)} points from the open, indicating movement away from this outcome.`;
  const recent=Math.abs(prevDelta)<.15?'The latest snapshot shows no meaningful change.':prevDelta>0?`Since the prior snapshot, implied probability increased ${prevDelta.toFixed(1)} points.`:`Since the prior snapshot, implied probability decreased ${Math.abs(prevDelta).toFixed(1)} points.`;
  return `${base} ${value} ${movement} ${recent}`;
}
function openLineInspector(item,snapshot=null,kind='best'){
  if(!item)return;const dlg=$('#lineInspectorDialog');if(!dlg)return;
  if(item.source){
    const cents=Math.round(item.price*100),profit=100-item.price*100;
    $('#lineInspectorContent').innerHTML=`<div class="inspector-kicker">${esc(item.source)} CONTRACT</div><h2>${esc(item.title)}</h2><div class="inspector-hero"><strong>${cents}¢</strong><span>${(item.price*100).toFixed(1)}% IMPLIED PROBABILITY</span></div><div class="inspector-metrics"><div><span>COST FOR 100 SHARES</span><b>$${cents}</b></div><div><span>MAX PROFIT</span><b>$${profit.toFixed(0)}</b></div><div><span>SESSION MOVE</span><b class="${cls(item.move)}">${fmtPct(item.move)}</b></div><div><span>VOLUME</span><b>${formatVol(item.volume)}</b></div></div><section class="inspector-read"><span>WHAT THIS MEANS</span><p>Buying YES at ${cents}¢ costs $${cents} per 100 shares and pays $100 if the event resolves Yes. The market currently assigns approximately ${(item.price*100).toFixed(1)}% probability to that outcome. A higher price means greater market confidence.</p></section><p class="inspector-note">Exchange prices are market signals, not guarantees. Liquidity, spread, and settlement rules matter.</p>`;dlg.showModal();return;
  }
  const odds=Number(kind==='consensus'?(snapshot?.consensus??item.consensus):(snapshot?.best??item.best));
  const consensus=Number(snapshot?.consensus??item.consensus);const offers=getOffersForLine(item,snapshot);const best=offers[0],worst=offers.at(-1);const prob=americanProb(odds)*100;const decimal=oddsToDecimal(odds);const rows=getLineArchive(item.id);const open=rows[0];const time=snapshot?.t||Date.now();
  const title=`${item.away} @ ${item.home}`;const selectedBook=kind==='consensus'?'Market consensus':(snapshot?.book||item.book);
  $('#lineInspectorContent').innerHTML=`<div class="inspector-kicker">${esc(item.league)} · ${esc(item.market)} · ${new Date(time).toLocaleString()}</div><h2>${esc(title)}</h2><div class="inspector-hero"><strong>${fmtOdds(odds)}</strong><span>${esc(selectedBook)}</span></div><div class="inspector-metrics"><div><span>IMPLIED PROBABILITY</span><b>${prob.toFixed(1)}%</b></div><div><span>DECIMAL ODDS</span><b>${decimal.toFixed(2)}</b></div><div><span>$100 PROFIT</span><b>$${lineProfit(odds).toFixed(2)}</b></div><div><span>TOTAL RETURN</span><b>$${(100+lineProfit(odds)).toFixed(2)}</b></div><div><span>CONSENSUS</span><b>${fmtOdds(consensus)}</b></div><div><span>OPENING LINE</span><b>${open?fmtOdds(open.best):'—'}</b></div><div><span>BEST AVAILABLE</span><b>${fmtOdds(best?.price)}</b></div><div><span>WORST AVAILABLE</span><b>${fmtOdds(worst?.price)}</b></div></div><section class="inspector-read"><span>MARKET READ</span><p>${esc(lineMeaning(item,odds,consensus,snapshot))}</p></section><section class="inspector-section"><div class="inspector-section-head"><span>SPORTSBOOK COMPARISON</span><small>${offers.length} BOOKS TRACKED</small></div><div class="offer-table">${offers.map((o,i)=>`<div class="offer-row ${i===0?'top-offer':''}"><span>${esc(o.book)}</span><b>${fmtOdds(o.price)}</b><small>${(americanProb(o.price)*100).toFixed(1)}%</small><em>${i===0?'BEST':''}</em></div>`).join('')}</div></section><section class="inspector-section"><div class="inspector-section-head"><span>LINE CONTEXT</span></div><div class="context-grid"><div><span>VERSUS CONSENSUS</span><b>${((prob-americanProb(consensus)*100)>=0?'+':'')+(prob-americanProb(consensus)*100).toFixed(1)} pts</b></div><div><span>VERSUS OPEN</span><b>${open?(((prob-americanProb(open.best)*100)>=0?'+':'')+(prob-americanProb(open.best)*100).toFixed(1)+' pts'):'—'}</b></div><div><span>PRICE RANK</span><b>${kind==='consensus'?'Consensus':`1 of ${offers.length}`}</b></div><div><span>SNAPSHOT</span><b>${snapshot?'Historical':'Current'}</b></div></div></section>${intradayMarkup(item)}<p class="inspector-note">LinesBook explains price and movement using available market data. It does not identify the cause of a move unless verified news or injury data is connected.</p>`;
  dlg.showModal();requestAnimationFrame(()=>drawIntradayChart(item));
}
function setupLineInspector(){
  document.addEventListener('click',e=>{
    const line=e.target.closest('[data-line-action]');if(line){e.preventDefault();e.stopPropagation();const item=state.sports.find(x=>x.id===line.dataset.marketId);openLineInspector(item,null,line.dataset.lineAction);return}
    const hist=e.target.closest('[data-history-line]');if(hist){e.preventDefault();e.stopPropagation();const item=state.selected;if(!item||item.source)return;const row=getLineArchive(item.id)[Number(hist.dataset.historyIndex)];openLineInspector(item,row,hist.dataset.historyLine)}
  });
  $('#closeLineInspector')?.addEventListener('click',()=>$('#lineInspectorDialog').close());
}


function persistWatchlist(){localStorage.setItem('linesbook_watchlist',JSON.stringify([...state.watchlist]))}
function persistAlerts(){localStorage.setItem('linesbook_alerts',JSON.stringify(state.alerts))}
function allMarkets(){return [...state.sports,...state.poly,...state.kalshi]}
function marketTitle(x){return x?.title||`${x?.away||''} @ ${x?.home||''}`}
function toggleWatch(id){state.watchlist.has(id)?state.watchlist.delete(id):state.watchlist.add(id);persistWatchlist();render();if(state.selected?.id===id)renderDetail(state.selected);toast(state.watchlist.has(id)?'ADDED TO WATCHLIST':'REMOVED FROM WATCHLIST')}
function closestPrediction(item){if(!item||item.source)return null;const teams=[item.away,item.home].map(x=>String(x||'').toLowerCase().split(' ').at(-1));return [...state.poly,...state.kalshi].find(p=>teams.some(t=>t&&p.title.toLowerCase().includes(t)))||null}
function divergenceFor(item){if(!item||item.source)return null;const p=closestPrediction(item);if(!p)return {prediction:null,sportsProb:americanProb(item.best)*100,predProb:null,diff:null,label:'No matched market'};const sportsProb=americanProb(item.best)*100,predProb=p.price*100,diff=predProb-sportsProb;return {prediction:p,sportsProb,predProb,diff,label:Math.abs(diff)>=8?'High divergence':Math.abs(diff)>=4?'Moderate divergence':'Normal range'}}
function marketSummaryText(x){if(!x)return 'Choose any market to generate a data-driven summary.';if(x.source)return `${x.title} trades at ${Math.round(x.price*100)}¢, implying ${(x.price*100).toFixed(1)}%. The contract has moved ${fmtPct(x.move)} during the session with ${formatVol(x.volume)} in reported volume.`;const rows=getLineArchive(x.id),open=rows[0]?.best??x.consensus,current=x.best,openProb=americanProb(open)*100,currentProb=americanProb(current)*100,delta=currentProb-openProb;const direction=Math.abs(delta)<.2?'is nearly unchanged from':delta>0?'has strengthened from':'has weakened from';const div=divergenceFor(x);return `${x.home} ${direction} the opening market, moving from ${fmtOdds(open)} to ${fmtOdds(current)}. Current implied probability is ${currentProb.toFixed(1)}%, while consensus is ${(americanProb(x.consensus)*100).toFixed(1)}%. ${div?.prediction?`${div.prediction.source} implies ${div.predProb.toFixed(1)}%, a ${Math.abs(div.diff).toFixed(1)}-point ${div.diff>0?'premium':'discount'} versus the sportsbook price.`:'No directly matched prediction market is available in this demo feed.'}`}
function renderTimeline(item){const box=$('#movementTimeline');if(!box)return;if(!item||item.source){box.innerHTML='<div class="empty-state">Select a sportsbook market to view its movement timeline.</div>';$('#timelineSubtitle').textContent='SELECT A SPORTSBOOK MARKET';return}const rows=getLineArchive(item.id);$('#timelineSubtitle').textContent=marketTitle(item).toUpperCase();if(!rows.length){box.innerHTML='<div class="empty-state">No snapshots recorded.</div>';return}box.innerHTML=rows.slice().reverse().map((r,i,arr)=>{const previous=arr[i+1];const change=previous?(americanProb(r.best)-americanProb(previous.best))*100:0;return `<div class="timeline-event"><time>${new Date(r.t).toLocaleString([],{month:'short',day:'numeric',hour:'numeric',minute:'2-digit'})}</time><i class="${cls(change)}"></i><div><b>${r.book||'Market'} ${fmtOdds(r.best)}</b><span>${previous?`${change>=0?'+':''}${change.toFixed(1)} probability pts from prior snapshot`:'Opening snapshot'} · consensus ${fmtOdds(r.consensus)}</span></div></div>`}).join('')}
function renderMyTerminal(){const all=allMarkets(),watched=all.filter(x=>state.watchlist.has(x.id));if($('#watchCount'))$('#watchCount').textContent=`${watched.length} SAVED`;if($('#watchlistRows'))$('#watchlistRows').innerHTML=watched.length?watched.map(x=>`<div class="intel-row" data-id="${esc(x.id)}"><div><b>${esc(marketTitle(x))}</b><span>${esc(x.source||x.league)} · ${x.source?Math.round(x.price*100)+'¢':fmtOdds(x.best)}</span></div><button data-watch-id="${esc(x.id)}">REMOVE</button></div>`).join(''):'<div class="empty-state">Use the star beside any market to build your watchlist.</div>';if($('#alertsRows'))$('#alertsRows').innerHTML=state.alerts.length?state.alerts.map(a=>{const x=all.find(m=>m.id===a.marketId);return `<div class="intel-row"><div><b>${esc(x?marketTitle(x):'Unavailable market')}</b><span>${esc(alertDescription(a))}</span></div><button data-delete-alert="${esc(a.id)}">DELETE</button></div>`}).join(''):'<div class="empty-state">No alerts created.</div>';const x=state.selected;if($('#summarySubtitle'))$('#summarySubtitle').textContent=x?marketTitle(x).toUpperCase():'SELECT A MARKET';if($('#marketSummary'))$('#marketSummary').innerHTML=x?`<div class="summary-copy"><span class="viz-badge">DATA-DRIVEN</span><p>${esc(marketSummaryText(x))}</p></div>`:'Choose any market to generate a data-driven summary.';renderDivergence(x);renderTimeline(x);bindRows()}
function renderDivergence(x){const el=$('#divergencePanel');if(!el)return;if(!x||x.source){el.innerHTML='<div class="empty-state">Select a sportsbook market to compare it with a prediction market.</div>';return}const d=divergenceFor(x);if(!d.prediction){el.innerHTML=`<div class="signal-empty"><b>${d.label}</b><span>A matching Polymarket or Kalshi contract was not found in the current feed.</span></div>`;return}el.innerHTML=`<div class="divergence-score"><strong class="${cls(d.diff)}">${d.diff>=0?'+':''}${d.diff.toFixed(1)}</strong><span>PROBABILITY POINTS</span><b>${d.label.toUpperCase()}</b></div><div class="comparison-bars"><div><span>SPORTSBOOK</span><b>${d.sportsProb.toFixed(1)}%</b><i><em style="width:${d.sportsProb}%"></em></i></div><div><span>${esc(d.prediction.source)}</span><b>${d.predProb.toFixed(1)}%</b><i><em style="width:${d.predProb}%"></em></i></div></div><p>${esc(d.prediction.source)} is pricing this outcome ${Math.abs(d.diff).toFixed(1)} points ${d.diff>0?'higher':'lower'} than the best sportsbook line.</p>`}
function alertDescription(a){return ({odds_above:`Best odds ≥ ${fmtOdds(a.threshold)}`,odds_below:`Best odds ≤ ${fmtOdds(a.threshold)}`,move_abs:`Absolute move ≥ ${a.threshold}%`,divergence:`Divergence ≥ ${a.threshold} pts`})[a.type]||'Custom alert'}
function openAlertDialog(id){const select=$('#alertMarket');select.innerHTML=allMarkets().map(x=>`<option value="${esc(x.id)}" ${x.id===id?'selected':''}>${esc(marketTitle(x))}</option>`).join('');$('#alertDialog').showModal()}
function evaluateAlerts(){const now=Date.now();state.alerts.forEach(a=>{if(a.lastTriggered&&now-a.lastTriggered<60000)return;const x=allMarkets().find(m=>m.id===a.marketId);if(!x)return;let hit=false;if(a.type==='odds_above'&&!x.source)hit=x.best>=a.threshold;if(a.type==='odds_below'&&!x.source)hit=x.best<=a.threshold;if(a.type==='move_abs')hit=Math.abs(x.move)>=a.threshold;if(a.type==='divergence'&&!x.source){const d=divergenceFor(x);hit=d?.diff!=null&&Math.abs(d.diff)>=a.threshold}if(hit){a.lastTriggered=now;toast(`ALERT: ${marketTitle(x)}`);log(`ALERT TRIGGERED: ${marketTitle(x).toUpperCase()} · ${alertDescription(a)}`)}});persistAlerts()}
function setupMyTerminal(){document.addEventListener('click',e=>{const w=e.target.closest('[data-watch-id]');if(w){e.preventDefault();e.stopPropagation();toggleWatch(w.dataset.watchId);return}const a=e.target.closest('[data-alert-for]');if(a){e.preventDefault();openAlertDialog(a.dataset.alertFor);return}const d=e.target.closest('[data-delete-alert]');if(d){state.alerts=state.alerts.filter(x=>x.id!==d.dataset.deleteAlert);persistAlerts();renderMyTerminal();toast('ALERT DELETED')}});$('#newAlertBtn')?.addEventListener('click',()=>openAlertDialog(state.selected?.id));$('#closeAlertBtn')?.addEventListener('click',()=>$('#alertDialog').close());$('#alertForm')?.addEventListener('submit',e=>{e.preventDefault();const threshold=Number($('#alertThreshold').value);if(!Number.isFinite(threshold))return;state.alerts.push({id:`alert_${Date.now()}`,marketId:$('#alertMarket').value,type:$('#alertType').value,threshold,createdAt:Date.now()});persistAlerts();$('#alertDialog').close();e.target.reset();renderMyTerminal();toast('PRICE ALERT CREATED')})}

function syntheticOffers(x){if(x.offers?.length>1)return x.offers;const base=Number(x.best),books=['FanDuel','DraftKings','BetMGM','Caesars'];return books.map((book,i)=>({book,price:Math.round(base+(i-1.5)*4)}))}
function renderV9(moves=[...state.sports,...state.poly,...state.kalshi].sort((a,b)=>Math.abs(b.move)-Math.abs(a.move))){
  const heat=$('#marketHeatmap');if(!heat)return;heat.innerHTML=moves.slice(0,12).map(x=>`<div class="heat-tile ${cls(x.move)}" data-id="${esc(x.id)}"><span>${esc(x.source||x.league)}</span><b>${esc(marketTitle(x))}</b><strong>${fmtPct(x.move)}</strong></div>`).join('');
  const arbs=state.sports.map(x=>{const offers=syntheticOffers(x).sort((a,b)=>b.price-a.price),gap=offers[0].price-offers.at(-1).price;return {x,best:offers[0],worst:offers.at(-1),gap,edge:Math.max(0,gap/100)}}).filter(a=>a.gap>=6).sort((a,b)=>b.gap-a.gap);$('#arbCount').textContent=`${arbs.length} SIGNALS`;$('#arbScanner').innerHTML=arbs.length?arbs.slice(0,7).map(a=>`<div class="intel-row" data-id="${esc(a.x.id)}"><div><b>${esc(marketTitle(a.x))}</b><span>${esc(a.best.book)} ${fmtOdds(a.best.price)} vs ${esc(a.worst.book)} ${fmtOdds(a.worst.price)}</span></div><strong class="up">${a.gap}¢ GAP</strong></div>`).join(''):'<div class="empty-state">No meaningful cross-book gaps found.</div>';
  const sel=$('#evMarket');const old=sel.value;sel.innerHTML=state.sports.map(x=>`<option value="${esc(x.id)}">${esc(marketTitle(x))}</option>`).join('');if(old&&state.sports.some(x=>x.id===old))sel.value=old;else if(state.selected&&!state.selected.source)sel.value=state.selected.id;updateEV();renderReplay();renderInsights(moves);bindRows();
}
function updateEV(){const x=state.sports.find(m=>m.id===$('#evMarket')?.value)||state.sports[0];if(!x||!$('#evOutput'))return;const p=Math.max(.01,Math.min(.99,Number($('#evProbability').value)/100)),dec=oddsToDecimal(x.best),ev=(p*(dec-1)-(1-p))*100;$('#evOutput').innerHTML=`<div><span>MARKET ODDS</span><strong>${fmtOdds(x.best)}</strong></div><div><span>IMPLIED</span><strong>${(americanProb(x.best)*100).toFixed(1)}%</strong></div><div><span>YOUR EDGE</span><strong class="${cls(p-americanProb(x.best))}">${((p-americanProb(x.best))*100).toFixed(1)} pts</strong></div><div><span>EV / $100</span><strong class="${cls(ev)}">${ev>=0?'+':''}$${ev.toFixed(2)}</strong></div>`}
function replayItem(){return state.selected&&!state.selected.source?state.selected:state.sports[0]}
function renderReplay(index){const x=replayItem();if(!x||!$('#replaySlider'))return;let rows=getLineArchive(x.id);if(rows.length<2){seedDemoLineArchive(x);rows=getLineArchive(x.id)}const slider=$('#replaySlider');slider.max=Math.max(0,rows.length-1);if(index==null)index=Math.min(Number(slider.value)||0,rows.length-1);slider.value=index;const r=rows[index];$('#replaySubtitle').textContent=marketTitle(x).toUpperCase();$('#replayPrice').textContent=fmtOdds(r.best);$('#replayPrice').className=`replay-price ${cls(index?americanProb(r.best)-americanProb(rows[index-1].best):0)}`;$('#replayMeta').textContent=`${new Date(r.t).toLocaleString()} · ${r.book} · consensus ${fmtOdds(r.consensus)}`;$('#replayTrack').innerHTML=`<span>OPEN ${fmtOdds(rows[0].best)}</span><span>${index+1} / ${rows.length}</span><span>LAST ${fmtOdds(rows.at(-1).best)}</span>`}
function toggleReplay(){const btn=$('#replayPlayBtn');if(state.replayTimer){clearInterval(state.replayTimer);state.replayTimer=null;btn.textContent='PLAY';return}const slider=$('#replaySlider');if(Number(slider.value)>=Number(slider.max))slider.value=0;btn.textContent='PAUSE';state.replayTimer=setInterval(()=>{let n=Number(slider.value)+1;if(n>Number(slider.max)){clearInterval(state.replayTimer);state.replayTimer=null;btn.textContent='PLAY';return}slider.value=n;renderReplay(n)},650)}
function renderInsights(moves){const top=moves[0],sport=state.sports[0],d=sport?divergenceFor(sport):null;const insights=[top&&{tag:'MOMENTUM',title:`${marketTitle(top)} leads movement`,body:`The market has moved ${fmtPct(top.move)} this session, the largest absolute change currently tracked.`},sport&&{tag:'PRICE DISCOVERY',title:`${sport.book} shows the best current line`,body:`The best displayed price is ${fmtOdds(sport.best)} versus a consensus of ${fmtOdds(sport.consensus)}.`},d?.prediction&&{tag:'DIVERGENCE',title:`Prediction market differs by ${Math.abs(d.diff).toFixed(1)} points`,body:`${d.prediction.source} prices the matched outcome ${d.diff>0?'higher':'lower'} than the sportsbook-implied probability.`}].filter(Boolean);$('#smartInsights').innerHTML=insights.map(i=>`<article class="insight-card"><span>${i.tag}</span><b>${esc(i.title)}</b><p>${esc(i.body)}</p></article>`).join('')}

function setup(){
  setInterval(updateClock,1000);updateClock();$('#apiKeyInput').value=getApiKey();$('#settingsBtn').onclick=()=>$('#settingsDialog').showModal();$('#saveKeyBtn').onclick=()=>{localStorage.setItem('linesbook_odds_key',$('#apiKeyInput').value.trim());$('#settingsDialog').close();refreshAll()};$('#clearKeyBtn').onclick=()=>{localStorage.removeItem('linesbook_odds_key');$('#apiKeyInput').value='';log('SPORTSBOOK API KEY CLEARED')};$('#refreshBtn').onclick=refreshAll;
  $$('.fn').forEach(b=>b.addEventListener('click',()=>setView(b.dataset.view)));$('#learnNavBtn')?.addEventListener('click',()=>setView('academy'));$$('[data-jump]').forEach(b=>b.onclick=()=>setView(b.dataset.jump));$$('.rail-item').forEach(b=>b.onclick=()=>{$$('.rail-item').forEach(x=>x.classList.remove('active'));b.classList.add('active');state.league=b.dataset.league;fetchSports().then(render)});$('#marketFilter').onchange=e=>{state.market=e.target.value;fetchSports().then(render)};const commandInput=$('#commandInput'),searchForm=$('#searchForm'),clearSearchBtn=$('#clearSearchBtn');
  const runSearch=()=>{state.search=commandInput.value.trim();document.querySelector('.command-wrap')?.classList.toggle('has-search',Boolean(state.search));setView('overview');render();const matches=filteredSports().length+[...state.poly,...state.kalshi].filter(x=>x.title.toLowerCase().includes(state.search.toLowerCase())).length;toast(state.search?`${matches} MARKET${matches===1?'':'S'} FOUND`:'SEARCH CLEARED')};
  commandInput.oninput=e=>{state.search=e.target.value;document.querySelector('.command-wrap')?.classList.toggle('has-search',Boolean(e.target.value));render()};
  searchForm?.addEventListener('submit',e=>{e.preventDefault();runSearch()});
  clearSearchBtn?.addEventListener('click',()=>{commandInput.value='';state.search='';document.querySelector('.command-wrap')?.classList.remove('has-search');render();commandInput.focus();toast('SEARCH CLEARED')});$$('[data-chart-range]').forEach(b=>b.onclick=async()=>{$$('[data-chart-range]').forEach(x=>x.classList.remove('active'));b.classList.add('active');state.chartRange=b.dataset.chartRange;if(state.selected?.source){setChartLoading(true);const ok=await loadMarketHistory(state.selected,state.chartRange);if(!ok)seedHistory(state.selected);setChartLoading(false)}if(state.selected)drawChart(state.selected)});window.addEventListener('resize',()=>state.selected&&drawChart(state.selected));document.addEventListener('keydown',e=>{if(e.key==='F1'){e.preventDefault();setView('overview')}if(e.key==='F2'){e.preventDefault();setView('sportsbooks')}if(e.key==='F3'){e.preventDefault();setView('research')}if(e.key==='F4'){e.preventDefault();setView('scanner')};if(e.key==='F10'){e.preventDefault();setView('opportunities')}if(e.key==='F5'){e.preventDefault();setView('academy')}if(e.key==='F6'){e.preventDefault();setView('challenge')}if(e.key==='F7'){e.preventDefault();setView('scenario')}if(e.key==='F8'){e.preventDefault();setView('portfolio')}if(e.key==='F9'){e.preventDefault();setView('launch')}});
  setupLineInspector();setupMyTerminal();$('#evMarket')?.addEventListener('change',updateEV);$('#evProbability')?.addEventListener('input',updateEV);$('#replaySlider')?.addEventListener('input',e=>renderReplay(Number(e.target.value)));$('#replayPlayBtn')?.addEventListener('click',toggleReplay);$('#exportHistoryBtn').onclick=exportLineHistory;$('#seedHistoryBtn').onclick=()=>{const x=state.selected;if(!x||x.source){toast('SELECT A SPORTSBOOK MARKET');return}seedDemoLineArchive(x);renderLineArchive(x);drawChart(x);toast('DEMO LINE HISTORY LOADED')};setupMarketing();setupCofounderRecruiting();setupSuggestionForm();log('LINESBOOK TERMINAL BOOT');refreshAll();
}
setup();


const challengeData=[
 {league:'NFL',event:'Chiefs vs Bills',difficulty:'BEGINNER',title:'INFORMATION SHOCK',news:'Practice report: starting quarterback listed as questionable.',context:'The favorite has traded steadily all morning. A new practice report is about to enter the market.',prices:[54,55,54,56,57,58,52,49,47,46,45,44],reveal:6,correct:'no',concept:'Information shocks',lesson:'Unexpected information forces participants to update probabilities. The fastest markets often react before slower books.',skill:'TIMING'},
 {league:'NBA',event:'Lakers vs Celtics',difficulty:'INTERMEDIATE',title:'CROSS-MARKET DIVERGENCE',news:'Prediction-market probability rises while sportsbooks remain unchanged.',context:'Two market types disagree. Decide whether the divergence is informative or noise.',prices:[48,49,50,52,55,58,61,63,62,64,65,66],reveal:5,correct:'yes',concept:'Price discovery',lesson:'A market that moves first may be processing information faster, but divergence alone is not proof of an edge.',skill:'DIVERGENCE'},
 {league:'MLB',event:'Yankees vs Red Sox',difficulty:'ADVANCED',title:'MOMENTUM OR OVERREACTION?',news:'The price has already moved sharply on heavy volume.',context:'The market has moved before you arrive. Decide whether to chase, fade, or stay patient.',prices:[44,46,49,53,58,62,64,63,61,60,59,58],reveal:6,correct:'stay',concept:'Late-entry risk',lesson:'Entering after a large move can leave little upside. Sometimes the best market decision is to stay out.',skill:'RISK'}
];
const academyLessons=[
 {id:'01',track:'fundamentals',level:'BEGINNER',minutes:4,title:'Implied Probability',summary:'Translate American odds and contract prices into the probability a market is pricing.',concept:'A price is a probability with a format wrapped around it.',formula:'Positive odds: 100 / (odds + 100). Negative odds: |odds| / (|odds| + 100).',example:'At +150, the implied probability is 40%. At -200, it is 66.7%. A 63¢ YES contract implies roughly 63%.',takeaways:['Compare markets in probability terms, not just American odds.','Implied probability includes the sportsbook margin unless you remove the vig.','Prediction-market cents map naturally to percentages.'],question:'What probability is implied by +150 American odds?',choices:['25%','40%','60%','75%'],answer:1,explanation:'100 / (150 + 100) = 0.40, or 40%.'},
 {id:'02',track:'fundamentals',level:'BEGINNER',minutes:5,title:'The Vig and Fair Price',summary:'Understand why both sides can add to more than 100% and how to estimate a no-vig price.',concept:'The vig is the market maker’s built-in margin.',formula:'No-vig probability = one side’s implied probability / total implied probability across all outcomes.',example:'If both sides are -110, each implies 52.38%. Together they total 104.76%. Normalizing gives a fair 50% / 50% market.',takeaways:['A displayed sportsbook probability is not automatically a fair probability.','The overround measures the built-in margin.','No-vig prices improve cross-book comparisons.'],question:'Two outcomes each imply 52.4%. What does their 104.8% total represent?',choices:['Guaranteed profit','The sportsbook margin','Market volume','Closing line value'],answer:1,explanation:'The amount above 100% is the overround, commonly called the vig or hold.'},
 {id:'03',track:'structure',level:'INTERMEDIATE',minutes:6,title:'Why Lines Move',summary:'Learn how news, liquidity, information, and order flow change prices.',concept:'Prices move when the market updates its estimate or manages its risk.',formula:'A line move is evidence of repricing, but not proof that one specific cause is responsible.',example:'A quarterback downgrade can move a spread quickly. A gradual move without news may reflect informed order flow, limits increasing, or books following sharper markets.',takeaways:['News is only one source of movement.','The first market to move may be leading price discovery.','Context, timing, and liquidity matter more than a move alone.'],question:'Which statement about a line move is most accurate?',choices:['It always means public money arrived','It proves the final outcome','It shows the market repriced, but the cause needs context','It guarantees an arbitrage'],answer:2,explanation:'Movement confirms repricing. It does not, by itself, identify the cause or predict the result.'},
 {id:'04',track:'structure',level:'INTERMEDIATE',minutes:6,title:'Liquidity and Price Discovery',summary:'See why deeper markets often absorb information faster and produce more credible prices.',concept:'Liquidity is the ability to trade size without moving the price dramatically.',formula:'Tighter spreads and deeper order books generally reduce trading friction.',example:'A thin contract can jump from 48¢ to 55¢ on a small order. A deep market may require much more capital to produce the same move.',takeaways:['Large moves in thin markets can be noisy.','Bid-ask spread is a useful liquidity signal.','Compare price, volume, depth, and timing together.'],question:'Why should a 7-point move in a thin market be treated cautiously?',choices:['Thin markets never move','A small order may create a large price change','The price cannot be real','Volume has no meaning'],answer:1,explanation:'Limited depth can amplify small trades, so the move may contain less information than the same move in a deep market.'},
 {id:'05',track:'strategy',level:'INTERMEDIATE',minutes:6,title:'Expected Value',summary:'Separate a favorable price from a prediction that merely feels likely.',concept:'Expected value asks whether the price is better than your estimated probability.',formula:'EV per $1 = (your probability × net win) − (loss probability × stake).',example:'If you estimate a true probability of 55% and can buy at an implied 50%, the price may have positive expected value—even though the outcome can still lose.',takeaways:['A likely outcome can still be overpriced.','Positive EV does not mean every trade wins.','Your probability estimate must be honest and testable.'],question:'A market is priced at 50%, but your well-supported estimate is 55%. What is the key idea?',choices:['The trade is guaranteed','The price may offer positive expected value','The market is invalid','You should risk your full bankroll'],answer:1,explanation:'A five-point gap may indicate positive EV, but uncertainty and estimation error still matter.'},
 {id:'06',track:'strategy',level:'ADVANCED',minutes:7,title:'Closing Line Value',summary:'Use the closing market as a benchmark for the quality of an earlier entry.',concept:'CLV compares your entry price with the final widely available price before the event.',formula:'Positive CLV means your entry was more favorable than the close.',example:'You take +3.5 and the market closes +2.5. Regardless of the game result, your entry captured a better number than the closing consensus.',takeaways:['CLV measures process more reliably than one outcome.','A single result says little about decision quality.','Track CLV over many decisions, not one weekend.'],question:'You entered at +3.5 and the market closed +2.5. What did you achieve?',choices:['Negative CLV','Positive CLV','A guaranteed win','No measurable difference'],answer:1,explanation:'You secured an extra point compared with the closing market.'},
 {id:'07',track:'case-study',level:'CASE STUDY',minutes:7,title:'Case Study: Injury Shock',summary:'Walk through a same-day repricing after a starting quarterback status change.',concept:'Information shocks test how quickly markets discover a new consensus.',formula:'Observe: first move → follow-on moves → stabilization → possible reversal.',example:'9:05 AM: favorite -4. 10:12 AM: quarterback listed doubtful. 10:14 AM: sharp book moves to -2.5. 10:19 AM: broader market follows. 11:03 AM: consensus stabilizes near -2.',takeaways:['Reaction speed differs across books.','The first move can be incomplete.','A later reversal may mean overreaction or new information.'],question:'What is most useful to study in this sequence?',choices:['Only the final score','Which market moved first and how quickly others followed','The team colors','The number of social posts'],answer:1,explanation:'Leadership and follow-through reveal how information traveled across the market.'},
 {id:'08',track:'case-study',level:'CASE STUDY',minutes:7,title:'Case Study: Cross-Market Divergence',summary:'Compare sportsbook consensus with Polymarket or Kalshi when they temporarily disagree.',concept:'Divergence is a research signal, not automatic proof of mispricing.',formula:'Divergence = prediction-market probability − no-vig sportsbook probability.',example:'Sportsbooks imply 57% after removing vig while a prediction market trades at 63%. The six-point gap may reflect different participants, liquidity, timing, or contract rules.',takeaways:['Normalize prices before comparing.','Check settlement rules and market definitions.','A gap can close from either direction.'],question:'What should you do before treating a cross-market gap as meaningful?',choices:['Ignore contract rules','Compare raw odds only','Normalize probabilities and verify the markets resolve the same event','Assume the prediction market is right'],answer:2,explanation:'The comparison is only valid when probabilities and settlement definitions are aligned.'},
 {id:'09',track:'strategy',level:'ADVANCED',minutes:8,title:'Risk, Sizing, and Arbitrage',summary:'Understand stake sizing, execution risk, and why “risk-free” still requires careful verification.',concept:'Good analysis can still fail through poor sizing or execution.',formula:'For two-outcome arbitrage, combined implied probability must be below 100%.',example:'Even a mathematically valid arbitrage can fail if one side moves, a wager is rejected, limits differ, or settlement rules are not identical.',takeaways:['Never confuse model output with guaranteed execution.','Size positions relative to bankroll and uncertainty.','Verify prices, limits, and rules immediately before acting.'],question:'Which condition is required for a true two-outcome arbitrage?',choices:['Both sides are favorites','Combined implied probability is below 100%','The market moved today','One sportsbook has a promotion'],answer:1,explanation:'Only a combined implied probability below 100% creates a theoretical locked payout across all outcomes.'}
];
let academyFilter='all';
let academyProgress=JSON.parse(localStorage.getItem('linesbook_academy_progress')||'{}');
function persistAcademy(){localStorage.setItem('linesbook_academy_progress',JSON.stringify(academyProgress))}
function academyStats(){const completed=academyLessons.filter(x=>academyProgress[x.id]?.complete).length;const attempts=Object.values(academyProgress).filter(x=>Number.isInteger(x.answer));const correct=attempts.filter(x=>x.correct).length;const pct=Math.round(completed/academyLessons.length*100);const level=completed>=9?'MARKET ANALYST':completed>=6?'TRADER':completed>=3?'APPRENTICE':'ROOKIE';const next=completed>=9?'COMPLETE':`${(completed<3?3:completed<6?6:9)-completed} LESSON${((completed<3?3:completed<6?6:9)-completed)===1?'':'S'}`;return {completed,attempts:attempts.length,correct,pct,level,next}}
function renderAcademy(){
 const s=academyStats();$('#academyProgressPct').textContent=`${s.pct}%`;$('#academyCompleted').textContent=`${s.completed} / ${academyLessons.length}`;$('#academyAccuracy').textContent=s.attempts?`${Math.round(s.correct/s.attempts*100)}%`:'—';$('#academyLevel').textContent=s.level;$('#academyNext').textContent=s.next;
 const rows=academyLessons.filter(x=>academyFilter==='all'||x.track===academyFilter);$('#academyGrid').innerHTML=rows.map(x=>{const p=academyProgress[x.id]||{};return `<article class="terminal-card academy-card upgraded ${p.complete?'lesson-complete':''}"><div class="lesson-card-top"><span>${x.level}</span><b>${x.minutes} MIN</b></div><div class="lesson-track">${x.track.replace('-',' ').toUpperCase()}</div><h3>${x.title}</h3><p>${x.summary}</p><div class="lesson-status"><span>${p.complete?'✓ COMPLETED':p.answer!==undefined?'QUIZ ATTEMPTED':'NOT STARTED'}</span><strong>${x.id} / ${academyLessons.length}</strong></div><button class="terminal-btn" data-academy="${x.id}">${p.complete?'REVIEW LESSON':'START LESSON'}</button></article>`}).join('')
}
function openAcademyLesson(id){const x=academyLessons.find(v=>v.id===id);if(!x)return;const p=academyProgress[id]||{};const choices=x.choices.map((c,i)=>`<button type="button" class="quiz-choice ${p.answer===i?(p.correct?'correct':'incorrect'):''}" data-quiz-choice="${i}" data-lesson-id="${id}">${String.fromCharCode(65+i)}. ${esc(c)}</button>`).join('');$('#academyLessonContent').innerHTML=`<span class="eyebrow">${x.track.replace('-',' ').toUpperCase()} · ${x.level} · ${x.minutes} MIN</span><h2>${x.title}</h2><p class="lesson-lead">${x.summary}</p><section class="lesson-concept"><span>CORE IDEA</span><h3>${x.concept}</h3><p>${x.formula}</p></section><section class="lesson-example"><span>WORKED EXAMPLE</span><p>${x.example}</p></section><section class="lesson-takeaways"><span>KEY TAKEAWAYS</span><ul>${x.takeaways.map(t=>`<li>${t}</li>`).join('')}</ul></section><section class="lesson-quiz"><span>KNOWLEDGE CHECK</span><h3>${x.question}</h3><div class="quiz-choices">${choices}</div><div id="quizFeedback" class="quiz-feedback ${p.answer===undefined?'hidden':''}">${p.answer===undefined?'':`<b>${p.correct?'CORRECT':'REVIEW THIS ONE'}</b><p>${x.explanation}</p>`}</div></section>`;$('#academyDialog').showModal()}
function answerAcademy(id,answer){const x=academyLessons.find(v=>v.id===id);if(!x)return;academyProgress[id]={answer,correct:answer===x.answer,complete:answer===x.answer,updated:Date.now()};persistAcademy();openAcademyLesson(id);renderAcademy();toast(answer===x.answer?'LESSON COMPLETED':'REVIEW THE EXPLANATION AND TRY AGAIN')}
function persistPortfolio(){localStorage.setItem('linesbook_portfolio',JSON.stringify(state.portfolio))}
function persistChallenges(){localStorage.setItem('linesbook_challenge_results',JSON.stringify(state.challengeResults))}
function currentMark(p){const m=allMarkets().find(x=>x.id===p.marketId);if(!m)return p.entry;return m.source?Number(m.price):americanProb(m.best)}
function renderPortfolio(){const p=state.portfolio;const unreal=p.positions.reduce((n,x)=>n+(currentMark(x)-x.entry)*x.shares,0),value=p.cash+p.positions.reduce((n,x)=>n+currentMark(x)*x.shares,0);$('#portfolioValue').textContent=`$${value.toFixed(2)}`;$('#portfolioCash').textContent=`$${p.cash.toFixed(2)}`;$('#portfolioPL').textContent=`${p.realized>=0?'+':''}$${p.realized.toFixed(2)}`;$('#portfolioPL').className=cls(p.realized);$('#marketIQ').textContent=marketIQ();$('#openPositions').innerHTML=p.positions.length?p.positions.map(x=>`<div class="intel-row"><div><b>${esc(x.title)}</b><span>${x.side.toUpperCase()} · entry ${(x.entry*100).toFixed(0)}¢ · mark ${(currentMark(x)*100).toFixed(0)}¢</span></div><strong class="${cls(currentMark(x)-x.entry)}">${((currentMark(x)-x.entry)*x.shares)>=0?'+':''}$${((currentMark(x)-x.entry)*x.shares).toFixed(2)}</strong></div>`).join(''):'<div class="empty-state">Complete a Market Challenge to add a simulated position.</div>';$('#tradeHistory').innerHTML=p.trades.length?p.trades.slice().reverse().map(x=>`<div class="intel-row"><div><b>${esc(x.title)}</b><span>${x.action} · ${new Date(x.time).toLocaleString()}</span></div><strong>${x.amount?`$${x.amount.toFixed(2)}`:'—'}</strong></div>`).join(''):'<div class="empty-state">No simulated trades yet.</div>'}
function marketIQ(){if(!state.challengeResults.length)return 0;return Math.round(state.challengeResults.reduce((n,x)=>n+x.score,0)/state.challengeResults.length)}
function addChallengeTrade(c,decision,score){if(decision==='stay')return;const entry=c.prices[c.reveal]/100,amount=500,shares=amount/entry;state.portfolio.cash-=amount;state.portfolio.positions.push({marketId:`challenge_${state.challengeIndex}`,title:c.event,side:decision,entry,shares:decision==='yes'?shares:-shares});state.portfolio.trades.push({title:c.event,action:`CHALLENGE ${decision.toUpperCase()}`,amount,time:Date.now(),score});persistPortfolio()}
function renderChallenge(revealed=false){const c=challengeData[state.challengeIndex];$('#challengeTitle').textContent=c.title;$('#challengeDifficulty').textContent=`${c.difficulty} · ${state.challengeIndex+1} OF ${challengeData.length}`;$('#challengeLeague').textContent=c.league;$('#challengeEvent').textContent=c.event;$('#challengeContext').textContent=c.context;$('#challengeNews').textContent=c.news;$('#challengeConcept').textContent=c.concept;$('#challengeLesson').textContent=c.lesson;$('#challengeStatus').textContent='READY';$('#challengeChart').innerHTML=c.prices.map((p,i)=>`<i class="${!revealed&&i>c.reveal?'hidden-bar':''}" style="height:${Math.max(12,p)}%" title="${p}¢"></i>`).join('');$('#challengeTape').innerHTML=c.prices.slice(0,revealed?c.prices.length:c.reveal+1).map((p,i)=>`<span>T${String(i+1).padStart(2,'0')} · ${p}¢</span>`).join('');$('#challengeDecision').classList.remove('hidden');$('#challengeResult').classList.add('hidden');$('#challengeIQ').textContent=marketIQ();$('#challengeCompleted').textContent=state.challengeResults.length;$('#challengeAvg').textContent=state.challengeResults.length?marketIQ():'—';$('#challengeSkill').textContent=state.challengeResults.at(-1)?.skill||'—'}
function startChallenge(){renderChallenge(false);$('#challengeStatus').textContent='DECIDE NOW';$('#startChallengeBtn').textContent='RESTART'}
function decideChallenge(decision){const c=challengeData[state.challengeIndex];const correct=decision===c.correct;const score=correct?92:decision==='stay'?68:54;state.challengeResults.push({challenge:state.challengeIndex,decision,score,skill:c.skill,time:Date.now()});persistChallenges();addChallengeTrade(c,decision,score);$('#challengeChart').innerHTML=c.prices.map(p=>`<i style="height:${Math.max(12,p)}%" title="${p}¢"></i>`).join('');$('#challengeTape').innerHTML=c.prices.map((p,i)=>`<span>T${String(i+1).padStart(2,'0')} · ${p}¢</span>`).join('');$('#challengeDecision').classList.add('hidden');$('#challengeResult').classList.remove('hidden');$('#challengeStatus').textContent='REVEALED';const direction=c.prices.at(-1)-c.prices[c.reveal];$('#challengeResult').innerHTML=`<span class="eyebrow">DECISION REVIEW</span><div class="grade">${score>=90?'A':score>=80?'B':score>=70?'C':'D'}</div><h3>${correct?'Strong market read.':'The market moved differently than your decision.'}</h3><div class="challenge-result-grid"><div><span>DECISION</span><b>${decision.toUpperCase()}</b></div><div><span>PRICE MOVE</span><b class="${cls(direction)}">${direction>=0?'+':''}${direction}¢</b></div><div><span>SCORE</span><b>${score}</b></div></div><p><b>Coach:</b> ${esc(c.lesson)}</p><button class="primary-cta" onclick="setView('portfolio')">VIEW SIMULATED PORTFOLIO</button>`;renderChallengeStats()}
function renderChallengeStats(){$('#challengeIQ').textContent=marketIQ();$('#challengeCompleted').textContent=state.challengeResults.length;$('#challengeAvg').textContent=state.challengeResults.length?marketIQ():'—';$('#challengeSkill').textContent=state.challengeResults.at(-1)?.skill||'—'}
function setupV11(){document.addEventListener('click',e=>{const d=e.target.closest('[data-decision]');if(d)decideChallenge(d.dataset.decision);const a=e.target.closest('[data-academy]');if(a)openAcademyLesson(a.dataset.academy);const q=e.target.closest('[data-quiz-choice]');if(q)answerAcademy(q.dataset.lessonId,Number(q.dataset.quizChoice));const f=e.target.closest('[data-learn-filter]');if(f){academyFilter=f.dataset.learnFilter;$$('[data-learn-filter]').forEach(b=>b.classList.toggle('active',b===f));renderAcademy()}});$('#closeAcademyDialog')?.addEventListener('click',()=>$('#academyDialog').close());$('#academyDialog')?.addEventListener('click',e=>{if(e.target===$('#academyDialog'))$('#academyDialog').close()});$('#resetAcademyBtn')?.addEventListener('click',()=>{if(confirm('Reset all LinesBook Academy progress?')){academyProgress={};persistAcademy();renderAcademy();toast('ACADEMY PROGRESS RESET')}});$('#startChallengeBtn')?.addEventListener('click',startChallenge);$('#prevChallengeBtn')?.addEventListener('click',()=>{state.challengeIndex=(state.challengeIndex-1+challengeData.length)%challengeData.length;renderChallenge()});$('#nextChallengeBtn')?.addEventListener('click',()=>{state.challengeIndex=(state.challengeIndex+1)%challengeData.length;renderChallenge()});$('#resetPortfolioBtn')?.addEventListener('click',()=>{state.portfolio={cash:10000,positions:[],trades:[],realized:0};persistPortfolio();renderPortfolio();toast('SIMULATED PORTFOLIO RESET')});renderChallenge();renderAcademy();renderPortfolio()}
setupV11();
const initialView=(location.hash||'').replace('#','');if(initialView){setView(initialView==='learn'?'academy':initialView)}


// V13 Scenario Lab: historical analog education prototype
const scenarioLibrary={
 NFL:{
  qb_out:{label:'Starting quarterback ruled out',sample:96,median:'2.8 pts',reaction:'11 min',stable:'34 min',fit:84,unit:'SPREAD POINTS',bins:[['0–1 point',18],['1–2 points',24],['2–3 points',31],['3–4 points',17],['4+ points',10]],explanation:'Across comparable late quarterback absences, the historical response was usually meaningful but varied widely. The middle observation moved 2.8 spread points, and most first adjustments appeared within 11 minutes.',analogs:[['Buffalo vs Miami','Late QB downgrade · 2025','3.0 pts · 9 min'],['Cincinnati vs Baltimore','Starter ruled out · 2024','2.5 pts · 12 min'],['New York vs Dallas','Game-day status change · 2023','4.0 pts · 7 min']]},
  star_out:{label:'Star player ruled out',sample:142,median:'1.4 pts',reaction:'16 min',stable:'47 min',fit:78,unit:'SPREAD POINTS',bins:[['0–0.5 point',22],['0.5–1 point',28],['1–2 points',29],['2–3 points',14],['3+ points',7]],explanation:'Non-quarterback absences historically produced smaller and less uniform moves. Position, replacement quality, and timing created a broad response distribution.',analogs:[['San Francisco vs Seattle','Top receiver inactive · 2025','1.5 pts · 18 min'],['Dallas vs Philadelphia','Lead rusher ruled out · 2024','1.0 pt · 21 min'],['Kansas City vs Denver','Defensive star scratched · 2023','0.5 pt · 25 min']]},
  weather:{label:'Severe weather forecast',sample:81,median:'3.5 pts',reaction:'23 min',stable:'92 min',fit:73,unit:'TOTAL POINTS',bins:[['0–2 points',21],['2–4 points',34],['4–6 points',27],['6–8 points',12],['8+ points',6]],explanation:'Weather analogs most consistently affected totals. Forecast certainty mattered: early rumors produced gradual changes, while confirmed wind forecasts triggered faster repricing.',analogs:[['Cleveland vs Pittsburgh','High-wind warning · 2025','5.0 total pts'],['Chicago vs Green Bay','Snow forecast · 2024','3.5 total pts'],['Buffalo vs New England','Wind escalation · 2023','7.0 total pts']]},
  lineup_return:{label:'Key player returns',sample:68,median:'1.2 pts',reaction:'19 min',stable:'51 min',fit:76,unit:'SPREAD POINTS',bins:[['0–0.5 point',25],['0.5–1 point',24],['1–2 points',31],['2–3 points',14],['3+ points',6]],explanation:'Return announcements historically created smaller moves than confirmed absences because some probability of returning was often already embedded in the line.',analogs:[['Miami vs New York','Starter cleared · 2025','1.0 pt · 17 min'],['Los Angeles vs Arizona','Receiver returns · 2024','0.5 pt · 28 min'],['Baltimore vs Cleveland','Quarterback cleared · 2023','2.0 pts · 10 min']]},
  travel:{label:'Travel or rest disadvantage',sample:119,median:'0.7 pts',reaction:'68 min',stable:'188 min',fit:69,unit:'SPREAD POINTS',bins:[['0–0.5 point',38],['0.5–1 point',31],['1–1.5 points',18],['1.5–2 points',9],['2+ points',4]],explanation:'Rest and travel information generally entered prices gradually rather than as a sudden shock. Historical moves were modest and often blended with other information.',analogs:[['Seattle vs Detroit','Short week travel · 2025','0.5 pt'],['London game','International travel · 2024','1.0 pt'],['West-to-east kickoff','Early start · 2023','0.5 pt']] }
 },
 NBA:{star_out:{label:'Star player ruled out',sample:173,median:'4.2 pts',reaction:'8 min',stable:'27 min',fit:88,unit:'SPREAD POINTS',bins:[['0–2 points',13],['2–4 points',29],['4–6 points',36],['6–8 points',16],['8+ points',6]],explanation:'Late NBA star absences historically caused fast and concentrated repricing, especially when usage and on/off impact were high.',analogs:[['Los Angeles vs Boston','Primary scorer out · 2025','5.5 pts · 6 min'],['Denver vs Phoenix','MVP ruled out · 2024','7.0 pts · 4 min'],['Milwaukee vs Miami','Late scratch · 2023','4.0 pts · 9 min']]},weather:null,qb_out:null,lineup_return:null,travel:null},
 MLB:{star_out:{label:'Starting pitcher scratched',sample:127,median:'7.1%',reaction:'6 min',stable:'21 min',fit:91,unit:'MONEYLINE PROBABILITY',bins:[['0–3 points',12],['3–6 points',27],['6–9 points',38],['9–12 points',17],['12+ points',6]],explanation:'Starting-pitcher scratches historically produced some of the fastest baseball repricing. The market often adjusted within minutes because the pitcher strongly affects run expectation.',analogs:[['Yankees vs Red Sox','Starter scratched · 2025','8.4 pts · 5 min'],['Dodgers vs Padres','Bullpen game announced · 2024','6.8 pts · 7 min'],['Mets vs Braves','Pitcher change · 2023','9.1 pts · 4 min']]},weather:null,qb_out:null,lineup_return:null,travel:null},
 NHL:{star_out:{label:'Starting goalie ruled out',sample:104,median:'5.6%',reaction:'9 min',stable:'31 min',fit:86,unit:'MONEYLINE PROBABILITY',bins:[['0–2 points',15],['2–5 points',31],['5–8 points',35],['8–11 points',14],['11+ points',5]],explanation:'Goalie changes historically shifted hockey moneylines quickly, but the magnitude depended heavily on the backup and opponent.',analogs:[['Toronto vs Boston','Goalie scratched · 2025','6.2 pts · 8 min'],['Edmonton vs Calgary','Backup confirmed · 2024','4.7 pts · 11 min'],['New York vs New Jersey','Late goalie change · 2023','7.1 pts · 6 min']]},weather:null,qb_out:null,lineup_return:null,travel:null}
};
function fallbackScenario(sport,type){const base=scenarioLibrary.NFL[type]||scenarioLibrary.NFL.star_out;return {...base,label:`${type.replaceAll('_',' ')} · ${sport}`,sample:Math.max(42,base.sample-31),fit:Math.max(61,base.fit-9),explanation:`This prototype has fewer directly matched ${sport} examples, so it uses a broader historical analog set. ${base.explanation}`}}
function selectedScenario(){const sport=$('#scenarioSport')?.value||'NFL',type=$('#scenarioType')?.value||'qb_out';return {sport,type,data:scenarioLibrary[sport]?.[type]||fallbackScenario(sport,type)}}
function renderScenario(){const {sport,data}=selectedScenario();if(!data)return;$('#scenarioResultLabel').textContent=`${data.label.toUpperCase()} · ${sport}`;$('#scenarioSample').textContent=`${data.sample} ANALOGS`;$('#scenarioMedian').textContent=data.median;$('#scenarioReaction').textContent=data.reaction;$('#scenarioStable').textContent=data.stable;$('#scenarioFit').textContent=`${data.fit}%`;$('#scenarioDistributionUnit').textContent=data.unit;$('#scenarioBars').innerHTML=data.bins.map(([label,pct])=>`<div class="distribution-row"><span>${esc(label)}</span><div class="distribution-track"><div class="distribution-fill" style="width:${pct}%"></div></div><b>${pct}%</b></div>`).join('');$('#scenarioExplanation').innerHTML=`<b>Historical read:</b> ${esc(data.explanation)} <br><br><span class="muted">Past responses are distributions, not promises. A current market may react differently because context, liquidity, and expectations differ.</span>`;$('#scenarioAnalogs').innerHTML=data.analogs.map((x,i)=>`<div class="analog-item"><div><b>${esc(x[0])}</b><span>${esc(x[1])}</span><small>Analog similarity ${Math.max(62,data.fit-i*5)}%</small></div><strong>${esc(x[2])}</strong><button data-analog="${i}">REPLAY</button></div>`).join('')}
function setupScenarioLab(){['scenarioSport','scenarioType','scenarioTiming','scenarioMarket'].forEach(id=>$('#'+id)?.addEventListener('change',renderScenario));$('#runScenarioBtn')?.addEventListener('click',()=>{renderScenario();toast('HISTORICAL ANALOGS UPDATED')});document.addEventListener('click',e=>{const b=e.target.closest('[data-analog]');if(b){setView('challenge');toast('ANALOG LOADED INTO MARKET CHALLENGE')}});renderScenario()}
setupScenarioLab();


// V1.0 Beta Research workspace
const researchLibrary={
 'quarterback injuries':{label:'Quarterback injuries',events:96,move:'2.8 pts',reaction:'11 min',consensus:'34 min',bins:[['0–1 point',18],['1–2 points',24],['2–3 points',31],['3–4 points',17],['4+ points',10]],narrative:'Late quarterback status changes historically created the fastest and largest NFL spread reactions in this prototype sample. The median first move appeared within 11 minutes, but outcomes remained widely distributed.',analogs:[['Buffalo vs Miami','Late QB downgrade · 2025','3.0 pts · 9 min'],['Cincinnati vs Baltimore','Starter ruled out · 2024','2.5 pts · 12 min'],['New York vs Dallas','Game-day status change · 2023','4.0 pts · 7 min']]},
 'weather games':{label:'Weather games',events:81,move:'3.5 total pts',reaction:'23 min',consensus:'92 min',bins:[['0–2 points',21],['2–4 points',34],['4–6 points',27],['6–8 points',12],['8+ points',6]],narrative:'Severe weather historically affected totals more consistently than spreads. Confirmed wind forecasts produced faster repricing than early, uncertain forecasts.',analogs:[['Cleveland vs Pittsburgh','High-wind warning · 2025','5.0 total pts'],['Chicago vs Green Bay','Snow forecast · 2024','3.5 total pts'],['Buffalo vs New England','Wind escalation · 2023','7.0 total pts']]},
 'star player out':{label:'Star player absences',events:142,move:'1.4 pts',reaction:'16 min',consensus:'47 min',bins:[['0–0.5 point',22],['0.5–1 point',28],['1–2 points',29],['2–3 points',14],['3+ points',7]],narrative:'Non-quarterback absences produced smaller and less uniform moves. Role, replacement quality, timing, and how much uncertainty was already priced in mattered substantially.',analogs:[['San Francisco vs Seattle','Top receiver inactive · 2025','1.5 pts · 18 min'],['Dallas vs Philadelphia','Lead rusher ruled out · 2024','1.0 pt · 21 min'],['Kansas City vs Denver','Defensive star scratched · 2023','0.5 pt · 25 min']]},
 'high volatility':{label:'High-volatility markets',events:118,move:'9.2 prob pts',reaction:'7 min',consensus:'41 min',bins:[['0–4 points',12],['4–8 points',29],['8–12 points',34],['12–16 points',18],['16+ points',7]],narrative:'High-volatility events tended to feature source disagreement, rapid repricing, and longer periods before consensus. Prediction markets often moved in smaller increments while sportsbooks adjusted in discrete jumps.',analogs:[['Championship injury news','2025 postseason','11.4 pts'],['Election debate market','2024 cycle','13.1 pts'],['Late starting lineup change','2025 regular season','8.7 pts']]}
};
let currentResearch='quarterback injuries';
function researchKey(q){q=(q||'').toLowerCase().trim();if(q.includes('weather')||q.includes('snow')||q.includes('wind'))return 'weather games';if(q.includes('star')||q.includes('player')||q.includes('lineup'))return 'star player out';if(q.includes('volatil')||q.includes('active')||q.includes('move'))return 'high volatility';return 'quarterback injuries'}
function savedResearch(){try{return JSON.parse(localStorage.getItem('lbResearchNotebook')||'[]')}catch{return []}}
function renderResearch(q=currentResearch){currentResearch=researchKey(q);const d=researchLibrary[currentResearch];if(!d)return;$('#researchLabel').textContent=d.label.toUpperCase();$('#researchEvents').textContent=d.events;$('#researchMove').textContent=d.move;$('#researchReaction').textContent=d.reaction;$('#researchConsensus').textContent=d.consensus;$('#researchNarrative').innerHTML=`<b>Historical read:</b> ${esc(d.narrative)}<br><br><span class="muted">Prototype figures are illustrative until LinesBook is connected to a centralized historical database.</span>`;$('#researchDistribution').innerHTML=d.bins.map(([label,pct])=>`<div class="distribution-row"><span>${esc(label)}</span><div class="distribution-track"><div class="distribution-fill" style="width:${pct}%"></div></div><b>${pct}%</b></div>`).join('');$('#researchAnalogs').innerHTML=d.analogs.map((x,i)=>`<div class="analog-item"><div><b>${esc(x[0])}</b><span>${esc(x[1])}</span><small>Comparable event ${i+1}</small></div><strong>${esc(x[2])}</strong><button data-research-replay="${i}">REPLAY</button></div>`).join('');renderResearchNotebook()}
function renderResearchNotebook(){const rows=savedResearch();if($('#researchSavedCount'))$('#researchSavedCount').textContent=`${rows.length} SAVED`;if($('#researchNotebook'))$('#researchNotebook').innerHTML=rows.length?rows.map((x,i)=>`<div class="intel-item"><div><b>${esc(x.label)}</b><span>${esc(x.note)}</span></div><button data-remove-research="${i}">×</button></div>`).join(''):'<div class="empty-state">Save a research summary to build your notebook.</div>'}
function setupResearch(){const form=$('#researchForm'),input=$('#researchInput');form?.addEventListener('submit',e=>{e.preventDefault();renderResearch(input.value);toast('RESEARCH UPDATED')});$$('[data-research-query]').forEach(b=>b.addEventListener('click',()=>{input.value=b.dataset.researchQuery;renderResearch(input.value)}));$('#saveResearchBtn')?.addEventListener('click',()=>{const d=researchLibrary[currentResearch],rows=savedResearch();rows.unshift({label:d.label,note:`${d.events} events · median move ${d.move}`,savedAt:Date.now()});localStorage.setItem('lbResearchNotebook',JSON.stringify(rows.slice(0,12)));renderResearchNotebook();toast('SAVED TO RESEARCH NOTEBOOK')});document.addEventListener('click',e=>{const r=e.target.closest('[data-research-replay]');if(r){setView('challenge');toast('COMPARABLE EVENT LOADED INTO REPLAY')}const del=e.target.closest('[data-remove-research]');if(del){const rows=savedResearch();rows.splice(Number(del.dataset.removeResearch),1);localStorage.setItem('lbResearchNotebook',JSON.stringify(rows));renderResearchNotebook()}});renderResearch()}

// V1.1 Opportunities: true arbitrage, price gaps, and stake sizing
function bestOutcomeOffer(offers=[]){return offers.filter(x=>Number.isFinite(x.price)).reduce((best,x)=>!best||oddsToDecimal(x.price)>oddsToDecimal(best.price)?x:best,null)}
function calculateArbitrage(odds,bankroll=1000){
  const decimal=odds.map(oddsToDecimal),inverse=decimal.map(d=>1/d),total=inverse.reduce((a,b)=>a+b,0),isArb=total<1;
  const stakes=inverse.map(v=>bankroll*v/total),payout=bankroll/total,profit=payout-bankroll,roi=profit/bankroll*100;
  return {decimal,total,isArb,stakes,payout,profit,roi};
}
function liveArbitrageRows(){
  return state.sports.filter(x=>x.outcomeGroups&&Object.keys(x.outcomeGroups).length>=2).map(x=>{
    const outcomes=Object.entries(x.outcomeGroups).map(([name,offers])=>({name,offer:bestOutcomeOffer(offers)})).filter(x=>x.offer);
    if(outcomes.length<2)return null;
    const calc=calculateArbitrage(outcomes.map(x=>x.offer.price),1000);
    return {...x,outcomes,calc};
  }).filter(Boolean).sort((a,b)=>b.calc.roi-a.calc.roi);
}
function demoArbitrageRows(){
  const demos=[
    {id:'arb_demo_1',league:'NFL',away:'Pittsburgh Steelers',home:'Philadelphia Eagles',outcomes:[{name:'Pittsburgh Steelers',offer:{book:'FanDuel',price:112}},{name:'Philadelphia Eagles',offer:{book:'DraftKings',price:102}}]},
    {id:'arb_demo_2',league:'MLB',away:'Chicago Cubs',home:'Milwaukee Brewers',outcomes:[{name:'Chicago Cubs',offer:{book:'Caesars',price:108}},{name:'Milwaukee Brewers',offer:{book:'BetMGM',price:105}}]}
  ];
  return demos.map(x=>({...x,demo:true,calc:calculateArbitrage(x.outcomes.map(o=>o.offer.price),1000)}));
}
function priceGapRows(){
  return state.sports.map(x=>{const offers=(x.offers||[]).filter(o=>Number.isFinite(o.price));if(offers.length<2)return null;const sorted=offers.slice().sort((a,b)=>oddsToDecimal(b.price)-oddsToDecimal(a.price));const best=sorted[0],worst=sorted.at(-1);return {...x,bestOffer:best,worstOffer:worst,gap:(americanProb(worst.price)-americanProb(best.price))*100}}).filter(Boolean).sort((a,b)=>b.gap-a.gap);
}
function renderArbCard(row){
  const c=row.calc,b=row.outcomes.map((o,i)=>`<div><span>${esc(o.name)}</span><b>${esc(o.offer.book)} ${fmtOdds(o.offer.price)}</b><small>Stake $${c.stakes[i].toFixed(2)}</small></div>`).join('');
  return `<article class="arb-card ${c.isArb?'verified':'watch'}"><div class="arb-card-top"><span>${esc(row.league||'MARKET')}</span><b class="${c.isArb?'up':'flat'}">${c.isArb?'VERIFIED':'WATCH'} · ${c.roi.toFixed(2)}%</b></div><h3>${esc(row.away)} @ ${esc(row.home)}</h3><div class="arb-sides">${b}</div><div class="arb-return"><span>Equalized payout on $1,000</span><strong>$${c.payout.toFixed(2)}</strong><small>${c.isArb?`Theoretical profit $${c.profit.toFixed(2)}`:'Combined implied probability is not below 100%'}</small></div>${row.demo?'<em>DEMO OPPORTUNITY</em>':''}</article>`;
}
function renderOpportunities(){
  const live=liveArbitrageRows(),verified=live.filter(x=>x.calc.isArb),rows=live.length?live:demoArbitrageRows(),gaps=priceGapRows();
  if($('#arbCount'))$('#arbCount').textContent=verified.length||rows.filter(x=>x.calc.isArb).length;
  const best=[...verified,...(!live.length?rows:[])].sort((a,b)=>b.calc.roi-a.calc.roi)[0];if($('#arbBestRoi'))$('#arbBestRoi').textContent=best&&best.calc.isArb?`${best.calc.roi.toFixed(2)}%`:'0.00%';
  if($('#gapCount'))$('#gapCount').textContent=gaps.length;if($('#arbStatus'))$('#arbStatus').textContent=live.length?'LIVE FEED':'DEMO';
  if($('#arbFeed'))$('#arbFeed').innerHTML=rows.length?rows.slice(0,8).map(renderArbCard).join(''):'<div class="empty-state">No two-sided moneyline data is available. Switch the market selector to Moneyline and refresh.</div>';
  if($('#priceGapFeed'))$('#priceGapFeed').innerHTML=gaps.length?gaps.slice(0,8).map(x=>`<div class="gap-row"><div><b>${esc(x.away)} @ ${esc(x.home)}</b><span>${esc(x.bestOffer.book)} ${fmtOdds(x.bestOffer.price)} vs ${esc(x.worstOffer.book)} ${fmtOdds(x.worstOffer.price)}</span></div><strong>${x.gap.toFixed(1)} pts</strong></div>`).join(''):'<div class="empty-state">Price-gap data appears after multiple books load for a market.</div>';
  renderArbCalculator();
}
function renderArbCalculator(){
  const a=Number($('#arbOddsA')?.value),b=Number($('#arbOddsB')?.value),bankroll=Number($('#arbBankroll')?.value);if(!Number.isFinite(a)||!Number.isFinite(b)||!Number.isFinite(bankroll)||bankroll<=0)return;
  const c=calculateArbitrage([a,b],bankroll),el=$('#arbCalcResult');if(!el)return;el.innerHTML=`<div class="calc-verdict ${c.isArb?'verified':'not-arb'}"><span>${c.isArb?'TRUE ARBITRAGE':'NO ARBITRAGE'}</span><strong>${c.roi.toFixed(2)}%</strong><small>Combined implied probability ${(c.total*100).toFixed(2)}%</small></div><div class="calc-stakes"><div><span>STAKE A</span><b>$${c.stakes[0].toFixed(2)}</b></div><div><span>STAKE B</span><b>$${c.stakes[1].toFixed(2)}</b></div><div><span>EQUAL PAYOUT</span><b>$${c.payout.toFixed(2)}</b></div><div><span>THEORETICAL P/L</span><b class="${cls(c.profit)}">${c.profit>=0?'+':''}$${c.profit.toFixed(2)}</b></div></div><p>Calculation excludes limits, rejected wagers, price movement, void rules, taxes, and withdrawal restrictions.</p>`;
}
function setupOpportunities(){
  $('#arbCalculator')?.addEventListener('submit',e=>{e.preventDefault();renderArbCalculator()});['arbOddsA','arbOddsB','arbBankroll'].forEach(id=>$('#'+id)?.addEventListener('input',renderArbCalculator));$('#refreshArbBtn')?.addEventListener('click',()=>{renderOpportunities();toast('OPPORTUNITY SCAN UPDATED')});renderOpportunities();
}
setupOpportunities();

setupResearch();


// V1.7 Week-one personalization prototype
function saveProfile(profile){state.profile=profile;localStorage.setItem('linesbook_profile',JSON.stringify(profile));renderPersonalizedDashboard([...state.sports,...state.poly,...state.kalshi]);updateAccountButton()}
function teamMatches(x,teams){const text=(x.title||`${x.away||''} ${x.home||''}`).toLowerCase();return teams.some(t=>t&&text.includes(t.toLowerCase()))}
function personalRow(x){const price=x.source?`${Math.round(x.price*100)}¢`:fmtOdds(x.best);return `<button class="personal-market" data-id="${esc(x.id)}" type="button"><span>${esc(marketTitle(x))}</span><b class="${cls(x.move)}">${price} · ${fmtPct(x.move)}</b></button>`}
function renderPersonalizedDashboard(moves=[]){
  const box=$('#personalizedDashboard');if(!box)return;const p=state.profile;
  $('#personalGreeting').textContent=p?`Good ${new Date().getHours()<12?'morning':new Date().getHours()<18?'afternoon':'evening'}, ${p.name.split(/\s+/)[0]}`:'Your market dashboard';
  $('#personalSubheading').textContent=p?'Markets matched to your saved teams, leagues, and watchlist.':'Create a local profile to personalize LinesBook on this device.';
  const teams=p?.teams||[],leagues=p?.leagues||[];
  $('#favoriteTeamsSummary').innerHTML=teams.length?teams.map(t=>`<span class="preference-chip">${esc(t)}</span>`).join(''):'<small>No favorite teams saved.</small>';
  const all=allMarkets();const watched=all.filter(x=>state.watchlist.has(x.id)).slice(0,4);
  $('#personalWatchlist').innerHTML=watched.length?watched.map(personalRow).join(''):'<small>Star a market to add it here.</small>';
  let relevant=moves.filter(x=>teamMatches(x,teams)||(!x.source&&leagues.includes(x.league)));
  if(!relevant.length)relevant=moves;
  $('#personalMovers').innerHTML=relevant.slice(0,4).map(personalRow).join('')||'<small>Markets appear after data loads.</small>';
}
function updateAccountButton(){const b=$('#accountBtn');if(!b)return;b.textContent=state.profile?state.profile.name.split(/\s+/)[0].toUpperCase():'SIGN IN'}
function openAccountDialog(){const p=state.profile;$('#accountDialogTitle').textContent=p?'Edit your profile':'Create your profile';$('#accountName').value=p?.name||'';$('#accountEmail').value=p?.email||'';$('#accountTeams').value=(p?.teams||[]).join(', ');[...$('#accountLeagues').options].forEach(o=>o.selected=(p?.leagues||[]).includes(o.value));$('#signOutBtn').style.display=p?'inline-block':'none';$('#accountDialog').showModal()}
function setupAccounts(){
  $('#accountBtn')?.addEventListener('click',openAccountDialog);$('#editPreferencesBtn')?.addEventListener('click',openAccountDialog);$('#closeAccountBtn')?.addEventListener('click',()=>$('#accountDialog').close());
  $('#accountDialog')?.addEventListener('click',e=>{if(e.target===$('#accountDialog'))$('#accountDialog').close()});
  $('#accountForm')?.addEventListener('submit',e=>{e.preventDefault();const name=$('#accountName').value.trim(),email=$('#accountEmail').value.trim();if(!name||!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)){toast('ENTER A VALID NAME AND EMAIL');return}const teams=$('#accountTeams').value.split(',').map(x=>x.trim()).filter(Boolean).slice(0,12),leagues=[...$('#accountLeagues').selectedOptions].map(o=>o.value);saveProfile({name,email,teams,leagues,createdAt:state.profile?.createdAt||Date.now()});$('#accountDialog').close();toast('PROFILE SAVED')});
  $('#signOutBtn')?.addEventListener('click',()=>{localStorage.removeItem('linesbook_profile');state.profile=null;$('#accountDialog').close();updateAccountButton();renderPersonalizedDashboard([...state.sports,...state.poly,...state.kalshi]);toast('SIGNED OUT ON THIS DEVICE')});
  document.addEventListener('click',e=>{const row=e.target.closest('.personal-market');if(row){selectMarket(row.dataset.id);setView('overview')}});updateAccountButton();renderPersonalizedDashboard([]);
}
setupAccounts();
