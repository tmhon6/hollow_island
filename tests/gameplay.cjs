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
// A plain player: walk in, hold Strike, step out of the red, spend the special.
function duelBot(d){
  const m=d.me,o=d.it,gap=duelGap(d),away=Math.atan2(m.z-o.z,m.x-o.x);
  duelInput.x=duelInput.z=0;duelInput.hold=false;
  let danger=o.st==='wind'&&o.t<.12&&!['volley','stance','nova','sweep'].includes(o.move)&&!(o.move==='art'&&['heal','ward'].includes(o.art));
  danger||=o.st==='go'&&o.move==='art'&&['fury','drain'].includes(o.art)&&gap<52;
  danger||=!!d.rival&&d.rival.st==='go'&&!d.rival.hit&&!(d.rival.down>0)&&Math.hypot(d.rival.x-m.x,d.rival.z-m.z)<48;
  danger||=d.zones.some(z=>!z.own&&(z.t>0&&z.t<.14||z.hot>0)&&Math.hypot(z.x-m.x,z.z-m.z)<z.r+4);
  danger||=d.waves.some(w=>!w.own&&!w.hit&&Math.abs(Math.hypot(w.x-m.x,w.z-m.z)-w.r)<9);
  danger||=d.shots.some(s=>!s.own&&Math.hypot(s.x-m.x,s.z-m.z)<26);
  danger||=duelSweep(d,15);
  if(danger&&m.dodge<=0){
    const side=m.z>0?-1:1;duelInput.x=Math.cos(away)*.3;duelInput.z=side;duelAction('dodge');return;
  }
  if(o.move==='stance'&&o.st==='wind'&&m.st==='idle')return duelAction('heavy');
  if(o.st==='stun'&&o.crush&&o.t<1&&m.st==='idle')return duelAction('heavy');
  if(d.charge>=5&&gap<80)return duelAction('special');
  if((o.guard>0||o.st==='wind'&&o.move==='art'&&o.art==='heal')&&m.st==='idle')return duelAction('heavy');
  if(gap>40){duelInput.x=-Math.cos(away);duelInput.z=-Math.sin(away);}
  duelInput.hold=true;
}
function playDuel(){
  const d=G.duel;
  if(!d)return;
  if(d.pause)duelAction('pause');
  for(let i=0;i<14400&&G.duel===d;i++){
    if(d.phase==='ready')duelAction('begin');
    else if(d.phase==='end')duelAction('continue');
    else if(d.phase==='fight')duelBot(d);
    if(G.duel===d)step(1/60);
  }
  duelInput.x=duelInput.z=0;duelInput.hold=false;
  assert.ok(!G.duel&&d.won,'the player can win '+d.kind+' for '+d.side+' '+Math.round(d.hp)+'/'+Math.round(d.foe));
  (globalThis.fights??=[]).push([d.kind,d.side,duelStyle(d),+d.clock.toFixed(1),Math.round(d.hp/d.startHP*100)]);
  return d;
}

function wave(dt=1/30){
  sendWave();const t=G.time;let minhp=G.lives;
  while(G.active&&!G.over&&G.time-t<180){step(dt);minhp=Math.min(minhp,G.lives);}
  if(G.duel)playDuel();
  return {n:G.wave,gold:G.gold,minhp:Math.round(minhp),hp:Math.round(G.lives),won:G.won,dead:G.over,duration:+(G.time-t).toFixed(1)};
}
`;
const tests=`
function advanceTower(t){
  upgrade(!t.up[0]?0:t.up[0]<3?2:1);specialize('power');
}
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
  assert.ok(build(t,c,r));G.sel=towerAt(c,r);upgrade(0);specialize('power');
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
sendWave();spawn('brute');const e=G.enemies[0];e.d=e.R.total-60;e.x=SP.x+110;e.y=SP.y;e.wind=1.5;
fight('strike');heroStep(.43);fight('strike');heroStep(.43);fight('strike');
assert.equal(e.wind,0);assert.equal(G.fighter.combo,3);
const tide=mkTower('tide',7,6),solar=mkTower('solar',8,6);
strike(e,{},1,tide);strike(e,{},20,solar);
assert.equal(G.report[solar.id].damage,29);
e.hp=4;strike(e,{},100,solar);
assert.equal(G.report[solar.id].damage,33);assert.equal(G.report[solar.id].kills,1);
console.log('Passed boss tactics, counter, stagger, combo, Shatter and damage accounting');

for(const faction of orderOfSides)for(const order of [0,1])for(const path of [0,1]){
  reset(BANDS[faction]?.kit||faction);if(BANDS[faction]){SAVE.kept=[faction];chooseFaction(faction);fresh({cfg:newCfg()});}lesson={saved:true,step:'watch'};G.towers=[];G.live=false;
  build(order?'tide':'solar',9,8);build(order?'solar':'tide',8,8);
  G.sel=G.towers.find(t=>t.t==='solar');upgrade(path);
  sendWave();G.queue=practiceWave();
  until(()=>!!heroTarget(),400);
  heroTarget().wind=.04;lesson.step='dodge';fight('dodge');heroStep(.05);
  fight('strike');assert.equal(G.fighter.combo,3);until(()=>!G.active);
  assert.ok(G.lives>0);lesson=null;
}
console.log('Passed both tower and upgrade choices across all eight factions');

function raid(level,random,mixed){
  reset('angel','seraphine',level,'normal',true,random);
  let sent=0;
  for(let n=0;n<242&&!G.over&&!G.duel;n++){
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
    for(let i=0;i<15&&!G.over&&!G.duel;i++)step(1/30);
    if(n===15){saveRun();const heat=G.heat.slice(),timer=G.alertTime;reload();assert.deepEqual(G.heat,heat);assert.equal(G.alertTime,timer);}
  }
  const breached=G.lives<=0;
  playDuel();assert.ok(G.over);
  return Number(breached);
}
const wins=mixed=>[1,2,3,4].reduce((n,seed)=>n+raid(9,seed,mixed),0);
assert.ok(wins(true)>wins(false),'mixed raiding should outperform one-gate spam on the last island');
console.log('Passed raid checkpoints, lane defenses and mixed assaults');

// v1.29. Use live rules and a small scene stub for switching sessions.
dyn={children:[],add(){},remove(){}};
reset();
const dummy=(hp,spd,left)=>({x:SP.x,y:SP.y,hp,spd,slow:1,d:10,R:{total:10+left}});
G.enemies=[dummy(60,30,10),dummy(120,25,60),dummy(50,60,45),dummy(12,35,90)];
G.sel=G.towers[0];
for(const [i,key] of ['near','strong','fast','weak'].entries()){
  act('aim-'+key);assert.equal(pick(G.sel,200,1,false)[0],G.enemies[i]);
}
reload();assert.equal(G.towers[0].order,'weak');
reset();G.gold=1200;
assert.ok(build('fan',7,6));const a=G.towers[0],u=G.towers[1];G.sel=a;upgrade(0);
assert.ok(!Strategy.evolve(u.id));
G.sel=u;upgrade(1);G.sel=a;
const costBefore=G.gold,rangeBefore=a.s.multi;
assert.ok(Strategy.evolve(u.id));assert.equal(G.towers.length,1);assert.equal(G.gold,costBefore-160);
assert.equal(a.s.multi,rangeBefore+2);assert.equal(a.evo,'Gale Archer');
assert.ok(Strategy.journal().titles.includes('smith'));reload();
assert.equal(G.towers[0].evo,'Gale Archer');assert.equal(G.towers[0].s.multi,rangeBefore+2);
assert.ok(!Strategy.evolve(u.id));
for(const [t1,t2] of [['solar','tide'],['fan','solar'],['tide','archer'],['frost','flame'],['beam','storm']]){
  reset();G.cfg.deck.push(t1,t2);G.gold=2000;
  build(t1,6,7);build(t2,8,7);const x=towerAt(6,7),y=towerAt(8,7);
  for(const tw of [x,y]){G.sel=tw;upgrade(0);}
  G.sel=x;assert.ok(Strategy.evolve(y.id));assert.ok(x.evo);
  wave();assert.ok(Number.isFinite(G.lives));
}
console.log('Passed target orders, six evolutions, costs and save restoration');

reset();spawn('boss');const shield=G.enemies[0],max=shield.hp;
// The boss's pet guards it until somebody takes the pet down.
const mate=G.enemies[1];assert.ok(mate.petOf&&mate.type==='hound');
hurt(shield,100);assert.equal(shield.hp,max-40);shield.hp=max;mate.dead=true;
hurt(shield,100);assert.equal(shield.hp,max-50);shield.soaked=1;
hurt(shield,100);assert.equal(shield.hp,max-150);
G.active=true;spawn('warden');const warden=G.enemies.find(e=>e.type==='warden');
Strategy.tactics(2.1);assert.ok(warden.casting);warden.stun=1;Strategy.tactics(.01);
assert.ok(!warden.casting);warden.stun=0;Strategy.tactics(7.1);Strategy.tactics(2);
assert.equal(G.towers[0].off,3);
spawn('fallen');Strategy.tactics(2.2);Strategy.tactics(2.2);
assert.equal(G.queue.filter(q=>q.type==='shade').length,2);
reset();sendWave();G.queue=[];spawn('hound',0,{x:SP.x+300,y:SP.y,stop:5});
const hound=G.enemies[0];hound.d=hound.R.total;step(.05);step(.05);
assert.equal(G.ledger.hits['hound|E'].count,1);
assert.ok(Math.abs(G.maxHp-G.lives-G.ledger.hits['hound|E'].loss)<1e-6);
saveRun();reload();assert.match(Strategy.analysis(),/hellhound/);assert.match(Strategy.analysis(),/E led/);
console.log('Passed three boss powers, interrupts, breach direction and damage');

reset();
for(const p of G.goal.spots)assert.ok(build('archer',p.c,p.r));
assert.equal(G.goal.status,'done');const startCoins=SAVE.coins;Strategy.finishIsland();Strategy.finishIsland();
assert.equal(SAVE.coins,startCoins+150);assert.equal(Strategy.points(),1);assert.ok(Strategy.journal().titles.includes('rescue'));
Strategy.train(0);Strategy.train(1);assert.deepEqual(Strategy.journal().learned,[1,0,0]);
const before=G.towers[0].s.range,skillCfg=Strategy.prepare(newCfg());
Strategy.train(-1);assert.equal(Strategy.points(),1);assert.equal(skillCfg.skills[0],1);
fresh({cfg:skillCfg});assert.ok(G.towers[0].s.range>before);
reset('angel','seraphine',1);G.active=true;
for(let i=0;i<3;i++){spawn('imp',0,{x:SP.x-310,y:SP.y,stop:0});const e=G.enemies.at(-1);e.d=.73*e.R.total;Strategy.tactics(.02);}
assert.equal(G.goal.status,'lost');assert.ok(!G.over);
reset('angel','seraphine',2);
for(let n=1;n<=3;n++){
  const q=planWave(n).queue[0];assert.ok(q.route.scout);spawn(q.type,0,q.route);hurt(G.enemies.at(-1),1e6);
}
assert.equal(G.goal.status,'done');
console.log('Passed three objective types, one-time rewards, skill limits and campaign snapshots');

reset();sendWave();step(.1);const campaignState=G;
G.menu=true;Strategy.startSpecial('sandbox');assert.equal(G.gold,Infinity);
const playerBefore=JSON.stringify(SAVE),campaignSave=localStorage.getItem('hallowgate.run');
for(const [c,r] of [[7,6],[8,7],[7,8],[6,7]]){build('solar',c,r);G.sel=towerAt(c,r);upgrade(0);upgrade(2);}
Strategy.chooseDrill('rush');assert.equal(planWave(1).queue.length,12);
wave();assert.equal(G.wave,0);assert.ok(G.drillFinished);assert.equal(G.gold,Infinity);
Strategy.chooseDrill('seal');assert.equal(planWave(1).queue[0].type,'warden');
assert.equal(JSON.stringify(SAVE),playerBefore);assert.equal(localStorage.getItem('hallowgate.run'),campaignSave);
assert.equal(localStorage.getItem('hallowgate.sandbox'),null);
returnFromEvent();assert.equal(G,campaignState);assert.ok(G.active);
console.log('Passed sandbox gold, drills, reward isolation and live campaign recovery');

reset();G.menu=true;Strategy.startSpecial('weekly');const weekly=G.cfg.weekly;
playDuel();assert.deepEqual(G.cfg.deck,weekly.deck);assert.ok(!G.cfg.skills);
sendWave();step(.2);saveRun();reload();
assert.equal(G.cfg.weekly.date,weekKey());assert.ok(G.active);
assert.ok(planWave(8).queue.some(q=>q.type===weekly.boss));
assert.equal(planWave(8).groups.length,weekly.angles.length);
assert.ok(eventProgress('weekly'));G.wave=8;const coinTotal=SAVE.coins;
Strategy.weeklyFinish();Strategy.weeklyFinish();
assert.equal(SAVE.coins,coinTotal+400);assert.equal(SAVE.lv,0);
assert.ok(Strategy.journal().titles.includes(weekly.key));assert.ok(!eventProgress('weekly'));
returnFromEvent();
console.log('Passed weekly routes, fixed decks, checkpoints and reward limit');
for(const date of ['2026-12-21','2026-12-14','2026-12-7']){
  const w=Strategy.weekPlan(date);
  reset('angel','seraphine',w.lv,'normal',false,1,{weekly:w,deck:w.deck,seed:w.seed,date,stars:{},boon:{}});
  fresh({cfg:G.cfg,towers:[{t:w.deck[0],c:6,r:6}]});G.live=true;
  const spots=[[7,6],[8,7],[7,8],[6,7],[8,8],[6,8],[8,6]];
  for(let i=0;i<8&&!G.over;i++){
    if(G.pick)takeBless(0);
    while(spots.length&&build(w.deck[G.towers.length%3],...spots[0]))spots.shift();
    for(let p=0;p<3;p++)for(const t of G.towers){G.sel=t;advanceTower(t);}
    wave();
  }
  assert.ok(G.won,w.name);assert.equal(G.wave,8);
}
console.log('Passed all three weekly challenges with normal starting gold and the required decks');

for(const k of Object.keys(BANDS)){
  reset();chooseFaction(k);assert.equal(factionOf(SAVE),'angel');
  SAVE.kept=legacyAccess({wins:{angel:1}});chooseFaction(k);
  fresh({cfg:newCfg()});G.live=true;assert.equal(factionOf(G.cfg),k);
  assert.equal(mirs().length,3);
  for(const m of mirs())assert.ok(miracleIcon(k,m)>=0&&miracleIcon(k,m)<=12);
  miracle(0);assert.equal(G.mir[0],0);sendWave();spawn('knight');
  const target=G.enemies[0],t=G.towers[0];
  Object.assign(target,{hp:5000,max:5000,armor:10,d:100});
  if(k==='deep'){hit(target,20,false,t);assert.equal(target.hp,4986);}
  miracle(0);assert.ok(G.mir[0]>0);
  if(k==='timekeeper'){
    assert.equal(target.d,0);assert.deepEqual(G.past,[G.lives]);
    const low=G.lives=G.capHp-60;G.past=[low+40,low];G.mir[0]=0;miracle(0);assert.equal(G.lives,low+40);
    Object.assign(target,{hp:2400,d:200,stun:0,chillT:0,armor:0});hurt(target,10,t);
    assert.ok(target.rewound&&target.d===130);assert.equal(target.hp,2390);
    target.d=200;target.stun=1;hurt(target,20,t);assert.equal(target.d,200);assert.equal(target.hp,2365);
  }else if(k==='deep'){
    assert.equal(target.armor,4);assert.ok(target.stun>0);
  }else if(k==='tideborn'){
    assert.equal(target.d,18);assert.equal(target.soaked,6);
    hurt(target,10,t);assert.equal(target.hp,4987);
  }else{
    assert.ok(target.stun>0);assert.ok(target.d<100);
    target.stun=0;target.curse=0;target.curseT=0;target.lift=false;hurt(target,10,t);
    assert.ok(target.lift&&target.stun===.7&&target.curseT===3&&target.curse===.25);
    const hp=target.hp;hurt(target,20,t);assert.equal(hp-target.hp,25);
  }
  saveRun();chooseFaction('angel');reload();assert.equal(factionOf(G.cfg),k);
  assert.ok(G.mir[0]>0);sideVictory(G.cfg);
  assert.equal(SAVE.wins[k],1);assert.equal(SAVE.wins.warrior||0,0);
}
console.log('Passed new side unlocks, powers, cooldowns, saved battles and independent victory counts');

reset();Lodge.care('drake','equip');assert.equal(SAVE.coins,300);assert.equal(SAVE.pet,'');
for(const k of Object.keys(PETS)){
  reset();SAVE.coins=5000;
  Lodge.care(k,'equip');assert.equal(SAVE.pet,k);assert.equal(SAVE.coins,5000-PETS[k][2]);
  Lodge.care(k,'feed');Lodge.care(k,'feed');assert.equal(SAVE.bond[k].xp,2);
  fresh({cfg:newCfg()});G.live=true;G.wave=1;
  Lodge.train();Lodge.train();assert.equal(SAVE.bond[k].xp,3);
  G.wave=2;Lodge.train();G.wave=3;Lodge.train();
  assert.equal(Lodge.rank(k),2);assert.equal(G.cfg.petLevel,1);
  fresh({cfg:newCfg()});G.live=true;assert.equal(Lodge.threshold(),14);
  sendWave();spawn('fiend');const enemy=G.enemies[0];
  G.lives=G.maxHp-100;const gold=G.gold;enemy.d=85;G.petCharge=13;saveRun();reload();
  const foe=G.enemies[0];assert.equal(G.petCharge,13);
  Lodge.trigger();assert.equal(G.petCharge,0);
  if(k==='moth')assert.ok(foe.burnT);
  if(k==='hare')assert.ok(foe.chillT&&G.maxHp===1120);
  if(k==='owl')assert.ok(foe.curseT);
  if(k==='drake')assert.equal(G.lives,G.maxHp-40);
  if(k==='ray')assert.equal(foe.d,53);
  if(k==='wisp')assert.equal(G.gold,gold+20);
  G.cfg.sandbox=true;G.wave=4;Lodge.train();assert.equal(SAVE.bond[k].xp,5);
  G.lives=0;step(.04);assert.ok(!G.over&&!G.active&&G.lives===G.maxHp);
}
for(const k of Object.keys(PETS)){
  reset();SAVE.coins=9000;Lodge.care(k,'equip');
  SAVE.bond={[k]:{xp:23}};assert.equal(Lodge.rank(k),3);assert.equal(petStage(3),1);
  Lodge.care(k,'feed');assert.equal(Lodge.rank(k),4);assert.equal(petStage(4),2);
  SAVE.bond[k].xp=180;assert.equal(Lodge.rank(k),10);assert.equal(petStage(10),3);
  fresh({cfg:newCfg()});G.live=true;assert.equal(G.cfg.petLevel,10);assert.equal(Lodge.threshold(),8);
  assert.equal(Lodge.forms[k].length,2);
}
console.log('Passed six pet abilities, adoption, bond, daily treats, snapshot, sandbox defeat and recovery');

// A first-time player can unlock the whole roster on the first island.
// Use the available starting gold and starter deck, without injecting wins.
reset();
const path=['angel','warrior','deep','tideborn','devil','timekeeper','starfarer','cyborg'];
assert.deepEqual(Object.keys(FACTIONS),path);
assert.deepEqual(path.map(k=>FACTIONS[k].name.replace('&#101;','e')),
  ['Angels','Warriors','Deepkin','Elementals','Devils','Timekeepers','Starfarers','Cyborgs']);
assert.equal(FACTIONS.devil.prev,'tideborn');
assert.equal(FACTIONS.timekeeper.prev,'devil');
assert.equal(FACTIONS.starfarer.prev,'timekeeper');
assert.equal(ARMIES.tideborn.target,'Elementals');
assert.equal(houses.tideborn.fort,'Prism Spire');
assert.match(invocation('tideborn'),/Elemental Convergence/);
assert.equal(new Set(Teams.all('tideborn').map(m=>m[4].col)).size,6);
assert.deepEqual(heroArts.tideborn,['Gale Volley','Stone Wall','Ember Fall','Wave Dash']);
assert.deepEqual(path.filter(sideOpen),['angel']);
for(const [i,k] of path.entries()){
  assert.deepEqual(path.filter(sideOpen),path.slice(0,i+1));
  chooseFaction(k);
  fresh({cfg:newCfg()});G.live=true;
  assert.equal(DEFENDER,k);assert.equal(factionOf(G.cfg),k);
  const spots=[[7,6],[8,7],[7,8],[6,7],[8,8],[6,8],[8,6]];
  for(let w=1;w<=10;w++){
    if(G.pick)takeBless(0);
    while(spots.length&&build(['solar','fan','tide','solar','fan','archer','solar'][G.towers.length-1],...spots[0]))spots.shift();
    for(const tower of G.towers){G.sel=tower;advanceTower(tower);}
    wave();
    assert.ok(!G.over,k+' lost on wave '+w);
  }
  assert.ok(G.won,k+' did not finish');
  assert.equal(SAVE.wins[k],1);
  assert.equal(JSON.parse(localStorage.getItem('hallowgate.save')).sidePath,3);
  assert.deepEqual(path.filter(sideOpen),path.slice(0,i+2));
  assert.deepEqual(legacyAccess(SAVE),[]);
}
console.log('Passed eight complete campaign wins, sequential unlocks and new-profile persistence');
{
  // Existing campaign saves address models and mastery by the old key.
  clash('tideborn');sendWave();step(.05);
  assert.ok(saveRun(true));assert.ok(saveRun());
  assert.equal(tx('Archer'),'Gale Bow');
  chooseFaction('angel');reload();assert.equal(DEFENDER,'tideborn');
  assert.equal(FACTIONS[DEFENDER].name,'Elementals');assert.equal(mirs()[0][2],'Undertow');
  G.menu=true;assert.ok(loadManual());assert.equal(DEFENDER,'tideborn');
  assert.equal(tx('Archer',SIDE,DEFENDER),'Gale Bow');
  console.log('Passed Elementals identity, summons, commands and both campaign save slots');
}
reset();
assert.deepEqual(legacyAccess({wins:{angel:1}}),['warrior','timekeeper','deep','tideborn','starfarer']);
assert.deepEqual(legacyAccess({wins:{angel:1,warrior:2,devil:3}}).sort(),path.slice(1).sort());
assert.deepEqual(legacyAccess({sidePath:1,kept:['warrior','timekeeper'],wins:{angel:1}}),['warrior','timekeeper']);
assert.deepEqual(legacyAccess({wins:{}}),[]);
SAVE.kept=legacyAccess({wins:{angel:1}});
chooseFaction('starfarer');assert.equal(factionOf(SAVE),'starfarer');
assert.deepEqual(legacyAccess(SAVE),path.filter(k=>['warrior','timekeeper','deep','tideborn','starfarer'].includes(k)));
fresh({cfg:newCfg()});G.live=true;
sendWave();saveRun();chooseFaction('deep');reload();
assert.equal(DEFENDER,'starfarer');assert.equal(factionOf(SAVE),'deep');
assert.equal(tx('Archer'),'Star Blaster');assert.equal(tx('Archer',SAVE.side,'deep'),'Shard Bow');
console.log('Passed v1.29 through v1.32 access migration and independent saved battle identities');
// Saves from before the Starfarers keep every side their owner had opened.
{
  const put=(k,v)=>localStorage.setItem('hallowgate.'+k,JSON.stringify(v)),get=k=>JSON.parse(localStorage.getItem('hallowgate.'+k));
  const old=(wins,kept=[])=>{put('save',{sidePath:1,kept,wins,faction:'frostfang',side:'warrior',coins:77,fieldNotes:{frostfang:{imp:4}}});boardTheStarship();return get('save');};
  let v=old({angel:1,warrior:1,timekeeper:1,deep:1,tideborn:1,frostfang:0});
  assert.deepEqual(v.kept,['starfarer']);assert.equal(v.faction,'starfarer');assert.equal(v.side,'cyborg');assert.equal(v.coins,77);
  assert.equal(v.fieldNotes.starfarer.imp,4);assert.equal(v.sidePath,2);
  v=old({tideborn:1,frostfang:2,devil:1},['warrior']);
  assert.deepEqual(v.kept.slice().sort(),['cyborg','devil','starfarer','warrior']);assert.equal(v.wins.starfarer,2);
  const once=JSON.stringify(v);boardTheStarship();assert.equal(JSON.stringify(get('save')),once);
  put('run',{cfg:{side:'warrior',faction:'frostfang'},towers:[{t:'archer'}]});boardTheStarship();
  assert.deepEqual(get('run').cfg,{side:'cyborg',faction:'starfarer'});
  memory.clear();
  put('save',{sidePath:2,kept:['warrior','outlaw'],wins:{angel:1,warrior:1,outlaw:2},faction:'outlaw',side:'warrior',coins:9,fieldNotes:{outlaw:{imp:4}}});
  put('run',{cfg:{side:'warrior',faction:'outlaw'},towers:[{t:'archer'}]});windTheClocks();
  v=get('save');assert.equal(v.faction,'timekeeper');assert.equal(v.wins.timekeeper,2);assert.equal(v.coins,9);assert.deepEqual(v.kept,['warrior','timekeeper']);
  assert.equal(v.fieldNotes.timekeeper.imp,4);assert.equal(get('run').cfg.faction,'timekeeper');memory.clear();
  console.log('Passed the move from the Ice Age side to the Starfarers without losing sides, wins or battles');
}
const towerSets=new Set(),armies=new Set(),seals=new Set(),forts=new Set(),bosses=new Set();
assert.deepEqual(new Set(rosterKeys),new Set(TKEYS));
assert.deepEqual(new Set(enemyKeys),new Set(Object.keys(E)));
for(const k of path){
  reset();SAVE.kept=path.slice();chooseFaction(k);fresh({cfg:newCfg()});G.live=true;
  const names=TKEYS.map(t=>tx(T[t].name)),enemies=enemyKeys.map(type=>ename(type,k));
  assert.equal(new Set(names).size,50,k+' tower list');
  assert.equal(new Set(enemies).size,14,k+' enemy list');
  assert.ok(names.every(n=>n&&!n.includes('undefined')));
  if(BANDS[k])assert.deepEqual(names,TKEYS.map(t=>houseTowers[k][t]));
  towerSets.add(names.join());armies.add(enemies.join());seals.add(invocation(k));forts.add(houses[k].fort);
  for(const t of TKEYS){
    const st=stats(mkTower(t,7,6));assert.ok(st.range>0&&Number.isFinite(st.range));
    assert.ok(tdesc(t,k));assert.ok(paths(t,G.cfg.side).length);
  }
  for(const type of ['boss','warden','fallen']){
    bosses.add(ename(type,k));spawn(type);const e=G.enemies.findLast(e=>e.type===type);
    e.hp=e.max*.45;e.stun=1;bossTurn(e,k);assert.ok(!e.rallied);
    e.stun=0;bossTurn(e,k);assert.ok(e.rallied);
    const once=JSON.stringify(e);bossTurn(e,k);assert.equal(JSON.stringify(e),once);
  }
  plan.side=k;fresh({cfg:newCfg(true)});G.live=true;
  assert.equal(DEFENDER,k);assert.equal(ARMIES[k].target,FACTIONS[k].name.replace('&#101;','e'));
  raidBuy('hound');step(.4);saveRun();reload();
  assert.equal(DEFENDER,k);assert.equal(factionOf(G.cfg),k);
}
for(const set of [towerSets,armies,seals,forts])assert.equal(set.size,8);
assert.equal(bosses.size,24);
console.log('Passed all eight Armory sets, summons, Spires, 24 boss identities and eight raid saves');
reset();SAVE.kept=path.slice();
for(const k of path){
  chooseFaction(k);fresh({cfg:newCfg()});G.live=true;
  assert.equal(SAVE.fieldNotes[k],undefined);
  spawn('hound');hurt(G.enemies.at(-1),999999);
  assert.deepEqual(SAVE.fieldNotes[k],{hound:1});
}
store();assert.equal(SAVE.kills.hound,8);
assert.deepEqual(JSON.parse(localStorage.getItem('hallowgate.save')).fieldNotes,SAVE.fieldNotes);
for(const k of ['angel','tideborn']){
  plan.side=k;fresh({cfg:newCfg(true)});G.live=true;
  spawn('hound');const e=G.enemies.at(-1);
  assert.equal(e.atk,E.hound.atk*2*(k==='angel'?1.15:1));
  hurt(e,999999);assert.equal(SAVE.fieldNotes[k].hound,1);
}
console.log('Passed independent enemy journals and army-specific raid damage');
// Exercise the shipped input actions at fixed time steps. No graphics or real saves.
const arrive=(phase,delay=180)=>until(()=>G.duel?.phase===phase,delay);
function clash(k,raid=false,level=0,mode={}){
  reset();SAVE.kept=path.slice();chooseFaction(k);plan.side=k;CFG.level=SAVE.level=level;
  fresh({cfg:Object.assign(newCfg(raid),mode)});G.live=true;
}
function lastFight(){
  G.wave=lastWave();G.queue=[];G.active=true;step(.02);
  assert.equal(G.duel.kind,'final');assert.ok(!G.won&&!G.over);
}
function attackDuel(){
  arrive('ready');duelAction('begin');assert.equal(G.duel.phase,'fight');
}
function loseDuel(){
  attackDuel();until(()=>G.duel.phase==='end',14000);assert.equal(G.duel.won,false);
  step(1.2);
}
const abilities=new Set();
for(const id of path)for(const raidMode of [false,true]){
  clash(id,raidMode);
  const gold=G.gold;
  startDuel('opening');
  assert.ok(G.duel.opening);assert.equal(G.duel.raid,raidMode);
  abilities.add(duelKit(G.duel).name);
  assert.notEqual(duelKit(G.duel,true).name,duelKit(G.duel).name);
  const opening=playDuel();
  assert.ok(opening.countered&&opening.edge);
  assert.equal(G.gold,gold+(raidMode?20:25));assert.equal(G.duelEdge,2);
  duelAction('skip');assert.equal(G.gold,gold+(raidMode?20:25));
  if(raidMode){
    raidBuy('hound');G.lives=0;step(.025);assert.ok(!G.over);
    assert.equal(G.duel.kind,'raid');assert.ok(G.duel.breach);
  }else lastFight();
  assert.equal(G.duel.side,id);assert.equal(G.duel.charge,2);
  const stamp=G.clock;
  attackDuel();step(.2);
  duelAction('pause');const frozen=JSON.stringify(G.duel);
  step(4);sendWave();raidBuy('hound');duelAction('strike');
  assert.equal(JSON.stringify(G.duel),frozen);
  reload();assert.equal(JSON.stringify(G.duel),frozen);
  assert.equal(G.clock,stamp);assert.equal(DEFENDER,id);
  assert.equal(SAVE.wins[id]||0,0);
  const final=playDuel();assert.ok(final.countered+final.broken>0);
  assert.ok(G.won&&G.duel===null);
  const paid=SAVE.coins;
  assert.equal(SAVE.wins[id]||0,raidMode?0:1);
  if(raidMode)assert.ok(G.over&&!eventProgress('raid'));else assert.ok(G.result);
  duelAction('continue');assert.equal(paid,SAVE.coins);
}
assert.equal(abilities.size,16);
console.log('Passed 16 playable openings, hero and boss victories, pause, saved duels and rewards');
clash('warrior');
const budget=G.gold;
startDuel('opening');duelAction('skip');
assert.equal(G.gold,budget);assert.equal(G.duel,null);
startDuel('opening');until(()=>!G.duel);
assert.equal(G.gold,budget);assert.ok(!G.over);
// Standing still in the warm-up can never end the run or cost the bonus twice.
startDuel('opening');arrive('fight');until(()=>!G.duel);assert.equal(G.gold,budget);assert.ok(!G.duelEdge&&!G.over);
startDuel('opening');playDuel();assert.equal(G.gold,budget+25);
console.log('Passed skip, idle warm-ups and the optional opening bonus');
clash('deep');G.lives=.2*G.maxHp;lastFight();
assert.equal(G.duel.startHP,87);const prizeBefore=SAVE.coins;
loseDuel();assert.ok(!G.over&&!G.result&&!G.won);assert.equal(SAVE.coins,prizeBefore);
duelAction('retry');assert.equal(G.duel.hp,87);assert.equal(G.duel.foe,G.duel.max);
assert.equal(G.duel.charge,0);playDuel();assert.equal(SAVE.wins.deep,1);
clash('starfarer');lastFight();loseDuel();duelAction('continue');
assert.ok(G.over&&!G.won);assert.ok(!SAVE.wins.starfarer);
assert.equal(localStorage.getItem('hallowgate.run'),null);
clash('devil',true);raidBuy('fiend');G.lives=.8*G.maxHp;G.clock=RAID_TIME;step(.02);
assert.equal(G.duel.hp,63);assert.equal(G.duel.foe,G.duel.max);assert.ok(G.duel.foe>720);
loseDuel();duelAction('retry');assert.equal(G.duel.phase,'end');duelAction('continue');
assert.ok(!G.won&&G.over);
clash('cyborg',true);raidBuy('fiend');G.lives=0;step(.025);
loseDuel();assert.equal(SAVE.coins,300);duelAction('retry');playDuel();
assert.ok(G.won&&G.over&&SAVE.coins>300);
console.log('Passed Spire health advantage, raid timeout, retries and defeat without rewards');
clash('tideborn');sendWave();spawn('brute');G.lives=0;step(.02);
assert.equal(G.duel.kind,'rescue');
const remaining=G.queue.length;
playDuel();assert.equal(G.wave,1);assert.equal(remaining,G.queue.length);
assert.ok(G.active&&G.rescued&&G.lives===Math.ceil(G.maxHp*.25));
assert.ok(G.enemies.every(e=>e.stun>=3&&!e.at));
reload();assert.ok(G.rescued&&G.active);G.lives=0;step(.04);assert.ok(G.over&&!G.duel);
for(const extra of [{tower:true,date:dayKey()},{daily:'fast',date:dayKey()},{weekly:Strategy.weekPlan(weekKey())},{}]){
  clash('angel',false,9,extra);
  lastFight();assert.equal(G.duel.boss,extra.weekly?.boss||(extra.tower?'warden':'fallen'));
  assert.ok(!G.won&&!G.result);playDuel();assert.ok(G.won);
}
console.log('Passed single last stand, daily, weekly, Tower and final island boss selection');
// One exact exchange: a last-moment dodge takes no damage and doubles the reply.
clash('warrior',false,0,{hero:'uriel'});lastFight();attackDuel();
{
  const d=G.duel,o=d.it,m=d.me;
  m.x=0;m.z=0;o.x=30;o.z=0;o.turn=1;o.st='stalk';o.t=0;step(1/60);
  assert.equal(o.move,'swipe');assert.equal(o.st,'wind');
  while(o.st==='wind')step(1/60);
  duelInput.x=-.02;duelAction('dodge');assert.equal(m.st,'dodge');step(.12);
  assert.equal(d.hp,d.startHP);assert.ok(m.counter>0&&m.perfect);
  const saved=JSON.stringify(d);saveRun();reload();assert.ok(G.duel.pause||JSON.stringify(G.duel)===saved);
}
// The same blow lands on somebody who just stands there.
clash('warrior',false,0,{hero:'uriel'});lastFight();attackDuel();
{
  const d=G.duel,o=d.it,m=d.me;m.x=0;o.x=30;o.turn=1;o.st='stalk';o.t=0;
  for(let i=0;i<90;i++)step(1/60);
  assert.ok(d.hp<d.startHP);
  // Shields shrug off quick strikes until a heavy blow cracks them.
  o.guard=1;d.age+=9;const before=d.foe;duelHit(d,10,1);assert.equal(before-d.foe,4);duelHit(d,10,1,'',true);assert.equal(o.guard,0);
  // Emptying the guard bar leaves the rival open for half again the damage.
  o.st='stalk';o.poise=1;duelHit(d,1,2);assert.equal(o.st,'stun');const open=d.foe;duelHit(d,10,1);assert.equal(open-d.foe,15);
}
// The tricks of a harder fight: parry, crusher, stance, streaks and the angry phases.
clash('warrior',false,2,{hero:'uriel',diff:'hard'});lastFight();attackDuel();
{
  const d=G.duel,o=d.it,m=d.me;assert.ok(d.brain===2&&d.hit>1&&d.max>1200);
  m.x=0;m.z=0;o.x=28;o.z=0;o.a=Math.PI;m.inv=0;
  duelAction('heavy');step(.05);assert.equal(m.st,'heavy');const hp=d.hp;duelHurt(d,16,12);
  assert.equal(d.hp,hp);assert.ok(d.parries===1&&m.counter>0&&['rest','stun'].includes(o.st));
  // Too slow, and the swing gets hit instead.
  step(2);m.st='heavy';m.hit=false;m.span=.66;m.t=.2;m.inv=0;m.guard=0;duelHurt(d,16,12);assert.ok(d.hp<hp&&d.streak===0);
  d.stop=d.slow=d.flurry=0;o.guard=0;o.st='stalk';o.poise=1;duelHit(d,1,2);assert.ok(o.st==='stun'&&o.crush);
  m.counter=m.rage=0;const a=d.foe;duelHit(d,20,0);const plain=a-d.foe,b=d.foe;duelHit(d,20,0,'',true);assert.ok(b-d.foe>plain*2&&!o.crush);
  o.move='stance';o.trap=false;o.st='wind';o.t=1;o.guard=0;duelHit(d,10,1);assert.ok(o.move==='lunge'&&o.st==='wind');
  o.move='stance';o.trap=false;o.st='wind';o.t=1;duelHit(d,10,1,'',true);assert.ok(o.st==='stun'&&o.crush);
  o.st='stalk';d.streak=24;assert.equal(duelHeat(d),.4);d.streak=99;assert.equal(duelHeat(d),.5);
  d.foe=Math.round(d.max*.6);o.st='stalk';o.poise=99;duelHit(d,1,0);assert.ok(o.st==='roar'&&d.roars===1);
}
for(const diff of ['easy','normal','hard','nightmare']){
  clash('devil',false,5,{hero:'aldric',diff});lastFight();globalThis.grit=[...(globalThis.grit||[]),[G.duel.max,G.duel.hit]];
}
assert.ok(grit.every((g,i)=>!i||g[0]>grit[i-1][0]&&g[1]>grit[i-1][1]),'every difficulty is harder than the last');
console.log('Passed parries, crushers, stances, streaks, angry phases and rising difficulty');
// Fights saved by the older, turn-based version start again instead of breaking.
clash('warrior');lastFight();G.duel={kind:'final',phase:'wind',hp:4,foe:9};step(.02);assert.equal(G.duel.v,4);assert.equal(G.duel.kind,'final');
for(const hero of ['seraphine','aldric','mira','uriel']){clash('angel',false,0,{hero});lastFight();playDuel();}
clash('warrior');startDuel('opening');step(3);duelAction('pause');duelAction('skip');
assert.ok(G.duel.pause);duelAction('pause');duelAction('skip');assert.ok(!G.duel);
console.log('Passed perfect dodges, shields, guard breaks and four hero fighting styles');
// Heroes earn experience in ordinary battles, keep it, and unlock one power each.
for(const hero of ['seraphine','aldric','mira','uriel']){
  reset('angel',hero);assert.equal(Hero.level(hero),1);assert.equal(Hero.now(),1);
  Hero.gain(39);assert.equal(Hero.level(hero),1);Hero.gain(1);assert.equal(Hero.level(hero),2);assert.equal(G.cfg.heroLv,2);
  assert.equal(JSON.parse(localStorage.getItem('hallowgate.save')).heroXP[hero],40);
  SAVE.heroXP[hero]=180;fresh({cfg:newCfg()});G.live=true;assert.equal(G.cfg.heroLv,4);
  build('archer',7,6);sendWave();G.queue=[];spawn('brute');const e=G.enemies[0];e.d=e.R.total-40;Object.assign(e,posAt(e.R,e.d));e.hp=e.max=9000;
  G.lives=G.maxHp*.5;const hp=e.hp,gold=G.gold,life=G.lives;Hero.power();
  if(hero==='seraphine')assert.ok(e.hp<hp);
  if(hero==='aldric')assert.ok(e.stun===2&&G.lives>life);
  if(hero==='mira')assert.ok(e.chillT===4&&G.gold===gold+40);
  if(hero==='uriel'){const t=G.towers[0];const a=e.hp;hurt(e,100,t);assert.equal(Math.round(a-e.hp),135);}
  assert.equal(G.fighter.power,40);const after=e.hp;Hero.power();assert.equal(e.hp,after);
}
reset();SAVE.heroXP={seraphine:1080};fresh({cfg:newCfg()});G.live=true;lastFight();
assert.equal(G.duel.lv,10);assert.ok(G.duel.charge>=1.5);attackDuel();
G.duel.hp=1;G.duel.me.inv=0;duelHurt(G.duel,30);assert.ok(G.duel.second&&G.duel.hp>1);
G.duel.hp=1;G.duel.me.inv=0;duelHurt(G.duel,30);assert.equal(G.duel.phase,'end');
console.log('Passed hero levels, four hero powers and boss fight abilities');
// Team moves: 48 names, no repeats, every pair of roles really fires.
{
  const names=path.flatMap(k=>Teams.all(k)).map(m=>m[2]);
  assert.equal(names.length,48);assert.equal(new Set(names).size,48);assert.deepEqual(Object.keys(Teams.moves).sort(),path.slice().sort());
  const sample=r=>TKEYS.find(t=>Teams.role[T[t].kind]===r);
  for(const k of path)for(const m of Teams.all(k)){
    clash(k);G.gold=9999;G.towers=[];
    const a=mkTower(sample(m[0]),7,6),b=mkTower(sample(m[1]),8,6);G.towers.push(a,b);recalc();
    assert.equal(Teams.list().length,1,k+' '+m[2]);assert.equal(Teams.list()[0].move[2],m[2]);
    assert.match(Teams.note(a),new RegExp(m[2]));
    G.active=true;for(let i=0;i<4;i++){spawn('brute');const e=G.enemies.at(-1);e.d=e.R.total-60;Object.assign(e,posAt(e.R,e.d));e.hp=e.max=9e4;}
    const hp=G.enemies.reduce((s,e)=>s+e.hp,0),money=G.gold;G.lives=G.maxHp*.5;const life=G.lives;
    a.teamT=0;Teams.tick(.01);assert.equal(a.teamT,11);
    const f=m[4],e=G.enemies;
    if(f.burn){
      // Rendering and beam targeting can both introduce circular references.
      a.last=e[0];a.m={owner:a};
      assert.deepEqual(e[0].burnBy,creditFor(a));assert.ok(saveRun());
      const state=JSON.parse(memory.get('hallowgate.run')).battle;
      assert.equal(state.timers[0].teamT,11);assert.deepEqual(state.enemies[0].burnBy,creditFor(a));
      delete a.m;
    }
    if(f.d)assert.ok(e.reduce((s,e)=>s+e.hp,0)<hp);
    if(f.stun)assert.ok(e.some(e=>e.stun>=f.stun));if(f.push)assert.ok(e.some(e=>e.d<e.R.total-60-f.push*.5));
    if(f.heal)assert.ok(G.lives>life);if(f.gold)assert.equal(G.gold,money+20);if(f.rally)assert.equal(G.rallyT,4);
    if(f.soak)assert.ok(e.some(e=>e.soaked>0));if(f.curse)assert.ok(e.some(e=>e.curse===.3));if(f.crack)assert.ok(e.every(e=>e.armor<=Math.max(0,E.brute.armor||0)));
  }
  clash('angel');G.towers=[];G.towers.push(mkTower(sample('shooter'),4,4),mkTower(sample('piercer'),9,9));recalc();assert.equal(Teams.list().length,0);
}
console.log('Passed 48 team moves across eight sides');
// Boss tricks: 24 names, and each one leaves the battle in a sane state.
{
  const names=path.flatMap(k=>Object.values(bossTricks[k]).map(t=>t[1]));assert.equal(new Set(names).size,24);
  for(const k of path)for(const type of ['boss','warden','fallen']){
    clash(k);G.towers.push(mkTower('archer',7,6));recalc();G.active=true;spawn(type);const e=G.enemies.find(e=>e.type===type);
    e.d=e.R.total*.45;Object.assign(e,posAt(e.R,e.d));if(bossTricks[k][type][0]==='split')e.hp=e.max*.5;
    const spd=e.spd,armor=e.armor;for(let i=0;i<60*9;i++)bossTrick(e,1/60);
    assert.ok(e.tricked,k+' '+type);assert.ok(Math.abs(e.spd-spd)<1e-6&&e.armor===armor,k+' '+type+' returns to normal');
    assert.ok(G.enemies.length<12&&G.enemies.every(o=>o.d>=0&&o.d<=o.R.total&&Number.isFinite(o.hp)));
  }
}
console.log('Passed 24 boss tricks');
// Endless waves pay coins, remember the best run and never pay for a retry of the same wave.
{
  reset();G.won=true;G.wave=LV.waves+1;finishWave();G.wave=LV.waves+3;const coins=SAVE.coins;finishWave();
  assert.equal(SAVE.coins,coins+19);assert.equal(SAVE.endless[0],3);
  G.wave=LV.waves+2;finishWave();assert.equal(SAVE.endless[0],3);
  G.wave=LV.waves+90;finishWave();const c2=SAVE.coins;finishWave();assert.equal(SAVE.coins,c2);
  ++G.wave;finishWave();assert.equal(SAVE.coins-c2,60);
}
console.log('Passed endless rewards');
// The Endless Clock has its own island, checkpoint, rewards and best wave.
{
  assert.ok(!LEVELS.includes(CLOCK));assert.equal(clockCoins(1),8);assert.equal(clockCoins(12),130);assert.equal(clockCoins(90),50);
  reset();const cfg=Object.assign(newCfg(),{endless:true,level:10});
  fresh({cfg});G.live=true;assert.equal(LV,CLOCK);assert.equal(G.towers.length,1);assert.ok(PLAY.size>60);
  assert.equal(eventKey(G.cfg),'endless');assert.ok(!Strategy.campaign(G.cfg));assert.equal(BRZ.length,0);
  for(const [x,z] of [[0,0],[120,40],[-200,90]])assert.equal(hG(x,z),0);
  G.wave=11;G.active=true;const coins=SAVE.coins,lv=SAVE.lv;finishWave();
  assert.equal((SAVE.coins-coins)%50,28);assert.equal(SAVE.endless.clock,11);assert.ok(!G.won&&!G.over);assert.equal(SAVE.lv,lv);
  const saved=JSON.parse(localStorage.getItem('hallowgate.endless'));assert.equal(saved.wave,11);assert.equal(saved.cfg.level,10);
  // Time stops on the strike, and only for a moment.
  fresh({cfg});G.live=true;G.active=true;spawn('brute');G.lt=23.99;levelTick(.02);assert.equal(G.enemies[0].stun,1.6);G.enemies[0].stun=0;levelTick(.02);assert.equal(G.enemies[0].stun,0);
  for(const w of [1,10,30,60]){const q=buildWave(w);assert.ok(q.length&&q.every(e=>E[e.type]&&Number.isFinite(e.at)));}
  setLevel(0);
}
console.log('Passed the Endless Clock island, rewards and checkpoint');
// Heroes run free: dash strikes, launches, ring-outs, loot, kegs, Fever, the hare and riding.
{
  const field=(pet='',level=0)=>{reset('angel','seraphine',level);SAVE.pet=pet;if(pet)SAVE.pets[pet]=1;fresh({cfg:newCfg()});G.live=true;G.towers=[];G.wave=1;sendWave();G.queue=[{at:9e9,type:'imp',lane:0}];G.enemies=[];G.kegs=[];G.hare=null;G.rain=[];return G.fighter;};
  const at=(type,x,y,back=200)=>{spawn(type,0,{x:SP.x+x,y:SP.y+y,stop:0});const e=G.enemies.filter(q=>q.type===type).at(-1);e.d=back;Object.assign(e,posAt(e.R,e.d));e.spd=0;return e;};
  let f=field();assert.ok(!f.roam);
  // The stick works from the camera's point of view and the hero stays on the island, out of the Spire and out of towers.
  view.th=0;Field.input[0].x=1;for(let i=0;i<30;i++)step(1/30);assert.ok(f.roam&&f.x>SP.x+100);
  for(let i=0;i<400;i++)step(1/30);assert.ok(Math.hypot(f.x-SP.x,f.y-SP.y)<=Rad(Math.atan2(f.y-SP.y,f.x-SP.x))*.9+1);
  Field.input[0].x=-1;for(let i=0;i<400;i++)step(1/30);Field.input[0].x=0;assert.ok(Math.hypot(f.x-SP.x,f.y-SP.y)>39);
  view.th=Math.PI/2;const y0=f.y;Field.input[0].x=1;for(let i=0;i<10;i++)step(1/30);assert.ok(f.y<y0-20);Field.input[0].x=0;view.th=0;
  // A strike dashes to the enemy; the third one launches it.
  f=field();Field.free(f);f.x=SP.x+100;f.y=SP.y;f.face=0;let e=at('brute',300,0,90);e.hp=e.max=9e4;
  const start=e.d,hp=e.hp;fight('strike');for(let i=0;i<8;i++)step(1/30);assert.ok(f.x>SP.x+140&&e.hp<hp);
  for(let n=0;n<2;n++){f.cd=0;fight('strike');for(let i=0;i<8;i++)step(1/30);}
  assert.equal(f.combo,3);assert.ok(e.d<start-50&&G.chain>=3&&G.fever>0);
  // Knocked past the rim, an ordinary enemy is gone. A boss never is.
  f=field();e=at('brute',300,0,20);e.hp=e.max=9e4;const gold=G.gold;assert.ok(Field.launch(e,60));assert.ok(e.dead&&e.off&&G.gold>gold);
  e=at('boss',300,0,20);assert.ok(!Field.launch(e,500)&&!e.dead);
  // Loot: walk over it, or it comes to you when the wave ends.
  f=field();Field.free(f);G.loot=[{k:'pouch',x:f.x+10,y:f.y,t:1,s:0},{k:'star',x:f.x-10,y:f.y,t:1,s:0}];const g1=G.gold;step(1/30);assert.ok(G.gold>g1&&G.fever>=18&&!G.loot.length);
  G.lives=500;G.loot=[{k:'heart',x:5,y:5,t:1,s:0}];G.active=false;heroStep(1/30);assert.ok(G.lives>500&&!G.loot.length);
  // Fever: full bar, double damage, then over.
  f=field();Field.free(f);const base=Field.power(f);Field.fever(100);assert.equal(G.feverT,8);assert.equal(Field.power(f),base*2);assert.equal(G.fever,0);
  for(let i=0;i<270;i++)step(1/30);assert.equal(G.feverT,0);
  // Kegs chain into each other and hit everyone close.
  f=field();Field.free(f);G.kegs=[{x:f.x+50,y:f.y,t:0},{x:f.x+170,y:f.y,t:0}];e=at('brute',0,0,1);e.x=f.x+80;e.y=f.y;e.d=150;Object.assign(e.R,{sx:f.x+230,sy:f.y,ang:Math.PI,total:300});e.hp=e.max=9e4;
  fight('strike');for(let i=0;i<40;i++)step(1/30);assert.equal(G.kegs.length,0);assert.ok(e.hp<9e4);
  // The golden hare pays once.
  f=field();Field.free(f);f.ride=false;G.hare={a:0,t:1,dir:1};step(1/30);f.x=G.hare.x;f.y=G.hare.y;const c0=SAVE.coins,g0=G.gold;step(1/30);assert.equal(SAVE.coins,c0+5);assert.ok(G.gold>=g0+60&&!G.hare);
  // Shooting stars hurt whoever is standing there.
  f=field();Field.free(f);e=at('brute',300,0,120);e.hp=e.max=9e4;G.rain=[{x:e.x,y:e.y,at:0,t:0}];for(let i=0;i<60;i++)step(1/30);assert.ok(e.hp<9e4);
  // Every pet can be ridden. A charge hits everything in the way; a leap lands with a slam.
  for(const pet of Object.keys(PETS)){
    f=field(pet);assert.ok(Field.canRide());Field.mount();assert.ok(f.ride&&SAVE.ride);f.x=SP.x+90;f.y=SP.y;f.face=0;f.cd=0;
    const foes=[at('brute',330,0,150),at('brute',330,0,90)];for(const q of foes)q.hp=q.max=9e4;
    fight('strike');for(let i=0;i<25;i++)step(1/30);assert.ok(foes.every(q=>q.hp<9e4),pet);assert.ok(f.cd>0);
    if(pet==='moth')assert.ok(foes[0].burnT>0);if(pet==='hare')assert.ok(foes[0].chillT>0);
    for(const q of foes){q.d=q.R.total*.4;Object.assign(q,posAt(q.R,q.d));}f.x=foes[0].x+20;f.y=foes[0].y;const was=foes[0].hp;f.dodge=0;fight('dodge');assert.ok(f.air>0);for(let i=0;i<30;i++)step(1/30);assert.ok(foes[0].hp<was&&!(f.air>0));
    Field.mount();assert.ok(!f.ride);
  }
  field();assert.ok(!Field.canRide());
  // A battle in the middle of all this comes back the same.
  f=field('horn');Field.mount();f.x=SP.x+120;G.kegs=[{x:200,y:300,t:0}];G.loot=[{k:'heart',x:9,y:9,t:1,s:0}];G.fever=44;saveRun();const saved=JSON.parse(localStorage.getItem('hallowgate.run'));
  fresh(saved);restoreBattle(saved.battle);assert.ok(G.fighter.ride&&G.fighter.x===SP.x+120&&G.kegs.length===1&&G.loot[0].k==='heart'&&G.fever===44);
  // A pulse only staggers heroes who are close to it.
  f=field();Field.free(f);e=at('boss',300,0,120);f.x=SP.x-200;f.y=SP.y;e.wind=.01;heroStep(.02);assert.ok(!(f.stun>0));f.x=e.x-40;f.y=e.y;e.wind=.01;heroStep(.02);assert.ok(f.stun>0);
  SAVE.ride=false;
}
console.log('Passed free running, dash strikes, ring-outs, loot, kegs, Fever, the golden hare and riding every pet');
// Monsters: every part makes a fair boss, saves survive junk, and pet battles follow their rules.
{
  reset();SAVE.coins=100;SAVE.pets={};SAVE.pet='';SAVE.coats=[];SAVE.coat='';SAVE.wild=0;SAVE.forge=Beasts.read();SAVE.league=Clash.read();
  const junk=Beasts.clean({body:'constructor',horn:'nope',tail:7,eyes:null,color:'__proto__',power:'fire',name:'<b>Bob</b> the very long name'});
  assert.equal(junk.body,'beast');assert.equal(junk.color,'emerald');assert.equal(junk.power,'burn');assert.ok(!/[<>]/.test(junk.name)&&junk.name.length<=16);
  assert.equal(Beasts.read({slots:[null,{body:'crab'}],at:99}).at,2);assert.equal(Clash.read({at:999}).at,trainers.length);
  for(const body of Object.keys(forgeParts.body))for(const tail of Object.keys(forgeParts.tail))for(const eyes of Object.keys(forgeParts.eyes))for(const size of Object.keys(forgeParts.size)){
    const q=Beasts.clean({body,tail,eyes,size}),w=Beasts.traits(q);assert.ok(w.moves.length>=5&&w.moves.every(Boolean)&&w.hp>300&&w.lv>=1&&Beasts.title(q));
  }
  // Every monster move plays out, and a fight can be won for coins and a color.
  const enter=(go)=>{reset();G.menu=true;practiceReturn=null;assert.ok(go());practiceReturn=practiceReturn||{};const d=G.duel;assert.ok(d&&d.beast);for(let i=0;i<400&&d.phase!=='fight';i++){duelTick(.05);duelAction('begin');}assert.equal(d.phase,'fight');return d;};
  for(const move of ['charge','quills','stomp','ring','spin','sting','swipe','slam','lunge','volley','art']){
    const d=enter(()=>Beasts.wild('easy'));d.beast.moves=[move];d.it.turn=0;d.hp=9999;d.startHP=9999;const seen=new Set();
    for(let i=0;i<900;i++){duelTick(1/60);seen.add(d.it.move);assert.ok([d.it.x,d.it.z,d.me.x,d.me.z,d.hp,d.foe].every(Number.isFinite),move);}
    assert.ok(seen.has(move),move);
  }
  {
    const d=enter(()=>Beasts.wild('easy')),c0=SAVE.coins;d.foe=1;d.it.guard=0;
    for(let i=0;i<3000&&d.phase==='fight';i++){d.hp=150;d.me.x=d.it.x-30;d.me.z=d.it.z;duelInput.hold=true;duelAction('strike');duelTick(1/60);}
    duelInput.hold=false;assert.ok(d.won);for(let i=0;i<200;i++)duelTick(.05);
    assert.equal(SAVE.coins,c0+300);assert.ok(SAVE.pets.horn&&SAVE.coats.includes('royal')&&SAVE.wild===1);
  }
  // Pet battles run in real time: both pets move at once, energy fills, and running out of the red works.
  reset();SAVE.pets={horn:1};SAVE.pet='horn';SAVE.bond={horn:{xp:0}};SAVE.league=Clash.read();
  const go=q=>{while(q.wait>0)Clash.tick(q,.05);return q;},rest=q=>{for(const p of Field.input){p.x=p.z=0;p.keys={};}return q;};
  // skill 0 stands still and mashes, 1 also runs from red marks.
  const play=(n,skill)=>{const q=go(Clash.begin(n)),I=Field.input[0];let secs=0;
    for(;secs<240&&!q.over;secs+=1/30){const m=q.b.mark,A=q.a,B=q.b,d=Math.hypot(A.x-B.x,A.z-B.z);I.x=I.z=0;
      if(skill&&m){const w=m.strip?m.a+1.57:Math.atan2(A.z-m.z,A.x-m.x);I.x=Math.cos(w);I.z=Math.sin(w);}else if(skill&&d>60){const w=Math.atan2(B.z-A.z,B.x-A.x);I.x=Math.cos(w);I.z=Math.sin(w);}
      for(const i of skill?[3,1,0]:[0])if((i!==0||d<80)&&Clash.choose(q,i))break;
      Clash.tick(q,1/30);assert.ok([A.x,A.z,B.x,B.z,A.hp,B.hp].every(Number.isFinite)&&A.en>=0&&A.en<=5&&B.en>=0&&B.en<=5&&Math.abs(A.x)<=98&&Math.abs(B.z)<=38);}
    rest(q);assert.ok(q.over,'battle ends');q.secs=secs;return q;};
  {
    const q=Clash.begin(0);assert.ok(!Clash.choose(q,0),'wait for the start');go(q);assert.ok(!Clash.choose(q,3),'needs energy');
    const x=q.a.x,bx=q.b.x,bz=q.b.z;Field.input[0].x=-1;for(let i=0;i<20;i++)Clash.tick(q,1/30);rest(q);assert.ok(q.a.x<x-20&&(q.b.x!==bx||q.b.z!==bz),'both move at once');
    const en=q.a.en;Clash.tick(q,1/30);assert.ok(q.a.en>en);
    // A slam misses a pet that left the mark.
    q.friend=true;q.a.st=q.b.st='idle';q.a.mark=q.b.mark=null;q.shots=[];q.b.k='hare';q.b.en=5;q.b.cd=[0,0,0,0];q.a.x=-20;q.a.z=0;q.b.x=60;q.b.z=0;q.a.safe=0;const hp=q.a.hp;assert.ok(Clash.choose(q,3,'b'));q.a.x=-90;q.a.z=-30;for(let i=0;i<40;i++)Clash.tick(q,1/30);assert.equal(q.a.hp,hp);
    q.b.en=5;q.b.cd=[0,0,0,0];assert.ok(Clash.choose(q,3,'b'));for(let i=0;i<40;i++)Clash.tick(q,1/30);assert.ok(q.a.hp<hp);
  }
  for(const k of Object.keys(PETS)){
    SAVE.pets={[k]:1};SAVE.pet=k;SAVE.bond={[k]:{xp:40}};const q=go(Clash.begin(4));q.friend=true;q.a.max=q.b.max=q.a.hp=q.b.hp=9999;
    for(let i=0;i<4;i++){q.a.en=5;q.a.cd=[0,0,0,0];q.a.st='idle';q.a.shock=0;assert.ok(Clash.choose(q,i),k+i);for(let j=0;j<60;j++)Clash.tick(q,1/30);assert.equal(q.a.st,'idle',k+i);}
    assert.ok(q.b.hp<9999);
  }
  SAVE.pets={horn:1};SAVE.pet='horn';
  const rate=(n,xp,skill,N=30,path='')=>{let w=0,t=0;for(let i=0;i<N;i++){SAVE.league.at=0;SAVE.bond.horn={xp,path};const q=play(n,skill);w+=q.won?1:0;t+=q.secs;}return [w,Math.round(t/N)];};
  const easy=rate(0,0,1),mash=rate(0,0,0),mid=rate(4,40,1),champ=rate(trainers.length-1,180,1),grown=rate(trainers.length-1,180,1,30,'a1'),lazy=rate(trainers.length-1,180,0);
  console.log('  pet battle wins of 30, seconds: first '+easy+' | first mashing '+mash+' | fifth '+mid+' | champion '+champ+' | champion with a path '+grown+' | champion mashing '+lazy);
  assert.ok(easy[0]>=24&&champ[0]>=8&&lazy[0]<=champ[0]&&grown[0]>=16);
  SAVE.league.at=0;SAVE.bond.horn.xp=0;let c1,q;do{c1=SAVE.coins;q=play(0,1);}while(!q.won);assert.equal(SAVE.coins,c1+25);assert.equal(SAVE.league.at,1);assert.ok(SAVE.bond.horn.xp>=3);
  assert.equal(Clash.edge({k:'moth'},{k:'hare'}),1.25);assert.equal(Clash.edge({k:'hare'},{k:'moth'}),.85);
  // Friends fight at the same time and win nothing.
  const pals=Clash.begin(0),c2=SAVE.coins;pals.friend=true;go(pals);const bx=pals.b.x;Field.input[1].keys.left=true;for(let i=0;i<20;i++)Clash.tick(pals,1/30);rest();assert.ok(pals.b.x<bx-30);
  assert.ok(Clash.choose(pals,0)&&Clash.choose(pals,0,'b'));for(let i=0;i<9000&&!pals.over;i++){Clash.choose(pals,0);Clash.choose(pals,0,'b');Clash.tick(pals,1/30);}
  assert.ok(pals.over);assert.equal(SAVE.coins,c2);
  practiceReturn=null;duelInput.hold=false;SAVE.bond={};SAVE.pets={};SAVE.pet='';SAVE.coats=[];SAVE.wild=0;
}
console.log('Passed Wild Spikey, every boss part, monster moves, pet battles and friend battles');
// Two players: a second hero with their own controls, strikes and dodge, saved with the run.
{
  reset();SAVE.coop=true;SAVE.pet='horn';SAVE.pets.horn=1;fresh({cfg:newCfg()});G.live=true;G.wave=1;sendWave();G.enemies=[];G.rain=[];G.hare=null;step(1/30);
  const a=G.fighter,b=G.fighter2;assert.ok(b&&G.cfg.hero2!==G.cfg.hero);view.th=0;
  const ax=a.x,bx=b.x;Field.input[1].keys.right=true;for(let i=0;i<20;i++)step(1/30);Field.input[1].keys.right=false;assert.ok(b.x>bx+40);assert.equal(a.x,ax);
  Field.mount(a);assert.ok(a.ride);Field.mount(b);assert.ok(!b.ride);Field.mount(a);Field.mount(b);assert.ok(b.ride);
  Field.act(1,'dodge');step(1/30);assert.ok(b.dodge>0&&!(a.dodge>0));
  saveRun();const saved=JSON.parse(localStorage.getItem('hallowgate.run'));assert.ok(saved.cfg.coop&&saved.cfg.hero2);
  SAVE.coop=false;fresh({cfg:newCfg()});assert.ok(!G.cfg.coop&&Field.heroes().length===1);SAVE.ride=false;SAVE.pet='';SAVE.pets={};reset();
}
console.log('Passed two players on one screen');
// The secret island: bottles, runes in order, every mirror start, guardians, one treasure and a daily refill.
{
  assert.deepEqual(Secret.read({order:['sun','sun','moon','star'],found:[0,9,'x',4],wins:-3}).found,[0,4]);
  assert.deepEqual(Secret.read({order:['sun','sun','moon','star']}).order.slice().sort(),['moon','star','sun','wave']);
  reset();const kept=Secret.read(),again=lv=>{reset('angel','seraphine',lv);SAVE.secret=kept;SAVE.coats=[];SAVE.pet='';fresh({cfg:newCfg()});G.live=true;};
  for(const lv of Secret.isles){
    again(lv);const b=Secret.bottle();assert.ok(b,'bottle on level '+(lv+1));
    assert.ok(Math.hypot(b.x-SP.x,b.y-SP.y)<Rad(Math.atan2(b.y-SP.y,b.x-SP.x))*.86);
    Field.free(G.fighter);G.fighter.x=b.x-30;G.fighter.y=b.y;step(1/30);assert.ok(SAVE.secret.found.includes(lv)&&!Secret.bottle());
  }
  assert.ok(Secret.open());again(1);assert.ok(!Secret.bottle());
  const land=()=>{fresh({cfg:{...newCfg(),secret:true,sandbox:true,quick:{mode:'secret'},level:12}});G.live=true;G.secret=Secret.begin();Field.free(G.fighter);G.fighter.y=SP.y+150;return G.secret;};
  // Whatever way the mirrors start, only the right turn of all three carries the light home.
  let q=land();assert.ok(LV.secret);assert.equal(canBuild(4,5),false);sendWave();assert.equal(G.wave,0);let hits=0;
  for(let a=0;a<4;a++)for(let b=0;b<4;b++)for(let c=0;c<4;c++){q.m=[a,b,c];const w=Secret.beam(q);assert.ok(w.pts.length>=2&&w.pts.length<12);if(w.hit){hits++;assert.deepEqual(q.m,Secret.answer);}}
  assert.equal(hits,1);
  const tapOn=k=>{const o=Secret.things().find(w=>w.id===k||w.k===k);G.fighter.x=SP.x+o.x;G.fighter.y=SP.y+o.y+40;G.fighter.cd=0;fight('strike');};
  q=land();const o=SAVE.secret.order;tapOn(o[1]);assert.equal(q.got.length,0);tapOn(o[0]);tapOn(o[2]);assert.equal(q.got.length,0);
  for(const k of o)tapOn(k);assert.ok(q.lamp);
  for(let i=0;i<3;i++)for(let n=0;n<4&&q.m[i]!==Secret.answer[i];n++)tapOn(i);assert.ok(q.lit&&!q.chest);
  // Walk each guardian onto its plate from wherever it stands, as a player would.
  q.st.forEach((g,i)=>{const [px,py]=Secret.plates[i];for(let n=0;n<4000&&g.set<0;n++){const a=Math.atan2(SP.y+py-g.y,SP.x+px-g.x);G.fighter.x=g.x-Math.cos(a)*28;G.fighter.y=g.y-Math.sin(a)*28;Secret.push(G.fighter);}assert.ok(g.set>=0,'guardian '+i);});
  assert.ok(q.chest);const coins=SAVE.coins;tapOn('chest');assert.ok(q.opened);assert.equal(SAVE.coins,coins+500);assert.ok(SAVE.coats.includes('gold'));
  // Mashing the open chest pays nothing more, today's second visit is empty, tomorrow pays 60.
  Secret.use({k:'chest'});assert.equal(SAVE.coins,coins+500);
  for(const [day,pay] of [[dayKey(),0],['2000-1-1',60]]){SAVE.secret.day=day;q=land();q.chest=true;const c=SAVE.coins;Secret.use({k:'chest'});assert.equal(SAVE.coins,c+pay);}
  // A guardian can always be pushed back out of a corner.
  q=land();const g=q.st[0];for(let n=0;n<600;n++){G.fighter.x=g.x+20;G.fighter.y=g.y-15;Secret.push(G.fighter);}assert.ok(Math.hypot(g.x-SP.x,g.y-SP.y)<Rad(Math.atan2(g.y-SP.y,g.x-SP.x))*.8);
  SAVE.coats=[];reset();
}
console.log('Passed the secret island: bottles, runes, mirrors, guardians and treasure');
// Pet paths: two branches at level 4, two more on each at level 8, and every one does what it says.
{
  const own=(k,xp,path='')=>{reset();SAVE.coins=9000;SAVE.pets={[k]:1};SAVE.pet=k;SAVE.bond={[k]:{xp,path}};fresh({cfg:newCfg()});G.live=true;G.wave=3;return k;};
  const names=new Set();
  for(const k of Object.keys(PETS)){
    assert.deepEqual(Object.keys(petPaths[k]),['a','a1','a2','b','b1','b2']);for(const p of Object.values(petPaths[k])){assert.ok(!names.has(p[0]),p[0]);names.add(p[0]);assert.ok(p[1].endsWith('.'));}
    own(k,12);assert.equal(Lodge.rank(k),3);assert.ok(!Lodge.choose(k,'a'));
    SAVE.bond[k].xp=24;assert.ok(Lodge.waiting(k));assert.ok(!Lodge.choose(k,'a1')&&!Lodge.choose(k,'zz')&&Lodge.choose(k,'a'));assert.ok(!Lodge.waiting(k));assert.equal(petPathOf(k),'a');
    SAVE.bond[k].xp=112;assert.ok(Lodge.waiting(k));assert.ok(!Lodge.choose(k,'b1')&&Lodge.choose(k,'a2'));assert.equal(petPathOf(k),'a2');
    // Switching is free at any time, and a new branch asks for its own final form.
    assert.ok(Lodge.choose(k,'b'));assert.ok(Lodge.waiting(k));assert.ok(Lodge.choose(k,'b2'));assert.equal(SAVE.coins,9000);
    // A stored path never works below its level or with junk in the save.
    SAVE.bond[k]={xp:24,path:'b2'};assert.equal(petPathOf(k),'b');SAVE.bond[k].path='constructor';assert.equal(petPathOf(k),'');
    for(const p of Object.keys(petPaths[k])){
      own(k,180,p);G.towers=[];for(let i=0;i<4;i++)spawn(i?'imp':Object.keys(E).find(q=>E[q].cost>1),i%3);for(const e of G.enemies){e.imm=false;e.hp=e.max=1e6;e.d=300;Object.assign(e,posAt(e.R,e.d));}
      G.lives=500;G.mir=G.mir.map(()=>20);const gold=G.gold;G.petCharge=Lodge.threshold()-1;Lodge.trigger();for(let i=0;i<90;i++)Lodge.tick(1/60);
      const has=key=>petPerk(key)>0,any=f=>G.enemies.some(f),all=f=>G.enemies.every(f);
      if(has('hit'))assert.ok(all(e=>e.hp<1e6),k+p);if(has('claw'))assert.ok(any(e=>e.hp<1e6),k+p);if(has('stun'))assert.ok(any(e=>e.stun>1),k+p);
      if(has('burn'))assert.ok(any(e=>e.burnT>=4),k+p);if(has('chill'))assert.ok(any(e=>e.chillT>=3),k+p);if(has('heal'))assert.ok(G.lives>500,k+p);
      if(has('find'))assert.ok(G.gold>=gold+60,k+p);if(has('spell'))assert.ok(G.mir.every(t=>t<=17),k+p);if(has('twice'))assert.equal(G.rams,2);if(has('soon'))assert.equal(Lodge.threshold(),6);
      if(has('mark'))assert.ok(all(e=>e.curse>=.4),k+p);
      assert.ok(all(e=>[e.x,e.y,e.d,e.hp].every(Number.isFinite)),k+p);
    }
  }
  own('moth',180,'b2');G.lives=0;assert.ok(Lodge.rebirth());assert.ok(G.lives>=G.maxHp*.29);G.lives=0;assert.ok(!Lodge.rebirth());
  const hpOf=p=>{own('hare',180,p);return G.maxHp;};assert.equal(hpOf('b')-hpOf('a'),80);
  own('wisp',180,'');assert.equal(petPerk('gold'),0);
  reset();
}
console.log('Passed pet paths: choices, levels, saves and all 42 branches');
// The Broken Hour: one army a wave, then all eight, then a rival who changes shape.
{
  assert.ok(!LEVELS.includes(PARADOX));
  for(const side of path){
    clash(side);fresh({cfg:Object.assign(newCfg(),{paradox:true,level:11})});G.live=true;
    assert.equal(LV,PARADOX);assert.equal(eventKey(G.cfg),'paradox');assert.ok(!Strategy.campaign(G.cfg));assert.equal(lastWave(),9);
    const met=new Set();
    for(let w=1;w<=9;w++){
      const plan=planWave(w),q=plan.queue;assert.ok(q.length>=6&&q.length<50);
      const here=new Set(q.map(e=>e.route.army));assert.ok([...here].every(k=>path.includes(k)));
      if(w<9){
        assert.deepEqual([...here],[path[(path.indexOf(side)+w-1)%path.length]]);
        met.add([...here][0]);
      }else{assert.equal(here.size,8);assert.equal(plan.groups.length,8);}
      assert.ok(describe(w).length>10);
    }
    assert.equal(met.size,8);
  }
  // Borrowed armies use their own names and tricks, and leave the player's side alone.
  const home=[SIDE,DEFENDER];assert.equal(asArmy('tideborn',()=>DEFENDER),'tideborn');assert.deepEqual([SIDE,DEFENDER],home);
  assert.throws(()=>asArmy('devil',()=>{throw Error('x');}));assert.deepEqual([SIDE,DEFENDER],home);
  clash('warrior');fresh({cfg:Object.assign(newCfg(),{paradox:true,level:11,heroLv:4})});G.live=true;
  G.wave=8;sendWave();until(()=>G.enemies.length>4);assert.ok(new Set(G.enemies.map(e=>e.army)).size>1);
  saveRun();const stored=JSON.parse(localStorage.getItem('hallowgate.paradox'));assert.ok(stored.battle.enemies.every(e=>path.includes(e.army)));
  fresh(stored);G.live=true;restoreBattle(stored.battle);assert.ok(G.enemies.length&&G.enemies.every(e=>path.includes(e.army)));
  G.enemies=[];G.queue=[];G.active=true;step(.02);assert.equal(G.duel.kind,'final');assert.equal(G.duel.boss,'fallen');assert.equal(G.duel.echo,'timekeeper');
  const coins=SAVE.coins,xp=SAVE.heroXP.seraphine|0,d=G.duel;attackDuel();
  const shapes=[d.echo];
  for(const at of [.7,.4,.15]){d.foe=d.max*at;d.hp=60;step(1/60);assert.ok(d.hp>=80);shapes.push(d.echo);assert.ok(duelKit(d,true).name);}
  assert.equal(new Set(shapes.slice(0,3)).size,3);assert.equal(shapes[3],'timekeeper');assert.equal(d.shift,4);
  d.foe=1;d.it.guard=0;duelHit(d,50,1);until(()=>d.phase==='end'&&d.left<=0);duelAction('continue');
  assert.ok(G.won&&G.over);assert.ok(SAVE.coins>=coins+1500);assert.equal(SAVE.paradox,1);assert.ok(SAVE.heroXP.seraphine>=xp+130);
  assert.ok(SAVE.journal.titles.includes('mended'));assert.equal(localStorage.getItem('hallowgate.paradox'),null);assert.equal(SAVE.wins.warrior|0,0);
  // The clock alternates between stopping and skipping.
  fresh({cfg:Object.assign(newCfg(),{paradox:true,level:11})});G.live=true;G.active=true;spawn('brute');const e=G.enemies[0];
  G.lt=23.99;levelTick(.02);assert.equal(e.stun,1.6);e.stun=0;const was=e.d;G.lt=47.99;levelTick(.02);assert.equal(e.stun,0);assert.equal(e.d,was+26);
  setLevel(0);
}
console.log('Passed the Broken Hour, eight armies, shape changes and the ending');
{
  clash('angel');fresh({cfg:{...newCfg(),paradox:true,level:11}});G.live=true;
  G.wave=2;assert.ok(saveRun());reload();assert.equal(paradoxArmy(3),'deep');
  const saved=JSON.parse(memory.get('hallowgate.paradox'));
  delete saved.cfg.sidePath;fresh(saved);G.live=true;
  assert.equal(paradoxArmy(3),'timekeeper');assert.ok(saveRun());reload();
  assert.deepEqual(paradoxArmies(),['angel','warrior','timekeeper','deep','tideborn','devil','starfarer','cyborg']);
  console.log('Passed old and new Broken Hour wave sequences across reloads');
}
// How hard is Lord Paradox for the test player at hero levels 1, 5 and 10?
{
  const wins=[];
  for(const lv of [1,5,10,20])for(const hero of Object.keys(HEROES))for(const seed of [1,2,3]){
    clash('angel',false,0,{hero});SAVE.heroXP={[hero]:Hero.steps[lv-1]};
    fresh({cfg:Object.assign(newCfg(),{hero,heroLv:lv,paradox:true,level:11,seed})});G.live=true;reseed(seed);
    G.wave=9;G.active=true;step(.02);const d=G.duel;
    for(let i=0;i<30000&&d.phase!=='end';i++){if(d.phase==='ready')duelAction('begin');else if(d.phase==='fight')duelBot(d);step(1/60);}
    wins.push([lv,hero,d.won?1:0,Math.round(d.clock)]);
  }
  for(const lv of [1,5,10,20]){const w=wins.filter(q=>q[0]===lv);console.log('Lord Paradox, hero level '+lv+' · test player won '+w.filter(q=>q[2]).length+' / '+w.length+' · about '+Math.round(w.reduce((a,q)=>a+q[3],0)/w.length)+'s');}
  setLevel(0);
}
// 32 heroes, 32 specials. Each form lands, and none is far stronger than the rest.
{
  const names=Object.values(heroArts).flat();assert.equal(names.length,32);assert.equal(new Set(names).size,32);
  assert.deepEqual(Object.keys(heroArts).sort(),path.slice().sort());
  for(const side of path){
    const dealt=[];
    for(const hero of Object.keys(HEROES)){
      clash(side,false,0,{hero});lastFight();attackDuel();const d=G.duel;
      d.pal=d.rival=null;d.max=d.foe=5000;d.it.maxPoise=d.it.poise=999;d.it.guard=0;d.me.x=-20;d.it.x=20;d.me.z=d.it.z=0;d.charge=5;d.it.st='rest';d.it.t=9;
      duelAction('special');
      for(let i=0;i<110;i++){d.it.t=Math.max(d.it.t,1);d.fire=0;step(1/60);if(i===40)assert.equal(d.note,heroArts[side][Object.keys(HEROES).indexOf(hero)]+'!');}
      dealt.push(5000-d.foe);
    }
    assert.ok(Math.min(...dealt)>30,side+dealt);assert.ok(Math.max(...dealt)<Math.min(...dealt)*1.75,side+' '+dealt);
    if(process.env.FIGHTS)console.log(side,dealt.join(' '));
  }
}
console.log('Passed 32 different hero specials');
// Boss levels rise with the island, the wave and the difficulty.
{
  reset();let prior=0;
  for(let n=0;n<10;n++){const lv=bossLevel('boss',{cfg:{},n,diff:'normal'});assert.ok(lv>prior);prior=lv;}
  assert.ok(bossLevel('fallen',{cfg:{paradox:true},diff:'normal'})>bossLevel('fallen',{cfg:{},n:9,diff:'normal'}));
  const all=['easy','normal','hard','nightmare'].map(diff=>bossLevel('boss',{cfg:{},n:0,diff}));assert.deepEqual(all,all.slice().sort((a,b)=>a-b));assert.equal(new Set(all).size,4);
  assert.equal(matchFor(5,1)[0],'fair');assert.equal(matchFor(30,1)[0],'hard');assert.equal(matchFor(5,6)[0],'easy');assert.equal(matchFor(38,10)[0],'hard');assert.equal(matchFor(38,20)[0],'fair');
  assert.ok(arenaLevel('endless','boss','normal',9)>arenaLevel('endless','boss','normal',2));
}
// Training walks through five lessons, cannot be lost on the way, and pays once.
for(const hero of Object.keys(HEROES))for(const go of [1,2]){
  if(go===1){reset('angel',hero);G.menu=true;}
  const held=G,coins=SAVE.coins;startQuick({mode:'train',side:'angel',hero,boss:'boss',asBoss:false,diff:'easy'});
  const d=G.duel;assert.ok(d.train);attackDuel();
  for(let i=0;i<9000&&d.phase==='fight';i++){
    const s=d.train.step,m=d.me,o=d.it;
    duelInput.x=duelInput.z=0;duelInput.hold=false;
    if(s===0)duelInput.x=.8;
    else if(s===1)duelInput.hold=true;
    else if(s===2){if(o.st==='wind'&&o.t<.25)duelAction('dodge');}
    else if(s===3){if(m.st==='idle')duelAction('heavy');}
    else if(s===4)duelAction('special');
    else duelBot(d);
    step(1/60);
  }
  assert.ok(d.won,hero+' training step '+d.train.step);until(()=>d.left<=0);
  leaveQuick();
  assert.equal(G,held);assert.equal(SAVE.coins,coins+(go===1?50:0));
}
console.log('Passed boss levels and fight training');
if(process.env.FIGHTS)console.log(fights.map(f=>f.join(' ')).join('  |  '));
{
  // Run a full series with the shipped combat bot and no direct enemy damage.
  const selection={side:'angel',hero:'seraphine',asBoss:false,diff:'normal',boss:'boss'};
  const variants=new Set();
  for(const side of path)for(const asBoss of [false,true]){
    clash('angel');sendWave();step(.05);G.menu=true;saveRun();
    const held=G,profile=JSON.stringify(SAVE),stored=JSON.stringify([...memory]);
    startQuick({...selection,side,asBoss});
    assert.equal(DEFENDER,side);assert.ok(!Strategy.campaign(G.cfg));
    const rivals=new Set();
    for(let r=1;r<=3;r++){
      const d=G.duel;
      assert.equal(d.round,r);assert.equal(d.raid,asBoss);assert.equal(d.kind,'quick');
      assert.ok(d.pal&&d.rival);variants.add(d.side+'/'+duelKit(d).name);
      rivals.add(asBoss?G.cfg.hero:d.boss);
      attackDuel();
      for(let i=0;i<14400&&d.phase==='fight';i++){duelBot(d);step(1/60);}
      assert.ok(d.won,side+' '+asBoss+' round '+r+' enemy '+d.foe);
      duelAction('retry');assert.equal(G.duel,d);
      step(1.2);
      if(r<3){
        duelAction('retry');assert.equal(G.duel.hp,Math.min(d.hp+20,135));assert.equal(G.duel.charge,d.charge);
        assert.equal(G.duel.seriesCounters,d.seriesCounters+d.countered);
      }else duelAction('continue');
    }
    assert.equal(rivals.size,3);assert.equal(G,held);assert.ok(G.menu&&G.active);
    assert.equal(JSON.stringify(SAVE),profile);assert.equal(JSON.stringify([...memory]),stored);
  }
  assert.equal(variants.size,16);
  console.log('Passed all 48 real-time practice rounds, changing opponents and carrying health and power');
  for(const mode of ['run','raid','tower','daily','weekly','duel']){
    clash('timekeeper',mode==='raid',1,mode==='tower'?{tower:true}:mode==='daily'?{daily:'glass'}:mode==='weekly'?{weekly:{date:weekKey()}}:{});
    if(mode==='duel'){lastFight();attackDuel();duelAction('pause');}
    else if(mode==='raid')raidBuy('imp');else sendWave();
    step(.05);G.menu=true;saveRun();
    const prev=G,profile=JSON.stringify(SAVE),db=JSON.stringify([...memory]),duel=G.duel;
    startQuick({...selection,side:'starfarer',hero:'mira',boss:'fallen',diff:'hard'});
    attackDuel();duelAction('pause');const age=G.duel.age;step(1);assert.equal(G.duel.age,age);
    duelAction('pause');duelHurt(G.duel,9999);step(1.2);duelAction('retry');
    assert.equal(G.duel.hp,135);assert.equal(G.duel.round,1);assert.equal(G.duel.charge,0);
    assert.equal(G.duel.boss,'fallen');assert.equal(duelStyle(G.duel),'magic');
    duelAction('pause');duelAction('lobby');assert.equal(G,prev);
    assert.equal(G.duel,duel);assert.ok(G.menu);
    assert.equal(JSON.stringify(SAVE),profile);assert.equal(JSON.stringify([...memory]),db);
    assert.equal(duelInput.hold,false);
  }
  console.log('Passed practice defeat, restart, pause and isolation of defense, raid, Tower, daily, weekly and final duel');
}
{
  const selection={side:'angel',hero:'seraphine',asBoss:false,diff:'normal',boss:'boss',mode:'battle'};
  function startField(options={}){
    clash('angel');sendWave();step(.05);G.menu=true;saveRun();
    const before={game:G,gold:SAVE.coins,profile:JSON.stringify(SAVE),wave:memory.get('hallowgate.run')};
    startQuick({...selection,...options});attackDuel();return before;
  }
  // Simulate holding each objective using movement input, then engage normally.
  function playField(d){
    for(let i=0;i<14400&&d.phase==='fight';i++){
      const flag=d.field.flags.find(v=>v.fill<1);
      if(flag){
        const x=flag.x-d.me.x,z=flag.z-d.me.z,len=Math.hypot(x,z);
        duelInput.x=len>7?x/len:0;duelInput.z=len>7?z/len:0;duelInput.hold=false;
      }else duelBot(d);
      step(1/60);
    }
    if(process.env.FIGHTS)console.log('Field',d.side,duelStyle(d),d.round,d.phase,d.hp,d.foe,d.clock.toFixed(2),d.field.downs);
    return d.won;
  }
  for(const side of path)for(const asBoss of [false,true]){
    const before=startField({side,asBoss,hero:Object.keys(HEROES)[path.indexOf(side)%4]});
    const d=G.duel,f=d.field;
    assert.equal(f.troops.length,8);assert.ok(!f.endless);
    duelHit(d,9999,999,'',true);assert.equal(d.foe,d.max);
    duelAction('pause');const now=JSON.stringify(f);step(1);assert.equal(JSON.stringify(f),now);duelAction('pause');
    const won=playField(d);
    assert.equal(f.taken,2);assert.ok(won,'battle '+side+' '+duelStyle(d));
    assert.ok(f.troops.some(u=>u.hp<u.max));assert.equal(SAVE.coins,before.gold+30);
    duelVerdict(d,true);fieldResult(d);assert.equal(SAVE.coins,before.gold+30);
    assert.equal(JSON.parse(memory.get('hallowgate.save')).coins,SAVE.coins);
    step(1.3);duelAction('continue');assert.equal(G,before.game);
    assert.equal(memory.get('hallowgate.run'),before.wave);
    const profile=JSON.parse(before.profile);
    profile.coins+=30;
    const fighter=asBoss?'boss':Object.keys(HEROES)[path.indexOf(side)%4];
    profile.mastery.xp={rank:4,['fighter.'+fighter]:4};
    assert.deepEqual(JSON.parse(JSON.stringify(SAVE)),profile);
    assert.deepEqual(JSON.parse(memory.get('hallowgate.save')),profile);
  }
  console.log('Passed 16 squad battles with both roles, real captures, shield, payouts and checkpoint recovery');
  {
    // Rally revives a fallen fighter, then respects cooldown and pause.
    const old=startField({mode:'endless',asBoss:true,diff:'hard'});
    const d=G.duel,f=d.field;fieldDamage(d,f.troops[0],1000);
    assert.equal(f.troops[0].hp,0);duelAction('rally');
    assert.equal(f.troops[0].hp,f.troops[0].max);assert.equal(f.boost,6);
    fieldDamage(d,f.troops[0],10);duelAction('rally');
    assert.equal(f.troops[0].hp,f.troops[0].max-10);
    duelAction('pause');step(1);assert.equal(f.rally,18);duelAction('lobby');
    assert.equal(SAVE.coins,old.gold);assert.equal(G,old.game);
    assert.equal(fieldPrize('battle',1,'nightmare'),60);
    assert.equal(fieldPrize('endless',20,'normal'),100);
    assert.equal(fieldPrize('endless',21,'normal'),50);
    assert.equal(fieldPrize('endless',1,'easy'),11);
    assert.equal(fieldPrize('endless',1,'hard'),21);
    console.log('Passed Rally, cooldowns, defeat-free exits and difficulty multipliers');
  }
  const before=startField({mode:'endless'});
  SAVE.endless.clock=12;
  const clockCheckpoint=JSON.stringify({cfg:{endless:true,level:10},wave:12});
  memory.set('hallowgate.endless',clockCheckpoint);
  let coins=before.gold,prior=0;
  for(let i=1;i<=6;i++){
    const d=G.duel,f=d.field;
    assert.equal(d.round,i);assert.ok(d.max>prior);prior=d.max;
    assert.equal(f.elite,i===5);assert.ok(playField(d),'wave '+i);
    coins+=14+3*(i-1)+(i===5?50:0);
    assert.equal(SAVE.coins,coins);assert.equal(SAVE.arenaBest,i);
    const balance=JSON.parse(memory.get('hallowgate.save'));
    assert.equal(balance.coins,coins);assert.equal(balance.arenaBest,i);
    const xp=i*2+(i>=5?2:0);
    assert.deepEqual(balance.mastery.xp,{rank:xp,'fighter.seraphine':xp});
    assert.equal(f.training,0);
    assert.equal(balance.endless.clock,12);assert.equal(memory.get('hallowgate.endless'),clockCheckpoint);
    assert.equal(f.bank,coins-before.gold);assert.equal(memory.get('hallowgate.run'),before.wave);
    step(1.2);duelAction('retry');assert.equal(G.duel,d);
    const pick=['heart','edge','guard'][(i-1)%3];
    duelAction(pick);const next=G.duel;assert.notEqual(next,d);
    assert.equal(next.field.perks[pick],f.perks[pick]+1);
    assert.equal(next.me.guard,next.field.perks.guard);
    assert.equal(next.hp,Math.min(next.startHP,d.hp+35+(pick==='heart'?24:0)));
    assert.equal(next.charge,d.charge);assert.equal(next.field.taken,0);attackDuel();
  }
  G.duel.me.guard=0;duelHurt(G.duel,99999);step(1.2);assert.equal(G.duel.won,false);assert.equal(SAVE.coins,coins);
  duelAction('retry');assert.equal(G.duel.round,1);assert.equal(G.duel.field.bank,0);
  assert.equal(Mastery.points('fighter.seraphine'),14);assert.equal(G.duel.startHP,149);
  duelAction('pause');duelAction('lobby');assert.equal(G,before.game);
  assert.equal(SAVE.coins,coins);assert.equal(SAVE.arenaBest,6);
  assert.equal(memory.get('hallowgate.run'),before.wave);
  console.log('Passed escalating Endless waves, elite bonus, upgrades, loss, restart, coins and record');
}
{
  const clock=IslandClock;
  clock.setTime(1439,true);clock.advance(.5);
  assert.equal(clock.minute,0);
  clock.advance(180);assert.equal(clock.minute,360);
  clock.advance(720);assert.equal(clock.minute,360);
  for(const [m,phase] of [[0,'night'],[360,'twilight'],[720,'day'],[1110,'twilight'],[1330,'night']])
    assert.ok(clock.light(m)[phase]>.9);
  for(let m=0;m<1440;m++){
    const l=clock.light(m);
    assert.ok(Math.abs(l.night+l.day+l.twilight-1)<1e-6);
  }
  clock.setTime(1110,false);clock.advance(720);assert.equal(clock.minute,1110);
  clock.save();assert.deepEqual(JSON.parse(localStorage.getItem('hallowgate.skyTime')),{minute:1110,running:false});
  console.log('Passed game day cycle, midnight wrap, fixed time and independent preference storage');
}

{
  for(const hero of Object.keys(HEROES)){
    reset('angel',hero);Hero.gain(1080);assert.equal(Hero.level(hero),10);
    for(let lv=11;lv<=20;lv++){
      Hero.gain(Hero.steps[lv-1]-Hero.xp(hero)-1);
      assert.equal(Hero.level(hero),lv-1);
      Hero.gain(1);assert.equal(Hero.now(),lv);
    }
    Hero.gain(500);assert.equal(JSON.parse(memory.get('hallowgate.save')).heroXP[hero],4180);
    assert.equal(Hero.damageBonus(20),74);assert.match(Hero.panel(hero),/Max/);
    G.cfg.weekly={};assert.equal(Hero.now(),10);delete G.cfg.weekly;
    sendWave();G.queue=[];
    for(let i=0;i<13;i++){
      spawn('brute');const e=G.enemies.at(-1);e.d=e.R.total-40;
      Object.assign(e,posAt(e.R,e.d));e.hp=e.max=9000;
    }
    G.lives=500;const gold=G.gold;Hero.power();assert.equal(G.fighter.power,22);
    if(hero==='seraphine')assert.equal(G.enemies.filter(e=>e.hp<e.max).length,12);
    if(hero==='aldric')assert.equal(G.lives,500+G.maxHp*.08);
    if(hero==='mira'){assert.equal(G.gold,gold+60);assert.equal(G.enemies[0].chillT,5);}
    if(hero==='uriel')assert.equal(G.rallyT,11);
    G.fighter.combo=2;G.fighter.window=1;fight('hit');assert.equal(G.fighter.power,20.5);
  }
  reset();Hero.gain(4180);lastFight();attackDuel();
  const d=G.duel;assert.equal(d.charge,2);assert.equal(d.me.guard,1);
  duelHurt(d,999);assert.equal(d.hp,d.startHP);d.me.inv=0;duelHurt(d,999);
  assert.equal(d.hp,Math.round(d.startHP*.4));assert.ok(d.second);
  for(const k of Object.keys(PETS)){
    reset();SAVE.coins=5000;Lodge.care(k,'equip');SAVE.bond={[k]:{xp:179}};
    Lodge.care(k,'feed');assert.equal(Lodge.xp(k),180);assert.equal(Lodge.rank(k),10);
    fresh({cfg:newCfg()});G.live=true;assert.equal(Lodge.threshold(),8);
    sendWave();spawn('fiend');const e=G.enemies[0];e.d=85;
    G.lives=500;const gold=G.gold;
    for(let i=1;i<=8;i++)Lodge.trigger();
    assert.equal(G.petCharge,0);
    if(k==='moth')assert.equal(e.burnT,5);
    if(k==='hare')assert.equal(e.chillT,5);
    if(k==='owl')assert.equal(e.curse,.30);
    if(k==='drake')assert.equal(G.lives,580);
    if(k==='ray')assert.equal(e.d,37);
    if(k==='wisp')assert.equal(G.gold,gold+30);
    if(k==='horn')assert.ok(G.ram);
  }
  reset();const journal=Strategy.journal();
  journal.clears=LEVELS.map(l=>l.n);journal.bonus=journal.clears.slice();
  assert.equal(Strategy.points(),15);
  for(let i=0;i<3;i++)for(let j=0;j<6;j++)Strategy.train(i);
  assert.deepEqual(journal.learned,[5,5,5]);assert.equal(Strategy.points(),0);
  fresh({cfg:Strategy.prepare(newCfg())});G.live=true;Strategy.train(-1);
  assert.equal(Strategy.points(),15);assert.deepEqual(G.cfg.skills,[5,5,5]);
  const t=G.sel=G.towers[0];t.up[0]=1;G.gold=45;specialize('power');
  assert.equal(t.spec,'power');assert.equal(G.gold,0);
  spawn('fiend');const e=G.enemies[0];e.max=4000;e.hp=1000;e.stun=1;
  hurt(e,100,t);assert.equal(Math.round(1000-e.hp),124);
  G.active=true;spawn('warden');Strategy.tactics(2.1);Strategy.tactics(2);
  assert.equal(t.off,1.5);
  console.log('Passed hero cap, signature powers, stronger bonds, advanced campaign skills and refunds');
}
{
  reset();G.cfg.skills=[0,0,5];G.lives=0;startDuel('rescue');
  G.duel.won=true;finishDuel();
  assert.equal(G.lives,Math.ceil(G.maxHp*.4));
}
{
  // Each type gains once, even with two archers. Replaying a checkpoint
  // cannot pay twice. The active battle keeps its original tower stats.
  reset();
  const archer=G.towers[0],range=archer.s.range,max=G.maxHp;
  G.towers.push(mkTower('archer',5,5),mkTower('tide',6,5));recalc();
  for(let wave=1;wave<=5;wave++){
    G.wave=wave;finishWave();Mastery.clear();
  }
  assert.deepEqual(SAVE.mastery.xp,{rank:5,spire:5,'side.angel':5,'tower.archer':5,'tower.tide':5});
  const profile=JSON.parse(memory.get('hallowgate.save'));
  assert.deepEqual(Mastery.read(profile),SAVE.mastery);
  recalc();assert.equal(archer.s.range,range);assert.equal(G.maxHp,max);
  reload();delete G.cfg.trainedThrough;Mastery.clear();
  assert.equal(Mastery.points('tower.archer'),5);assert.equal(G.maxHp,max);
  fresh({cfg:newCfg()});G.live=true;
  assert.equal(G.maxHp,max+10);assert.equal(G.towers[0].s.range,Math.round(range*1.01));
  spawn('fiend');miracle(0);assert.equal(G.mir[0],mirs()[0][4]*.99);
  const a={range:200,dmg:100,buff:.1,income:8,aura:50};
  Mastery.towerStats(a,9);assert.equal(a.range,218);assert.equal(a.income,12);
  assert.equal(a.buff,.14);assert.equal(Math.round(a.dmg),110);assert.equal(Math.round(a.aura),55);
  for(const k of TKEYS){
    const t=mkTower(k,6,6),q=stats(t);
    G.cfg.mastery.towers[k]=9;
    assert.ok(Number.isFinite(stats(t).range)&&stats(t).range>=q.range,k);
  }
  for(const side of orderOfSides){
    reset();SAVE.kept=orderOfSides;chooseFaction(side);
    fresh({cfg:newCfg()});G.live=true;G.wave=1;Mastery.clear();
    assert.equal(Mastery.points('side.'+side),1);
  }
  reset();SAVE.mastery=Mastery.read({st:{waves:28,raids:1}});
  assert.equal(Mastery.level('rank'),5);assert.ok(Mastery.due());
  Mastery.claim();Mastery.claim();assert.equal(SAVE.coins,400);assert.ok(!Mastery.due());
  SAVE.mastery=Mastery.read(JSON.parse(memory.get('hallowgate.save')));
  Mastery.claim();assert.equal(SAVE.coins,400);
  const full=Mastery.read({mastery:{xp:{rank:1e6,raid:-9,spire:5000,'tower.archer':2000,'side.angel':800,'fighter.warden':110,'side.missing':9}}});
  assert.deepEqual(full.xp,{rank:957,spire:418,'side.angel':185,'tower.archer':130,'fighter.warden':108});
  for(const extra of [{daily:'fast'},{tower:true},{weekly:{}},{sandbox:true}]){
    reset();SAVE.mastery=structuredClone(full);fresh({cfg:Object.assign(newCfg(),extra)});
    G.live=true;G.wave=1;Mastery.clear();assert.ok(!G.cfg.mastery);
    assert.deepEqual(SAVE.mastery,full);
  }
  reset();SAVE.lv=1;G.menu=true;Strategy.startSpecial('endless');G.wave=1;finishWave();
  assert.equal(Mastery.points('spire'),1);assert.ok(SAVE.mastery.paid.endless);
  reset('angel','aldric',0,'normal',true);
  const supply=G.gold;raidEnd(true,true);raidEnd(true,true);
  assert.equal(Mastery.points('raid'),4);assert.equal(Mastery.points('rank'),4);
  fresh({cfg:newCfg(true)});assert.equal(G.gold,supply+3);
  console.log('Passed rank rewards, all tower types and sides, Spire, raid, Clock, mode isolation and legacy profiles');
}
{
  const auto='hallowgate.run',manual='hallowgate.manual',get=k=>JSON.parse(memory.get(k));
  reset();sendWave();step(.05);
  assert.equal(saveRun(true),true);
  const pin=memory.get(manual),then=get(manual).battle.clock;
  assert.ok(get(manual).savedAt>0);
  for(let i=0;i<85;i++)step(.05);
  assert.ok(get(auto).battle.clock>=4);
  assert.equal(memory.get(manual),pin);
  const after=G.clock;G.menu=true;SAVE.coins=777;
  assert.ok(loadManual());assert.equal(G.clock,then);assert.ok(then<after&&G.paused);
  assert.equal(SAVE.coins,777);assert.equal(memory.get(manual),pin);
  assert.equal(get(auto).battle.clock,then);
  G.menu=false;G.paused=false;G.active=false;G.enemies=[];G.queue=[];
  finishWave();const earned=Hero.xp(G.cfg.hero),rank=Mastery.points('rank');
  G.menu=true;assert.ok(loadManual());G.menu=false;G.active=false;G.enemies=[];G.queue=[];
  finishWave();assert.equal(Hero.xp(G.cfg.hero),earned);assert.equal(Mastery.points('rank'),rank);
  G.over=true;saveRun();assert.ok(!memory.has(auto));assert.equal(memory.get(manual),pin);
  G.menu=true;assert.ok(loadManual());assert.ok(G.live&&!G.over);
  const oldWrite=localStorage.setItem;
  try{
    localStorage.setItem=()=>{throw Error('storage full');};
    assert.equal(saveRun(true),false);assert.equal(memory.get(manual),pin);
    assert.equal(saveRun(),false);assert.ok(G.saveFailed);
  }finally{localStorage.setItem=oldWrite;}
  assert.ok(saveRun());assert.ok(!G.saveFailed);
  memory.set(manual,'{truncated');const held=G;
  assert.ok(!loadManual());assert.equal(G,held);
  reset();lastFight();attackDuel();G.duel.clock=3.99;duelTick(.02);
  assert.ok(get(auto).battle.duel.clock>=3.99);assert.ok(saveRun(true));
  G.menu=true;assert.ok(loadManual());assert.ok(G.duel.pause);
  for(const cfg of [{raid:true},{tower:true},{weekly:{}},{daily:'fast'},{endless:true},{sandbox:true}]){
    reset();Object.assign(G.cfg,cfg);
    assert.equal(saveRun(true),false);assert.ok(!memory.has(manual));
  }
  console.log('Passed autosave, manual recovery, mid-duel checkpoint, storage errors and replay XP isolation');
}

// Pin a real wave after the first kill. Reloading should never farm its profile rewards.
{
  reset();sendWave();until(()=>!G.queue.length&&G.enemies.length===1);
  G.menu=true;assert.ok(saveRun(true));G.menu=false;
  for(let n=0;n<11;n++){
    if(n){G.menu=true;assert.ok(loadManual());G.menu=G.paused=false;}
    until(()=>!G.active);
  }
  assert.equal(stv('waves'),1);assert.equal(stv('kills'),2);
  assert.equal(SAVE.coins,300);assert.equal(Mastery.points('rank'),1);
  assert.equal(Hero.xp(G.cfg.hero),6);
  sendWave();until(()=>!G.active);assert.equal(stv('waves'),2);
  reset();Hero.gain(175);sendWave();step(.05);G.menu=true;assert.ok(saveRun(true));G.menu=false;
  until(()=>!G.active);assert.equal(Hero.now(),4);
  G.menu=true;assert.ok(loadManual());assert.equal(Hero.now(),4);
  const pin=memory.get(manualKey),auto=memory.get('hallowgate.run'),write=localStorage.setItem;
  try{
    localStorage.setItem=(k,v)=>{if(k==='hallowgate.save')throw Error('quota');write(k,v);};
    SAVE.coins+=500;
    assert.equal(saveRun(true),false);assert.equal(saveRun(),false);assert.ok(store.failed);
    assert.equal(memory.get(manualKey),pin);assert.equal(memory.get('hallowgate.run'),auto);
  }finally{localStorage.setItem=write;}
  assert.ok(saveRun());assert.ok(!store.failed);
  console.log('Passed replay payout limits, retained character levels and isolated profile write failures');
}
{
  for(const [lv,seconds] of [[0,6],[4,8],[15,11]]){
    reset(lv?'angel':'warrior','uriel');if(lv)Hero.gain(Hero.steps[lv-1]);
    sendWave();until(()=>G.enemies.length);if(lv)Hero.power();else miracle(1);
    assert.equal(G.rallyT,seconds);const start=G.time;
    until(()=>G.rallyT<=0);assert.ok(Math.abs(G.time-start-seconds)<.02);
  }
  clash('timekeeper');sendWave();until(()=>G.enemies.length);
  for(let i=0;i<72;i++)step(1/60);
  G.lives-=135;const past=G.past.slice();assert.ok(saveRun());reload();
  assert.deepEqual(G.past,past);miracle(0);assert.equal(G.lives,Math.max(...past));
  console.log('Passed real duration of War Cry and Battle Cry, restored Timekeeper Rewind');
}
{
  for(const hero of Object.keys(HEROES)){
    reset('angel',hero);Hero.gain(4180);G.menu=true;
    startQuick({mode:'train',side:'angel',hero,boss:'boss',asBoss:false,diff:'easy'});
    attackDuel();const d=G.duel;
    for(let i=0;i<1100&&d.phase==='fight';i++){
      const aim=duelAim(d.me,d.it),far=duelGap(d)>28;
      duelInput.x=far?Math.cos(aim):0;duelInput.z=far?Math.sin(aim):0;
      duelInput.hold=true;step(1/60);
    }
    assert.equal(d.phase,'fight');assert.equal(d.train.step,2);
    assert.ok(!SAVE.trained);duelInput.hold=false;leaveQuick();
  }
  console.log('Passed training requires the dodge, shield and special lessons for every hero');
}

{
  reset();SAVE.lv=9;SAVE.st.lv=9;assert.ok(!Strategy.paradoxOpen());
  SAVE.paradox=1;assert.ok(Strategy.paradoxOpen());SAVE.paradox=0;
  memory.set('hallowgate.paradox',JSON.stringify({cfg:{paradox:true},towers:[],wave:6}));
  assert.ok(Strategy.paradoxOpen());memory.delete('hallowgate.paradox');
  Strategy.journal().clears.push(9);assert.ok(Strategy.paradoxOpen());
  clash('angel');lastFight();attackDuel();
  const d=G.duel;phaseTick(d,4);assert.equal(d.zones.length,0);
  d.foe=d.max*.5;phaseTick(d,3);assert.equal(d.stage,2);
  assert.ok(riftCue(d));assert.ok(saveRun());reload();
  assert.deepEqual(G.duel.zones,d.zones);
  for(let shift=1;shift<=4;shift++){
    d.zones=[];d.stage=0;d.shift=shift;phaseTick(d,2);
    assert.equal(d.zones.length,[1,3,2,3][shift-1]);
    assert.ok(d.zones.every(z=>z.rift===shift&&z.t>1&&z.dmg>0));
  }
  console.log('Passed ten-island finale access, legacy finale saves and phase warnings');
}
{
  reset();const h=G.cfg.hero;
  assert.equal(Gifts.choose(h,0,'edge'),false);Hero.gain(4180);
  assert.equal(Gifts.remaining(h),4);
  assert.equal(Gifts.choose(h,0,'renew'),false);
  for(const [i,key] of ['edge','fleet','spark','nova'].entries()){
    assert.ok(Gifts.choose(h,i,key));assert.ok(Gifts.has(key));
  }
  assert.equal(Gifts.remaining(h),0);
  for(const [i,key] of ['spring','bounty','guard','renew'].entries()){
    assert.ok(Gifts.choose(h,i,key));assert.ok(Gifts.has(key));
  }
  assert.ok(!Gifts.has('edge'));G.cfg.weekly={};assert.ok(!Gifts.has('guard'));delete G.cfg.weekly;
  G.lives=G.maxHp*.5;const money=G.gold;G.wave=1;finishWave();
  assert.ok(G.lives>=G.maxHp*.64-1e-6);assert.equal(G.gold-money,68);
  lastFight();assert.equal(G.duel.me.guard,2);
  assert.match(Teams.pairsPanel(),/Dawn Chorus/);
  console.log('Passed talent unlocks, free switches, battle bonuses and fixed mode isolation');
}
{
  assert.deepEqual(Object.keys(PetCall.actions).sort(),Object.keys(PETS).sort());
  for(const k of Object.keys(PETS)){
    reset();SAVE.pets[k]=1;SAVE.pet=k;SAVE.bond={[k]:{xp:180}};
    G.cfg.pet=k;G.cfg.petLevel=3;assert.ok(!PetCall.ready());G.cfg.petLevel=4;
    sendWave();until(()=>G.enemies.length);const e=G.enemies[0];
    e.d=75;e.armor=5;G.mir[0]=12;G.lives-=200;
    assert.ok(PetCall.cast(),k);assert.equal(G.petWait,24);assert.ok(!PetCall.cast());
    assert.ok(({ray:e.d<75,drake:G.lives>G.maxHp-200,horn:e.armor<5,moth:e.burnT>0,
      hare:e.stun>0,owl:e.petMark>0,wisp:G.mir[0]<12})[k]);
    reload();assert.equal(G.petWait,24);assert.ok(!PetCall.cast());
    G.enemies=[];G.queue=[];lastFight();attackDuel();const d=G.duel;
    d.hp-=40;d.charge=0;const hp=d.hp,foe=d.foe;
    assert.ok(PetCall.cast(d),k);assert.equal(d.petWait,18);assert.ok(!PetCall.cast(d));
    assert.ok(({ray:d.me.guard>0,drake:d.hp>hp,horn:d.foe<foe,moth:d.fire>0,hare:d.it.st==='stun',
      owl:d.me.counter>0,wisp:d.charge>0})[k],k);
    for(const mode of ['daily','tower','weekly','sandbox','raid']){
      G.cfg[mode]=true;assert.ok(!PetCall.ready(d));delete G.cfg[mode];
    }
  }
  console.log('Passed all seven evolved pet commands in defense and duels, cooldown saves and exclusions');
}
{
  reset();fresh({cfg:Object.assign(newCfg(),{endless:true,level:10})});G.live=true;
  for(const mode of ['clock','field']){
    const rules=[1,2,3,4].map(w=>waveRule(mode,w)[0]);assert.equal(new Set(rules).size,4);
  }
  G.wave=4;const ahead=forecast();assert.match(ahead,/Boss escort/);
  assert.ok(planWave(5).queue.some(e=>e.type==='boss'));assert.ok(saveRun());reload();
  assert.equal(forecast(),ahead);sendWave();assert.equal(G.wave,5);
  reset();G.menu=true;startQuick({mode:'endless',side:'angel',hero:SAVE.hero,boss:'boss',asBoss:false,diff:'normal'});
  const d=G.duel;attackDuel();d.round=5;deployField(d,null);d.field.raidAt=0;
  fieldTick(d,.01);assert.equal(d.zones.length,5);assert.equal(d.zones[4].span,1.85);
  d.field.rule='Drums';fieldRally(d);assert.equal(d.field.rally,12);
  leaveQuick();console.log('Passed seeded Endless rules, restored Clock forecasts and elite crossfire');
}

// Cosmetic choices are independent from the active pet and its powers.
{
  reset();
  const keys=Object.keys(PETS),styles=['nebula','koi','tiger','blossom','surf'];
  assert.equal(keys.length,7);assert.deepEqual(Object.keys(PetSkins.styles),styles);
  assert.equal(new Set(styles.map(PetSkins.name)).size,5);
  assert.ok(!PetSkins.equip('ghost','tiger'));
  for(const id of keys){
    assert.deepEqual(PetSkins.options(id),['',...styles]);
    assert.ok(!PetSkins.equip(id,'koi'));
    SAVE.pets[id]=1;
    for(const bad of ['royal','gold','wild','nope','constructor',undefined])assert.ok(!PetSkins.equip(id,bad));
  }
  SAVE.pet='owl';SAVE.coats=['royal','gold'];SAVE.bond={};
  const coins=SAVE.coins;
  assert.deepEqual(PetSkins.options('horn'),['',...styles,'royal','gold']);
  assert.ok(!PetSkins.equip('owl','gold'));
  for(const id of keys){
    SAVE.bond[id]={xp:180};
    for(const style of styles){
      assert.ok(PetSkins.equip(id,style));
      for(const path of ['a','a1','a2','b','b1','b2']){
        assert.ok(Lodge.choose(id,path));
        assert.equal(petPathOf(id),path);
        assert.equal(PetSkins.selected(id),style);
        assert.equal(Lodge.xp(id),180);
      }
    }
  }
  assert.equal(SAVE.coins,coins);assert.equal(SAVE.pet,'owl');
  assert.ok(PetSkins.equip('horn','royal'));assert.equal(SAVE.coat,'royal');
  const write=localStorage.setItem;
  try{
    localStorage.setItem=()=>{throw Error('Full');};
    assert.ok(!PetSkins.equip('horn','koi'));assert.equal(PetSkins.selected('horn'),'royal');
    assert.ok(!PetSkins.equip('owl',''));assert.equal(PetSkins.selected('owl'),'surf');
  }finally{localStorage.setItem=write;}
  G.cfg.sandbox=true;assert.ok(!PetSkins.equip('horn','koi'));G.cfg.sandbox=false;
  const before=JSON.stringify(G.cfg);
  assert.ok(PetSkins.equip('horn','koi'));assert.equal(SAVE.coat,'');
  assert.ok(PetSkins.equip('owl',''));assert.equal(PetSkins.selected('owl'),'');
  assert.equal(PetSkins.selected('horn'),'koi');assert.equal(PetSkins.selected('moth'),'surf');
  assert.equal(JSON.stringify(G.cfg),before);
  console.log('Passed five skins on all seven pets and 42 branches, reward locks and failed writes');
}

// Gear belongs to its wearer. Claiming a slot never charges twice.
{
  reset();SAVE.pets={owl:1,ray:1};SAVE.pet='ray';SAVE.coins=650;fresh({cfg:newCfg()});G.live=true;
  const v=SAVE.voyage,k=SAVE.hero,base=Clash.begin(0).a,rate=Lodge.threshold(),p=Field.power(G.fighter);
  assert.equal(Voyage.trial('moth'),null);
  for(const a of ['saber','cloak','boot'])assert.ok(Voyage.wear(k,a));
  assert.equal(Field.power(G.fighter),p*1.08);
  assert.ok(!Voyage.wear('moth','bell')&&!Voyage.wear('ray','cloak')&&!Voyage.wear(k,'sun')&&!Voyage.wear(k,'bell'));
  assert.ok(Voyage.wear('ray','braid')&&Voyage.wear('ray','wrap')&&Voyage.wear('ray','bell'));
  assert.equal(Lodge.threshold(),rate-1);
  assert.ok(Voyage.wear('ray','fang'));assert.ok(!Voyage.has('ray','braid'));assert.equal(SAVE.coins,480);
  assert.ok(Voyage.wear('owl','fang'));assert.equal(SAVE.coins,480);
  assert.ok(Voyage.wear('owl','fang'));assert.ok(Voyage.has('ray','fang')&&!Voyage.has('owl','fang'));
  const a=Clash.begin(0).a;assert.equal(a.max,Math.round(base.max*1.1));assert.equal(a.pow,base.pow*1.16);
  spawn('imp',0);const e=G.enemies.at(-1);e.hp=1000;hurt(e,100,'pet');assert.equal(e.hp,884);
  for(const flag of ['weekly','daily','tower','raid','sandbox']){
    G.cfg[flag]=true;assert.equal(Voyage.power(),1);assert.equal(Voyage.attack(),1);assert.equal(Lodge.threshold(),rate);G.cfg[flag]=false;
  }
  SAVE.coins=1;assert.ok(!Voyage.wear('ray','hour'));assert.ok(Voyage.pet('bell'));
  const put=localStorage.setItem;
  try{SAVE.coins=200;localStorage.setItem=()=>{throw Error('full')};assert.ok(!Voyage.wear('ray','hour'));}
  finally{localStorage.setItem=put;}
  assert.equal(SAVE.coins,200);assert.ok(!Voyage.owned('hour')&&Voyage.pet('bell'));assert.ok(store());
}
console.log('Passed hero and pet equipment, shared unlocks, slot swaps, restricted modes and failed purchases');
// Try every trial with ordinary movement and attacks, no forced victory.
{
  reset();const league=JSON.stringify(SAVE.league),coins=SAVE.coins,I=Field.input[0];
  SAVE.pets=Object.fromEntries(Voyage.pets.map(k=>[k,1]));SAVE.pet='ray';
  const lost=Voyage.trial('ray');lost.limit=.01;lost.wait=0;Clash.tick(lost,.04);
  assert.ok(lost.over&&!lost.won&&!SAVE.voyage.medals.length);
  for(const k of Voyage.pets){
    assert.ok(!PetSkins.equip(k,'legend'));assert.ok(Voyage.wear(k,'braid')&&Voyage.wear(k,'wrap'));
    const q=Voyage.trial(k),A=q.a,B=q.b;assert.equal(A.k,k);assert.equal(A.lv,B.lv);
    practiceReturn={game:G};G.cfg.sandbox=true;G.clash=q;
    for(let i=0;i<5400&&!q.over;i++){
      const m=B.mark,d=Math.hypot(A.x-B.x,A.z-B.z);I.x=I.z=0;
      if(m||d>60){const w=m?(m.strip?m.a+1.57:Math.atan2(A.z-m.z,A.x-m.x)):Math.atan2(B.z-A.z,B.x-A.x);I.x=Math.cos(w);I.z=Math.sin(w);}
      for(const j of [2,3,1,0])if((j!==2||A.hp<A.max*.72)&&(j!==0||d<80)&&Clash.choose(q,j))break;
      Clash.tick(q,1/30);
    }
    I.x=I.z=0;
    assert.ok(q.over&&q.won,k+' trial, hp '+A.hp+' vs '+B.hp);
    assert.ok(JSON.parse(memory.get('hallowgate.save')).voyage.medals.includes(k));
    G.cfg.sandbox=false;G.clash=null;practiceReturn=null;
    assert.ok(PetSkins.equip(k,'legend'));Voyage.medal(q);
  }
  assert.equal(SAVE.voyage.medals.length,7);assert.equal(SAVE.coins,coins);assert.equal(JSON.stringify(SAVE.league),league);
}
console.log('Passed seven real-time Pet Trials, timeouts, repeated medals, Legendary skins and league isolation');
{
  reset();assert.ok(!Voyage.decorate(1,'cup')&&!Voyage.decorate(8,'inn')&&Voyage.decorate(1,'tree'));
  assert.equal(Voyage.trip('reef'),null);assert.equal(Voyage.trip('vault'),null);assert.ok(!Voyage.world('crown'));
  saveRun();const raw=memory.get('hallowgate.run'),coins=SAVE.coins;practiceReturn={game:G};
  const visit=k=>{
    const s=Voyage.trip(k);assert.ok(s);
    fresh({cfg:{...newCfg(),secret:true,sandbox:true,quick:{mode:'secret'},level:s.level},towers:[]});
    G.live=true;G.secret=s;Field.free(G.fighter);return s;
  };
  const move=p=>{G.fighter.x=SP.x+p.x;G.fighter.y=SP.y+p.y;Secret.step(.03);};
  const clear=k=>{
    const s=visit(k);move(s.cache);assert.ok(!s.opened);
    for(const p of s.nodes)move(p);
    if(s.need){move(s.cache);assert.ok(!s.opened);}
    for(const e of s.foes.slice(0,s.need)){
      move(e);for(let i=0;i<5&&e.life;i++){G.fighter.cd=0;Secret.act('strike',G.fighter);}
      assert.equal(e.life,0);
    }
    move(s.cache);assert.ok(s.opened&&s.prize);const c=SAVE.coins;move(s.cache);assert.equal(SAVE.coins,c);
  };
  let s=visit('trail');for(const p of s.clues)move(p);
  assert.ok(Voyage.available('reef')&&Voyage.available('vault'));
  assert.ok(JSON.parse(memory.get('hallowgate.save')).voyage.wins.includes('east'));
  const e=s.foes[0];move(e);e.wind=.01;Secret.act('dodge',G.fighter);Secret.step(.03);assert.equal(s.hp,s.max);
  e.wind=.01;G.fighter.evade=0;Secret.step(.03);assert.equal(s.hp,s.max-1);
  clear('trail');clear('trail');assert.equal(SAVE.coins,coins+110);
  clear('reef');clear('vault');assert.equal(SAVE.coins,coins+330);
  s=visit('event');s.limit=.01;Secret.step(.03);assert.ok(s.failed&&!Voyage.eventWon());
  clear('event');clear('event');assert.ok(Voyage.eventWon());assert.equal(SAVE.coins,coins+510);
  assert.ok(Voyage.owned('heart')&&Voyage.owned('mail')&&Voyage.owned('star'));
  assert.equal(visit('trail').max,5);assert.equal(memory.get('hallowgate.run'),raw);
  G=practiceReturn.game;practiceReturn=null;SAVE.pets={owl:1};assert.ok(PetSkins.equip('owl',Voyage.season()));
  assert.ok(Voyage.wear(SAVE.hero,'heart'));assert.equal(Voyage.trip('trail').max,6);
  console.log('Passed Windpost charts, both secret routes, sentries, dodging, festival deadline, treasure and companion rewards');
  for(const k of ['titan','shoal','leviathan','crown']){
    const held=G;held.menu=true;const amount=SAVE.coins;
    assert.ok(Beasts.start(Voyage.world(k)));const d=G.duel;
    for(let i=0;i<400&&d.phase!=='fight';i++){duelTick(.05);duelAction('begin');}
    assert.equal(d.phase,'fight');assert.equal(d.beast.stage,1);
    const stages=new Set(),rifts=new Set();
    for(let i=0;i<7200&&d.phase==='fight';i++){
      duelBot(d);duelTick(1/60);stages.add(d.beast.stage);
      for(const z of d.zones)if(z.rift)rifts.add(z.rift);
    }
    assert.deepEqual([...stages],[1,2,3]);assert.ok(rifts.has(2)&&rifts.has(3));
    assert.ok(d.won);duelVerdict(d,true);assert.equal(SAVE.coins,amount+250);assert.ok(Voyage.owned(Voyage.bosses[k][7]));
    assert.ok(JSON.parse(memory.get('hallowgate.save')).voyage.wins.includes(k));
    leaveQuick();assert.equal(G,held);assert.equal(memory.get('hallowgate.run'),raw);assert.ok(Voyage.decorate(2,'cup'));
  }
}
console.log('Passed all world boss gates, phase changes, rifts, one-time gear and exact campaign restoration');
{
  for(const role of Object.keys(Fusion.core)){
    reset();const a=G.towers[0],t=TKEYS.find(id=>Teams.role[T[id].kind]===role);
    const b=mkTower(t,7,6,[3,3],560,[1,0]);G.towers.push(b);G.sel=a;
    assert.ok(!Fusion.join(a.id,b.id));a.up[0]=a.up[1]=3;a.fork=[0,1];recalc();const dmg=a.s.dmg,spent=a.spent+b.spent;
    G.active=true;assert.ok(!Fusion.join(a.id,b.id));G.active=false;
    assert.ok(Fusion.join(a.id,b.id));assert.equal(a.fusion,role);assert.equal(a.spent,spent);assert.equal(G.towers.length,1);
    assert.equal(a.s.dmg,dmg*1.25);assert.ok(!Fusion.join(a.id,b.id));reload();
    const f=G.towers[0];assert.equal(f.fusion,role);assert.equal(f.fuseT,1);assert.equal(f.spent,spent);
    spawn('brute',0);const e=G.enemies.at(-1);e.x=f.x;e.y=f.y;e.hp=50000;G.active=true;f.fuseT=0;Teams.tick(.03);
    assert.ok(e.hp<50000&&f.fuseT===5);if(role==='blaster')assert.ok(e.burn>0);
    if(role==='helper')assert.ok(e.stun>0);
  }
}
console.log('Passed all four fusion weapons, between-wave restrictions, combined value and cooldown restoration');

// Compare mechanics separately from labels. Never use tower names, colors or prices as evidence.
{
  const names=new Set(),moves=new Set(),effects=new Set(),trees=new Set(),finishes=new Set();
  const stage=(id,t)=>{
    reset();SAVE.kept=orderOfSides.slice();chooseFaction(id);fresh({cfg:newCfg()});G.live=true;
    G.gold=50000;G.towers=[mkTower(t,6,6)];G.sel=G.towers[0];recalc();return G.sel;
  };
  const targets=(tw,boss=false)=>{
    G.enemies=[];G.fx=[];G.pops=[];G.lives=G.maxHp-50;
    for(let i=0;i<5;i++){
      spawn(i===4&&boss?'boss':'fiend',0);
      if(G.enemies.at(-1).petOf)G.enemies.pop();
      const e=G.enemies.at(-1);
      e.max=50000;e.hp=50000-i*5000;e.spd=40+5*i;e.armor=10+i;
      e.R={total:220,sx:tw.x-145,sy:tw.y,ang:0};e.d=boss?110+i*12:110-i*12;
      Object.assign(e,posAt(e.R,e.d));
    }
  };
  const trigger=tw=>{
    targets(tw,true);G.active=true;tw.artCd=0;
    TowerArts.tick(tw,1/60);
    assert.ok(tw.artCd>=4&&tw.artCd<=6);
    assert.ok(G.enemies.some(e=>e.hp<50000-G.enemies.indexOf(e)*5000));
    assert.ok(G.enemies.every(e=>Number.isFinite(e.hp)&&Number.isFinite(e.d)&&e.d>=0&&e.armor>=0));
    assert.equal(G.enemies.at(-1).d,158,'boss cannot be pushed or rewound');
    G.active=false;
  };
  const canonical=o=>JSON.stringify(Object.entries(o).sort(([x],[y])=>x.localeCompare(y)));
  for(const id of orderOfSides){
    stage(id,'archer');
    for(const t of TKEYS){
      const tw=mkTower(t,6,6);G.towers=[tw];recalc();
      const art=TowerArts.book(t,id),tree=paths(t);
      assert.ok(TowerArts.card(t,id,tw.s).includes(art.name));
      assert.ok(!TowerArts.guide(t,id).match(/undefined|NaN/));
      names.add(art.name);moves.add([art.aim,art.count,art.tech,art.text].join());
      assert.equal(tree.length,8);
      trees.add(tree.map(p=>p.tiers.map(q=>q[2]).join('/')).join('|'));
      assert.equal(new Set(tree.map(p=>p.power)).size,8);
      trigger(tw);
      // Every Armory model must have the same parts as the purchased tower.
      const routes=[0,1].map(r=>TowerTree.routes(t,id,r)),looks=new Set(),keys=new Set();
      for(const line of routes)assert.equal(line.length,7);
      for(const first of [null,...routes[0]])for(const second of [null,...routes[1]]){
        const model=TowerTree.preview(t,[first?.path,second?.path]);
        const pieces=TowerTree.appearance(model,id);
        assert.equal(pieces.length,Number(!!first)+Number(!!second));
        looks.add(JSON.stringify(pieces));keys.add(TowerTree.lookKey(model));
      }
      assert.equal(looks.size,64);assert.equal(keys.size,64);
      const builds=new Set(),specialties=new Map();
      assert.deepEqual(TowerTree.options(tw).map(o=>o.p),[0,1]);
      assert.equal((TowerTree.guide(t,id).match(/class="treeLeaf"/g)||[]).length,8);
      for(const [i,p] of tree.entries()){
        assert.equal(p.tiers.length,3);
        const steps=[],sample={rate:1,aura:10,slow:1,income:10,dmg:10,burn:10,range:10,chill:1,crit:0,ward:0};
        // Exercise the three functions against the same representative input
        // for every branch, separately from the full live stat calculation.
        const check=mkTower(t,6,6);G.towers=[check];recalc();
        const route=[i%2,i%4,i];
        for(const [j,slot] of route.entries()){
          const q=tree[slot].tiers[j],options=TowerTree.options(check).filter(o=>o.root===i%2);
          assert.equal(options.length,j===0?1:2);
          const choice=options.find(o=>o.p===slot);
          assert.equal(choice.rank,j);
          const before=canonical(check.s);TowerTree.take(check,choice);recalc();
          const routeNow=route.slice(0,j+1),sampleBuild=[];
          sampleBuild[i%2]=routeNow;
          const expected=TowerTree.preview(t,sampleBuild);
          assert.equal(TowerTree.lookKey(expected),TowerTree.lookKey(check));
          assert.deepEqual(TowerTree.appearance(check,id),[{
            root:i%2,depth:j+1,alt:j>=1&&route[1]>=2,power:j===2?p.power:null
          }]);
          if(j===1)specialties.set(slot,canonical(check.s));
          assert.notEqual(canonical(check.s),before,id+' '+t+' path '+i+' tier '+j);
          for(const v of Object.values(check.s))if(typeof v==='number')assert.ok(Number.isFinite(v),id+' '+t+' tier '+j);
          q[3](sample);
          steps.push(canonical(sample));
        }
        assert.deepEqual(TowerTree.steps(check,i%2),route);
        assert.deepEqual(TowerTree.earned(check),[i]);
        builds.add(canonical(check.s));
        assert.ok(check.s['art_'+p.power]);
        effects.add(steps.join('|')+art.tech);
        finishes.add(p.power);trigger(check);
      }
      assert.equal(builds.size,8,t+' '+id+' finishers');
      assert.notEqual(specialties.get(0),specialties.get(2));
      assert.notEqual(specialties.get(1),specialties.get(3));
    }
    // Open the same slot, actually buy a path, save the live timer and load it again.
    const a=stage(id,'archer');upgrade(0);upgrade(0);upgrade(0);
    const p=paths('archer')[0];assert.ok(a.s['art_'+p.power]);
    sendWave();targets(a);a.artCd=0;step(1/60);assert.ok(a.artCd>4);
    const left=a.artCd,first=G.enemies[0];
    if(id==='angel')assert.equal(G.lives,G.maxHp-42);
    if(id==='warrior')assert.ok(first.d<110);
    if(id==='deep')assert.equal(first.armor,7);
    if(id==='tideborn')assert.ok(first.soaked>0);
    if(id==='devil')assert.ok(first.burnT>0);
    if(id==='timekeeper')assert.ok(first.d<90);
    if(id==='starfarer')assert.ok(first.floatT>0);
    if(id==='cyborg')assert.ok(first.disarm>0);
    saveRun();reload();assert.equal(G.towers[0].artCd,left);
    assert.ok(G.towers[0].s['art_'+p.power]);assert.deepEqual(paths('archer')[0].name,p.name);
    G.towers[0].off=G.towers[0].jammed=2;step(1/30);assert.equal(G.towers[0].artCd,left);
    SAVE.faction=id==='tideborn'?'timekeeper':'tideborn';SAVE.side=BANDS[SAVE.faction].kit;
    G.menu=true;recalc();assert.equal(paths('archer')[0].name,p.name);
    assert.notEqual(paths('archer',factionOf(SAVE))[0].name,p.name);
  }
  assert.equal(names.size,400);assert.equal(moves.size,400);assert.equal(trees.size,400);
  assert.equal(effects.size,3200);assert.equal(finishes.size,25);
  // Exercise real buttons, keyboard navigation and purchases. A stale button
  // cannot buy another rank, even when both ranks share the same slot number.
  for(const id of orderOfSides){
    const a=stage(id,'archer'),choices=()=>TowerTree.options(G.sel).map(o=>o.p);
    G.cfg.boon={};const startGold=G.gold;
    assert.deepEqual(choices(),[0,1]);
    upgrade(2);upgrade(4);upgrade(7);assert.equal(G.gold,startGold);
    G.gold=0;upgrade(0);assert.equal(a.spent,T.archer.cost);
    G.gold=startGold;
    const click='branch-'+a.id+'-0-0';
    assert.ok(TowerTree.panel(a).includes(click));act(click);act(click);
    assert.deepEqual(TowerTree.steps(a,0),[0]);assert.equal(G.gold,startGold-tcost(a.t,0,0));
    assert.deepEqual(choices(),[0,2,1]);upgradeKey('w');
    assert.deepEqual(TowerTree.steps(a,0),[0,2]);assert.deepEqual(choices(),[2,6,1]);
    const remaining=G.gold;upgrade(0);upgrade(4);assert.equal(G.gold,remaining);
    const initialLook=TowerTree.appearance(a,id);
    assert.ok(saveRun(true));upgrade(2);assert.deepEqual(TowerTree.earned(a),[2]);
    G.menu=true;assert.ok(loadManual());G.menu=G.paused=false;G.sel=G.towers[0];
    assert.deepEqual(choices(),[2,6,1]);assert.equal(G.gold,remaining);
    assert.deepEqual(TowerTree.appearance(G.sel,id),initialLook);
    upgrade(6);upgrade(1);upgrade(3);upgrade(7);assert.deepEqual(choices(),[]);
    assert.deepEqual(TowerTree.earned(G.sel),[6,7]);
    const panel=TowerTree.panel(G.sel);
    for(const i of [6,7])assert.ok(panel.includes(paths('archer')[i].tiers[2][2]));
    const spent=G.sel.spent;upgrade(2);assert.equal(G.sel.spent,spent);
    const two=TowerTree.lookKey(G.sel);
    G.cfg.boon.design=1;assert.deepEqual(choices(),[2,3]);upgradeKey('q');
    assert.notEqual(TowerTree.lookKey(G.sel),two);
    const full=TowerTree.appearance(G.sel,id);
    assert.deepEqual(full.map(p=>p.power),[6,7,2].map(p=>paths('archer',id)[p].power));
    assert.deepEqual(choices(),[]);const saved=canonical(G.sel.s);
    assert.equal(G.sel.spent,spent+tcost('archer',2,2));reload();G.sel=G.towers[0];
    assert.deepEqual(TowerTree.earned(G.sel),[6,7,2]);assert.equal(canonical(G.sel.s),saved);
    assert.deepEqual(TowerTree.appearance(G.sel,id),full);
    assert.deepEqual(choices(),[]);
    const gold=G.gold,refund=Math.floor(G.sel.spent*.8);sell();assert.equal(G.gold,gold+refund);
  }
  // A pre-tree build can already own both finishers of one specialty.
  const paired=stage('tideborn','archer');paired.up=[3,2,0,0,3,0,0,0];
  G.cfg.boon={};G.sel=paired;recalc();
  assert.deepEqual(TowerTree.options(paired),[]);
  assert.ok(TowerTree.panel(paired).includes('Finisher limit reached'));
  G.cfg.boon.design=1;assert.deepEqual(TowerTree.options(paired).map(o=>o.p),[1,5]);
  upgrade(5);assert.deepEqual(TowerTree.earned(paired),[0,5,4]);
  assert.deepEqual(TowerTree.options(paired),[]);
  console.log('Passed locked branches, keyboard and touch purchases, save recovery, Grand Design and refunds');
  // A manually resumed v1.50 battle already has purchased upgrades but no spell timers.
  const older=stage('tideborn','archer');older.up[0]=3;older.up[2]=2;recalc();
  const original=JSON.parse(JSON.stringify(runData()));
  assert.equal(original.battle.timers[0].artCd,undefined);
  fresh(original);G.live=true;const loaded=G.towers[0];
  assert.equal(loaded.s.art_push,true);assert.equal(loaded.s.artSkill,.12);
  G.active=true;targets(loaded);TowerArts.tick(loaded,.25);assert.equal(loaded.artCd,1.25);
  TowerArts.tick(loaded,1.26);assert.equal(loaded.artCd,5.75);
  assert.ok(G.enemies[0].d<110&&G.enemies[0].soaked>0);
  const before=G.enemies[0].hp;
  assert.ok(saveRun(true));fresh(JSON.parse(localStorage.getItem(manualKey)));G.live=true;
  assert.equal(G.towers[0].artCd,5.75);assert.equal(G.enemies[0].hp,before);
  TowerArts.tick(G.towers[0],.5);assert.equal(G.enemies[0].hp,before);
  assert.deepEqual(TowerTree.appearance(loaded,'tideborn'),[{root:0,depth:3,alt:false,power:'push'}]);
  console.log('Passed 64 tower appearances for each of 400 variants, saved specialties and Grand Design');
  console.log('Passed both roots, both forks and all eight distinct builds on 400 tower variants');
  console.log('Passed all eight side effects, boss protections, disabled towers and mid-cast saves');
}
`;
new Function("document","localStorage","memory","console","assert",setup+rules+common+tests)(document,localStorage,memory,console,require('node:assert/strict'));

// Boot the real profile loader twice, including a save made before Mastery.
const bootProfile=new Function('document','localStorage','memory','console','assert',
  setup+rules+';return {SAVE,Mastery,Hero,Lodge,Strategy,store,sideOpen,factionOf,PetSkins,Voyage};');
const boot=()=>bootProfile(document,localStorage,memory,console,require('node:assert/strict'));
const assert=require('node:assert/strict');
memory.clear();
memory.set('hallowgate.save',JSON.stringify({owned:{archer:5},heroXP:{aldric:1080},hero:'aldric',
  pets:{owl:1},pet:'owl',bond:{owl:{xp:40}},st:{waves:28,raids:1},coins:73,
  journal:{clears:[0,1],bonus:[0,1],titles:[],learned:[1,0,0]}}));
const legacy=boot();
assert.equal(legacy.Hero.level('aldric'),10);assert.equal(legacy.Lodge.rank('owl'),5);
assert.equal(legacy.SAVE.owned.archer,5);assert.equal(legacy.Strategy.points(),2);
assert.equal(legacy.Mastery.level('rank'),5);
legacy.SAVE.heroXP.aldric=4180;legacy.SAVE.bond.owl.xp=180;
legacy.SAVE.mastery.xp['fighter.fallen']=108;legacy.SAVE.mastery.claimed=1;
legacy.SAVE.talents={aldric:['edge','bounty','spark','renew'],mira:['unknown']};legacy.store();
const restored=boot();
assert.deepEqual(restored.SAVE.talents,{aldric:['edge','bounty','spark','renew']});
assert.equal(restored.Hero.level('aldric'),20);assert.equal(restored.Lodge.rank('owl'),10);
assert.equal(restored.Mastery.level('fighter.fallen'),10);
assert.equal(restored.SAVE.coins,73);assert.ok(!restored.Mastery.due());
console.log('Passed full profile reload with old stars, XP, bond, skills and claimed rewards');

// Players who earned a side but never fought with it have no win on that side.
// Compare every old campaign milestone and reload again after saving in v1.50.
{
  const old=['angel','warrior','timekeeper','deep','tideborn','devil','starfarer','cyborg'];
  for(let i=0;i<old.length;i++){
    const id=old[i],kit={deep:'warrior',timekeeper:'warrior',tideborn:'angel',starfarer:'cyborg'}[id];
    memory.clear();
    memory.set('hallowgate.save',JSON.stringify({
      sidePath:2,owned:{archer:3},side:kit||id,faction:kit?id:null,wins:Object.fromEntries(old.slice(0,i).map(k=>[k,1])),
      fieldNotes:{tideborn:{imp:11}},mastery:{xp:{'side.tideborn':22}},coins:251
    }));
    let profile=boot();
    for(let j=0;j<2;j++){
      assert.equal(profile.SAVE.sidePath,3);assert.equal(profile.factionOf(profile.SAVE),id);
      for(const k of old.slice(0,i+1))assert.ok(profile.sideOpen(k),id+' lost '+k);
      assert.equal(profile.SAVE.coins,251);assert.equal(profile.SAVE.fieldNotes.tideborn.imp,11);
      assert.equal(profile.Mastery.level('side.tideborn'),4);
      assert.ok(profile.store());profile=boot();
    }
  }
  memory.set('hallowgate.save',JSON.stringify({sidePath:3,owned:{archer:1},wins:{angel:1,warrior:1}}));
  const fresh=boot();assert.ok(fresh.sideOpen('deep'));assert.ok(!fresh.sideOpen('timekeeper'));
  console.log('Passed v1.48 and v1.49 migration for every side without granting early Timekeepers to new players');
}

// Reload a real pre-skins profile and keep earned Spikey colors when changing outfits.
{
  memory.clear();
  memory.set('hallowgate.save',JSON.stringify({owned:{archer:1},pets:{horn:1,owl:1},pet:'owl',
    bond:{horn:{xp:180,path:'b2'}},coats:['royal','gold'],coat:'royal',coins:54}));
  let p=boot();
  assert.equal(p.PetSkins.selected('horn'),'royal');
  assert.deepEqual(p.SAVE.petSkins,{});
  assert.ok(p.PetSkins.equip('owl','blossom'));assert.ok(p.PetSkins.equip('horn','tiger'));
  p=boot();
  assert.equal(p.PetSkins.selected('owl'),'blossom');assert.equal(p.PetSkins.selected('horn'),'tiger');
  assert.equal(p.SAVE.pet,'owl');assert.equal(p.SAVE.coins,54);
  assert.deepEqual(p.SAVE.bond.horn,{xp:180,path:'b2'});
  assert.deepEqual(p.SAVE.coats,['royal','gold']);assert.ok(p.PetSkins.equip('horn','gold'));
  p=boot();
  assert.equal(p.PetSkins.selected('horn'),'gold');assert.deepEqual(p.SAVE.petSkins,{owl:'blossom'});
  p.SAVE.petSkins={drake:'surf',owl:'gold',horn:'missing',ghost:'koi'};p.store();
  p=boot();assert.deepEqual(p.SAVE.petSkins,{});assert.equal(p.PetSkins.selected('horn'),'gold');
  assert.ok(p.PetSkins.equip('horn',''));assert.equal(boot().PetSkins.selected('horn'),'');
  console.log('Passed pet skin migration, independent profile reload and original color restoration');
}

{
  memory.clear();const blank=boot();assert.deepEqual(blank.SAVE.voyage.home,Array(4).fill('empty'));
  memory.set('hallowgate.save',JSON.stringify({owned:{archer:1},pets:{owl:1,ray:1},pet:'owl',guide:{fight:1},
    voyage:{medals:['owl','owl','bogus'],spirits:['winter','bad'],spirit:'winter',bag:['fang','rune'],wins:['trail','ghost'],
      home:['pool','inn','cup','constructor'],dress:{owl:['fang','wrap','sun','bell','hour'],ray:['rune'],evil:['saber']}},
    petSkins:{owl:'legend',ray:'legend'}}));
  let p=boot();assert.ok(p.store());p=boot();const v=p.SAVE.voyage;
  assert.deepEqual(v.medals,['owl']);assert.equal(p.PetSkins.selected('owl'),'legend');assert.equal(p.PetSkins.selected('ray'),'');
  assert.deepEqual(v.home,['pool','inn','empty','empty']);assert.deepEqual(v.dress,{owl:['fang','wrap','bell']});
  assert.deepEqual(v.wins,['trail']);assert.equal(v.spirit,'winter');assert.ok(p.SAVE.guide.fight);
}
console.log('Passed adventure profile migration, saved gear and locked cosmetic filtering');

// Render every real menu body with the station camera and canvas stubbed.
memory.clear();
const tabRules=[
 setup.replace('renderMenu=noop,','').replace('openStation=noop','ART={pets:true},petFrame=noop,fsCan=noop,towerFrame=noop,showQuickSetup=noop,openTimeSettings=noop').replace('window={}', 'window={addEventListener:noop}'),
 rules,common,between('const KI=','// Only persist'),between('function openStation(','function closeCard()'),
 between('const STN=[','const HR='),between('const inForge=',';')+';',
 between('const Monsters=','document.addEventListener(\'input\',e=>{if(e.target.id!==\'forgeName'),
 between('function secretPanel()', "$('tripHud').addEventListener"),between('const Guide=','function endLesson(')
].join('\n');
new Function('document','localStorage','memory','console','assert',tabRules+`
  document.body.classList.toggle=noop;
  const target={querySelector:()=>target,focus:noop};$('menu').querySelector=()=>target;$('menu').classList.toggle=noop;
  const keys=Sections.groups.flatMap(([,tabs])=>Object.keys(tabs));
  assert.equal(new Set(keys).size,keys.length);assert.equal(Sections.groups.length,8);
  for(const side of orderOfSides){
    reset(side);G.menu=true;
    if(side!=='angel'){SAVE.pets={ray:1,horn:1};SAVE.pet='ray';}
    for(const id of keys){
      Sections.select(id);assert.equal(Sections.current(),id);
      const html=$('menu').innerHTML;
      assert.equal(html.split('aria-selected="true"').length,3,id);
      assert.ok(html.includes('aria-labelledby="nav-'+id+'"'),id);
      assert.ok(html.split('aria-labelledby="nav-'+id+'">')[1]?.length>50,side+' '+id);
      if(id==='learn')assert.ok(html.includes('data-chapter="save"'));
      if(id==='museum')assert.ok(html.includes('Play this version'));
      if(id==='petgear')assert.ok(html.includes(side==='angel'?'Open the Lodge':'Scout collar'));
    }
  }
  console.log('Passed '+keys.length+' menu tabs across all eight sides, including walkthrough and playable versions');
`)(document,localStorage,memory,console,require('node:assert/strict'));

// Exercise the material hooks without a browser or a WebGL context.
{
  class Material{constructor(options){Object.assign(this,options);}}
  class Mesh{
    constructor(geometry,material){Object.assign(this,{geometry,material,userData:{},children:[]});}
    add(child){this.children.push(child);}
  }
  class Rig extends Mesh{
    get isSkinnedMesh(){return true;}
    bind(skeleton,bindMatrix){Object.assign(this,{skeleton,bindMatrix});}
  }
  const art=new Function('THREE',`let QL=2;
    ${between('function paintedGround(map)','// Small-scale ambient occlusion')}
    ${between('const CEL_GL=','const lathe=')}
    return {paintedGround,celPaint};
  `)({Mesh,SkinnedMesh:Rig,MeshLambertMaterial:Material,MeshPhongMaterial:class extends Material{},BackSide:1});
  const shader=()=>({uniforms:{},vertexShader:'#include <defaultnormal_vertex>\n#include <project_vertex>',
    fragmentShader:'#include <shadowmap_pars_fragment>\nvoid main() {\n#include <envmap_fragment>\n}'});
  for(const metal of [true,false]){
    const sh=shader();
    art.celPaint.call({isMeshPhongMaterial:metal},sh);
    assert.ok(sh.vertexShader.includes('vNatN=transformedNormal'));
    assert.ok(sh.fragmentShader.includes('getShadowMask()')&&sh.fragmentShader.includes('outgoingLight=celLight('));
    assert.equal(sh.fragmentShader.split('#include <shadowmask_pars_fragment>').length,2);
    assert.doesNotMatch(sh.fragmentShader,/NaN|undefined/);
  }
  const arena=art.paintedGround(null),island=art.paintedGround({}),a=shader(),b=shader();
  arena.onBeforeCompile(a);island.onBeforeCompile(b);
  assert.equal(a.fragmentShader,b.fragmentShader);
  assert.match(a.fragmentShader,/float shade=castShade\(\)/);
  console.log('Passed shared cel lighting and arena shadow hooks');

  assert.doesNotMatch(source,/traceInk|userData\.inkM/,'models are drawn without black outlines');
  console.log('Passed clean models without outlines');
}

// Frontiers uses the real battle rules with no renderer or outside storage.
new Function('document','localStorage','memory','console','assert',setup+rules+common+`
{
  const f=Front,dt=1/30;
  dyn={children:[],add(){},remove(){}};
  reset();G.menu=true;const held=G;
  const original=JSON.stringify(runData());
  const old=f.read();assert.equal(old.land,1);assert.equal(old.wood,12);
  assert.deepEqual(f.read({custom:'fake',level:-20,weapon:-1,war:{side:-3,map:[99]}}),old);
  assert.ok(f.build(0,1));assert.ok(!f.build(0,2));assert.ok(f.build(1,0));assert.ok(!f.build(1,1));
  assert.ok(f.build(1,2));assert.equal(SAVE.front.wood,0);assert.ok(!f.build(2,0));
  assert.equal(f.create('vaults',0),null);
  assert.equal(f.create('war',0),null);assert.equal(f.create('war',5),null);
  const turn=(r,n)=>{for(let i=0;i<n;i++)f.tick(r,dt);};
  const cruise=f.create('fleet');cruise.paused=true;turn(cruise,120);assert.equal(cruise.clock,0);
  cruise.paused=false;
  for(let i=0;i<2400&&cruise.phase==='fight';i++){
    if(cruise.wave<3)f.action(cruise,'strike');
    if(cruise.zones.some(q=>q.t<.12)&&cruise.hero.roll<=0)f.action(cruise,'dodge');
    if(cruise.wave===3)f.action(cruise,'ult');
    f.tick(cruise,dt,{z:cruise.wave===3&&cruise.hero.z>1.7?-1:0});
  }
  assert.ok(cruise.won,'a fresh hero must be able to board and win');
  assert.equal(cruise.wave,3);assert.equal(cruise.tiles[31],0);assert.ok(cruise.hero.z<3.2);
  const funds=SAVE.coins;assert.equal(SAVE.front.wood,6);assert.equal(funds,405);
  f.finish(cruise,true);assert.equal(funds,SAVE.coins);assert.equal(f.badges().length,20);
  assert.ok(f.claim(5));assert.ok(!f.claim(5));assert.ok(!f.claim(18));assert.equal(SAVE.coins,funds+100);
  assert.equal(f.read(JSON.parse(memory.get('hallowgate.save')).front).honors,32);
  console.log('Passed settlement costs, fleet boarding, ship rewards and one-time achievement claims');

  const d=f.create('depths'),shapes=new Set();
  for(let room=1;room<=5;room++){
    assert.equal(d.room,room);assert.ok(!d.path.includes(undefined));
    shapes.add(d.tiles.join(''));assert.ok(d.tiles.every((k,i)=>k||d.path[i]<99));
    Object.assign(d.hero,f.spot(d.treasure.z*7+d.treasure.x));turn(d,1);assert.equal(d.gems,room*2);
    for(let i=0;i<4000&&d.phase==='fight';i++){
      if(d.power===100)f.action(d,'ult');
      if(d.zones.some(q=>q.t<.1&&Math.hypot(q.x-d.hero.x,q.z-d.hero.z)<q.rad))f.action(d,'dodge');
      f.tick(d,dt);
    }
    if(room<5){assert.equal(d.phase,'choose');f.choose(d,room===2?'well':'forge');}
  }
  assert.equal(shapes.size,5);assert.ok(d.won);assert.equal(SAVE.front.owned,3);
  for(let k=0;k<2;k++){
    const r=f.create('vaults',k);
    assert.equal(r.tiles[52],0,'the hero must start on solid ground');
    const answer=k?[3,1,2,0]:[0,2,1,3];
    for(const n of [(answer[0]+1)%4,...answer]){
      const i=f.runes[n];assert.equal(r.tiles[i],0);assert.ok(r.path[i]<99);
      Object.assign(r.hero,f.spot(i));turn(r,2);
    }
    assert.equal(r.step,4);
    for(let i=0;i<2200&&r.phase==='fight';i++){f.action(r,'ult');f.tick(r,dt);}
    assert.ok(r.won);
  }
  assert.equal(SAVE.front.vault,3);assert.ok(SAVE.front.owned&8);
  console.log('Passed randomized reachable rooms, chest loot, passage choices and both seal puzzles');

  const war=f.create('war',1);turn(war,2100);assert.ok(war.won);
  assert.equal(SAVE.front.war.map[1],0);assert.ok(f.canTake(2));
  f.finish(f.create('war',2),false);assert.notEqual(SAVE.front.war.map[1],0);
  for(let i=0;i<15;i++){
    const j=SAVE.front.war.map.findIndex((_,at)=>f.canTake(at));if(j<0)break;
    f.finish(f.create('war',j),true);
  }
  assert.equal(SAVE.front.united,1);assert.ok(SAVE.front.war.map.every(q=>q===0));
  assert.equal(G,held);assert.equal(JSON.stringify(runData()),original);
  console.log('Passed border defense, counterattack, unification and exact campaign isolation');

  const map=f.board();map.sky=2;map.boss=2;map.waves=[1,4,3];map.tiles[16]=4;
  const code=f.encode(map);assert.deepEqual(f.decode(code.toLowerCase()),map);
  for(const bad of ['','bad',code+'0',code.slice(0,-2)+'ZZ',code.replace('SB1','SB2'),' '.repeat(200)+code])assert.equal(f.decode(bad),null);
  const trap=f.board();trap.tiles.fill(1,7,14);assert.equal(f.encode(trap),'');assert.equal(f.create('maker',0,trap),null);
  const wealth=[SAVE.coins,SAVE.front.wood,SAVE.front.kills],match=f.create('maker',0,f.board());
  turn(match,2500);assert.equal(match.phase,'result');assert.ok(match.won);
  assert.deepEqual([SAVE.coins,SAVE.front.wood,SAVE.front.kills],wealth);
  console.log('Passed custom battle victory, code round trip, invalid route rejection and reward isolation');

  const variants=new Set();
  for(const side of orderOfSides)for(const id of Object.keys(HEROES)){
    const r=f.create('depths');r.side=side;r.id=id;r.power=100;turn(r,40);
    const a=f.action(r,'ult');assert.equal(a.name,heroArts[side][a.role]);assert.ok(r.power<100);
    variants.add(a.school+'/'+a.role);assert.equal(f.action(r,'ult'),undefined);
  }
  assert.equal(variants.size,32);
  SAVE.bond={};
  for(const k of Voyage.pets){
    SAVE.pets[k]=1;SAVE.pet=k;SAVE.bond[k]={xp:179,path:'a1'};SAVE.front.forms[k]=2;
    assert.equal(f.form(k),0);SAVE.bond[k].xp=180;assert.equal(f.create('depths').form,2);
    SAVE.front.forms[k]=1;assert.equal(f.create('depths').form,1);assert.equal(f.create('maker',0,map).form,0);
  }
  SAVE.front.owned=31;
  for(let k=1;k<=5;k++){
    SAVE.front.weapon=k;assert.equal(newCfg().legend,k);assert.equal(f.create('depths').weapon,k);
    assert.equal(f.create('maker',0,map).weapon,0);assert.equal(newCfg(true).legend,undefined);
  }
  console.log('Passed 32 unique ultimate combinations, 14 pet ascensions and legendary loadout restrictions');

  // Exercise each school with live campaign enemies, including the status fields.
  for(const side of orderOfSides)for(const id of Object.keys(HEROES)){
    reset(BANDS[side]?.kit||side,id);
    SAVE.faction=BANDS[side]?side:null;SAVE.heroXP[id]=180;
    fresh({cfg:newCfg()});G.live=true;
    build('archer',7,6);sendWave();G.queue=[];
    for(let k=0;k<2;k++){
      spawn('brute');
      const e=G.enemies.at(-1);
      e.d=e.R.total-40;Object.assign(e,posAt(e.R,e.d));e.hp=e.max=9000;
    }
    const [e,q]=G.enemies;
    G.lives=G.maxHp/2;
    Hero.power();assert.ok(G.fighter.power>0);
    assert.equal(factionOf(G.cfg),side);
    for(let i=1;i<=5;i++){
      Object.assign(q,{x:e.x+12,y:e.y});G.cfg.legend=i;const hp=e.hp,other=q.hp,life=G.lives;
      f.proc(G.fighter,e,24,true,heroPoint());
      if(i===1||i===4)assert.ok(other>q.hp,[side,id,i,other,q.hp,e.hp,e.x,e.y,q.x,q.y,G.cfg.daily,G.cfg.tower].join(' '));
      if(i===2)assert.ok(hp>e.hp);
      if(i===3)assert.ok(e.chillT>0&&e.chill<1);
      if(i===5)assert.ok(G.lives>life);
      assert.ok([G.lives,e.hp,q.hp,G.fighter.power].every(Number.isFinite));
    }
  }
  console.log('Passed campaign effects and five equipped weapon attacks across all 32 heroes');

  reset();G.menu=true;
  SAVE.front.wood=150;
  for(let i=0;i<6;i++){if(i)assert.ok(f.build(i,0));assert.ok(f.build(i,i+1));}
  assert.ok(f.claim(12));assert.ok(!f.claim(12));
  const routeMap=f.create('war',1);f.finish(routeMap,true);
  Object.assign(SAVE.front,{custom:code,weapon:3,guns:[2,0,2]});
  SAVE.front.forms.owl=2;assert.ok(store());
  const record=JSON.parse(memory.get('hallowgate.save'));
  assert.deepEqual(f.read(record.front),SAVE.front);
  assert.deepEqual(record.front.lots,[1,2,3,4,5,6]);
  const loss=f.create('maker',0,{...f.board(),tiles:Array(63).fill(0)});
  loss.auto=false;loss.hero.x=0;loss.hero.z=8;
  turn(loss,3000);assert.equal(loss.won,false);assert.equal(loss.core,0);
  assert.equal(SAVE.coins,record.coins);
  console.log('Passed save round trip for six buildings, equipment, campaign rewards, map and custom defeat');

  reset();G.menu=true;const saved=G,purse=SAVE.coins;
  const pick={mode:'rush',side:'angel',hero:SAVE.hero,boss:'boss',diff:'normal',asBoss:false};
  startQuick(pick);
  for(let round=1;round<=6;round++){
    const d=G.duel;assert.equal(d.round,round);assert.ok(d.rush);assert.ok(d.max>0);
    for(let i=0;i<14400&&d.phase!=='end';i++){
      if(d.phase==='ready')duelAction('begin');
      if(d.phase==='fight')duelBot(d);
      step(1/60);
    }
    assert.ok(d.won,'rush '+round+' hp '+d.hp+' foe '+d.foe);
    const coins=SAVE.coins;f.rushResult(d,true);assert.equal(SAVE.coins,coins);
    step(1.2);assert.equal(!!nextMatch(d),round<6);
    if(round<6){duelAction('retry');assert.equal(G.duel.hp,Math.min(135,d.hp+8));}
  }
  assert.equal(SAVE.front.best,6);assert.equal(SAVE.coins,purse+350);assert.equal(SAVE.front.owned,16);
  leaveQuick();assert.equal(G,saved);
  assert.equal(JSON.parse(memory.get('hallowgate.save')).front.best,6);
  console.log('Passed six consecutive live boss fights, carryover health, one reward and campaign return');
}
`)(document,localStorage,memory,console,require('node:assert/strict'));

// The splash screen and Library both use Guide. Require actual tab coverage as the game grows.
memory.clear();
new Function('document','localStorage','memory','console','assert',tabRules.replace('showQuickSetup=noop,openTimeSettings=noop',
  'showQuickSetup=()=>assert.fail("unexpected arena dialog"),openTimeSettings=()=>assert.fail("unexpected settings dialog")')+`
  reset();G.menu=true;
  document.body.classList.toggle=noop;
  const target={querySelector:()=>target,focus:noop};$('menu').querySelector=()=>target;$('menu').classList.toggle=noop;
  const chapters=Guide.chapters,ids=chapters.map(c=>c.id),start=Guide.splash(),book=Guide.panel();
  assert.equal(new Set(ids).size,17);assert.equal(Guide.count(),0);
  assert.match(start,/data-course="build"/);assert.ok(start.includes('Skip tutorial'));
  for(const id of ids)for(const screen of [start,book])assert.ok(screen.includes('data-chapter="'+id+'"'));
  assert.ok(chapters[0].run&&chapters[1].run);
  const listed=Sections.groups.flatMap(([,tabs])=>Object.keys(tabs)).sort();
  const stops=chapters.flatMap(c=>c.steps||[]).filter(s=>s.go?.dest);
  assert.deepEqual([...new Set(stops.map(s=>s.go.dest))].sort(),listed);
  const before=JSON.stringify(runData()),money=SAVE.coins,original=G;
  for(const s of stops){
    assert.ok(s.t&&s.p&&s.at);s.go();
    assert.equal(Sections.current(),s.go.dest);
    assert.ok($('menu').innerHTML.includes('aria-labelledby="nav-'+s.go.dest+'"'),s.go.dest);
    assert.equal(G,original);assert.equal(SAVE.coins,money);
  }
  assert.equal(JSON.stringify(runData()),before);
  console.log('Passed tutorial links to all '+listed.length+' tabs without opening dialogs, spending coins or replacing a run');

  Guide.complete('build',true);assert.equal(SAVE.coins,money+25);
  Guide.complete('build',true);assert.equal(SAVE.coins,money+25);
  assert.match(Guide.splash(),/data-course="fight"/);
  for(const c of chapters.slice(1))Guide.complete(c.id,true);
  assert.equal(Guide.count(),17);assert.equal(SAVE.coins,money+25*17+200);
  assert.match(Guide.splash(),/Replay tutorial/);
  for(const c of chapters)Guide.complete(c.id,true);
  assert.equal(SAVE.coins,money+25*17+200);
  assert.ok(JSON.parse(memory.get('hallowgate.save')).guide.all);
  console.log('Passed tutorial resume, first-clear payments, full course bonus and no replay payouts');
`)(document,localStorage,memory,console,require('node:assert/strict'));

// Drive the real splash event handlers with a small, isolated set of controls.
{
  const launch=between('function chooseChampion(){','function start(saved)');
  for(const action of ['enter','skip','course','chapter']){
    const events={},opened=[],queued=[],stub={querySelector(){return this;},focus(){},append(){},setAttribute(){},children:[]};
    const study={...stub,dataset:{}},picker={...stub},course={...stub,querySelector:()=>stub};
    const sheet={...stub,querySelector:q=>({'.study':study,'.arrivalPage':picker,'.course':course})[q]||stub,
      querySelectorAll:()=>[],addEventListener:(k,fn)=>events[k]=fn,remove(){this.gone=true;}};
    const main={},fake={createElement:()=>sheet,body:stub,querySelector:q=>q==='main'?main:{cloneNode:()=>stub}};
    const profile={hero:'aldric',side:'angel'};
    new Function('document','SAVE','opened','queued',`
      const G={live:false},HUB={},FACTIONS={angel:{}},BANDS={},SIDES={angel:{}},HEROES={aldric:{}};
      const factionOf=s=>s.side,sideOpen=()=>true,heroOf=()=>({text:'Guard'}),tx=s=>s;
      const Guide={chapters:[{id:'build'}],splash:()=>'<p>Course</p>',begin:(...a)=>opened.push(a)};
      const $=()=>({querySelector:()=>null}),frame=()=>{},requestAnimationFrame=fn=>queued.push(fn);
      ${launch}
      chooseChampion();
    `)(fake,profile,opened,queued);
    const click=b=>events.click({target:{closest:()=>b}});
    const button=(key,value='')=>({dataset:{[key]:value},hasAttribute:k=>k==='data-'+key,classList:{contains:k=>key===k}});
    assert.equal(queued.length,0);assert.equal(main.inert,true);
    click(study);assert.ok(picker.hidden&&!course.hidden);
    click(button('roster'));assert.ok(!picker.hidden&&course.hidden);
    if(action!=='enter')click(study);
    click(button(action,action==='course'?'build':'frontiers'));
    assert.ok(sheet.gone&&!main.inert);assert.equal(queued.length,1);
    assert.deepEqual(opened,action==='course'?[['build',true]]:action==='chapter'?[['frontiers',false]]:[]);
    assert.deepEqual(profile,{hero:'aldric',side:'angel'});
  }
  console.log('Passed splash back, skip, direct play, full tutorial, chapter jump and one scene start');
}

// Exercise the shipped side mechanics in real waves and sandbox sessions.
new Function('document','localStorage','memory','console','assert',setup+rules+common+`
  dyn={children:[],add(){},remove(){}};
  function startSide(id){
    reset();SAVE.kept=orderOfSides.slice();chooseFaction(id);
    fresh({cfg:newCfg()});G.live=true;sendWave();G.queue=[];spawn('brute',0);
    const e=G.enemies[0];Object.assign(e,{hp:5000,max:5000,armor:6,d:100});
    return e;
  }
  const spells=new Set(),names=new Set();
  for(const id of orderOfSides){
    const e=startSide(id);
    for(const m of mirs()){spells.add(m[0]);names.add(m[2]);}
    assert.ok(Realms.label(id));
    for(let i=0;i<3;i++){miracle(i);assert.ok(G.mir[i]>0,id+' power '+i);}
    assert.ok(Number.isFinite(e.hp));
    const old=JSON.stringify(G.realm);
    fresh(JSON.parse(JSON.stringify(runData())));G.live=true;
    assert.equal(JSON.stringify(G.realm),old,id+' did not restore');
    assert.equal(factionOf(G.cfg),id);
    step(.05);
  }
  assert.equal(spells.size,24);assert.equal(names.size,24);
  console.log('Passed 24 distinct side powers and eight mid-wave reloads');
  {
    const e=startSide('angel');e.x=SP.x+190;
    hurt(e,6000,'hero');assert.equal(G.realm.ward,8);
    assert.equal(Realms.absorb(3),0);assert.equal(Realms.absorb(8),3);
    assert.equal(G.realm.ward,0);
  }
  {
    const e=startSide('warrior');Realms.tick(.3);assert.equal(e.hp,5000);
    G.towers.push(mkTower('archer',6,7));Realms.tick(.3);
    assert.equal(e.hp,4950);G.towers.pop();Realms.tick(6);assert.equal(e.hp,4950);
  }
  {
    startSide('deep');const seams=G.realm.seams;
    assert.equal(new Set(seams.map(p=>p.c+','+p.r)).size,3);
    G.towers=[];
    for(const p of seams){assert.ok(canBuild(p.c,p.r));G.towers.push(mkTower('archer',p.c,p.r));}
    const gold=G.gold;G.active=false;sendWave();sendWave();assert.equal(G.gold,gold+30);
    miracle(2);assert.equal(G.realm.ward,120);
  }
  {
    const e=startSide('tideborn'),t=G.towers[0];
    hurt(e,20,t);assert.ok(e.soaked>0);Realms.tick(5);hurt(e,20,t);assert.ok(e.burnT>0);
    Realms.tick(5);hurt(e,20,t);hurt(e,20,t);assert.equal(e.armor,3);
    Realms.tick(5);hurt(e,20,t);assert.equal(e.d,65);
    G.lives=200;miracle(2);assert.ok(G.lives>200);
  }
  {
    startSide('devil');spawn('imp',0);spawn('imp',0);
    miracle(0);for(const e of G.enemies.slice())hurt(e,6000,'hero');
    const hp=G.lives;assert.equal(G.realm.souls,3);miracle(2);
    assert.equal(G.realm.souls,0);assert.equal(G.lives,hp);G.mir[2]=0;miracle(2);
    assert.ok(G.lives<hp);
  }
  {
    const e=startSide('timekeeper');miracle(2);assert.equal(G.mir[2],0);
    hurt(e,100,G.towers[0]);Realms.tick(1.9);assert.equal(e.hp,4900);
    fresh(JSON.parse(JSON.stringify(runData())));G.live=true;
    Realms.tick(.15);const f=G.enemies[0];assert.equal(f.hp,4875);
    hurt(f,100,G.towers[0]);miracle(1);const cd=G.mir[1];miracle(2);
    assert.equal(G.mir[1],cd-12);assert.equal(f.echo,0);assert.ok(f.hp<4725);
  }
  {
    const e=startSide('starfarer');e.x=SP.x+142;e.y=SP.y;
    Realms.tick(.05);assert.ok(e.hp<5000);miracle(2);
    assert.equal(G.realm.suns,10);Realms.tick(.1);assert.ok(G.realm.suns<10);
  }
  {
    const e=startSide('cyborg');G.towers=[mkTower('archer',5,5)];Realms.tick(.2);assert.equal(e.hp,5000);
    G.towers.push(mkTower('archer',6,6));miracle(1);Realms.tick(.3);assert.equal(e.hp,4928);
    G.towers.pop();Realms.tick(5);assert.equal(e.hp,4928);
  }
  console.log('Passed side-specific shields, formations, seams, seasons, souls, echoes, orbits and power links');
  for(const id of orderOfSides){
    reset();sendWave();step(.1);const campaign=G,hero=SAVE.hero,gold=G.gold,coins=SAVE.coins;
    G.menu=true;Strategy.startSpecial('sandbox',id);
    assert.equal(factionOf(G.cfg),id);assert.ok(G.cfg.sandbox);
    assert.equal(G.cfg.level,0);assert.ok(G.towers.length>=1);
    sendWave();step(.3);returnFromEvent();
    assert.equal(G,campaign);assert.equal(G.gold,gold);assert.equal(SAVE.coins,coins);assert.equal(SAVE.hero,hero);
    assert.equal(factionOf(SAVE),'angel');assert.equal(sideOpen(id),id==='angel');
  }
  reset('angel','seraphine',0,'normal',true);assert.equal(Realms.label('angel'),'');
  assert.equal(Realms.absorb(14),14);
  console.log('Passed eight reward-free side previews with an active campaign, faction locks and raid isolation');
`)(document,localStorage,memory,console,assert);
new Function('document','localStorage','memory','console','assert',tabRules+`
  document.body.classList.toggle=noop;
  const target={querySelector:()=>target,focus:noop};$('menu').querySelector=()=>target;$('menu').classList.toggle=noop;
  reset();G.menu=true;Sections.select('sides');
  const html=$('menu').innerHTML;
  for(const id of orderOfSides)assert.ok(html.includes('data-demo="'+id+'"'),id);
  assert.equal((html.match(/class="realmSpell"/g)||[]).length,24);
  assert.equal((html.match(/data-side="/g)||[]).length,1);
  assert.ok(html.includes('data-id="devil"'));
  Sections.select('play');assert.ok($('menu').innerHTML.includes('realmGate'));
  console.log('Passed Mirror previews, Gate shortcut and three power descriptions per side');
`)(document,localStorage,memory,console,assert);
