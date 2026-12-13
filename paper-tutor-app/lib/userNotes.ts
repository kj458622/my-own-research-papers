import fs from "node:fs";
import path from "node:path";
import { paperDir, readJson, readMeta, readSections } from "@/lib/library";
import {
  LIMITS,
  cleanHighlight,
  cleanSketch,
  type Sketch,
  type UserHighlight
} from "@/lib/userMarks";

/**
 * 형광펜(highlights.json)과 그림 메모(sketches.json)를 논문 폴더에 읽고 쓴다.
 * 논문 원래 파일(meta.json, sections.json, ko/… 등)은 읽기만 하고 고치지 않는다.
 */

const SLUG_RE = /^[a-z0-9][a-z0-9-]{0,119}$/i;

/** 주소로 들어온 논문 이름이 안전하고 실제 있는 논문인지. 폴더 밖을 가리키는 이름(../ 등)은 막는다. */
export function knownPaper(slug: string): boolean {
  return SLUG_RE.test(slug) && !!readMeta(slug);
}

export function sectionIds(slug: string): Set<string> {
  return new Set(readSections(slug).map((s) => String(s.id)));
}

function file(slug: string, name: "highlights.json" | "sketches.json") {
  return path.join(paperDir(slug), name);
}

/** 쓰다가 멈춰도 파일이 반쯤 깨지지 않게, 옆 파일에 다 쓴 뒤 이름을 바꾼다. */
function writeAtomic(target: string, data: unknown): boolean {
  const body = JSON.stringify(data, null, 2);
  if (Buffer.byteLength(body, "utf8") > LIMITS.fileBytes) return false;
  const tmp = `${target}.${process.pid}.tmp`;
  fs.writeFileSync(tmp, body, "utf8");
  fs.renameSync(tmp, target);
  return true;
}

export function readHighlights(slug: string): UserHighlight[] {
  const d = readJson<{ items?: unknown }>(file(slug, "highlights.json"), {});
  const items = Array.isArray(d.items) ? d.items : [];
  return items.map(cleanHighlight).filter((h): h is UserHighlight => !!h).slice(0, LIMITS.hlItems);
}

export function writeHighlights(slug: string, items: UserHighlight[]): boolean {
  return writeAtomic(file(slug, "highlights.json"), { version: 1, items: items.slice(0, LIMITS.hlItems) });
}

export function readSketches(slug: string): Sketch[] {
  const d = readJson<{ items?: unknown }>(file(slug, "sketches.json"), {});
  const items = Array.isArray(d.items) ? d.items : [];
  return items.map(cleanSketch).filter((s): s is Sketch => !!s).slice(0, LIMITS.sketches);
}

export function writeSketches(slug: string, items: Sketch[]): boolean {
  return writeAtomic(file(slug, "sketches.json"), { version: 1, items: items.slice(0, LIMITS.sketches) });
}
