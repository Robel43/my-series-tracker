import React,{useState} from 'react';
import {Art,Icon,Primary,epLabel,type Title,type Episode,type Watch} from './ui';
import {dayKey,dateLabel,monthStart,releaseItems,viewingStats,calendarFile} from './library-tools.mjs';

const now=()=>new Date();
function MonthSwitch({month,change}:{month:Date;change:(n:number)=>void}){
 return <div className="month-switch"><button className="round" aria-label="Previous month" onClick={()=>change(-1)}><Icon name="back"/></button><strong aria-live="polite">{month.toLocaleDateString(undefined,{month:'long',year:'numeric'})}</strong><button className="round" aria-label="Next month" onClick={()=>change(1)}><Icon name="next"/></button></div>
}
function exportCalendar(items:ReturnType<typeof releaseItems>){
 const url=URL.createObjectURL(new Blob([calendarFile(items)],{type:'text/calendar;charset=utf-8'}));const a=document.createElement('a');a.href=url;a.download='seriestracker-releases.ics';document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),1000);
}
export function Calendar({titles,episodes,open,nextOf,mark,busy}:{titles:Title[];episodes:Episode[];open:(id:string)=>void;nextOf:(id:string)=>Episode|null;mark:(t:Title,e:Episode|null)=>void;busy:boolean}){
 const [month,setMonth]=useState(()=>monthStart(now())),[selected,setSelected]=useState(()=>dayKey(now()));
 const today=dayKey(now()),items=releaseItems(titles,episodes),monthKey=dayKey(month).slice(0,7);
 const first=(month.getDay()+6)%7,days=new Date(month.getFullYear(),month.getMonth()+1,0).getDate();
 const cells=Array.from({length:first+days},(_,i)=>i<first?null:i-first+1);
 const setOffset=(offset:number)=>{const next=monthStart(month,offset);setMonth(next);setSelected(dayKey(next).slice(0,7)===today.slice(0,7)?today:dayKey(next))};
 const dated=items.filter(e=>e.date===selected),upcoming=items.filter(e=>e.date>selected).slice(0,8);
 const unknown=titles.filter(t=>['watching','plan_to_watch'].includes(t.status)&&!items.some(e=>e.title.id===t.id)).slice(0,12);
 const reminders=titles.filter(t=>t.reminderWeekday!=null);
 const row=(e:typeof items[number],showDate:boolean)=>{const t=e.title as Title,next=nextOf(t.id),canMark=e.date<=today&&t.status!=='completed'&&(t.type==='movie'||!!next&&(!e.episode||e.episode.id===next.id));return <div className="agenda-row" key={e.key}><button className="agenda-open" onClick={()=>open(t.id)}><Art title={t} small/><span><strong>{t.title}</strong><span>{e.episode?epLabel(e.episode):t.type==='movie'?'Movie':'Release'}{!showDate&&e.date<=today?' · Released':''}</span></span></button>{canMark?<button className="small-action" disabled={busy} onClick={()=>mark(t,next)}>Mark watched</button>:showDate?<span className="agenda-date">{dateLabel(e.date,{month:'short',day:'numeric',...(e.date.slice(0,4)!==today.slice(0,4)?{year:'numeric'}:{})})}</span>:null}</div>};
 return <><h1>Calendar</h1><MonthSwitch month={month} change={setOffset}/><div className="calendar-grid" aria-label="Release calendar">{['Mon','Tue','Wed','Thu','Fri','Sat','Sun'].map(x=><span className="weekday" key={x}>{x}</span>)}{cells.map((d,i)=>{if(!d)return <span key={'blank'+i}/>;const key=monthKey+'-'+String(d).padStart(2,'0'),has=items.some(e=>e.date===key);return <button key={key} className={'calendar-day'+(selected===key?' selected-day':'')+(key===today?' today':'')} aria-label={dateLabel(key)+(has?', releases scheduled':'')} aria-pressed={selected===key} onClick={()=>setSelected(key)}>{d}{has&&<i/>}</button>})}</div>
 <h2>{selected===today?'Today — ':''}{dateLabel(selected,{day:'numeric',month:'short'})}</h2><div className="rows agenda">{dated.length?dated.map(e=>row(e,false)):<p className="quiet-empty">No confirmed releases on this date.</p>}</div>
 <h2>Upcoming</h2><div className="rows agenda">{upcoming.length?upcoming.map(e=>row(e,true)):<p className="quiet-empty">No confirmed upcoming releases.</p>}</div>
 <h2>Date not announced</h2><div className="rows agenda">{unknown.length?unknown.map(t=><button className="agenda-open agenda-row" key={t.id} onClick={()=>open(t.id)}><Art title={t} small/><span><strong>{t.title}</strong><span>Release TBA</span></span><Icon name="next"/></button>):<p className="quiet-empty">No titles awaiting dates.</p>}</div>
 {reminders.length>0&&<><h2>Weekly reminders</h2><div className="rows">{reminders.map(t=><button className="row" key={t.id} onClick={()=>open(t.id)}><strong>{t.title}</strong><span>{['Sun','Mon','Tue','Wed','Thu','Fri','Sat'][t.reminderWeekday??0]}{t.reminderHour!=null?' · '+String(t.reminderHour).padStart(2,'0')+':00':''}</span></button>)}</div></>}
 <div className="calendar-export"><Primary disabled={!items.length} onClick={()=>exportCalendar(items)}><Icon name="export"/>Export calendar</Primary></div></>
}
function ActivityChart({activity}:{activity:number[]}){
 const max=Math.max(1,...activity),step=Math.max(1,Math.ceil(max/4)),top=step*4,unit=290/activity.length;
 return <div className="chart-panel"><svg viewBox="0 0 330 126" role="img" aria-label={'Daily viewing activity in titles and episodes: '+activity.join(', ')}>{[0,1,2,3,4].map(i=><g key={i}><line x1="26" x2="323" y1={12+i*23} y2={12+i*23} stroke="var(--line)" strokeWidth=".7"/><text x="22" y={15+i*23} textAnchor="end" fontSize="10" fill="var(--muted)">{top-i*step}</text></g>)}{activity.map((v,i)=><rect key={i} x={29+i*unit} y={104-v/top*92} width={Math.max(2,unit*.68)} height={v/top*92} rx="2" fill="var(--accent)"><title>Day {i+1}: {v} watched</title></rect>)}{[1,8,15,22,activity.length].map(d=><text key={d} x={30+(d-1)*unit} y="120" fontSize="11" fill="var(--muted)" textAnchor={d===activity.length?'end':'start'}>{d}</text>)}</svg></div>
}
export function Insights({titles,events,open}:{titles:Title[];events:Watch[];open:(id:string)=>void}){
 const [month,setMonth]=useState(()=>monthStart(now()));const stats=viewingStats(titles,events,month),byId=new Map(titles.map(t=>[t.id,t]));
 const time=stats.knownRuntime?Math.floor(stats.runtime/60)+'h '+stats.runtime%60+'m':'—';
 return <><h1>Insights</h1><MonthSwitch month={month} change={offset=>setMonth(monthStart(month,offset))}/><div className="insight-grid">
 {[[ 'film','Movies',String(stats.movies)],['layers','Episodes',String(stats.episodes)],['clock','Watch time',time],['star','Average rating',stats.average==null?'—':stats.average.toFixed(1)]].map(([icon,label,value])=><div className="insight-tile" key={label}><Icon name={icon}/><div><span>{label}</span><strong>{value}</strong></div></div>)}</div>
 {stats.knownRuntime>0&&<p className="fineprint">Estimated from {stats.knownRuntime} of {stats.records.length} recorded views with runtime.</p>}
 <h2>Viewing activity</h2><ActivityChart activity={stats.activity}/><p className="fineprint">Recorded views per day</p>
 <h2>Favourite genres</h2>{stats.genres.length?<div className="genre-list">{stats.genres.map(g=><div key={g.name}><span>{g.name}</span><progress value={g.share} max={1}/><strong>{Math.round(g.share*100)}%</strong></div>)}</div>:<p className="quiet-empty">No tagged viewing activity this month.</p>}
 <h2>Recent viewing</h2><div className="rows">{(stats.records as Watch[]).slice(0,6).map(e=>{const title=byId.get(e.entryId);return title?<button key={e.id} className="agenda-row agenda-open" onClick={()=>open(title.id)}><Art title={title} small/><span><strong>{title.title}</strong><span>{e.episodeId?'S'+e.seasonNumber+' · E'+e.episodeNumber:'Movie'}</span></span><span className="agenda-date">{dateLabel(e.watchedAt,{day:'numeric',month:'short'})}</span></button>:null})}</div>{!stats.records.length&&<p className="quiet-empty">No recorded viewing this month.</p>}
 {titles.some(t=>t.legacyProgress)&&<p className="fineprint">Imported earlier progress has no verified dates and is excluded from monthly activity.</p>}</>
}
