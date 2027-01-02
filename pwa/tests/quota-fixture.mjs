import {DatabaseSync} from 'node:sqlite';
import {readFileSync} from 'node:fs';
// Real SQLite statements, same D1 binding shape; no remote credentials or fake counters.
export function quotaFixture(){
 const sqlite=new DatabaseSync(':memory:');sqlite.exec(readFileSync(new URL('../server/metadata-quota.sql',import.meta.url),'utf8'));
 const prepare=sql=>{
  const statement=sqlite.prepare(sql);
  const bind=(...args)=>({all:async()=>({success:true,results:statement.all(...args)}),run:async()=>({success:true,meta:statement.run(...args)})});
  return {...bind(),bind};
 };
 return {prepare,sqlite};
}
