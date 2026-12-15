// 이미지·글꼴 파일과 ?inline CSS를 가져올 때의 타입입니다(Vite가 주소나 문자열로 바꿉니다).
declare module '*.png' { const url: string; export default url; }
declare module '*.woff2' { const url: string; export default url; }
declare module '*.css?inline' { const css: string; export default css; }
