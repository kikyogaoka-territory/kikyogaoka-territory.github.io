(function(){
'use strict';
const root=document.getElementById('homeSchedule'), home=document.getElementById('personalHome');
if(!root||!home||home.hidden)return;
const body=document.getElementById('planContent'), next=document.getElementById('nextServiceBody'), updated=document.getElementById('scheduleUpdated');
const plan=window.SERVICE_PLAN;
if(!plan||!Array.isArray(plan.events)){next.textContent='予定を読み込めませんでした。';body.textContent='配布予定表をご確認ください。';return;}
const WOL='https://wol.jw.org/ja/wol/d/r7/lp-j/';
const DAY=86400000,JST=32400000;
const key=ms=>new Date(ms+JST).toISOString().slice(0,10);
const add=(d,n)=>new Date(Date.parse(d+'T00:00:00Z')+n*DAY).toISOString().slice(0,10);
const startOfWeek=d=>add(d,-(new Date(d+'T00:00:00Z').getUTCDay()+6)%7);
const day=d=>{const x=new Date(d+'T00:00:00Z');return (x.getUTCMonth()+1)+'月'+x.getUTCDate()+'日（'+'日月火水木金土'[x.getUTCDay()]+'）';};
const short=d=>{const x=new Date(d+'T00:00:00Z');return (x.getUTCMonth()+1)+'/'+x.getUTCDate();};
const lessonUrl=n=>WOL+(n==='A'?'1102023316':String(1102023300+Number(n)));
const el=(tag,text,cls)=>{const n=document.createElement(tag);if(text!==undefined&&text!==null)n.textContent=text;if(cls)n.className=cls;return n;};
const link=(text,url)=>{const a=el('a',text,'plan-link');a.href=url;a.target='_blank';a.rel='noopener noreferrer';return a;};
// Search by official venue name; use no inferred coordinates.
const maps=place=>link('集合場所を開く','https://www.google.com/maps/search/?api=1&query='+encodeURIComponent('三重県名張市 '+(place==='王国会館'?'桔梗が丘 王国会館':place)));
const button=(label,click)=>{const b=el('button',label);b.type='button';b.addEventListener('click',click);return b;};
const now=()=>Date.now(), today=()=>key(now());
const coverageMonth=()=>Math.min(12,Math.max(1,Number(today().slice(0,4))<plan.year?1:Number(today().slice(0,4))>plan.year?12:Number(today().slice(5,7))));
let tab='service',month=coverageMonth(),weekIndex=-1,focusMonth=coverageMonth(),manualMonth=false,manualWeek=false,manualFocus=false;
const weekStart=w=>add(w.date,-2);
function currentWeek(){
 const monday=startOfWeek(today());
 return plan.weeks.findIndex(w=>weekStart(w)===monday);
}
function defaultWeek(){const i=currentWeek();if(i!==-1)return i;return plan.weeks.findIndex(w=>weekStart(w)>today());}
function dateStamp(e){return Date.parse(e.date+'T'+(e.time||'00:00')+':00+09:00');}
function upcoming(e){return e.time?dateStamp(e)>=now():(e.endDate||e.date)>=today();}
function nextService(){
 const e=plan.events.find(e=>e.kind==='service'&&upcoming(e));
 next.replaceChildren();
 if(!e){next.append(el('p','次の会衆の伝道は追ってお知らせします。'));return;}
 next.append(el('span',plan.year+'年 '+day(e.date)+' '+e.time,'schedule-date'),el('strong',e.place),el('p','司会　'+e.leader));
 if(e.tag)next.append(el('span',e.tag,'plan-badge'));
 if(today()<plan.coverageStart)next.append(el('p','2027年の掲載予定です。年内の予定は最新の連絡をご確認ください。','plan-note'));
 const group=plan.events.find(g=>g.kind==='group'&&g.date===e.date&&upcoming(g)&&dateStamp(g)<dateStamp(e));
 if(group)next.append(el('p',group.time+' '+group.title+'（'+group.place+'） '+group.note,'plan-note'));
 if(e.note)next.append(el('p',e.note,'plan-note'));
 next.append(maps(e.place));
}
function selector(label,values,selected,change){
 const wrap=el('div',null,'plan-controls'),lab=el('label',label),select=el('select');
 values.forEach(([v,t])=>{const o=el('option',t);o.value=String(v);select.append(o);});
 select.value=String(selected);lab.append(select);select.addEventListener('change',()=>change(Number(select.value)));wrap.append(lab);return wrap;
}
function eventRow(e){
 const li=el('li'), isToday=e.date<=today()&&(e.endDate||e.date)>=today();
 if(e.kind!=='service'||e.tag==='招待開始')li.classList.add('plan-special');
 if(e.tag==='祝日'||e.tag==='振替休日')li.classList.add('plan-holiday');
 if(isToday)li.classList.add('plan-today');
 const date=el('div',day(e.date)+(e.endDate?'〜'+short(e.endDate):'')+(e.time?' '+e.time:''),'plan-date');
 if(isToday)date.append(el('span','今日','plan-badge'));if(e.tag&&e.tag!==e.title)date.append(el('span',e.tag,'plan-badge'));
 li.append(date,el('strong',e.title));
 if(e.place||e.leader)li.append(el('div',[e.place,e.leader?'司会　'+e.leader:''].filter(Boolean).join('　｜　'),'plan-meta'));
 if(e.note)li.append(el('p',e.note,'plan-note'));
 if(e.place)li.append(maps(e.place));return li;
}
function listOf(events){const ul=el('ul',null,'plan-list');events.forEach(e=>ul.append(eventRow(e)));return ul;}
function service(){
 const controls=selector('月　',Array.from({length:12},(_,i)=>[i+1,plan.year+'年 '+(i+1)+'月']),month,v=>{month=v;manualMonth=true;render();});
 body.append(controls);
 const monthKey=plan.year+'-'+String(month).padStart(2,'0');
 const events=plan.events.filter(e=>e.date.startsWith(monthKey));
 if(month===2||month===3)body.append(el('p','記念式招待キャンペーン　2/27（土）〜3/22（月）','plan-note'));
 const past=events.filter(e=>(e.endDate||e.date)<today()),future=events.filter(e=>!past.includes(e));
 if(past.length){const detail=el('details',null,'plan-past');detail.append(el('summary','過去の予定（'+past.length+'件）'),listOf(past));body.append(detail);}
 if(future.length)body.append(listOf(future));
 if(!events.length)body.append(el('p','この月の詳しい予定は追ってお知らせします。','plan-note'));
 if(month===4)body.append(el('p','4月から土曜は17:00開始。巡回訪問の日程確定後に予定を調整します。','plan-note'));
 body.append(el('p','会衆の伝道には，どのグループの人も参加できます。グループの伝道は，各グループの予定表をご覧ください。','plan-note'));
}
function week(){
 const active=currentWeek();
 if(!manualWeek)weekIndex=defaultWeek();
 const values=[[-1,'今週の予定未掲載'],...plan.weeks.map((w,i)=>[i,short(weekStart(w))+'〜'+short(add(weekStart(w),6))+(i===active?' 今週':'')])];
 body.append(selector('週　',values,weekIndex,v=>{weekIndex=v;manualWeek=true;render();}));
 const w=plan.weeks[weekIndex];
 if(!w){body.append(el('p','今週の取り組みは追ってお知らせします。','plan-note'));return;}
 const card=el('article',null,'plan-card');
 card.append(el('p',(weekIndex===active?'今週　':'')+day(weekStart(w))+'〜'+short(add(weekStart(w),6)),'plan-note'),el('h3',w.title),el('p',w.action),el('h4','「伝道を楽しもう」の場面'),el('p',w.scene),el('h4','考えてみよう'),el('p',w.question,'plan-question'),link(w.lesson==='A'?'人愛 付録Aを読む':'人愛 レッスン'+w.lesson+'を読む',lessonUrl(w.lesson)),link(w.lesson==='A'?'記念式の時期に読む聖句':'集会ワークブック',WOL+w.workbook));
 body.append(card);
}
function monthly(){
 if(!manualFocus)focusMonth=coverageMonth();
 body.append(selector('月　',Array.from({length:12},(_,i)=>[i+1,plan.year+'年 '+(i+1)+'月']),focusMonth,v=>{focusMonth=v;manualFocus=true;render();}));
 const m=plan.months.find(x=>x.month===focusMonth);
 if(!m){body.append(el('p','この月の取り組みは追ってお知らせします。','plan-note'));return;}
 const card=el('article',null,'plan-card');card.append(el('h3',m.title));
 const ul=el('ul');
 m.points.forEach(p=>{const li=el('li');li.append(el('div',p.title+'：'+p.action),link('人愛 レッスン'+p.lesson,lessonUrl(p.lesson)));ul.append(li);});card.append(ul);
 if(m.life)card.append(el('h4','生活のパート'),link(m.life[0]+'（'+m.life[2]+'の集会）',WOL+m.life[1]));
 card.append(el('h4','関連動画'));
 m.videos.forEach(([name,id])=>card.append(link(name+'（掲載ページ）',String(id).length>3?WOL+id:lessonUrl(id))));
 card.append(el('h4','参考聖句'),el('p',m.scripture));body.append(card);
}
function annual(){
 const list=el('div',null,'plan-annual');
 plan.annual.forEach(m=>{const card=el('article',null,'plan-card');card.append(el('h3',m.month+'月'));if(m.event)card.append(el('p',m.event));if(m.arrangement)card.append(el('p',m.arrangement));card.append(el('p','取り組み　'+m.focus));if(m.visit)card.append(el('p','奉仕監督の訪問　'+m.visit));list.append(card);});body.append(list,el('p','（仮）の予定は，確定しだい調整してお知らせします。','plan-note'));
}
const tabs=root.querySelectorAll('[data-plan-tab]');
function render(){
 nextService();body.replaceChildren();
 tabs.forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.planTab===tab)));
 ({service,week,month:monthly,annual})[tab]();
 updated.textContent='2027年予定表（'+plan.updated+'版）｜変更時は会衆からの最新の連絡をご確認ください。';
}
tabs.forEach(b=>b.addEventListener('click',()=>{tab=b.dataset.planTab;render();}));
document.addEventListener('visibilitychange',()=>{if(!document.hidden){if(!manualMonth)month=coverageMonth();render();}});
setInterval(()=>{if(!document.hidden){nextService();if(!manualMonth&&month!==coverageMonth()){month=coverageMonth();render();}else if(tab==='week'&&!manualWeek&&weekIndex!==defaultWeek()){render();}else if(tab==='month'&&!manualFocus&&focusMonth!==coverageMonth()){render();}}},60000);
render();
})();