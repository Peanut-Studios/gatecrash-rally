// Time trials without rivals: what each driving habit and each vehicle is worth. Usage: node tools/timetrial.mjs
import {TOURS} from '../game/js/data.js'; import {buildTrack} from '../game/js/track.js'; import {Race} from '../game/js/sim.js';
const cases={base:{},noDrift:{noDrift:1},noNitro:{noNitro:1},spam:{spam:1},cut:{cut:true},main:{cut:false}};
for (const t of TOURS){ const track=buildTrack(t);
 const run=(skill,habits,car)=>{const r=new Race({tour:t,seed:3,level:1,human:false,skill,track,solo:true,habits,car});const legs=[];const ev={};const c=r.player;let vs=0,n=0;while(c.gate<6&&r.time<700){r.step();if(r.time>0){vs+=c.v;n++}for(const e of r.events){ev[e.t]=(ev[e.t]||0)+1;if(e.t==='through')legs.push(r.time)}r.events.length=0; if(r.gates[5].shut>=0)break; for(const g of r.gates) if(g.through.length&&g.shut<0)g.shut=0;}
  return {t:r.time,legs:legs.map((x,i)=>(x-(legs[i-1]||0)).toFixed(1)).join(' '),v:vs/n,ev,log:c.log};};
 for (const [n,h] of Object.entries(cases)){const o=[0.2,0.6,1].map(s=>run(s,h));console.log(t.id.padEnd(7),n.padEnd(8),o.map(x=>x.t.toFixed(1)).join('  '),' legs',o[2].legs,'v',o[2].v.toFixed(1),'burnt',o.map(x=>x.log.burnt|0).join('/'),'rough',o.map(x=>x.log.rough.toFixed(1)).join('/'),'hits',o.map(x=>x.log.hits).join('/'),n==='base'?JSON.stringify(o[2].ev):'');}
 console.log('cars',['hatchbackSports','taxi','van','suv','police','tractor','sedanSports','ambulance','garbageTruck','firetruck','race','raceFuture'].map(c=>c+' '+run(1,{},c).t.toFixed(1)).join(', '));
}
