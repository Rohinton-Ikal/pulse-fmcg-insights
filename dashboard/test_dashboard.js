// Optional browser test (needs Node.js + Playwright): node dashboard/test_dashboard.js dashboard/build/fmcg_dashboard.html dashboard/build
// Sets filters in the built dashboard and compares the numbers on screen with the Stage 4 outputs (reference.json).
const {chromium}=require('playwright'); const fs=require('fs'); const path=require('path'); const {pathToFileURL}=require('url');
const HTML=pathToFileURL(path.resolve(process.argv[2])).href, OUTDIR=path.resolve(process.argv[3]);
const REF=JSON.parse(fs.readFileSync(path.join(OUTDIR,'reference.json')));
const num=s=>s.trim()==='–'?null:parseFloat(s.replace(/[£,%\s]/g,'').replace('−','-'));
(async()=>{const b=await chromium.launch();const p=await b.newPage({viewport:{width:1366,height:900},reducedMotion:'reduce',colorScheme:'light'});   // explicit OS theme = light; reduced motion: values appear instantly
const errs=[];p.on('console',m=>{if(m.type()==='error')errs.push(m.text())});p.on('pageerror',e=>errs.push(String(e)));
await p.goto(HTML);
const k=async id=>num(await p.textContent('#'+id)); let pass=0,fail=0;
const ok=(name,c,d)=>{c?pass++:fail++;console.log(`[${c?'PASS':'FAIL'}] ${name}${d?'  -> '+d:''}`)};
const near=(a,b,t)=>a!=null&&Math.abs(a-b)<=t;
const set=async(o)=>{for(const [id,v] of Object.entries(o)) await p.selectOption('#'+id,String(v)); await p.waitForTimeout(80);};
const reset=async()=>{await p.click('#f-reset');await p.waitForTimeout(80);};
const kp=async()=>[await k('k-gross'),await k('k-orders'),await p.$eval('#k-median',e=>e.dataset.raw===''?null:+e.dataset.raw),await k('k-returns')];
let v=await kp(); ok('Unfiltered: gross, orders, median, returns = Stage 4 Q01',near(v[0],REF.all[0],.001)&&v[1]===REF.all[1]&&near(v[2],REF.all[2],.0051)&&near(v[3],REF.all[3],.001),JSON.stringify(v));
ok('Unfiltered net = £9,731,949.71',near(await k('k-net'),9731949.71,.001));
await set({'f-seg':1}); v=await kp(); ok('Segment = Without CustomerID = Stage 4 Q01',near(v[0],REF.without[0],.001)&&v[1]===REF.without[1]&&near(v[2],REF.without[2],.0051)&&near(v[3],REF.without[3],.001),JSON.stringify(v)); await reset();
await set({'f-from':12,'f-to':12}); v=await kp(); ok('Month = Dec 2011 (partial) = Stage 4 Q02',near(v[0],REF.dec2011[0],.001)&&v[1]===REF.dec2011[1],JSON.stringify(v)); await reset();
await set({'f-geo':'uk'}); v=await kp(); ok('Country = UK market = Stage 4 Q08',near(v[0],REF.uk[0],.001)&&v[1]===REF.uk[1]&&near(v[2],REF.uk[2],.0051),JSON.stringify(v));
await p.click('#nav button:nth-child(3)'); await p.waitForTimeout(80); ok('Customers page, UK: registered customers = 3,915',await k('k-cust')===REF.uk[3],String(await k('k-cust'))); await reset();
ok('Customers page unfiltered: 4,333 registered, 2,828 repeat',await k('k-cust')===REF.customers[0]&&await k('k-rep')===REF.customers[1]);
ok('Customers page: segment filter disabled', await p.$eval('#f-seg',e=>e.disabled));
await p.click('#nav button:nth-child(1)'); await p.waitForTimeout(80);
const ki=(await p.$$eval('#f-cat option',o=>o.map(x=>x.textContent))).indexOf('Kitchen & Dining')-1;
await set({'f-cat':ki}); v=await kp(); ok('Category = Kitchen & Dining: gross and orders containing = Stage 4 Q07',near(v[0],REF.kitchen[0],.001)&&v[1]===REF.kitchen[1]&&v[2]===null,JSON.stringify(v)); await reset();
await p.click('#nav button:nth-child(5)'); await p.waitForTimeout(80);
const row=await p.$$eval('#t-country tbody tr',rs=>rs.map(r=>[...r.children].map(c=>c.textContent)).find(r=>r[0]==='Germany'));
ok('Countries table: Germany gross and orders = Stage 4 Q08',near(num(row[1]),REF.germany[0],.001)&&num(row[3])===REF.germany[1],JSON.stringify(row));
await p.click('#t-country th[data-i="0"]'); let names=await p.$$eval('#t-country tbody tr td:first-child',cs=>cs.map(c=>c.textContent.trim())); const desc=[...names].sort((a,b)=>b.localeCompare(a,'en')); ok('Sortable table: descending country-name sort works',JSON.stringify(names)===JSON.stringify(desc),names.slice(0,3).join(', ')); await p.click('#t-country th[data-i="0"]'); names=await p.$$eval('#t-country tbody tr td:first-child',cs=>cs.map(c=>c.textContent.trim())); const asc=[...names].sort((a,b)=>a.localeCompare(b,'en')); ok('Sortable table: ascending country-name sort works',JSON.stringify(names)===JSON.stringify(asc),names.slice(0,3).join(', '));
// --- v3: executive insights, country shares, methods box, accessibility ---
await p.click('#f-reset'); await p.click('#nav button:nth-child(1)'); await p.waitForTimeout(80);
const ins=await p.$$eval('.insight .big',els=>els.map(e=>+e.dataset.raw));
ok('Executive insights = Stage 4 (Q06 concentration 80.0%, Q09 repeat-buyer spend 93.5%, Q08 UK share 84.7%)',ins.length===3&&ins.every((v,i)=>Math.abs(v-REF.insights[i])<1e-5),ins.map(v=>v.toFixed(6)).join(', '));
await p.click('#nav button:nth-child(5)'); await p.waitForTimeout(80);
const shares=await p.$$eval('#t-country tbody tr',rs=>rs.map(r=>[r.children[2].textContent,r.children[4].textContent]));
const sumG=shares.reduce((a,r)=>a+parseFloat(r[0]),0), sumO=shares.reduce((a,r)=>a+parseFloat(r[1]),0);
ok('Countries: share of gross and share of orders each sum to 100% (±0.5 for rounding)',Math.abs(sumG-100)<=0.5&&Math.abs(sumO-100)<=0.5,`${sumG.toFixed(1)}%, ${sumO.toFixed(1)}%`);
await p.click('#nav button:nth-child(6)'); await p.waitForTimeout(80);
ok('Page 6 renamed and methods box explains no look-ahead', (await p.textContent('#page-title')).includes('forecast model evaluation') && (await p.textContent('#methods')).includes('strictly before'));
// --- v5: demand page ---
const note=await p.textContent('#week-note');
ok('Weekly data note: 54 consecutive weeks, 53 with sales, 1 closure week, total = base-case gross',note.includes('54 consecutive weeks')&&note.includes('53 with sales')&&note.includes('1 closure week')&&note.includes('£9,962,197.67'),note.slice(0,90));
const meth=await p.textContent('#methods');
ok('Methods box: windows fixed in advance; 39 and 26 weeks of training history',meth.includes('before any results')&&meth.includes('39 weeks before the primary')&&meth.includes('26 weeks before the secondary'));
const wnames=await p.$$eval('#f-win option',o=>o.map(x=>x.textContent)); let bOK=true, bDet=[];
for(const w of wnames){await p.selectOption('#f-win',w);await p.waitForTimeout(80);const got=await p.$eval('#bench-head',e=>e.dataset.beatAll);const exp=(REF.benchmark[w]||[]).join(',');bDet.push(w.split(' (')[0]+': '+got);if(got!==exp)bOK=false;
  if((await p.$$('#t-bench tbody tr')).length!==9)bOK=false;}
ok('Benchmark comparison: methods beating naive on MAE, RMSE and WAPE = Stage 5 output, both windows (9 rows each)',bOK,bDet.join(' | '));
await p.focus('#tab-0').catch(()=>{}); await p.click('#nav button:nth-child(1)'); await p.keyboard.press('ArrowRight'); await p.waitForTimeout(60);
const k1=await p.$eval('#tab-1',e=>e.getAttribute('aria-selected')); await p.keyboard.press('End'); await p.waitForTimeout(60);
const k2=await p.$eval('#tab-5',e=>e.getAttribute('aria-selected')); await p.keyboard.press('Home'); await p.waitForTimeout(60);
const k3=await p.evaluate(()=>document.activeElement.id);
ok('Keyboard: arrow keys, End and Home move between tabs (focus follows)',k1==='true'&&k2==='true'&&k3==='tab-0',`${k1}, ${k2}, ${k3}`);
let unlabeled=0; for(let i=1;i<=6;i++){await p.click(`#nav button:nth-child(${i})`);await p.waitForTimeout(80);
  unlabeled+=await p.$$eval('canvas',cs=>cs.filter(c=>!(c.getAttribute('aria-label')||'').includes('Data:')).length);}
ok('Every chart on every page has a text alternative (title + data points)',unlabeled===0,`${unlabeled} without`);
await p.click('#nav button:nth-child(5)'); await p.focus('#t-country th[data-i="2"]'); await p.keyboard.press('Enter'); await p.waitForTimeout(60);
ok('Keyboard: Enter on a column header sorts the country table',(await p.$eval('#t-country th[data-i="2"]',e=>e.getAttribute('aria-sort')))!=='none');
// --- v4: theme toggle, filter chips, empty state, motion, mobile ---
await p.click('#f-reset'); await p.click('#nav button:nth-child(1)');
const bg=async()=>p.evaluate(()=>getComputedStyle(document.body).backgroundColor), th=async()=>p.evaluate(()=>document.documentElement.dataset.theme);
await p.click('#theme-toggle'); const tL=[await th(),await bg()]; await p.click('#theme-toggle'); const tD=[await th(),await bg()]; await p.click('#theme-toggle'); const tS=await th();
ok('Theme toggle: System → Light (#F1F5F9) → Dark (#111214 graphite) → System',tL[0]==='light'&&tL[1]==='rgb(241, 245, 249)'&&tD[0]==='dark'&&tD[1]==='rgb(17, 18, 20)'&&tS==='light',JSON.stringify([tL,tD,tS]));
await set({'f-seg':1}); const chipTxt=await p.textContent('#f-chips'), cnt=await p.textContent('#f-count');
await p.click('#f-chips .chip button'); await p.waitForTimeout(60);
ok('Filter chips: active filter shown with a count; removing the chip clears it',chipTxt.includes('Without CustomerID')&&cnt==='1'&&(await p.$eval('#f-seg',e=>e.value))==='all'&&(await k('k-gross'))===REF.all[0]);
const combo=await p.evaluate(()=>{for(let c=0;c<D.countries.length;c++){if(D.countries[c][1])continue;for(let m=0;m<D.months.length;m++)if(!D.cube.some(r=>r[0]===m&&r[2]===c))return [m,c];}return null;});
await set({'f-from':combo[0],'f-to':combo[0],'f-geo':'c'+combo[1]}); const empty=await p.$('.empty');
ok('Empty state shown when filters match no sales',!!empty,JSON.stringify(combo)); await reset();
const pm=await b.newPage({viewport:{width:1366,height:900}}); await pm.goto(HTML); await pm.selectOption('#f-seg','1'); await pm.waitForTimeout(700);
ok('With motion on, animated KPIs settle on the exact value (Without CustomerID gross)',near(num(await pm.textContent('#k-gross')),REF.without[0],.001),await pm.textContent('#k-gross')); await pm.close();
const mob=await b.newPage({viewport:{width:390,height:844},reducedMotion:'reduce'}); await mob.goto(HTML); let over=[];
for(let i=1;i<=6;i++){await mob.click(`#nav button:nth-child(${i})`);await mob.waitForTimeout(100);if(await mob.evaluate(()=>document.documentElement.scrollWidth>innerWidth+1))over.push(i);}
ok('Phone width (390px): filters start collapsed and no page scrolls sideways',(await mob.$eval('#f-toggle',e=>e.getAttribute('aria-expanded')))==='false'&&over.length===0,'pages overflowing: '+JSON.stringify(over)); await mob.close();
// --- Step 2: OS-independent theme tests ---
const BG={light:'rgb(241, 245, 249)',dark:'rgb(17, 18, 20)'};
let thOK=true, thDet=[];
for(const os of ['light','dark']){
  const tp=await b.newPage({viewport:{width:1366,height:900},reducedMotion:'reduce',colorScheme:os}); await tp.goto(HTML);
  const st=async()=>tp.evaluate(()=>[document.documentElement.dataset.theme,getComputedStyle(document.body).backgroundColor]);
  const s0=await st(); await tp.click('#theme-toggle'); const s1=await st(); await tp.click('#theme-toggle'); const s2=await st(); await tp.click('#theme-toggle'); const s3=await st();
  const good=s0[0]===os&&s0[1]===BG[os]&&s1[0]==='light'&&s1[1]===BG.light&&s2[0]==='dark'&&s2[1]===BG.dark&&s3[0]===os&&s3[1]===BG[os];
  thDet.push(`OS ${os}: ${s0[0]}→${s1[0]}→${s2[0]}→${s3[0]}`); if(!good)thOK=false; await tp.close(); }
ok('Theme with the OS emulated as light AND as dark: System follows the OS; Light and Dark override it; System restores it (exact background colours)',thOK,thDet.join(' | '));
{ const tp=await b.newPage({viewport:{width:1366,height:900},reducedMotion:'reduce',colorScheme:'dark'}); await tp.goto(HTML);
  await tp.click('#theme-toggle'); await tp.reload(); const after=await tp.evaluate(()=>[document.documentElement.dataset.theme,document.querySelector('#theme-toggle').textContent.trim()]);
  ok('Theme choice persists after reload (Light chosen while the OS is dark stays Light)',after[0]==='light'&&after[1]==='Light',JSON.stringify(after)); await tp.close(); }

// --- Step 2: chart data tables vs independent Stage 4/5 references (expected values never come from the dashboard) ---
const A11=REF.a11y;
const fmtIn=async(vals)=>p.evaluate(v=>v.map(x=>x==null?'–':(Math.abs(x)<=1.5&&!Number.isInteger(x)?(x*100).toFixed(1)+'%':Number.isInteger(x)?Number(x).toLocaleString('en-GB'):Number(x).toLocaleString('en-GB',{minimumFractionDigits:2,maximumFractionDigits:2}))),vals);
const dShort=async(ds)=>p.evaluate(v=>v.map(x=>new Date(x+'T00:00:00').toLocaleDateString('en-GB',{day:'numeric',month:'short'})),ds);
async function cmpTable(id,expRows){
  const got=await p.$$eval(`#${id}-data tbody tr`,rs=>rs.map(r=>[...r.children].map(c=>c.textContent)));
  const f=await fmtIn(expRows.flatMap(r=>r.slice(1))); let k=0; const exp=expRows.map(r=>[String(r[0]),...r.slice(1).map(()=>f[k++])]);
  const gm=new Map(got.map(r=>[r[0],r.slice(1)])); const miss=exp.filter(r=>JSON.stringify(gm.get(r[0]))!==JSON.stringify(r.slice(1)));
  return {ok:miss.length===0&&got.length===exp.length, n:exp.reduce((a,r)=>a+r.length-1,0), detail:miss.length?('mismatch '+JSON.stringify(miss.slice(0,2))+' got '+JSON.stringify(miss.slice(0,2).map(r=>gm.get(r[0])))):(got.length!==exp.length?`rows ${got.length} vs ${exp.length}`:'')};
}
const sumN=(...rs)=>rs.reduce((a,r)=>a+r.n,0), allOk=(...rs)=>rs.every(r=>r.ok), det=(...rs)=>rs.map(r=>r.detail).filter(Boolean).join('; ');
await p.click('#f-reset'); await p.click('#nav button:nth-child(1)'); await p.waitForTimeout(80);
const r1=await cmpTable('c-month',A11.monthly), r2=await cmpTable('c-seg',A11.seg);   // KPI sparklines removed (unslop decision)
const lab=await p.$eval('#c-month',e=>e.getAttribute('aria-label')), mx=(await fmtIn([A11.monthly_max[1]]))[0];
ok('Overview chart data = Stage 4: monthly gross (Q02, 13 months) and segment split (Q01); summary names the highest month',allOk(r1,r2)&&lab.includes(`highest ${A11.monthly_max[0]}: ${mx}`),`${sumN(r1,r2)} values; ${det(r1,r2)||'summary: highest '+A11.monthly_max[0]+' '+mx}`);
const bad=await cmpTable('c-month',A11.monthly.map(r=>r[0]==='Nov 2011'?[r[0],r[1]+0.01]:r));
ok('Non-vacuity: the same comparison FAILS when one reference value is off by 1p (Nov 2011)',!bad.ok,bad.detail.slice(0,80));
await p.click('#nav button:nth-child(2)'); await p.waitForTimeout(80); const r4=await cmpTable('c-cat',A11.cats);
await p.click('#nav button:nth-child(3)'); await p.waitForTimeout(80); const r5=await cmpTable('c-freq',A11.freq), r6=await cmpTable('c-rfm',A11.rfm);
ok('Products and Customers chart data = Stage 4: approximate categories (Q07), order-frequency bands (Q09), recency/frequency/spend groups (Q10)',allOk(r4,r5,r6),`${sumN(r4,r5,r6)} values; ${det(r4,r5,r6)}`);
await p.click('#nav button:nth-child(5)'); await p.waitForTimeout(80); const r7=await cmpTable('c-mkt',A11.markets);
ok('Countries chart data = Stage 4 Q08: UK and international gross by segment',r7.ok,`${r7.n} values; ${r7.detail}`);
await p.click('#nav button:nth-child(6)'); await p.waitForTimeout(120);
const wl=await dShort(A11.weekly.map(r=>r[0])); const r8=await cmpTable('c-week',A11.weekly.map((r,i)=>[wl[i],r[1]]));
ok('Weekly demand chart data = Stage 5 demand_weekly: all 54 weeks, including the closure week as 0',r8.ok,`${r8.n} values; ${r8.detail}`);
const fl=await dShort(A11.fc.map(r=>r[0])); const r9=await cmpTable('c-fc',A11.fc.map((r,i)=>[fl[i],r[1],r[2]]));
const meths=[...new Set(A11.bias.map(r=>r[0]))]; const bv=(m,s)=>A11.bias.find(r=>r[0]===m&&r[1]===s)[2];
const r10=await cmpTable('c-bias',meths.map(m=>[m,bv(m,'With CustomerID'),bv(m,'Without CustomerID'),bv(m,'All')]));
ok('Forecast chart (primary window, total, naive: recorded and test values) and bias chart = Stage 5 demand_forecasts_gbp / demand_accuracy_gbp',allOk(r9,r10),`${sumN(r9,r10)} values; ${det(r9,r10)}`);
// provenance tags: unfiltered = shown on reconciled figures; filtered = hidden (the displayed value is no longer the reconciled one)
await p.click('#f-reset'); await p.click('#nav button:nth-child(1)'); await p.waitForTimeout(80);
const tags0=await p.$$eval('.prov',e=>e.map(x=>x.textContent));
await p.selectOption('#f-seg','1'); await p.waitForTimeout(80);
const tags1=await p.$$eval('.prov',e=>e.map(x=>x.textContent)); await p.click('#f-reset'); await p.waitForTimeout(60);
const insightTags=tags1.filter(t=>/Q06|Q09|Q08/.test(t)).length;
ok('Provenance tags: unfiltered overview shows them on reconciled figures (KPIs, insights, monthly chart); a filter hides all but the full-period insight tags',
   tags0.includes('Stage 4 · Q01')&&tags0.includes('Stage 4 · Q02')&&tags0.includes('Stage 4 · Q06')&&tags1.length===3&&insightTags===3,`unfiltered ${tags0.length}, filtered ${tags1.length} (${tags1.join(', ')})`);
await p.click('#nav button:nth-child(6)'); await p.waitForTimeout(100);
// forecast integrity: every benchmark row's "beats naive on n of 3" against the Stage 5 CSV
let bk=0, bmiss=[];
for(const w of await p.$$eval('#f-win option',o=>o.map(x=>x.textContent))){await p.selectOption('#f-win',w);await p.waitForTimeout(80);
  const rows=await p.$$eval('#t-bench tbody tr',rs=>rs.map(r=>[...r.children].map(c=>c.textContent)));
  for(const r of rows){const e=REF.beats.find(x=>x[0]===w&&x[1]===r[0]&&x[2]===r[1]); bk++; if(!e||r[7]!==`${e[3]} of 3`)bmiss.push([w.split(' (')[0],r[0],r[1],r[7],e&&e[3]]);}}
ok('Benchmark table: every row\'s "beats naive on n of 3" = Stage 5 demand_accuracy_gbp (all windows, series and methods)',bk===REF.beats.length&&bmiss.length===0,`${bk} rows checked`+(bmiss.length?'; '+JSON.stringify(bmiss.slice(0,3)):''));
// --- V7 Step 1: rendered Chart.js state vs independent Stage 4/5 references (labels, values, drawn geometry, visibility) ---
const CH=REF.charts;
const chartState=async(id)=>p.evaluate(id=>{const cv=document.getElementById(id);const ch=cv&&Chart.getChart(cv);if(!ch)return null;
  const horiz=ch.options.indexAxis==='y', vs=horiz?ch.scales.x:ch.scales.y;
  return {horiz, w:cv.clientWidth, h:cv.clientHeight, labels:(ch.data.labels||[]).map(String),
    scale:{min:vs.min,max:vs.max,start:horiz?vs.left:vs.bottom,end:horiz?vs.right:vs.top},
    sets:ch.data.datasets.map((d,i)=>{const m=ch.getDatasetMeta(i);return {visible:ch.isDatasetVisible(i),
      ys:d.data.map(v=>v!==null&&typeof v==='object'?v.y:v), xs:d.data.map(v=>v!==null&&typeof v==='object'?v.x:null),
      els:m.data.map(e=>({x:e.x,y:e.y,base:e.base}))};})};},id);
async function checkChart(id){
  const R=CH[id], st=await chartState(id), errs=[]; let nv=0, ng=0;
  if(!st) return {ok:false,nv,ng,detail:'chart not found'};
  if(!(st.w>0&&st.h>0)) errs.push('zero-size canvas');
  const pix=v=>st.scale.start+(v-st.scale.min)/(st.scale.max-st.scale.min)*(st.scale.end-st.scale.start);   // independent of Chart.js helpers
  const base=pix(Math.min(Math.max(0,st.scale.min),st.scale.max));
  const geo=(el,v,horiz)=>{ng++; const end=horiz?el.x:el.y; if(Math.abs(end-pix(v))>1) errs.push(`${id}: mark for ${v} drawn at ${end.toFixed(1)}px, expected ${pix(v).toFixed(1)}px`);};
  if(R.kind==='xy'){ const set=st.sets[0]; if(!set.visible) errs.push('hidden');
    set.xs.forEach((x,i)=>{const ref=R.points[x]; nv++; if(ref===undefined||Math.abs(set.ys[i]-ref)>5e-6) errs.push(`${id}: rank ${x} ${set.ys[i]} vs ${ref}`); geo(set.els[i],ref??NaN,false);});
    return {ok:errs.length===0,nv,ng,detail:errs.slice(0,3).join('; ')}; }
  let labels=R.labels; if(R.dates) labels=await p.evaluate(v=>v.map(x=>new Date(x+'T00:00:00').toLocaleDateString('en-GB',{day:'numeric',month:'short'})),R.dates);
  if(st.labels.length!==labels.length) errs.push(`${id}: ${st.labels.length} labels vs ${labels.length}`);
  if(st.sets.length!==R.series.length) errs.push(`${id}: ${st.sets.length} datasets vs ${R.series.length}`);
  const idx=R.ordered?labels.map((_,i)=>i):labels.map(l=>st.labels.indexOf(l));
  labels.forEach((l,k)=>{const i=idx[k]; if(i<0||st.labels[i]!==l) errs.push(`${id}: label "${l}" missing or out of place`);});
  R.series.forEach((ser,j)=>{const set=st.sets[j]; if(!set) return; if(!set.visible) errs.push(`${id}: dataset ${j} hidden`);
    if(set.els.length!==set.ys.length) errs.push(`${id}: ${set.els.length} marks for ${set.ys.length} values`);
    ser.forEach((v,k)=>{const i=idx[k]; if(i<0) return; const got=set.ys[i]; nv++;
      if(v===null){ if(got!==null&&got!==undefined) errs.push(`${id}: expected no value at ${labels[k]}`); return; }
      const tol=R.rel?Math.abs(v)*R.rel+1e-9:(Math.abs(v)<2?5e-6:0.005);
      if(got===null||got===undefined||Math.abs(got-v)>tol) errs.push(`${id}: ${labels[k]} = ${got} vs ${v}`);
      const el=set.els[i]; if(!el) return; geo(el,v,R.kind==='hbar');
      if(R.kind!=='line'){ ng++; if(Math.abs(el.base-base)>1) errs.push(`${id}: bar ${labels[k]} starts at ${el.base.toFixed(1)}px, not at zero (${base.toFixed(1)}px)`);} });});
  if(R.desc){const v=st.sets[0].ys; if(v.some((x,i)=>i&&x>v[i-1])) errs.push(`${id}: not sorted largest first`);}
  return {ok:errs.length===0,nv,ng,detail:errs.slice(0,3).join('; ')};
}
const pages={1:['c-month','c-seg'],2:['c-par','c-top','c-cat'],3:['c-freq','c-rfm'],4:['c-same','c-price','c-mix'],5:['c-mkt'],6:['c-week','c-wd','c-xm','c-fc','c-bias']};
const pname={1:'Overview',2:'Products',3:'Customers',4:'Segments',5:'Countries',6:'Demand'};
await p.click('#f-reset');
for(const [pg,ids] of Object.entries(pages)){ await p.click(`#nav button:nth-child(${pg})`); await p.waitForTimeout(150);
  const rs=[]; for(const id of ids) rs.push([id,await checkChart(id)]);
  const nv=rs.reduce((a,[,r])=>a+r.nv,0), ng=rs.reduce((a,[,r])=>a+r.ng,0), bad=rs.filter(([,r])=>!r.ok);
  ok(`Rendered charts, ${pname[pg]} (${ids.join(', ')}): Chart.js labels, values and drawn geometry = Stage 4/5 references`,bad.length===0,
     `${nv} values, ${ng} geometry checks`+(bad.length?'; '+bad.map(([id,r])=>r.detail).join(' | '):'')); }
// non-vacuity 1: change one rendered value -> values AND geometry must fail
await p.click('#nav button:nth-child(2)'); await p.waitForTimeout(150);
await p.evaluate(()=>{const ch=Chart.getChart(document.getElementById('c-cat'));ch.data.datasets[0].data[2]*=1.1;ch.update('none');});
const m1=await checkChart('c-cat');
// non-vacuity 2: move one drawn bar without touching the data -> geometry must fail
await p.click('#nav button:nth-child(5)'); await p.waitForTimeout(150);
await p.evaluate(()=>{const ch=Chart.getChart(document.getElementById('c-mkt'));ch.getDatasetMeta(0).data[1].x+=20;});
const m2=await checkChart('c-mkt');
ok('Non-vacuity: a rendered value changed by 10% (categories) and a bar moved 20px with unchanged data (markets) are both detected',
   !m1.ok&&/vs/.test(m1.detail)&&/drawn at/.test(m1.detail)&&!m2.ok&&/drawn at/.test(m2.detail),`value change: ${m1.detail.slice(0,70)} | moved bar: ${m2.detail.slice(0,70)}`);
await p.click('#nav button:nth-child(1)'); await p.waitForTimeout(100);
for(let i=1;i<=6;i++){await p.click(`#nav button:nth-child(${i})`);await p.waitForTimeout(150);await p.screenshot({path:path.join(OUTDIR,`check_page_${i}.png`),fullPage:true});}
ok('No console errors',errs.length===0,JSON.stringify(errs));
console.log(`${pass}/${pass+fail} browser checks passed`);await b.close();})();
