// 작업 공간 창 없이 사용자 탭만 다루는 작업을 툴바 패널에서 보고 멈출 수 있는지, net·log가 차단 사이트 확인을 받는지 봅니다.
// 사용법: node tests/stop-smoke.mjs [nabitab 실행 파일] [확장 폴더]
import fs from 'node:fs';
import { check, sleep, until, withChromium } from './chromium.mjs';

await withChromium(async ({ run, attach, sw, url, ID, tab, loaded, set, noSpace, hit, fresh }) => {
  const rows = () => sw('spaceSummary()');
  const click = () => run('click', 'text=계정 삭제', '--tab', tab);
  const local = url.replace('127.0.0.1', 'localhost'); // 같은 시험 서버를 다른 사이트 이름으로 엽니다.
  const go = async (u) => { await sw(`chrome.tabs.update(${tab}, { url: ${JSON.stringify(u)} }).then(() => 0)`); await loaded(u); };
  let r, list;

  // ---- net·log의 차단 사이트 확인 ----
  for (const cmd of ['net', 'log']) {
    await fresh({ blocked: ['127.0.0.1'] });
    r = await run(cmd, 'start', '--tab', tab);
    check(`차단 사이트는 ${cmd} start를 막음`, !r.ok && /접근을 막은 사이트/.test(r.text) && !(await rows()).length, r.text);
  }
  await fresh();
  await run('net', 'start', '--tab', tab);
  await until(async () => /api\?127/.test((await run('net', 'list', '--tab', tab)).text));
  check('차단하지 않은 사이트는 net으로 읽음', true);
  await set({ blocked: ['localhost'] });
  await run('log', 'start', '--console', '--tab', tab);
  await go(local);
  await sleep(1500);
  r = await run('net', 'list', '--tab', tab);
  check('차단 사이트에서는 net list를 막음', !r.ok && /접근을 막은 사이트/.test(r.text), r.text);
  await go(url);
  r = await run('net', 'list', '--tab', tab);
  check('차단 사이트에 있는 동안의 응답은 기록하지 않음', r.ok && /api\?127/.test(r.text) && !/api\?localhost/.test(r.text), r.text.split('\n').at(-1));
  await set({ blocked: ['127.0.0.1'] });
  check('차단 사이트에서도 net stop과 log stop은 됨', (await run('net', 'stop', '--tab', tab)).ok && (await run('log', 'stop', '--tab', tab)).ok);
  await fresh();
  await run('open', url);
  await set({ blocked: ['127.0.0.1'] });
  r = await run('net', 'start');
  check('에이전트 창의 탭에서도 net을 막음', !r.ok && /접근을 막은 사이트/.test(r.text), r.text);

  // ---- 패널 표시와 정지 ----
  await fresh({ approval: 'allow' });
  await run('text', '--tab', tab);
  list = await rows();
  check('사용자 탭 작업이 목록에 나옴', list.length === 1 && list[0].userTab && list[0].url === url && !list[0].owned && await noSpace(), JSON.stringify(list));

  const popup = await sw(`chrome.tabs.create({ url: chrome.runtime.getURL('ui/popup.html'), active: false }).then((t) => t.id)`);
  const ui = await attach((t) => t.url === `chrome-extension://${ID}/ui/popup.html`);
  const press = (title) => ui(`(() => { const b = document.querySelector('button.icon-btn[title="${title}"]'); b?.click(); return !!b; })()`);
  const shown = await until(() => ui(`document.body.innerText.includes('127.0.0.1 · 내 탭') && !!document.querySelector('button.icon-btn[title="정지"]')`)).catch(() => false);
  check('패널에 내 탭 작업과 정지 버튼이 보임', shown, await ui('document.body.innerText.slice(0, 200)'));
  if (process.env.SHOT) fs.writeFileSync(process.env.SHOT + '-working.png', Buffer.from((await ui.send('Page.captureScreenshot', {})).data, 'base64'));
  const pressed = await press('정지');
  await until(async () => (await rows())[0]?.owned === 'stopped', 3000).catch(() => {});
  r = await click();
  check('패널에서 정지하면 누르지 못함', pressed && !r.ok && /멈췄습니다/.test(r.text) && !(await hit()), r.text);
  check('정지 뒤에는 새 창도 열지 못함', !(await run('open', url)).ok && await noSpace());
  check('정지 뒤에도 읽기는 됨', (await run('text', '--tab', tab)).ok);
  await until(() => ui(`!!document.querySelector('button.icon-btn[title="재개"]')`), 3000).catch(() => {});
  check('멈춘 줄에는 재개만 있음', await ui(`[...document.querySelectorAll('button.icon-btn')].map((b) => b.title).join()`) === '재개');
  if (process.env.SHOT) fs.writeFileSync(process.env.SHOT + '-stopped.png', Buffer.from((await ui.send('Page.captureScreenshot', {})).data, 'base64'));
  await run('release');
  check('release로 정지가 풀리지 않음', !(await click()).ok && !(await hit()));
  await press('재개');
  await until(async () => (await rows())[0]?.owned === false, 3000).catch(() => {});
  r = await click();
  check('재개하면 다시 누름', r.ok && !!(await hit()), r.text);
  await sw(`API.close({ name: 'default' })`);
  check('목록에서 빼도 탭은 그대로', !(await rows()).length && await sw(`chrome.tabs.get(${tab}).then(() => true, () => false)`));
  await sw(`chrome.tabs.remove(${popup})`);

  await fresh({ approval: 'allow' });
  await run('text', '--tab', tab);
  await sw('API.stopAll()');
  check('전체 정지가 내 탭 작업도 멈춤', !(await click()).ok && !(await hit()));
  r = await run('reclaim');
  check('reclaim으로 되찾음', r.ok && (await click()).ok && !!(await hit()), r.text);

  await fresh({ approval: 'allow', reclaim: 'ask', notifyApproval: false });
  await run('text', '--tab', tab);
  await sw(`API.stop({ name: 'default' })`);
  const back = run('reclaim');
  const asked = await until(() => sw(`spaces.get('default')?.approval?.waiting === true`), 8000).catch(() => false);
  const held = await sw(`spaces.get('default')?.userOwned`);
  if (asked) await sw(`API.approve({ name: 'default', allow: false })`);
  r = await back;
  check('수동 승인이면 창에서 묻고, 거부하면 멈춘 채로 둠', asked && held === 'stopped' && !r.ok && !(await click()).ok && !(await hit()), r.text);
  await sw(`API.close({ name: 'default' })`);

  await fresh({ approval: 'allow' });
  await run('text', '--tab', tab);
  await sw(`API.stop({ name: 'default' })`);
  // 다시 불러온 확장의 서비스 워커에는 붙지 못하므로, 눌렸는지는 페이지에서 직접 봅니다.
  const page = await attach((t) => t.type === 'page' && t.url === url);
  // 개발자 모드가 꺼져 있으면 크롬이 다시 불러온 개발용 확장을 꺼 버리므로 먼저 켭니다.
  await sw(`chrome.tabs.create({ url: 'chrome://extensions', active: false }).then(() => 0)`);
  const manage = await attach((t) => t.type === 'page' && t.url.startsWith('chrome://extensions'));
  await until(() => manage(`typeof chrome.developerPrivate?.updateProfileConfiguration === 'function'`));
  await manage(`chrome.developerPrivate.updateProfileConfiguration({ inDeveloperMode: true })`);
  await run('reload');
  await sleep(1500);
  await until(async () => (await run('status')).ok);
  r = await click();
  check('확장을 다시 불러와도 정지가 유지됨', !r.ok && /멈췄습니다/.test(r.text) && !(await page(`document.querySelector('button').dataset.hit || ''`)), r.text);
  r = await run('reclaim');
  check('다시 불러온 뒤에도 되찾으면 누름', r.ok && (await click()).ok && !!(await page(`document.querySelector('button').dataset.hit || ''`)), r.text);
});
