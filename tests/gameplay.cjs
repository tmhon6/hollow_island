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
function playDuel(){
  const d=G.duel;
  if(!d)return;
  if(d.pause)duelAction('pause');
  for(let i=0;i<3600&&G.duel===d;i++){
    if(d.phase==='ready')duelAction('begin');
    else if(d.phase==='end')duelAction('continue');
    else if(d.phase==='wind'&&d.pattern!=='break'&&d.left<.46)duelAction('dodge');
    else if(d.phase==='rest'&&d.charge>=5)duelAction('special');
    else if(d.phase==='counter'||d.phase==='rest'||(d.phase==='wind'&&d.pattern==='break'))duelAction('strike');
    if(G.duel===d)step(1/60);
  }
  assert.ok(!G.duel&&d.won,'the player can win '+d.kind+' for '+d.side);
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
hurt(shield,100);assert.equal(shield.hp,max-50);shield.soaked=1;
hurt(shield,100);assert.equal(shield.hp,max-150);
G.active=true;spawn('warden');const warden=G.enemies.at(-1);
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
for(const [c,r] of [[7,6],[8,7],[7,8],[6,7]]){build('solar',c,r);G.sel=towerAt(c,r);upgrade(2);upgrade(2);}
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
    for(let p=0;p<3;p++)for(const t of G.towers){G.sel=t;upgrade(2);specialize('power');if(t.up[2]===3)upgrade(0);}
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
  for(const m of mirs())assert.ok(miracleIcon(k,m)>=0&&miracleIcon(k,m)<12);
  miracle(0);assert.equal(G.mir[0],0);sendWave();spawn('knight');
  const target=G.enemies[0],t=G.towers[0];
  Object.assign(target,{hp:5000,max:5000,armor:10,d:100});
  if(k==='deep'){hit(target,20,false,t);assert.equal(target.hp,4986);}
  miracle(0);assert.ok(G.mir[0]>0);
  if(k==='outlaw'){
    assert.ok(target.mark&&target.wanted);target.hp=100;hurt(target,10,t);assert.equal(target.hp,86);
  }else if(k==='deep'){
    assert.equal(target.armor,4);assert.ok(target.stun>0);
  }else if(k==='tideborn'){
    assert.equal(target.d,18);assert.equal(target.soaked,6);
    hurt(target,10,t);assert.equal(target.hp,4987);
  }else{
    assert.ok(target.stun>0&&target.chillT===4);
    target.chillT=0;hurt(target,10,t);assert.ok(target.flint&&target.chillT===2);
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
console.log('Passed six pet abilities, adoption, bond, daily treats, snapshot, sandbox defeat and recovery');

reset();
for(const [hour,phase] of [[1,'night'],[6,'dawn'],[12,'day'],[18,'dusk'],[20,'night']]){
  assert.equal(LocalSky.phase(new Date(2026,5,15,hour)),phase);
}
for(const [code,kind] of [[0,'clear'],[3,'clouds'],[45,'fog'],[61,'rain'],[75,'snow'],[82,'rain'],[86,'snow'],[95,'storm']]){
  assert.equal(LocalSky.parse({current:{weather_code:code}}).kind,kind);
}
assert.throws(()=>LocalSky.parse({current:{}}));
const sunset=LocalSky.parse({current:{weather_code:3},daily:{sunrise:[20000],sunset:[45000]}});
assert.equal(LocalSky.phase(new Date(45000000),sunset),'dusk');
console.log('Passed day, night, sunrise, sunset and weather codes');
// v1.33. A first-time player can unlock the whole roster on the first island.
// Use the available starting gold and starter deck, without injecting wins.
reset();
const path=['angel','warrior','outlaw','deep','tideborn','frostfang','devil','cyborg'];
assert.deepEqual(Object.keys(FACTIONS),path);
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
    for(const tower of G.towers){G.sel=tower;upgrade(2);specialize('power');if(tower.up[2]===3)upgrade(0);}
    wave();
    assert.ok(!G.over,k+' lost on wave '+w);
  }
  assert.ok(G.won,k+' did not finish');
  assert.equal(SAVE.wins[k],1);
  assert.equal(JSON.parse(localStorage.getItem('hallowgate.save')).sidePath,1);
  assert.deepEqual(path.filter(sideOpen),path.slice(0,i+2));
  assert.deepEqual(legacyAccess(SAVE),[]);
}
console.log('Passed eight complete campaign wins, sequential unlocks and new-profile persistence');
reset();
assert.deepEqual(legacyAccess({wins:{angel:1}}),path.slice(1,6));
assert.deepEqual(legacyAccess({wins:{angel:1,warrior:2,devil:3}}),path.slice(1));
assert.deepEqual(legacyAccess({sidePath:1,kept:['warrior','outlaw'],wins:{angel:1}}),['warrior','outlaw']);
assert.deepEqual(legacyAccess({wins:{}}),[]);
SAVE.kept=legacyAccess({wins:{angel:1}});
chooseFaction('frostfang');assert.equal(factionOf(SAVE),'frostfang');
assert.deepEqual(legacyAccess(SAVE),path.slice(1,6));
fresh({cfg:newCfg()});G.live=true;
sendWave();saveRun();chooseFaction('deep');reload();
assert.equal(DEFENDER,'frostfang');assert.equal(factionOf(SAVE),'deep');
assert.equal(tx('Archer'),'Flint Bow');assert.equal(tx('Archer',SAVE.side,'deep'),'Shard Bow');
console.log('Passed v1.29 through v1.32 access migration and independent saved battle identities');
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
    bosses.add(ename(type,k));spawn(type);const e=G.enemies.at(-1);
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
  arrive('ready');duelAction('begin');assert.equal(G.duel.phase,'wind');
}
function loseDuel(){
  attackDuel();until(()=>G.duel.phase==='end');assert.equal(G.duel.won,false);
  step(.9);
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
  assert.equal(opening.countered,1);assert.ok(opening.edge);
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
  const final=playDuel();assert.ok(final.countered>0);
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
startDuel('opening');arrive('wind');duelAction('dodge');
arrive('rest');assert.equal(G.duel.countered,0);
arrive('wind');until(()=>G.duel.left<.5);duelAction('dodge');arrive('counter');duelAction('strike');
until(()=>!G.duel);assert.equal(G.gold,budget+25);assert.ok(!G.duelEdge);
clash('outlaw');startDuel('opening');arrive('wind');until(()=>G.duel.left<.4);
duelAction('dodge');arrive('counter');duelAction('strike');
duelAction('skip');assert.equal(G.gold,budget+25);assert.ok(!G.duelEdge);
console.log('Passed skip, missed openings, recovery on the second attempt and optional interrupt bonus');
clash('deep');G.lives=.2*G.maxHp;lastFight();
assert.equal(G.duel.startHP,77);const prizeBefore=SAVE.coins;
loseDuel();assert.ok(!G.over&&!G.result&&!G.won);assert.equal(SAVE.coins,prizeBefore);
duelAction('retry');assert.equal(G.duel.hp,77);assert.equal(G.duel.foe,G.duel.max);
assert.equal(G.duel.charge,0);playDuel();assert.equal(SAVE.wins.deep,1);
clash('frostfang');lastFight();loseDuel();duelAction('continue');
assert.ok(G.over&&!G.won);assert.ok(!SAVE.wins.frostfang);
assert.equal(localStorage.getItem('hallowgate.run'),null);
clash('devil',true);raidBuy('fiend');G.lives=.8*G.maxHp;G.clock=RAID_TIME;step(.02);
assert.equal(G.duel.hp,53);assert.equal(G.duel.foe,235);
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
clash('cyborg');lastFight();attackDuel();
step(G.duel.left-.731);duelAction('dodge');step(.75);
assert.equal(G.duel.phase,'counter');assert.equal(G.duel.hp,G.duel.startHP);
const during=G.duel.left;saveRun();reload();step(.5);
assert.equal(G.duel.left,during);assert.equal(G.duel.phase,'counter');
duelAction('pause');duelAction('strike');assert.ok(G.duel.foe<G.duel.max);
clash('warrior');startDuel('opening');step(3);duelAction('pause');duelAction('skip');
assert.ok(G.duel.pause);duelAction('pause');duelAction('skip');assert.ok(!G.duel);
console.log('Passed narrow dodge timing and resume during the counter window');

`;
new Function('document','localStorage','memory','console','assert',setup+rules+common+tests)(document,localStorage,memory,console,require('node:assert/strict'));

// Exercise the opt-in flow with a synthetic position and an isolated forecast.
// No geolocation or network calls are made by the tests.
async function skyTest(){
  const assert=require('node:assert/strict'),document={documentElement:{dataset:{}},addEventListener(){}};
  const city={coords:{latitude:12.34567,longitude:-45.6789}};
  let calls=0,denied=false,fail=false,late,locate;
  const navigator={geolocation:{getCurrentPosition(yes,no){locate=()=>denied?no():yes(city);}}};
  const fetch=async (url,options)=>{
    calls++;
    assert.equal(options.credentials,'omit');assert.equal(options.referrerPolicy,'no-referrer');
    const req=new URL(url);
    assert.equal(req.origin,'https://api.open-meteo.com');
    assert.equal(req.searchParams.get('latitude'),'12.3');assert.equal(req.searchParams.get('longitude'),'-45.7');
    if(fail)throw Error('offline');
    return {ok:true,json:()=>new Promise(r=>{late=()=>r({current:{weather_code:63}});})};
  };
  const make=new Function('document','navigator','fetch','setInterval',
    'const G=null,$=()=>null;'+between('const LocalSky=','const Strategy=')+'return LocalSky;');
  const sky=make(document,navigator,fetch,()=>{}),data=document.documentElement.dataset;
  const wait=()=>new Promise(r=>setImmediate(r));
  sky.start();assert.equal(calls,0);assert.equal(data.weather,'local');
  denied=true;sky.enable();locate();assert.equal(calls,0);assert.match(sky.panel(),/Location unavailable/);
  denied=false;sky.enable();sky.off();locate();assert.equal(calls,0);
  sky.enable();locate();await wait();late();await wait();assert.equal(data.weather,'rain');
  sky.off();assert.equal(data.weather,'local');
  sky.enable();locate();await wait();sky.off();late();await wait();assert.equal(data.weather,'local');
  fail=true;sky.enable();locate();await wait();assert.equal(data.weather,'local');assert.match(sky.panel(),/Weather unavailable/);
  console.log('Passed weather consent, coarse coordinates, cancellation, offline fallback and late replies');
}
skyTest().catch(error=>{console.error(error);process.exitCode=1;});
