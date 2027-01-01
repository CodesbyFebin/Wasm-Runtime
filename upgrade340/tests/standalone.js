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
 await bar.locator('#classic').click();
