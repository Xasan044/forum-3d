import {chromium} from 'playwright-core';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {parseEvent} from '../src/format.js';

const url=process.env.BASE_URL||'http://127.0.0.1:8000/';
const browser=await chromium.launch({channel:'chrome',args:['--use-gl=angle','--use-angle=swiftshader']});
const errors=[];
async function check(width){
  const page=await browser.newPage({viewport:{width,height:812},reducedMotion:'reduce'});
  page.setDefaultTimeout(35000);
  page.on('pageerror',err=>{errors.push(err.message);console.error(err.message)});
  page.on('console',m=>{if(m.type()==='warning')console.log(m.text().slice(0,160))});
  page.on('requestfailed',req=>console.log('Load failure',new URL(req.url()).hostname));
  const el=selector=>page.locator(selector);
  async function open(path){
    const response=await page.goto(url+path,{waitUntil:'domcontentloaded'});
    assert.equal(response.status(),200);
    if(path.startsWith('studio'))await el('#map svg').waitFor();
    else await el('#load').waitFor({state:'detached'});
  }
  async function inside(selector){
    const b=await el(selector).boundingBox();
    assert.ok(b&&b.x>=-1&&b.x+b.width<=width+1,selector+' outside viewport: '+JSON.stringify(b));
  }
  const count=async n=>assert.equal(await el('#list .person').count(),n);
  for (const lang of ['uz','en']) {
    await open('studio.html?event=meetup&lang='+lang);
    assert.equal(await el('html').getAttribute('lang'),lang);
    await el('[data-tab="items"]').click();
    await el('#item').selectOption('M01');
    const x=page.getByLabel('X (m)',{exact:true}),
      y=page.getByLabel('Y (m)',{exact:true});
    for (const field of ['#pointX','#pointY']) await inside(field);
    const prior=[Number(await x.inputValue()),Number(await y.inputValue())];
    const transform=()=>el('[data-marker="M01"]').getAttribute('transform');
    const savedPoint=()=>page.evaluate(()=>
      JSON.parse(sessionStorage.getItem('forum3d.draft.v1')).staff.find(s=>s.id==='M01').path[0]);
    const original=await transform();
    await x.fill('7');
    await x.press('Tab');
    assert.equal(await y.evaluate(input=>input===document.activeElement),true,'Tab after editing X');
    assert.deepEqual(await savedPoint(),[7,prior[1]]);
    const movedX=await transform();
    assert.notEqual(movedX,original);
    await y.fill('16');
    await y.press('Shift+Tab');
    assert.equal(await x.evaluate(input=>input===document.activeElement),true,'Shift+Tab after editing Y');
    assert.deepEqual(await savedPoint(),[7,16]);
    const movedY=await transform();
    assert.notEqual(movedY,movedX);
    await x.fill('-1');
    await x.press('Tab');
    assert.match(await el('#message').textContent(),/expected 0/);
    assert.equal(await y.evaluate(input=>input===document.activeElement),true,'Tab after rejecting X');
    assert.equal(await x.inputValue(),'7');
    assert.deepEqual(await savedPoint(),[7,16]);
    assert.equal(await transform(),movedY);
    await el('#undo').click();
    assert.deepEqual(await savedPoint(),[7,prior[1]]);
    assert.equal(await transform(),movedX);
    await el('#undo').click();
    assert.deepEqual(await savedPoint(),prior);
    assert.equal(await transform(),original);
  }
  console.log('PASS Studio coordinate keyboard navigation, rollback and undo in Uzbek and English',width);


  for (const lang of ['uz','en']) {
    await page.goto(url+'join.html?lang='+lang+'&preview=1&other=ignore',{waitUntil:'domcontentloaded'});
    assert.equal(await el('html').getAttribute('lang'),lang);
    assert.equal(await el('.issues a').count(),3);
    assert.equal(await page.evaluate(()=>document.body.scrollWidth<=innerWidth),true);
    assert.match(await el('#report').getAttribute('href'),/template=experience\.yml/);
    const share=new URL(await el('#telegram').getAttribute('href'));
    assert.equal(share.hostname,'t.me');
    assert.equal(share.searchParams.get('url'),url+'join.html'+(lang==='en'?'?lang=en':''));
    for(const key of ['#studio','#tour','#telegram','#copy','#report'])await inside(key);
    assert.equal(await el('img').first().evaluate(async img=>{await img.decode();return img.naturalWidth}),1280);
  }
  console.log('PASS public invitation in Uzbek and English',width);
  await open('?event=forum&demo=1');
  await el('#stage canvas').waitFor();
  assert.equal(await el('a[href^="tel:"]').count(),0);
  for(const id of ['A02','A07','B01','B05']){
    await el('#card.open h3').filter({hasText:id}).waitFor();
    assert.equal(await el('#floors .on').getAttribute('data-f'),id.startsWith('A')?'f1':'f2');
    await el('#next').click();
  }
  await count(7);
  for(const key of ['#events','#demo','#mode','#edit'])await inside(key);
  await el('[data-f="f1"]').click();
  if(width<821)await el('#teamBtn').click();
  await count(10);
  assert.equal(await el('#team .community').getAttribute('href'),'./join.html');
  await el('#q').fill("ro'yxat");
  await count(2);
  await el('#q').fill('');
  await el('[data-r="tech"]').click();
  await count(1);
  await el('#list .person').click();
  await el('#card.open h3').filter({hasText:'A04'}).waitFor();
  await el('#x').click();
  console.log('PASS original forum tour and filters',width);

  await open('?event=meetup&view=plan&lang=en&stop=M02');
  await el('#stage svg').waitFor();
  assert.equal(await el('#card h3').textContent(),'M02');
  await el('#x').click();
  await count(5);
  await el('#edit').click();
  await el('#map svg').waitFor();
  assert.equal(await el('#name').inputValue(),'Dev Meetup');
  for(const key of ['#preview','#export','#floor','#map'])await inside(key);
  await el('#blank').click();
  await el('#name').fill('Demo Lab');
  await el('#name').press('Tab');
  await el('#addFloor').click();
  await el('[data-tab="items"]').click();
  await el('#addStand').click();
  await el('#addStaff').click();
  const origin=await el('[data-marker="P1"]').getAttribute('transform');
  await el('#map svg').click({position:{x:width<821?135:265,y:110}});
  await el('#pointX').fill('10');
  await el('#pointX').press('Tab');
  assert.notEqual(await el('[data-marker="P1"]').getAttribute('transform'),origin);
  await el('[data-tab="code"]').click();
  await el('#json').fill('{}');
  await el('#apply').click();
  assert.match(await el('#message').textContent(),/version/);
  await el('#discard').click();
  const [download]=await Promise.all([page.waitForEvent('download'),el('#export').click()]);
  const content=await readFile(await download.path(),'utf8');
  const data=parseEvent(content);
  assert.equal(data.name,'Demo Lab');
  assert.equal(data.floors.length,2);
  assert.equal(data.staff[0].path[0][0],10);
  assert.equal(data.floors[1].stands.length,1);
  await el('#file').setInputFiles({name:'demo.json',mimeType:'application/json',buffer:Buffer.from(content)});
  await el('[data-tab="details"][aria-pressed="true"]').waitFor();
  await el('#preview').click();
  await el('#stage canvas').waitFor();
  await el('#load').waitFor({state:'detached'});
  await el('#demo').click();
  await el('#card.open h3').filter({hasText:'P1'}).waitFor();
  assert.equal(await el('#floors .on').getAttribute('data-f'),'f2');
  await el('#next').click();
  await el('#edit').click();
  await el('#map svg').waitFor();
  assert.equal(await el('#name').inputValue(),'Demo Lab');
  console.log('PASS Studio import, edit, validation, export, 3D preview and restore',width);
  await open('?event=forum&view=plan');
  await el('#events').selectOption('meetup');
  await el('#events option:checked').filter({hasText:'Dev Meetup'}).waitFor({state:'attached'});
  await page.waitForURL('**/*event=meetup*');
  await el('#stage svg').waitFor();
  await count(5);
  await page.goto(url+'?event=not-an-event',{waitUntil:'domcontentloaded'});
  await el('#bodyError a').waitFor();
  assert.match(await el('#bodyError p').textContent(),/Unknown event/);
  assert.equal(await el('#bodyError a').getAttribute('href'),'./');
  await page.route('**/src/scene.js',route=>route.abort());
  await open('?event=meetup');
  await el('#stage svg').waitFor();
  assert.equal(await el('#mode').textContent(),'3D');
  await count(5);
  console.log('PASS catalog and invalid link handling',width);
  await page.close();
}
try{
  for(const width of [1280,375])await check(width);
  assert.deepEqual(errors,[]);
}finally{
  await browser.close();
}
