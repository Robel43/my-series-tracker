// A correction moves the current playback position without rewriting dated viewing history.
// Season/episode means LAST watched (episode 0 means the start of a season).
export function validPosition(p){return !!p&&Number.isInteger(p.season)&&p.season>=1&&p.season<=100&&Number.isInteger(p.episode)&&p.episode>=0&&p.episode<=500;}
export function atOrBefore(e,p){return validPosition(p)&&(e.seasonNumber<p.season||e.seasonNumber===p.season&&e.number<=p.episode);}
export function currentPosition(title,episodes,events){
 if(validPosition(title.trackingPosition))return title.trackingPosition;
 const ids=new Set(events.map(e=>e.episodeId));
 const last=[...episodes].filter(e=>e.watchedBeforeTracking||ids.has(e.id)).sort((a,b)=>b.seasonNumber-a.seasonNumber||b.number-a.number)[0];
 if(last)return {season:last.seasonNumber,episode:last.number};
 const legacy=title.legacyProgress;
 if(legacy&&!episodes.length&&validPosition({season:legacy.currentSeason,episode:legacy.currentEpisode})&&title.status!=='plan_to_watch')return {season:legacy.currentSeason,episode:legacy.currentEpisode};
 return {season:1,episode:0};
}
export async function updateTracking(db,id,{status,position}){
 const allowed=['plan_to_watch','watching','on_hold','completed','dropped'];
 if(!allowed.includes(status)||position!==undefined&&!validPosition(position))throw Error('Choose a valid watch status and season / episode.');
 return db.transaction('rw',db.table('entries'),db.table('episodes'),async()=>{
  const entry=await db.table('entries').get(id);if(!entry||entry.deletedAt)throw Error('Title not found.');
  if(position&&entry.type!=='series')throw Error('Movies do not have episodes.');
  if(position){
   const episode=(await db.table('episodes').where('entryId').equals(id).toArray()).find(e=>e.seasonNumber===position.season&&e.number===position.episode);
   if(episode?.airDate){
    const d=new Date(),today=[d.getFullYear(),String(d.getMonth()+1).padStart(2,'0'),String(d.getDate()).padStart(2,'0')].join('-');
    if(episode.airDate>today)throw Error('That episode has not been released yet.');
   }
  }
  await db.table('entries').update(id,{status,...(position?{trackingPosition:position}:{}),updatedAt:new Date().toISOString()});
 });
}
