 await bar.locator('#home').waitFor();
 r.startup=await bar.locator('#ready').textContent();
 await p.screenshot({path:'rc340-master-'+engine+'-overview.png'});
 await bar.locator('#barModules').click();
 r.directory=await bar.locator('.launch').count();assert.equal(r.directory,62);
 for(const group of ['compact','original']){
  await bar.locator('[data-filter="'+group+'"]').click();assert.equal(await bar.locator('.launch').count(),31)
 }
 await bar.locator('#find').fill('original:editor');
 assert.equal(await bar.locator('.launch').count(),1);
 await bar.locator('.item button').first().click();assert.equal(await bar.locator('.item .saved').count(),1);
 await bar.locator('.launch').click();
 await p.locator('#tablist .on[data-open="editor"]').first().waitFor();
 await bar.locator('#brand').click();
 await p.setViewportSize({width:390,height:844});
 r.mobile=await bar.locator('#home').evaluate(x=>[x.scrollWidth,x.clientWidth]);
 assert.ok(r.mobile[0]<=r.mobile[1]+1);
 await p.setViewportSize({width:1480,height:920});
 await bar.locator('#routes [data-task="compact:browser-agents"]').click();
 await p.frameLocator('#frame').locator('[role=tab][aria-selected=true]').filter({hasText:/Browser Agents/i}).first().waitFor();
 r.quickLaunch=true;
 r.opened=[];
 const records=await bar.locator('#barModules').evaluate(b=>{
   b.click();const root=b.getRootNode();
   const items=[...root.querySelectorAll('.launch')].map(n=>[n.dataset.task,n.firstChild.textContent]);
   root.querySelector('#directory').close();return items
 });
 for(const [key,name] of records){
   await bar.locator('#barModules').evaluate((b,key)=>{
     b.click();const root=b.getRootNode();
     [...root.querySelectorAll('.launch')].find(n=>n.dataset.task===key).click()
   },key);
   if(key.startsWith('original:')){
     await p.locator('#tablist .on[data-open="'+key.split(':')[1]+'"]').waitFor({state:'attached'});
   }else{
     const tab=p.frameLocator('#frame').locator('[role=tab][aria-selected=true]').first();
     await tab.filter({hasText:name}).waitFor({state:'attached'});
     assert.equal((await tab.textContent()).trim(),name)
   }
   r.opened.push(key)
 }
 assert.equal(new Set(r.opened).size,62);
 await bar.locator('#brand').click();
 await bar.locator('.low button').click();
 assert.equal(await bar.locator('#records .checkrow').count(),7);
 await bar.locator('#records [data-dismiss]').click();
 await bar.locator('.more').click();
 assert.equal(await bar.locator('#records .checkrow').count(),11);
 await bar.locator('#records [data-dismiss]').click();
 r.diagnostics=true;
 await bar.locator("#gpuCheck").click();await bar.locator("#records[open]").waitFor();r.gpu=await bar.locator("#recordBody").innerText();assert.ok(!r.gpu.includes("MISMATCH"));await bar.locator("#records [data-dismiss]").click();
 await bar.locator('#classic').click();
