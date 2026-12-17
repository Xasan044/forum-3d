// Record the sample screens from the local project for an Uzbek walkthrough.
import {chromium} from 'playwright-core';
import {writeFileSync} from 'node:fs';
const browser=await chromium.launch({channel:'chrome',args:['--use-gl=angle','--use-angle=swiftshader']});
try {
  const page=await browser.newPage({viewport:{width:1280,height:812},reducedMotion:'reduce'});
  const base='http://127.0.0.1:8091/';
  let index=0;
  async function shot(title) {
    await page.waitForTimeout(600);
    await page.evaluate(({title,index})=>{
      document.querySelector('#caption')?.remove();
      const cap=document.createElement('div');
      cap.id='caption';
      cap.style.cssText='position:fixed;left:0;bottom:0;width:100%;height:82px;background:#0d182b;color:white;z-index:100;display:flex;align-items:center;gap:25px;padding:0 34px;font:600 26px system-ui;box-sizing:border-box;border-top:2px solid #f7be62';
      const label=document.createElement('strong');
      label.style.color='#ffcf76';
      label.textContent='0'+index+' / 06';
      cap.append(label,title);
      document.body.append(cap);
    },{title,index:++index});
    await page.screenshot({path:'step'+index+'.png'});
  }
  await page.goto(base+'?event=forum');
  await page.locator('#stage canvas').waitFor();
  await page.locator('#load').waitFor({state:'detached'});
  await shot('Forum 3D  ·  Tadbir xaritasini telefon yoki kompyuterda oching.');
  await page.click('#demo');
  await shot('Demo orqali ro‘yxatga olish stolini toping.');
  for(let i=0;i<3;i++)await page.click('#next');
  await shot('B05  ·  Ikkinchi qavatdagi kofe-breyk joyi.');
  await page.goto(base+'studio.html?event=meetup');
  await page.locator('#map svg').waitFor();
  await shot('Studio’da o‘z tadbiringizga mos reja tuzing.');
  await page.locator('[data-stand="0"]').click();
  await page.locator('#label').fill('Qabul');
  await page.locator('#label').press('Tab');
  await shot('Stend nomini o‘zgartiring va xaritani JSON faylida saqlang.');
  await page.goto(base+'join.html');
  await shot('Sinab ko‘ring  ·  xasan044.github.io/forum-3d/join.html');
  writeFileSync('frames.txt',Array.from({length:6},(_,i)=>"file 'step"+(i+1)+".png'\nduration 4\n").join('')+"file 'step6.png'\n");
} finally {await browser.close()}
