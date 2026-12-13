// 공개 보기판 자료 뽑기.
// 순서: (1) 내 컴퓨터에서 앱(npm run dev, 3003)을 켠다  (2) NEXT_PUBLIC_SHOWCASE=1 npx next build  (3) node scripts/export-showcase.mjs
// 결과는 out/data/ 에 쌓인다. 화면은 components/ShowcaseShim.tsx 가 /api/... 대신 이 파일들을 읽는다.
// 저작권 때문에 논문 원문·번역·그림·질문 기록은 싣지 않는다. 요약·해설·개념 위키·내 카드·다이어그램만 싣는다.
import fs from "node:fs";
import path from "node:path";

const BASE = process.env.SHOWCASE_SOURCE || "http://localhost:3003";
const APP = process.cwd();
const OUT = path.join(APP, "out");
const DATA = path.join(OUT, "data");
const LIB = path.resolve(APP, "..", "library");

if (!fs.existsSync(path.join(OUT, "index.html"))) {
  console.error("out/index.html 이 없습니다. 먼저 NEXT_PUBLIC_SHOWCASE=1 npx next build 를 실행하세요.");
  process.exit(1);
}
fs.rmSync(DATA, { recursive: true, force: true });

/** lib/showcase.ts 의 pageDataName 과 같은 규칙 */
const pageDataName = (rel) => rel.replace(/[^A-Za-z0-9._-]/g, "_");
const notice = (id) =>
  `공개 보기판에는 논문 원문과 번역을 싣지 않았습니다.${id ? ` 원문은 arXiv에서 볼 수 있습니다: https://arxiv.org/abs/${id}` : ""}`;

async function get(p) {
  const res = await fetch(BASE + p);
  const body = await res.json();
  if (!res.ok || body.ok === false) throw new Error(`${p}: ${body.error || res.status}`);
  return body;
}

let written = 0;
function write(rel, obj) {
  const file = path.join(DATA, rel);
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, JSON.stringify(obj));
  written += 1;
}

/** 내 컴퓨터 경로가 든 글자는 비운다. 지운 자리를 모아 마지막에 알린다. */
const scrubbed = [];
function scrub(value, where = "") {
  if (typeof value === "string") {
    if (/\/home\/|\/Users\/|[A-Za-z]:\\/.test(value)) { scrubbed.push(where); return ""; }
    // PDF에서 뽑은 초록에 저자 연락처가 섞여 들어오는 일이 있어 이메일 주소는 가린다.
    const masked = value.replace(/[A-Za-z0-9._%+-]+@[A-Za-z0-9-]+(\.[A-Za-z0-9-]+)*\.[A-Za-z]{2,}/g, "[이메일 생략]");
    if (masked !== value) scrubbed.push(`${where}(이메일)`);
    return masked;
  }
  if (Array.isArray(value)) return value.map((v, i) => scrub(v, `${where}[${i}]`));
  if (value && typeof value === "object") return Object.fromEntries(Object.entries(value).map(([k, v]) => [k, scrub(v, `${where}.${k}`)]));
  return value;
}

/** 목록에 보이는 숫자 중 공개판에 없는 것(번역·그림·질문)은 0으로 */
function listEntry(p) {
  return { ...p, translated: 0, figures: 0, figuresExplained: 0, qaCount: 0, pipelineRunning: false };
}

// 공개판에 싣지 않는 논문. paper-2는 paper와 같은 PDF를 두 번 넣은 것이다(위키는 paper만 가리킨다).
// 내 컴퓨터의 자료는 그대로 두고 공개판에서만 뺀다.
const HIDE = new Set(["paper-2"]);
const shown = (p) => !HIDE.has(p.slug);

const library = await get("/api/library");
// 기록·규칙·점검 결과는 공개판 화면에 나오지 않으므로 싣지 않는다.
write("library.json", scrub({ ...library, papers: library.papers.filter(shown).map(listEntry), qa: [], log: "", rules: "", lint: null, boot: { created: false, count: 0 } }, "library"));

const list = await get("/api/papers");
list.papers = list.papers.filter(shown);
write("papers.json", scrub({ ok: true, papers: list.papers.map(listEntry), apiReady: false, model: "" }, "papers"));

for (const { slug } of list.papers) {
  const { paper } = await get(`/api/papers/${slug}`);
  const id = paper.meta.arxiv_id || "";
  const safe = {
    ...paper,
    status: { stage: paper.status.stage, added_at: paper.status.added_at, pipeline: null },
    sections: paper.sections.map(({ text: _text, ko: _ko, ...rest }) => ({ ...rest, text: notice(id) })),
    figures: [],
    qa: []
  };
  write(`papers/${slug}.json`, scrub({ ok: true, paper: safe }, slug));
  write(`papers/${slug}.card.json`, scrub(await get(`/api/papers/${slug}/card`), `${slug}.card`));
  write(`papers/${slug}.diagrams.json`, scrub(await get(`/api/papers/${slug}/diagrams`), `${slug}.diagrams`));
}

// 화면이 부르는 위키 페이지만: wiki/ 아래 전부와 index.md
const pages = ["index.md"];
(function walk(dir) {
  for (const name of fs.readdirSync(path.join(LIB, dir))) {
    const rel = dir ? `${dir}/${name}` : name;
    if (fs.statSync(path.join(LIB, rel)).isDirectory()) walk(rel);
    else if (name.endsWith(".md")) pages.push(rel);
  }
})("wiki");
for (const rel of pages) write(`page/${pageDataName(rel)}.json`, scrub(await get(`/api/library/page?path=${encodeURIComponent(rel)}`), rel));

// 공개 전 훑어보기: 경로·이메일·전화·키처럼 보이는 글자
const patterns = {
  "내 컴퓨터 경로": /\/home\/[a-z]|\/Users\/[A-Za-z]|[A-Za-z]:\\Users/,
  "이메일": /[A-Za-z0-9._%+-]+@[A-Za-z0-9-]+\.[A-Za-z.]{2,}/,
  "전화번호": /\b01[016789][- ]?\d{3,4}[- ]?\d{4}\b/,
  "키 모양": /\bsk-[A-Za-z0-9_-]{16,}|api[_-]?key\s*[:=]\s*["'][^"']{8,}|password\s*[:=]\s*["'][^"']+/i
};
const hits = [];
(function scan(dir) {
  for (const name of fs.readdirSync(dir)) {
    const file = path.join(dir, name);
    if (fs.statSync(file).isDirectory()) { scan(file); continue; }
    if (!/\.(html|js|json|css|txt)$/.test(name)) continue;
    const text = fs.readFileSync(file, "utf8");
    for (const [label, re] of Object.entries(patterns)) {
      const m = text.match(re);
      if (m) hits.push(`${label}: ${path.relative(OUT, file)} → ${m[0].slice(0, 60)}`);
    }
  }
})(OUT);

console.log(`자료 파일 ${written}개를 out/data 에 썼습니다 (논문 ${list.papers.length}편, 위키 페이지 ${pages.length}개).`);
console.log(scrubbed.length ? `경로를 비우거나 이메일을 가린 칸 ${scrubbed.length}곳: ${scrubbed.slice(0, 8).join(", ")}` : "비우거나 가린 칸 없음");
console.log(hits.length ? `확인할 글자 ${hits.length}곳:\n  ${hits.join("\n  ")}` : "경로·이메일·전화·키처럼 보이는 글자 없음");
