// 작업 공간이 없을 때 사용자 탭(--tab)을 다루는 명령을 확인합니다: 빈 창을 만들지 않는지, 차단 사이트·설정 화면·승인 확인이 빠지지 않는지 봅니다.
// 사용법: node tests/user-tab-smoke.mjs [nabitab 실행 파일] [확장 폴더]
import { check, until, withChromium } from './chromium.mjs';

await withChromium(async ({ run, sw, tab, set, noSpace, hit, fresh }) => {
  let r;
  for (const [cmd, ...args] of [['text'], ['snap'], ['eval', 'document.title'], ['click', 'text=평범한 버튼']]) {
    await fresh();
    r = await run(cmd, ...args, '--tab', tab);
    check(`${cmd} --tab은 작업 창을 만들지 않음`, r.ok && await noSpace(), r.text);
  }
  await fresh();
  r = await run('text', '--tab', '999999999');
  check('없는 탭 번호는 창을 만들지 않고 오류', !r.ok && /탭이 없습니다/.test(r.text) && await noSpace(), r.text);

  for (const [cmd, ...args] of [['text'], ['click', 'text=계정 삭제']]) {
    await fresh({ blocked: ['127.0.0.1'], approval: 'allow' });
    r = await run(cmd, ...args, '--tab', tab);
    check(`차단 사이트는 첫 ${cmd} --tab부터 막음`, !r.ok && /접근을 막은 사이트/.test(r.text) && !(await hit()) && await noSpace(), r.text);
  }
  await fresh({ userTabs: 'block' });
  r = await run('text', '--tab', tab);
  check('일반 탭 접근을 끄면 막음', !r.ok && /사용자의 탭을 쓰지 못하게/.test(r.text) && await noSpace(), r.text);

  const own = await sw(`chrome.tabs.create({ url: chrome.runtime.getURL('ui/options.html'), active: false }).then((t) => t.id)`);
  await until(() => sw(`chrome.tabs.get(${own}).then((t) => t.status === 'complete')`));
  await fresh({ ownPages: 'block' });
  r = await run('text', '--tab', String(own));
  check('설정 화면은 첫 명령부터 막음', !r.ok && /설정 접근: 차단/.test(r.text), r.text);
  await sw(`chrome.tabs.remove(${own})`);

  for (const allow of [false, true]) {
    await fresh({ approval: 'ask', notifyApproval: false });
    const click = run('click', 'text=계정 삭제', '--tab', tab);
    const asked = await until(() => sw(`spaces.get('default')?.approval?.waiting === true`), 8000).catch(() => false);
    const early = await hit();
    if (asked) await sw(`API.approve({ name: 'default', allow: ${allow} })`);
    r = await click;
    check(`민감한 버튼은 승인 창을 띄우고, ${allow ? '허용하면 누름' : '거부하면 누르지 않음'}`, asked && !early && r.ok === allow && !!(await hit()) === allow, r.text);
  }

  await fresh();
  r = await run('snap');
  check('탭을 지정하지 않은 명령은 전처럼 작업 창을 씀', r.ok && (await sw('spaces.size')) === 1, r.text);
});
