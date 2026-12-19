(function () {
  'use strict';
  const root = document.getElementById('homeSchedule');
  if (!root || document.getElementById('personalHome').hidden) return;
  const LABELS = Object.freeze({
    joint: '合同の奉仕', public: '公共エリア伝道', campaign: '記念式招待キャンペーン',
    talk: '特別講演', assembly: '巡回大会', memorial: '記念式'
  });
  const DAY = 86400000, JST = 9 * 3600000;
  const dateKey = ms => new Date(ms + JST).toISOString().slice(0, 10);
  const dateMs = key => Date.parse(key + 'T00:00:00Z') - JST;
  const isDay = s => typeof s === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(s) && Number.isFinite(dateMs(s)) && dateKey(dateMs(s)) === s;
  const isTime = s => typeof s === 'string' && /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/.test(s) && Number.isFinite(Date.parse(s)) && new Date(s).toISOString() === s;
  const fmtDay = ms => {
    const d = new Date(ms + JST);
    return (d.getUTCMonth() + 1) + '/' + d.getUTCDate() + '（' + '日月火水木金土'[d.getUTCDay()] + '）';
  };
  const fmtTime = ms => new Intl.DateTimeFormat('ja-JP', {timeZone:'Asia/Tokyo', hour:'numeric', minute:'2-digit', hourCycle:'h23'}).format(ms);
  const thisMonday = now => {
    const mid = dateMs(dateKey(now));
    return mid - ((new Date(mid + JST).getUTCDay() + 6) % 7) * DAY;
  };
  const byId = id => root.querySelector('#' + id);
  const status = byId('scheduleStatus'), range = byId('scheduleRange'), list = byId('scheduleList');
  const next = byId('scheduleNext'), update = byId('scheduleUpdated'), tabs = root.querySelectorAll('[data-schedule-week]');
  let data = null, week = 0, request = 0;
  const preview = new URLSearchParams(location.search).get('schedulePreview') === '1';
  function demo(now) {
    const monday=thisMonday(now);
    return {updated:now, events:[0,1].flatMap(w=>[
      {kind:'joint',start:monday+(w*7+5)*DAY+14.5*3600000,end:monday+(w*7+5)*DAY+15.5*3600000,allDay:false,status:'confirmed'},
      {kind:'joint',start:monday+(w*7+6)*DAY+9.5*3600000,end:monday+(w*7+6)*DAY+10.5*3600000,allDay:false,status:'confirmed'}
    ])};
  }
  if(preview)byId('scheduleTitle').textContent='奉仕の予定（見本）';
  function normalize(raw, now) {
    if (!raw || !isTime(raw.updatedAt) || !isDay(raw.coverageStart) || !isDay(raw.coverageEnd) ||
        !Array.isArray(raw.events) || raw.events.length > 500) throw Error('invalid');
    const updated = Date.parse(raw.updatedAt);
    if (updated > now + 300000 || now - updated >= 2 * DAY ||
        dateMs(raw.coverageStart) > thisMonday(now) || dateMs(raw.coverageEnd) < thisMonday(now) + 14 * DAY) throw Error('stale');
    const events = raw.events.map(e => {
      if (!e || !Object.prototype.hasOwnProperty.call(LABELS,e.kind) ||
          !['confirmed','cancelled'].includes(e.status) || typeof e.allDay !== 'boolean' ||
          !(e.allDay ? isDay(e.start) && isDay(e.end) : isTime(e.start) && isTime(e.end))) throw Error('invalid event');
      const start = e.allDay ? dateMs(e.start) : Date.parse(e.start);
      const end = e.allDay ? dateMs(e.end) : Date.parse(e.end);
      if (end <= start) throw Error('invalid duration');
      // Only the enumerated activity label and validated dates are used.
      return {kind:e.kind, start, end, allDay:e.allDay, status:e.status};
    }).sort((a,b)=>a.start-b.start || a.end-b.end);
    return {updated, events};
  }
  function label(e) {
    const start=fmtDay(e.start), last=fmtDay(e.allDay ? e.end-1 : e.end);
    if (e.allDay) return start === last ? start + ' 終日' : start + ' ～ ' + last;
    return start + ' ' + fmtTime(e.start) + (start===last ? ' ～ ' + fmtTime(e.end) : ' ～ ' + last + ' ' + fmtTime(e.end));
  }
  function item(e, now, featured=false, isNext=false) {
    const li = document.createElement(featured?'div':'li');
    li.className = featured ? 'schedule-featured' : 'schedule-item';
    if(e.status==='cancelled') li.classList.add('schedule-cancelled');
    else if(e.end<=now) li.classList.add('schedule-past');
    const when=document.createElement('span'); when.className='schedule-date'; when.textContent=label(e);
    const title=document.createElement('strong'); title.textContent=(e.status==='cancelled'?'【中止】':'')+LABELS[e.kind];
    if (isNext && !featured) {
      li.classList.add('schedule-upcoming');
      const badge=document.createElement('span'); badge.className='schedule-next-label'; badge.textContent='次の予定'; li.append(badge);
    }
    li.append(when,title);
    if(e.status!=='cancelled' && e.kind!=='campaign' && e.end>now){
      const where=document.createElement('small'); where.textContent='集合・詳細は配布予定表で確認'; li.append(where);
    }
    return li;
  }
  function unavailable(message) {
    data=null; next.replaceChildren(); next.hidden=true; list.replaceChildren(); update.textContent='';
    range.textContent=''; status.textContent=message || '予定を確認できません。配布予定表と最新の連絡をご確認ください。';
    tabs.forEach(b=>b.disabled=true);
  }
  function render() {
    if(!data)return;
    const now=Date.now();
    if(now-data.updated>=2*DAY){unavailable();return;}
    const monday=thisMonday(now), start=monday+week*7*DAY, end=start+7*DAY;
    const entries=data.events.filter(e=>e.start<end && e.end>start);
    range.textContent=fmtDay(start)+' ～ '+fmtDay(end-1);
    tabs.forEach(b=>{b.disabled=false;b.setAttribute('aria-pressed',String(Number(b.dataset.scheduleWeek)===week));});
    const nearest=data.events.find(e=>e.status==='confirmed' && e.end>now && e.kind!=='campaign');
    list.replaceChildren(...entries.map(e=>item(e,now,false,e===nearest)));
    status.textContent=entries.length?'':(week===0?'今週':'来週')+'の掲載予定はありません。';
    next.replaceChildren();
    // If the next activity is already in the chosen list, avoid repeating it.
    next.hidden=!nearest || entries.includes(nearest);
    if (!next.hidden) {
      const title=document.createElement('span');title.className='schedule-next-label';title.textContent='次の予定';
      next.append(title,item(nearest,now,true));
    }
    update.textContent=preview?'見本の日時です。実際の予定ではありません。':'更新：'+fmtDay(data.updated)+' '+fmtTime(data.updated);
  }
  async function refresh(){
    if(preview){data=demo(Date.now());render();return;}
    const seq=++request;
    const ctrl=new AbortController(), timer=setTimeout(()=>ctrl.abort(),6000);
    try{
      const response=await fetch('./schedule.json',{cache:'no-store',signal:ctrl.signal});
      if(!response.ok)throw Error('fetch');
      const payload=await response.json();
      if(payload.enabled===false){if(seq===request)unavailable('予定の掲載を準備しています。現在は配布予定表をご確認ください。');return;}
      const normalized=normalize(payload,Date.now());
      if(seq!==request)return;data=normalized;render();
    }catch{if(seq===request)unavailable();}
    finally{clearTimeout(timer);}
  }
  tabs.forEach(btn=>btn.addEventListener('click',()=>{week=Number(btn.dataset.scheduleWeek);render();}));
  document.addEventListener('visibilitychange',()=>{if(!document.hidden){week=0;refresh();}});
  window.addEventListener('online',refresh);
  setInterval(()=>{if(!document.hidden)refresh();},300000);
  refresh();
})();
