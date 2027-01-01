/* Congregation-wide public progress. Never reads personal visit/assignment records. */
window.CongregationProgress = (() => {
  const statuses = [
    {id:'completed', label:'完了', color:'#397357', fill:'#80b69a'},
    {id:'in_progress', label:'奉仕中', color:'#94611c', fill:'#e9c480'},
    {id:'not_started', label:'これから', color:'#42668b', fill:'#b0cce6'},
    {id:'unknown', label:'未確認', color:'#777b82', fill:'#e0e2e5'}
  ];
  const find = id => statuses.find(s=>s.id===id)||statuses[3];
  const byId = id => document.getElementById(id);
  function jstDate(now=new Date()) {
    return new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Tokyo',year:'numeric',month:'2-digit',day:'2-digit'}).format(now);
  }
  function serviceYear(date) {
    const [y,m] = date.split('-').map(Number);
    return y+(m>=9?1:0);
  }
  function months(year) {
    return Array.from({length:12},(_,i)=>i<4?year-1+'-'+String(i+9).padStart(2,'0'):year+'-'+String(i-3).padStart(2,'0'));
  }
  function validDate(s) {
    if(typeof s!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(s))return false;
    const d=new Date(s+'T00:00:00Z');
    return !isNaN(d.valueOf())&&d.toISOString().slice(0,10)===s;
  }
  function summarize(raw,today=jstDate()) {
    const year=serviceYear(today), blank={year,available:false,reason:'集計準備中',counts:null,rows:new Map()};
    if(!raw||raw.schema!==1||raw.serviceYear!==year||!validDate(raw.asOf)||raw.asOf>today||serviceYear(raw.asOf)!==year||!Number.isInteger(raw.total)||raw.total<1||!Array.isArray(raw.territories)||raw.territories.length>raw.total)return blank;
    const rows=new Map(), counts={completed:0,in_progress:0,not_started:0,unknown:0}, timeline=months(year).filter(m=>m<=raw.asOf.slice(0,7)).map(month=>({month,count:0,cumulative:0}));
    let missingMonth=false;
    for(const r of raw.territories){
      if(!r||!/^T\d{4,}$/.test(r.id)||rows.has(r.id)||!statuses.some(s=>s.id===r.status))return blank;
      // Reject an invalid month rather than presenting misleading history.
      if(r.status==='completed'){
        if(r.firstCompletedMonth==null)missingMonth=true;
        else{
          const item=timeline.find(m=>m.month===r.firstCompletedMonth);
          if(!item)return blank;
          item.count++;
        }
      }else if(r.firstCompletedMonth!=null)return blank;
      rows.set(r.id,r.status);counts[r.status]++;
    }
    counts.unknown+=raw.total-rows.size;
    let sum=0;
    for(const m of timeline){sum+=m.count;m.cumulative=sum;}
    return {year,available:true,asOf:raw.asOf,total:raw.total,counts,rows,percent:Math.round(counts.completed/raw.total*1000)/10,timeline:missingMonth?null:timeline,incomplete:counts.unknown>0};
  }
  let pending;
  function load(){
    if(!pending)pending=(async()=>{
      try{
        const response=await fetch('territory-progress.json',{cache:'no-store',signal:AbortSignal.timeout(5000)});
        if(!response.ok)throw Error();
        return summarize(await response.json());
      }catch{
        return {...summarize(null),reason:'集計を取得できませんでした'};
      }
    })();
    return pending;
  }
  function node(tag,cls,text){
    const e=document.createElement(tag);if(cls)e.className=cls;if(text!=null)e.textContent=text;return e;
  }
  function statusLegend(parent,model,withCount){
    parent.replaceChildren();
    for(const s of statuses){
      const line=node('div','progress-legend-row');
      const dot=node('span','progress-dot');dot.style.background=s.fill;dot.style.borderColor=s.color;
      line.append(dot,node('span','',s.label));
      if(withCount)line.append(node('strong','progress-count',model.available?model.counts[s.id]+' 区域':'—'));
      parent.append(line);
    }
  }
  function renderTimeline(model){
    const line=byId('progressTrend'), bars=byId('progressMonthly');
    line.replaceChildren();bars.replaceChildren();
    if(!model.available||!model.timeline){
      const msg=!model.available?model.reason:'完了月の確認が必要です';
      line.append(node('p','progress-empty',msg));bars.append(node('p','progress-empty',msg));return;
    }
    if(model.incomplete){
      line.append(node('p','progress-note','確認済みの記録のみを集計しています。'));
      bars.append(node('p','progress-note','確認済みの記録のみを集計しています。'));
    }
    const ns='http://www.w3.org/2000/svg',svg=document.createElementNS(ns,'svg'), width=340,height=164;
    svg.setAttribute('viewBox','0 0 '+width+' '+height);svg.setAttribute('role','img');
    svg.setAttribute('aria-label',model.timeline.map(m=>m.month+' '+Math.round(m.cumulative/model.total*1000)/10+'%').join('、'));
    function draw(tag,attrs,label){
      const e=document.createElementNS(ns,tag);for(const [k,v] of Object.entries(attrs))e.setAttribute(k,v);if(label!=null)e.textContent=label;svg.append(e);return e;
    }
    const x=i=>36+i*(width-54)/11, y=p=>126-p*1.04;
    [0,50,100].forEach(p=>{draw('line',{x1:36,y1:y(p),x2:width-18,y2:y(p),stroke:'#dcd8e3'});draw('text',{x:30,y:y(p)+4,'text-anchor':'end',fill:'#62596e','font-size':10},p+'%');});
    months(model.year).forEach((m,i)=>draw('text',{x:x(i),y:147,'text-anchor':'middle',fill:'#62596e','font-size':10},Number(m.slice(5))));
    const pts=model.timeline.map((m,i)=>[x(i),y(m.cumulative/model.total*100)]);
    if(pts.length)draw('polyline',{points:pts.map(p=>p.join(',')).join(' '),fill:'none',stroke:'#397357','stroke-width':3,'stroke-linejoin':'round'});
    pts.forEach(([cx,cy])=>draw('circle',{cx,cy,r:3.6,fill:'#397357'}));
    line.append(svg,node('p','progress-axis-caption','9月〜翌年8月（奉仕年度）'));
    const max=Math.max(1,...model.timeline.map(m=>m.count));
    const list=node('div','progress-months');
    for(const m of model.timeline){
      const row=node('div','progress-month-row');
      const track=node('span','progress-month-track'),fill=node('span','progress-month-fill');fill.style.width=(m.count/max*100)+'%';track.append(fill);
      row.append(node('span','',Number(m.month.slice(5))+'月'),track,node('strong','',m.count+' 区域'));list.append(row);
    }
    bars.append(list);
  }
  function renderHome(model){
    const subtitle=byId('homeProgressSubtitle'), meter=byId('homeProgressMeter'),num=byId('homeProgressNumber'),detail=byId('homeProgressDetail');
    subtitle.textContent=model.year+'奉仕年度';
    num.textContent=model.available?model.percent+'%':'—';
    detail.textContent=model.available?model.counts.completed+' / '+model.total+' 区域（確認済み）':model.reason;
    meter.hidden=!model.available;byId('homeProgressFill').style.width=(model.percent||0)+'%';
    byId('progressYear').textContent=model.year+'奉仕年度';
    byId('progressBigNumber').textContent=model.available?model.percent+'%':'—';
    byId('progressUpdated').textContent=model.available?'集計日：'+model.asOf.replace(/-/g,' / '):model.reason;
    byId('progressCoverage').textContent=model.available?model.counts.completed+' / '+model.total+' 区域 完了（確認済み）':'確認済みの奉仕実績が登録されると表示します。';
    const donut=byId('progressDonut');let start=0;
    if(model.available){
      const segments=statuses.map(s=>{const end=start+model.counts[s.id]/model.total*100;const val=s.fill+' '+start+'% '+end+'%';start=end;return val;});
      donut.style.background='conic-gradient('+segments.join(',')+')';
    }else donut.style.background='#e0e2e5';
    statusLegend(byId('progressLegend'),model,true);renderTimeline(model);
  }
  function mountHome(){
    const dialog=byId('progressDialog');
    byId('homeProgress').addEventListener('click',()=>{dialog.showModal();dialog.scrollTop=0;});
    load().then(renderHome);
  }
  function mountMap(map,polygons,{labels=new Map(),showTerritories,isBoundaryOnly}){
    let active=false, model=null;
    const control=L.control({position:'topleft'});
    const normal={color:'#d9333f',weight:2.5,fillColor:'#d9333f',fillOpacity:.28,dashArray:null};
    const group=node('div','progress-map-control'),button=node('button','progress-map-toggle','奉仕の進捗');
    button.type='button';button.setAttribute('aria-pressed','false');
    const legend=node('div','progress-map-legend');legend.hidden=true;
    const msg=node('p','progress-note','集計を確認中…'),entries=node('div','progress-map-entries');
    legend.append(msg,entries);group.append(button,legend);
    function update(){
      button.setAttribute('aria-pressed',String(active));legend.hidden=!active;
      for(const [id,polygon] of polygons){
        const marker=labels.get(id)?.getElement();
        const badge=marker?.querySelector('.terr-label');
        if(!active){
          polygon.setStyle(normal);
          if(badge)badge.style.removeProperty('background');
          if(marker)marker.removeAttribute('aria-label');
          continue;
        }
        const s=find(model?.rows.get(id));polygon.setStyle({color:s.color,fillColor:s.fill,fillOpacity:.65,weight:2.5,dashArray:s.id==='unknown'?'5 5':null});
        if(badge){badge.style.background=s.color;marker.setAttribute('aria-label',badge.textContent+'：'+s.label);}
      }
      if(active&&model){
        msg.textContent=model.available?model.year+'奉仕年度・'+model.asOf.replace(/-/g,'/')+' 集計':model.reason+'（灰色は未確認）';
        statusLegend(entries,model,false);
      }
    }
    button.addEventListener('click',()=>{
      active=!active;
      if(active&&isBoundaryOnly())showTerritories();
      if(active&&!model)load().then(data=>{model=data;update();});
      update();
    });
    control.onAdd=()=>{L.DomEvent.disableClickPropagation(group);L.DomEvent.disableScrollPropagation(group);return group;};control.addTo(map);
    if(new URLSearchParams(location.search).get('progress')==='1')button.click();
    return {reset(){if(active){active=false;update();}},active:()=>active,status:id=>find(model?.rows.get(id)).label};
  }
  return {summarize,mountHome,mountMap};
})();
