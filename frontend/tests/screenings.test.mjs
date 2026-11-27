import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,writeFile,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import path from 'node:path';
import {createRequire} from 'node:module';
import {randomUUID} from 'node:crypto';
import {setTimeout as delay} from 'node:timers/promises';
import {browserFixture} from './browser-fixture.mjs';

const backend = createRequire(new URL('../../backend/package.json',import.meta.url));
const hostId='000000000000000000000456';
const iso = time => new Date(time).toISOString();
function occurrence(slug,time) {
  return {slug,title:`Test screening: ${slug}`,description:'Automated browser fixture.',partner:'Fixture club',hostName:'Presenter',hostUserId:hostId,startsAt:iso(time),endsAt:iso(time+600000),films:[1,2].map(index=>({title:`Test short ${index}`,credit:'Test filmmaker',durationSeconds:45,playbackUrl:`https://film.example.test/${index}.webm`,rightsReference:'synthetic test clip'}))};
}
const visible = page=>page.evaluate(()=>document.dispatchEvent(new Event('visibilitychange')));
test('screening pilot uses isolated HTTP admissions and the real host and guest endpoints',{timeout:150000},async suite=>{
  const dir=await mkdtemp(path.join(tmpdir(),'wp-browser-pilot-'));suite.after(()=>rm(dir,{recursive:true,force:true}));
  const file=path.join(dir,'test-only.json');const now=Date.now();await writeFile(file,JSON.stringify({series:'Fixture club',events:[occurrence('previous',now-86400000),occurrence('tonight',now-5000),occurrence('next',now+86400000)]}));
  const {browser,origin,movie,api,signup,uri}=await browserFixture(suite,file);
  const db=backend('mongoose');await db.connect(uri);suite.after(()=>db.disconnect());
  await backend('./src/models/User').create({_id:hostId,name:'Presenter',email:'presenter@example.test',password:await backend('bcryptjs').hash('test-password',4)});
  const host=(await api('POST','/auth/login',null,{email:'presenter@example.test',password:'test-password'})).body;
  const member=await signup('Viewer');const base='/screenings/tonight';const stats=async()=>(await api('GET',`${base}/host/metrics`,host.token)).body;
  const position=(seconds,playing)=>api('POST',`${base}/host/playback`,host.token,{programmeSeconds:seconds,playing});
  await position(5,false);
  async function visit(account){
    const context=await browser.newContext({viewport:{width:390,height:844},reducedMotion:'reduce'});suite.after(()=>context.close().catch(()=>{}));
    await context.addInitScript(token=>{if(token)localStorage.setItem('token',token);window.captureRequests=0;window.peerRequests=0;navigator.mediaDevices.getUserMedia=async()=>{window.captureRequests++;throw new Error('unexpected capture');};window.RTCPeerConnection=class{constructor(){window.peerRequests++;}};},account?.token);
    await context.route('https://film.example.test/**',route=>{const range=/^bytes=(\d+)-(\d*)$/.exec(route.request().headers().range || '');const start=Number(range?.[1] || 0);const end=Number(range?.[2] || movie.length-1);return route.fulfill({status:range?206:200,contentType:'video/webm',body:movie.subarray(start,end+1),headers:{'Accept-Ranges':'bytes','Access-Control-Allow-Origin':'*',...(range && {'Content-Range':`bytes ${start}-${end}/${movie.length}`})}});});
    const page=await context.newPage();page.setDefaultTimeout(10000);const requests=[];page.on('request',request=>requests.push(request));return {page,requests};
  }
  const audience=await visit();const page=audience.page;const observer=await visit(member);const moderator=await visit(host);
  await suite.test('discovery, truthful non-live states and admissions without starts',async()=>{
    await page.route('**/api/screenings/programme',async route=>{await delay(300);await route.abort('internetdisconnected');});await page.goto(origin);await page.getByText(/Could not reach the club/).waitFor();await page.unroute('**/api/screenings/programme');await page.getByRole('button',{name:'Check again'}).click();
    await page.goto(origin);await page.getByRole('link',{name:'Watch now'}).waitFor();await page.getByText(/Started at/).waitFor();await page.keyboard.press('Tab');assert.equal(await page.locator(':focus').count(),1);
    for(const slug of ['previous','next','unknown']){await page.goto(`${origin}/screenings/${slug}`);await page.getByText(slug==='unknown'?'Screening unavailable.':slug==='next'?'Come back at the start time. No account is needed.':'This screening has ended. No replay is available.').waitFor();}
    assert.equal(audience.requests.filter(req=>req.url().endsWith('/sessions')).length,0);
    await page.goto(`${origin}${base}?via=share`);await page.getByText('Paused by host').waitFor();await page.reload();await page.getByText('Paused by host').waitFor();
    const admissions=audience.requests.filter(req=>req.url().endsWith('/sessions'));assert.equal(admissions.length,1);assert.deepEqual(admissions[0].postDataJSON(),{via:'share'});
    assert.equal((await stats()).starts,0);assert.equal((await stats()).tenMinuteSessions,0);assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);
    await observer.page.goto(origin);await observer.page.getByText('Audience measurement',{exact:true}).click();await observer.page.getByRole('checkbox').check();await observer.page.goto(`${origin}${base}`);await observer.page.getByText('Paused by host').waitFor();
    assert.match(observer.requests.find(req=>req.url().endsWith('/sessions')).postDataJSON().analyticsId,/^[0-9a-f-]{36}$/);assert.equal(await observer.page.getByRole('button',{name:'Host desk'}).count(),0);
    await moderator.page.goto(`${origin}${base}`);await moderator.page.getByRole('button',{name:'Host desk'}).click();await moderator.page.getByText('Pilot report').waitFor();
  });
  await suite.test('private submission, host approval, removal, reaction cooldown and completed share',async()=>{
    await page.getByRole('button',{name:/clap ·/}).click();assert.equal(await page.getByRole('button',{name:/clap ·/}).isDisabled(),true);
    await page.getByLabel('Ask the host').fill('Why the blue frame?');await page.getByRole('button',{name:'Submit question'}).click();await page.getByText('Submitted for host review').waitFor();await visible(observer.page);assert.equal(await observer.page.getByText('Why the blue frame?').count(),0);
    await page.reload();await page.getByLabel('Ask the host').fill('Second question too soon');await page.getByRole('button',{name:'Submit question'}).click();await page.getByText('Please wait before sending another').waitFor();assert.equal(await page.getByRole('button',{name:'Submit question'}).isDisabled(),true);
    await moderator.page.getByLabel('Optional answer').fill('A colour study.');await moderator.page.getByRole('button',{name:'Approve',exact:true}).click();await observer.page.getByText('Host: A colour study.').waitFor();
    await moderator.page.getByRole('button',{name:'Remove approved question'}).click();await observer.page.getByText('Host: A colour study.').waitFor({state:'detached'});
    await page.evaluate(()=>{Object.defineProperty(navigator,'share',{configurable:true,value:undefined});Object.defineProperty(navigator,'clipboard',{configurable:true,value:{writeText:async()=>{throw Error('disabled');}}});});await page.getByRole('button',{name:'Share screening'}).click();await page.getByText(/Copy this link manually/).waitFor();assert.equal((await stats()).shares,0);
    await page.evaluate(()=>{navigator.clipboard.writeText=async url=>{window.copied=url;};});await page.getByRole('button',{name:'Share screening'}).click();assert.equal(await page.evaluate(()=>window.copied),`${origin}${base}?via=share`);
  });
  await suite.test('host-controlled film-relative playback, natural transitions and viewer-only expiry',async()=>{
    await moderator.page.getByRole('button',{name:'Resume programme'}).click();await visible(page);await page.waitForFunction(()=>document.querySelector('video')?.currentTime>5.5).catch(async reason=>{const info=await page.evaluate(()=>{const media=document.querySelector('video');return {ready:media?.readyState,paused:media?.paused,time:media?.currentTime,error:media?.error?.message,screen:document.querySelector('main')?.innerText};});throw new Error(JSON.stringify(info),{cause:reason});});
    await page.getByRole('button',{name:'Turn sound on'}).click();await page.waitForFunction(()=>document.querySelector('video')?.muted===false);
    const isActivity=(event,response)=>response.url().endsWith('/activity')&&response.request().postDataJSON()?.event===event;
    await page.waitForResponse(response=>isActivity('playing',response),{timeout:20000});const report=await stats();assert.ok(report.starts>0);assert.equal(report.referredStarts,1);assert.equal(report.shares,1);
    const visits=backend('./src/models/Pilot').Visit;const consented=await visits.findOne({slug:'tonight',viewerKey:{$type:'string'}});
    await visits.create({_id:randomUUID(),slug:'previous',viewerKey:consented.viewerKey,startedAt:new Date(now-86400000)});
    await Promise.all([page.waitForResponse(response=>isActivity('stop',response)),page.evaluate(()=>{Object.defineProperty(document,'hidden',{configurable:true,value:true});document.dispatchEvent(new Event('visibilitychange'));})]);
    await visits.updateOne({slug:'tonight',viaShare:true},{$set:{watched:599}});const before=audience.requests.filter(req=>req.url().endsWith('/activity')&&req.postDataJSON()?.event==='playing').length;await delay(15500);
    assert.equal(audience.requests.filter(req=>req.url().endsWith('/activity')&&req.postDataJSON()?.event==='playing').length,before);assert.equal((await stats()).tenMinuteSessions,0);
    await position(8,true);await Promise.all([page.waitForResponse(response=>isActivity('playing',response)),page.evaluate(()=>{delete document.hidden;document.dispatchEvent(new Event('visibilitychange'));})]);
    const deadline=Date.now()+35000;
    let credited=await stats();
    while(credited.tenMinuteSessions===0 && Date.now()<deadline){await delay(500);credited=await stats();}
    assert.equal(credited.tenMinuteSessions,1,'continued visible playback earns the final second');
    assert.equal(credited.returningBrowsers,1);assert.equal(credited.consentingStartedBrowsers,1);
    await moderator.page.getByLabel('Programme position (seconds)').fill('44');await moderator.page.getByRole('button',{name:'Seek programme'}).click();await page.getByRole('heading',{name:'Test short 2'}).waitFor();assert.ok(await page.locator('video').evaluate(video=>video.currentTime<15));
    await moderator.page.getByLabel('Programme position (seconds)').fill('89');await moderator.page.getByRole('button',{name:'Seek programme'}).click();await page.getByRole('heading',{name:'Moderated discussion'}).waitFor();assert.equal(await page.locator('video').count(),0);
    await observer.page.route('**/api/screenings/tonight/state',route=>route.fulfill({status:401,body:''}));await visible(observer.page);await observer.page.getByRole('button',{name:'Retry admission'}).waitFor();assert.equal(await observer.page.evaluate(()=>!!localStorage.getItem('token')),true);
    for(const view of [audience,observer,moderator]){assert.equal(view.requests.some(req=>req.url().includes('/socket.io/')),false);assert.deepEqual(await view.page.evaluate(()=>[window.captureRequests,window.peerRequests]),[0,0]);assert.equal(await view.page.getByRole('heading',{name:'Room chat'}).count(),0);}
    await page.route('**/api/screenings/tonight/state',route=>route.fulfill({status:410,body:''}));await visible(page);await page.getByText('This screening has ended. No replay is available.').waitFor();await page.getByRole('link',{name:/Test screening: next/}).waitFor();
  });
  await suite.test('passcode, capacity, watch-only seat reuse, revocation, transfer and leave',async()=>{
    const created=await api('POST','/rooms',host.token,{roomName:'Unlisted fixture',allowGuestViewers:true,isPrivate:true,passcode:'guest-pass',maxParticipants:2});const id=created.body.room.roomId;const room=`/rooms/${id}`;const address=`${origin}/room/${id}`;
    const guest=await visit(member);await guest.page.goto(address);await guest.page.getByLabel('Guest passcode').fill('wrong');await guest.page.getByRole('button',{name:'Watch as guest'}).click();await guest.page.getByRole('alert').filter({hasText:/passcode/i}).waitFor();
    await guest.page.getByLabel('Guest passcode').fill('guest-pass');await guest.page.getByRole('button',{name:'Watch as guest'}).click();await guest.page.getByRole('heading',{name:'Unlisted fixture'}).waitFor();await guest.page.reload();await guest.page.getByRole('heading',{name:'Unlisted fixture'}).waitFor();assert.equal(guest.requests.filter(req=>req.method()==='POST'&&req.url().endsWith('/guest-access')).length,2);assert.equal(guest.requests.some(req=>req.url().includes('/socket.io/')),false);
    const other=await visit();await other.page.goto(address);await other.page.getByLabel('Guest passcode').fill('guest-pass');await other.page.getByRole('button',{name:'Watch as guest'}).click();await other.page.getByRole('alert').filter({hasText:/full/}).waitFor();
    await guest.page.getByRole('button',{name:'Leave guest viewing'}).click();await guest.page.waitForURL(origin+'/');await other.page.getByRole('button',{name:'Watch as guest'}).click();await other.page.getByRole('heading',{name:'Unlisted fixture'}).waitFor();
    await moderator.page.goto(address);await moderator.page.getByText('Host settings',{exact:true}).click();await moderator.page.getByLabel('Allow guests to watch with the link').click();await other.page.getByRole('button',{name:'Back to invitation'}).waitFor();assert.equal(await moderator.page.getByLabel('Allow guests to watch with the link').isChecked(),false);
    await api('POST',`${room}/join`,member.token,{passcode:'guest-pass'});await guest.page.goto(address);await guest.page.getByRole('heading',{name:'Room chat'}).waitFor();await visible(moderator.page);await moderator.page.getByLabel('New host').selectOption(member.user._id);await moderator.page.getByRole('button',{name:'Transfer hosting'}).click();
    await guest.page.getByText('Host settings',{exact:true}).waitFor();moderator.page.once('dialog',dialog=>dialog.accept());await moderator.page.getByRole('button',{name:'Leave room',exact:true}).click();await moderator.page.waitForURL(origin+'/room');assert.equal((await api('GET',`${room}/members`,member.token)).body.members.length,1);
    assert.ok(!JSON.stringify((await api('GET','/screenings/programme')).body).includes(id));
    await api('PATCH',`${room}/guest-access`,member.token,{enabled:true});await other.page.reload();await other.page.getByLabel('Guest passcode').fill('guest-pass');await other.page.getByRole('button',{name:'Watch as guest'}).click();await other.page.getByRole('heading',{name:'Unlisted fixture'}).waitFor();
    await backend('./src/models/Room').updateOne({roomId:id},{$set:{'guestSeats.0.until':new Date(0)}});await visible(other.page);await other.page.getByRole('button',{name:'Back to invitation'}).waitFor();
  });
});
