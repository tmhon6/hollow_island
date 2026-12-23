// Run the shipped rules with isolated progress, a seeded random stream and no renderer.
// node tests/gameplay.cjs
const {readFileSync}=require('node:fs');
const source=readFileSync(require('node:path').join(__dirname,'../index.html'),'utf8').split('<script>').at(-1).split('</script>')[0];
function between(a,b){
 const i=source.indexOf(a),j=source.indexOf(b,i);
 if(i<0||j<=i)throw Error('Missing rules block '+a);
 return source.slice(i,j);
}
const rules=[between('const SPIRE_HP','/* Cool ink in the joints'),
 between('let scene,cam','/* keep it smooth'),between('/* levels: island','function mat(col'),
 between('function upgrade(p)','const KI='),between('// Only persist',"$('menu').addEventListener"),
 between('function act(a)','function cellAt(ev)')].join('\n');
const memory=new Map(),el=()=>({hidden:true,style:{},dataset:{},getContext:()=>({}),classList:{add(){},remove(){}}}),elements={};
const document={body:el(),getElementById:id=>elements[id]??=el(),createElement:el,querySelector:el};
const localStorage={getItem:k=>memory.get(k)||null,setItem:(k,v)=>memory.set(k,String(v)),removeItem:k=>memory.delete(k)};
const setup=`
const noop=()=>{},matchMedia=()=>({matches:false}),window={},puff=noop,puffW=noop,zap=noop,sfx=noop,finishScene=noop,playScene=noop,icon=noop,foeFrame=noop;
const shiftView=noop,renderMenu=noop,placeCam=noop,setShow=noop,buildHub=noop,hubHero=noop,HUB={},openStation=noop;
let infoKey='',shopKey='';
let seed=1;
function reseed(n=1){seed=n;Math.random=()=>((seed=(1664525*seed+1013904223)>>>0)/4294967296);}
reseed();
`;
const common=`
const init=JSON.stringify(SAVE);
function reset(sd='angel',hero='seraphine',level=0,diff='normal',raid=false,random=1,extra={}){
  memory.clear();SAVE=JSON.parse(init);SAVE.side=sd;SAVE.level=level;SAVE.hero=hero;SAVE.diff=diff;
  CFG.diff=diff;CFG.level=level;CFG.raid=raid;plan.side=sd;reseed(random);qSync();
  fresh({cfg:Object.assign(newCfg(raid),extra)});G.live=true;
}
function wave(dt=1/30){
  sendWave();const t=G.time;let minhp=G.lives;
  while(G.active&&!G.over&&G.time-t<180){step(dt);minhp=Math.min(minhp,G.lives);}
  return {n:G.wave,gold:G.gold,minhp:Math.round(minhp),hp:Math.round(G.lives),won:G.won,dead:G.over,duration:+(G.time-t).toFixed(1)};
}
`;
const tests=`
function reload(){
  const state=JSON.parse(localStorage.getItem('hallowgate.'+eventKey(G.cfg)));
  assert.ok(state?.battle);
  fresh(state);G.live=true;
}
function until(predicate,limit=6000){
  for(let i=0;i<limit&&!predicate();i++)step(1/60);
  assert.ok(predicate(),'simulation stalled on wave '+G.wave);
}
reset();
sendWave();until(()=>SAVE.kills.fiend===1);
const firstGold=G.gold;
saveRun();reload();
assert.equal(G.wave,1);assert.equal(G.active,true);assert.equal(G.gold,firstGold);
until(()=>!G.active);
const resumed=G.gold;
reset();assert.equal(wave(1/60).gold,resumed);
assert.equal(resumed,428);
reset('warrior');
miracle(2);
for(let i=0;i<3;i++){
  reload();miracle(2);assert.equal(G.gold,500);assert.equal(G.mir[2],55);
}
reset();
G.cfg.deck.push('censer');build('censer',7,6);
sendWave();until(()=>G.shots.length>0);
const clock=G.clock,projectile=G.shots[0];
saveRun();reload();
assert.equal(G.clock,clock);assert.equal(G.shots[0].tw.id,projectile.tw.id);
assert.ok(G.towers.includes(G.shots[0].tw));
if(projectile.ball)assert.ok(G.enemies.includes(G.shots[0].e));
until(()=>!G.active);
console.log('Passed defense checkpoint, projectile references, gold and cooldowns');

reset();
for(let i=0;i<800;i++){
  for(const big of [true,false]){
    const q=qGen(big,[]);assert.ok(!q.side||sideOpen(q.side));
  }
}
const q=SAVE.q.daily[0]={k:'wave',n:8,side:'devil',p:2,got:0,r:70};
qSync();assert.equal(q.side,'angel');assert.equal(q.p,2);assert.equal(q.r,70);
const routes=[];
for(const lvl of [0,4,8,9]){
  reset('angel','seraphine',lvl,lvl?'hard':'easy',false,11+lvl,dailyTowerRules());
  assert.equal(LV.n,0);assert.equal(G.cfg.diff,'normal');
  routes.push(JSON.stringify(planWave(1).queue));
}
assert.equal(new Set(routes).size,1);
for(const lvl of [0,1,5,9]){
  reset('angel','seraphine',lvl);
  const plan=planWave(1),first=plan.queue[0].route;
  assert.equal(plan.queue.length,plan.groups.reduce((n,g)=>n+g.n,0));
  saveRun();reload();
  assert.deepEqual(planWave(1).queue,plan.queue);
  sendWave();step(.02);
  assert.equal(G.enemies[0].R.sx,first.x);assert.equal(G.enemies[0].R.sy,first.y);
}
console.log('Passed faction requirements, legacy quest repair, daily rules and exact wave previews');

reset();
const old={cfg:newCfg(),towers:[{t:'solar',c:6,r:7,up:[0,1],spent:155}],gold:214,hp:785,wave:3};
fresh(old);G.live=true;G.sel=G.towers[0];
const range=G.sel.s.range;
specialize('reach');specialize('power');
assert.equal(G.gold,154);assert.ok(G.sel.s.range>range);
reload();assert.equal(G.towers[0].spec,'reach');
assert.equal(G.towers[0].up[1],1);assert.equal(G.lives,785);
reset();
G.gold=4000;
for(const [t,c,r] of [['solar',6,7],['tide',8,7],['fan',7,8],['solar',7,6],['fan',8,6],['archer',6,8],['solar',8,8]]){
  assert.ok(build(t,c,r));G.sel=towerAt(c,r);upgrade(2);specialize('power');
}
for(let i=0;i<5;i++)wave();
assert.equal(G.pick.length,3);
const choices=G.pick.slice();
reload();sendWave();assert.equal(G.wave,5);assert.deepEqual(G.pick,choices);
G.auto=true;step(2);assert.equal(G.wave,5);G.auto=false;
takeBless(0);reload();assert.equal(G.pick,null);assert.equal(bl(choices[0]),1);
for(let i=0;i<5;i++)wave();
assert.ok(G.won&&G.paused&&G.result);
assert.equal(SAVE.wins.angel,1);
assert.match(battleSummary(),/Sunlance/);
reload();assert.ok(G.paused&&G.result);sendWave();assert.equal(G.wave,10);
act('resume');sendWave();assert.equal(G.wave,11);assert.equal(SAVE.wins.angel,1);
console.log('Passed v1.25 save migration, upgrades, specializations, blessings and victory');

reset();
sendWave();G.queue=[];spawn('boss');
const boss=G.enemies[0];boss.d=boss.R.total-40;Object.assign(boss,posAt(boss.R,boss.d));
boss.hp=boss.max*.64;heroStep(.01);assert.equal(boss.phase,1);
assert.equal(G.queue[0].type,'hound');
boss.hp=boss.max*.29;heroStep(.01);assert.equal(boss.phase,2);assert.ok(boss.spd>E.boss.spd);
boss.wind=.05;fight('dodge');heroStep(.06);assert.equal(G.fighter.combo,2);
fight('strike');assert.ok(G.report.hero.damage>0);assert.equal(G.fighter.combo,3);
boss.wind=.05;heroStep(.8);assert.ok(G.fighter.stun>0);
reset();
sendWave();spawn('brute');const e=G.enemies[0];e.x=SP.x+110;e.y=SP.y;e.wind=1.5;
fight('strike');heroStep(.43);fight('strike');heroStep(.43);fight('strike');
assert.equal(e.wind,0);assert.equal(G.fighter.combo,3);
const tide=mkTower('tide',7,6),solar=mkTower('solar',8,6);
strike(e,{},1,tide);strike(e,{},20,solar);
assert.equal(G.report[solar.id].damage,29);
e.hp=4;strike(e,{},100,solar);
assert.equal(G.report[solar.id].damage,33);assert.equal(G.report[solar.id].kills,1);
console.log('Passed boss tactics, counter, stagger, combo, Shatter and damage accounting');

for(const faction of Object.keys(SIDES))for(const order of [0,1])for(const path of [0,1]){
  reset(faction);lesson={saved:true,step:'watch'};G.towers=[];G.live=false;
  build(order?'tide':'solar',9,8);build(order?'solar':'tide',8,8);
  G.sel=G.towers.find(t=>t.t==='solar');upgrade(path);
  sendWave();G.queue=practiceWave();
  until(()=>!!heroTarget(),400);
  heroTarget().wind=.04;lesson.step='dodge';fight('dodge');heroStep(.05);
  fight('strike');assert.equal(G.fighter.combo,3);until(()=>!G.active);
  assert.ok(G.lives>0);lesson=null;
}
console.log('Passed both tower and upgrade choices across all four factions');

function raid(level,random,mixed){
  reset('angel','seraphine',level,'normal',true,random);
  let sent=0;
  for(let n=0;n<242&&!G.over;n++){
    if(mixed){
      G.lane=sent%3;
      if(G.active&&G.enemies.some(e=>e.d>e.R.total*.2)){
        if(!G.charge)raidRush();
        const t=G.towers.filter(t=>!(t.off>0)).sort((a,b)=>T[b.t].cost-T[a.t].cost)[0];
        if(t&&!G.seal)raidTarget(t);
      }
    }
    const type=mixed?['knight','hound','sapper','hound','brute','hound'][sent%6]:'hound';
    if(G.gold>=rcost(type)){raidBuy(type);sent++;}
    for(let i=0;i<15&&!G.over;i++)step(1/30);
    if(n===15){saveRun();const heat=G.heat.slice(),timer=G.alertTime;reload();assert.deepEqual(G.heat,heat);assert.equal(G.alertTime,timer);}
  }
  assert.ok(G.over);return Number(G.won);
}
const wins=mixed=>[1,2,3,4].reduce((n,seed)=>n+raid(9,seed,mixed),0);
assert.ok(wins(true)>wins(false),'mixed raiding should outperform one-gate spam on the last island');
console.log('Passed raid checkpoints, lane defenses and mixed assaults');

`;
new Function('document','localStorage','memory','console','assert',setup+rules+common+tests)(document,localStorage,memory,console,require('node:assert/strict'));
