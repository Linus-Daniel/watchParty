import test from 'node:test';
import assert from 'node:assert/strict';
import { browserFixture } from './browser-fixture.mjs';

test('three browsers watch, call, leave and switch accounts', { timeout: 150000 }, async suite => {
  const {signup, browser, origin} = await browserFixture(suite);
  const names = ['Ava', 'Ben', 'Cam'];
  await Promise.all(names.map(signup));
  async function login(page, name) {
    await page.goto(`${origin}/auth/login`); await page.locator('input[type=email]').fill(`${name}@example.test`);
    await page.locator('input[type=password]').fill('test-password'); await page.getByRole('button', { name: 'Sign In' }).click();
    await page.getByText(`Hello, ${name}`, { exact: true }).waitFor();
  }
  const pages = await Promise.all(names.map(async name => {
    const context = await browser.newContext({ permissions: ['camera', 'microphone'] });
    await context.addInitScript(() => {
      window.captured = []; window.captureMode = 'normal';
      const getMedia = navigator.mediaDevices.getUserMedia.bind(navigator.mediaDevices);
      navigator.mediaDevices.getUserMedia = async constraints => {
        if (window.captureMode === 'deny') throw new DOMException('Permission denied', 'NotAllowedError');
        const stream = await getMedia(constraints); window.captured.push(stream);
        if (window.captureMode === 'delay') await new Promise(resolve => { window.releaseCapture = resolve; });
        return stream;
      };
    });
    const page = await context.newPage(); page.setDefaultTimeout(12000);
    await login(page, name); await page.goto(`${origin}/room`); return page;
  }));
  const [host, guest, third] = pages;
  await host.getByLabel('Room name').fill('Friday night'); await host.getByRole('button', { name: 'Create room', exact: true }).click();
  await host.waitForURL(/\/room\/[a-f0-9]{16}$/); const roomId = host.url().split('/').pop();
  await suite.test('an invite survives signup and the room stays reachable on mobile', async () => {
    const context = await browser.newContext({ viewport: { width: 390, height: 844 } });
    try {
      const visitor = await context.newPage();
      await visitor.goto(origin);
      await visitor.getByRole('heading',{name:'Between screenings.'}).waitFor();
      await visitor.getByRole('button', { name: 'Next print' }).click();
      await visitor.getByAltText(/lighthouse/).waitFor();
      await visitor.getByRole('button', { name: 'Previous print' }).click();
      await visitor.getByAltText(/water tower/).waitFor();
      await visitor.goto(`${origin}/room/${roomId}`);
      await visitor.getByRole('link', { name: 'Sign in to join this room' }).click();
      await visitor.getByRole('link', { name: 'Create an account' }).click();
      await visitor.getByLabel('Your name').fill('Jo');
      await visitor.getByLabel('Email address').fill('jo@example.test');
      await visitor.getByLabel('Password').fill('test-password');
      await visitor.getByRole('button', { name: 'Create account' }).click();
      await visitor.waitForURL(`${origin}/room/${roomId}`);
      assert.equal(await visitor.getByLabel('Room ID').inputValue(), roomId);
      await visitor.getByRole('button', { name: 'Join room', exact: true }).click();
      await visitor.getByRole('heading', { name: 'Friday night' }).waitFor();
      assert.equal(await visitor.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true);
      await visitor.getByRole('link', { name: 'Create or join a room' }).click();
      await visitor.getByRole('link', { name: 'Friday night' }).waitFor();
    } finally { await context.close(); }
  });
  async function join(page) {
    await page.getByLabel('Room ID').fill(roomId); await page.getByRole('button', { name: 'Join room', exact: true }).click();
    await page.getByRole('heading', { name: 'Friday night' }).waitFor();
    assert.equal(await page.evaluate(() => window.captured.length), 0);
  }
  await join(guest);
  await host.getByLabel('Video URL', { exact: true }).fill(`${origin}/fixture.webm`); await host.getByRole('button', { name: 'Set video' }).click();
  await host.getByRole('button', { name: 'Play video' }).click();
  await guest.waitForFunction(() => document.querySelector('video')?.currentTime > 1);
  await join(third); await third.waitForFunction(() => document.querySelector('video')?.currentTime > 1);
  await host.getByRole('button', { name: 'Pause video' }).click();
  await third.waitForFunction(() => document.querySelector('video')?.paused);
  const slider = host.getByRole('slider', { name: 'Seek' }); const bounds = await slider.boundingBox();
  await slider.click({ position: { x: Math.round(bounds.width / 3), y: Math.round(bounds.height / 2) } });
  await Promise.all(pages.map(page => page.waitForFunction(() => document.querySelector('video')?.currentTime > 10 && document.querySelector('video')?.paused)));
  await guest.getByLabel('Message', { exact: true }).fill('Ready to call'); await guest.getByRole('button', { name: 'Send', exact: true }).click();
  await host.getByRole('log').getByText('Ready to call', { exact: false }).waitFor();
  await third.evaluate(() => { window.captureMode = 'deny'; }); await third.getByRole('button', { name: 'Join with camera' }).click();
  await third.getByRole('alert').filter({ hasText: 'Permission denied' }).waitFor();
  await third.evaluate(() => { window.captureMode = 'delay'; }); await third.getByRole('button', { name: 'Join with camera' }).click();
  await third.waitForFunction(() => typeof window.releaseCapture === 'function'); await third.getByRole('button', { name: 'Cancel call' }).click();
  await third.evaluate(() => { window.captureMode = 'normal'; window.releaseCapture(); });
  await third.waitForFunction(() => window.captured.every(stream => stream.getTracks().every(track => track.readyState === 'ended')));
  await third.getByRole('button', {name:'Join with mic only'}).click(); await third.getByRole('button',{name:'Enter call'}).waitFor();
  assert.equal(await third.evaluate(()=>window.captured.at(-1).getVideoTracks().length),0);
  await third.getByRole('button',{name:'Cancel call'}).click();
  async function enterCall(page) {await page.getByRole('button',{name:'Join with camera'}).click();await page.getByRole('button',{name:'Enter call'}).click();}
  await Promise.all(pages.map(enterCall));
  const remoteCount = (page, count) => page.waitForFunction(expected => {
    const elements = Array.from(document.querySelectorAll('figure video:not([aria-label="You"])'));
    return elements.length === expected && elements.every(video => video.readyState >= 2 && video.currentTime > 0 && video.srcObject.getAudioTracks().length && video.srcObject.getVideoTracks().length);
  }, count);
  await Promise.all(pages.map(page => remoteCount(page, 2)));
  await guest.getByRole('button', { name: 'Mute mic' }).click(); await guest.getByRole('button', { name: 'Disable camera' }).click();
  assert.equal(await guest.evaluate(() => window.captured.at(-1).getTracks().every(track => !track.enabled)), true);
  await guest.getByRole('button', { name: 'Hang up' }).click(); await Promise.all([remoteCount(host, 1), remoteCount(third, 1)]);
  assert.equal(await guest.evaluate(() => window.captured.at(-1).getTracks().every(track => track.readyState === 'ended')), true);
  await enterCall(guest); await Promise.all(pages.map(page => remoteCount(page, 2)));
  await guest.getByRole('button',{name:'Hang up'}).click();await Promise.all([remoteCount(host,1),remoteCount(third,1)]);
  await guest.getByRole('button',{name:'Join with mic only'}).click();await guest.getByRole('button',{name:'Enter call'}).click();await remoteCount(guest,2);
  await Promise.all([host,third].map(page=>page.waitForFunction(()=>{const mic=document.querySelector('video[aria-label="Ben"]')?.srcObject;return mic?.getAudioTracks().length===1 && mic.getVideoTracks().length===0;})));
  await third.getByRole('link', { name: 'Create or join a room' }).click(); await remoteCount(guest, 1);await host.waitForFunction(()=>document.querySelectorAll('figure video:not([aria-label="You"])').length===1);
  assert.equal(await third.evaluate(() => window.captured.at(-1).getTracks().every(track => track.readyState === 'ended')), true);
  await host.getByRole('button', { name: 'Logout' }).click(); await host.waitForURL('**/auth/login');
  assert.equal(await host.evaluate(() => localStorage.getItem('token')), null); await remoteCount(guest, 0);
  await login(host, 'Ben'); assert.equal(await host.getByText('Hello, Ava').count(), 0);
});
