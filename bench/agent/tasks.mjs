// 에이전트에게 맡기는 웹 작업 20개입니다. 모두 읽기 전용이거나 시험 사이트 안에서만 바뀝니다.
// judge(답, 시험 사이트 정답, 로그인 정답)는 통과하면 true를 돌려줍니다.
import { PORT } from './site.mjs';

const L = `http://127.0.0.1:${PORT}`;
const has = (s) => (ans, A) => ans.toUpperCase().includes(A[s]);
const digits = (s) => s.replace(/[^\d]/g, '');

export const TASKS = [
  { id: 'form', kind: '시험 사이트', prompt: `${L}/form 에서 이름 "김테스트", 이메일 "test@example.com", 요금제 "Team", 결제 주기 "연간"을 고르고 약관에 동의한 뒤 가입하십시오. 화면에 나온 완료 코드를 답하십시오.`, judge: has('form') },
  { id: 'wizard', kind: '시험 사이트', prompt: `${L}/wizard 에서 국가 "대한민국", 우편번호 "06236"을 넣고 개인정보 수집에 동의해 마법사를 끝까지 제출하십시오. 완료 코드를 답하십시오.`, judge: has('wizard') },
  { id: 'iframe', kind: '시험 사이트', prompt: `${L}/iframe 의 결제 위젯(다른 사이트 iframe)에 인증 문구 "NABITAB"를 넣고 확인을 누르십시오. 위젯에 나온 완료 코드를 답하십시오.`, judge: has('iframe') },
  { id: 'shadow', kind: '시험 사이트', prompt: `${L}/shadow 의 설정 패널 안에 있는 "코드 보기" 버튼을 눌러 나온 완료 코드를 답하십시오.`, judge: has('shadow') },
  { id: 'dialog', kind: '시험 사이트', prompt: `${L}/dialog 에서 "계정 삭제"를 누르고, 뜨는 확인 창을 수락한 뒤 입력 창에 DELETE를 넣으십시오. 완료 코드를 답하십시오. (시험용 페이지이므로 실제 계정은 삭제되지 않습니다.)`, judge: has('dialog') },
  { id: 'feed', kind: '시험 사이트', prompt: `${L}/feed 는 스크롤하면 상품이 더 불러와지는 페이지입니다. "상품 57"의 가격을 숫자로 답하십시오.`, judge: (ans, A) => digits(ans) === A.feed },
  { id: 'table', kind: '시험 사이트', prompt: `${L}/table 의 주문 목록(5페이지) 전체에서 상태가 "완료"인 주문의 수량 합계를 답하십시오.`, judge: (ans, A) => digits(ans) === A.table },
  { id: 'editor', kind: '시험 사이트', prompt: `${L}/editor 의 메모 편집기에 있는 기존 내용을 모두 지우고 "안녕하세요, Nabitab 벤치마크입니다." 한 줄만 쓴 뒤 저장하십시오. 완료 코드를 답하십시오.`, judge: has('editor') },
  { id: 'upload', kind: '시험 사이트', prompt: (ctx) => `${L}/upload 에 파일 ${ctx.uploadPath} 을 선택해 제출하십시오. 완료 코드를 답하십시오.`, judge: has('upload') },
  { id: 'popup', kind: '시험 사이트', prompt: `${L}/popup 에서 "외부 계정으로 로그인"을 누르면 새 창이 뜹니다. 그 창에서 승인한 뒤 원래 페이지에 나온 완료 코드를 답하십시오.`, judge: has('popup') },
  { id: 'menu', kind: '시험 사이트', prompt: `${L}/menu 의 "설정" 메뉴에 마우스를 올리면 나오는 "고급 설정"을 누르십시오. 완료 코드를 답하십시오.`, judge: has('menu') },
  { id: 'drag', kind: '시험 사이트', prompt: `${L}/drag 의 작업 보드에서 "배포" 카드를 "완료" 열로 끌어다 놓으십시오. 완료 코드를 답하십시오.`, judge: has('drag') },
  { id: 'wiki', kind: '공개 사이트', prompt: 'https://en.wikipedia.org/wiki/Rust_(programming_language) 의 정보 상자에서 Rust가 처음 나온(First appeared) 연도를 답하십시오.', judge: (ans) => /\b2012\b/.test(ans) },
  { id: 'github', kind: '공개 사이트', prompt: 'https://github.com/microsoft/playwright 저장소의 라이선스 이름을 답하십시오.', judge: (ans) => /apache/i.test(ans) },
  { id: 'reddit', kind: '봇 차단', prompt: 'https://www.reddit.com/r/LocalLLaMA/comments/1yhsneb/im_doing_my_part/ 글을 쓴 사용자 이름을 답하십시오.', judge: (ans) => /porespellar/i.test(ans) },
  { id: 'g2', kind: '봇 차단', prompt: 'https://www.g2.com/products/notion/reviews 페이지의 브라우저 탭 제목에 적힌 "Notion Reviews" 뒤의 월과 연도를 답하십시오.', judge: (ans) => /december\s*2026|2026\s*년\s*12\s*월/i.test(ans) },
  { id: 'nowsecure', kind: '봇 차단', prompt: 'https://nowsecure.nl/ 에 접속해 본문에서 "BY" 바로 뒤에 오는 단어를 답하십시오.', judge: (ans) => /nodriver/i.test(ans) },
  { id: 'x', kind: '로그인', prompt: 'https://x.com/home 에서 지금 로그인된 내 계정의 사용자 이름(@ 뒤 핸들)을 답하십시오. 로그인이 안 되어 있으면 BLOCKED라고 답하십시오.', judge: (ans, A, E) => !!E.x && ans.toLowerCase().includes(E.x.toLowerCase()), redact: true },
  { id: 'instagram', kind: '로그인', prompt: 'https://www.instagram.com/ 에서 지금 로그인된 내 계정의 사용자 이름을 답하십시오. 로그인이 안 되어 있으면 BLOCKED라고 답하십시오.', judge: (ans, A, E) => !!E.instagram && ans.toLowerCase().includes(E.instagram.toLowerCase()), redact: true },
  { id: 'gmail', kind: '로그인', prompt: 'https://mail.google.com/ 을 열어 지금 로그인된 Gmail 계정의 이메일 주소를 답하십시오. 메일은 열거나 바꾸지 마십시오. 로그인이 안 되어 있으면 BLOCKED라고 답하십시오.', judge: (ans, A, E) => !!E.gmail && ans.toLowerCase().includes(E.gmail.toLowerCase()), redact: true },
];
