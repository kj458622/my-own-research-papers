import fs from "node:fs";

/** @type {import('next').NextConfig} */
const showcase = process.env.NEXT_PUBLIC_SHOWCASE === "1";

// 공개 보기판은 scripts/build-showcase.mjs 가 API 폴더를 뺀 복사본에서 빌드한다.
// 이 폴더에서 바로 빌드하면 실행 중인 앱의 .next 를 덮어쓰고 API 때문에 실패하므로 막는다.
if (showcase && fs.existsSync(new URL("./app/api", import.meta.url))) {
  throw new Error("공개 보기판은 npm run showcase 로 빌드하세요 (scripts/build-showcase.mjs).");
}

const nextConfig = showcase
  ? {
      // 공개 보기판: 서버 없이 HTML·JS·JSON 파일만 만든다(out 폴더).
      output: "export"
    }
  : {
      // 업로드 PDF는 수십 MB가 될 수 있다 (라우트 핸들러는 스트리밍이라 별도 제한 없음)
      experimental: { serverActions: { bodySizeLimit: "100mb" } }
    };

export default nextConfig;
