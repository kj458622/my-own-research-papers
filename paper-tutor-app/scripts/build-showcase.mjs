// 공개 보기판(읽기 전용 정적 사이트) 빌드.
// 앱 폴더를 .showcase-build/ 로 복사하되 app/api(서버 기능)는 빼고, 거기서 NEXT_PUBLIC_SHOWCASE=1 로 빌드한다.
// 이렇게 하면 실행 중인 앱(npm run dev)의 .next 폴더를 건드리지 않는다. 결과는 out/ 으로 옮긴다.
// 다음 단계: node scripts/export-showcase.mjs (앱이 3003에서 켜져 있어야 한다)
import fs from "node:fs";
import path from "node:path";
import { spawnSync } from "node:child_process";

const APP = process.cwd();
const WORK = path.join(APP, ".showcase-build");
const COPY = ["app", "components", "lib", "next.config.mjs", "next-env.d.ts", "tsconfig.json", "package.json"];

fs.rmSync(WORK, { recursive: true, force: true });
fs.mkdirSync(WORK);
for (const name of COPY) {
  if (!fs.existsSync(path.join(APP, name))) continue;
  fs.cpSync(path.join(APP, name), path.join(WORK, name), { recursive: true });
}
if (fs.existsSync(path.join(APP, "public"))) fs.cpSync(path.join(APP, "public"), path.join(WORK, "public"), { recursive: true });
fs.rmSync(path.join(WORK, "app", "api"), { recursive: true, force: true });
fs.symlinkSync(path.join(APP, "node_modules"), path.join(WORK, "node_modules"), "dir");

const next = path.join(APP, "node_modules", ".bin", process.platform === "win32" ? "next.cmd" : "next");
const run = spawnSync(next, ["build"], { cwd: WORK, stdio: "inherit", env: { ...process.env, NEXT_PUBLIC_SHOWCASE: "1" }, shell: process.platform === "win32" });
if (run.status !== 0) {
  console.error("공개 보기판 빌드에 실패했습니다. 위 오류를 확인하세요.");
  process.exit(run.status || 1);
}

fs.rmSync(path.join(APP, "out"), { recursive: true, force: true });
fs.renameSync(path.join(WORK, "out"), path.join(APP, "out"));
fs.rmSync(WORK, { recursive: true, force: true });
console.log("out/ 에 공개 보기판을 만들었습니다. 이어서 node scripts/export-showcase.mjs 로 자료를 넣으세요.");
