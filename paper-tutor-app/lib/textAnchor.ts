/**
 * 형광펜 자리 찾기 (브라우저 전용).
 * 화면의 글자를 한 줄 문자열(model.text)로 펼치고, 각 글자가 어느 Text 노드의 몇 번째 글자인지 기억한다.
 * 형광펜은 "칠한 글자 + 앞 32자 + 뒤 32자"로 저장하고, 다시 그릴 때 문자열에서 가장 잘 맞는 자리를 찾는다.
 * 그래서 화면이 새로 그려지거나(번역 갱신, 보기 전환) 문단 구조가 조금 달라도 같은 문장을 다시 찾는다.
 */

export type TextModel = {
  text: string;
  /** model.text[i] 가 온 자리. 문단 사이에 넣은 빈칸은 null */
  map: ({ node: Text; off: number } | null)[];
  /** Text 노드의 각 글자 경계(0..length)가 model.text 의 몇 번째인지 */
  nodeIndex: Map<Text, number[]>;
  nodes: Text[];
  /** Text 노드가 들어 있는 글 상자. 칠할 범위를 상자마다 끊어, 사이에 낀 다른 쪽 글이 칠해지지 않게 한다 */
  rootOf: Map<Text, Element>;
};

export type Anchor = { text: string; prefix: string; suffix: string };

const AROUND = 32;

const BLOCK_TAGS = new Set([
  "P", "LI", "UL", "OL", "H1", "H2", "H3", "H4", "H5", "H6", "DIV", "TABLE", "TR", "TD", "TH",
  "BLOCKQUOTE", "PRE", "FIGURE", "FIGCAPTION", "SECTION", "DL", "DT", "DD"
]);

function isBlock(el: Element) {
  return BLOCK_TAGS.has(el.tagName) || el.classList.contains("katex-display");
}

function blockOf(node: Node, root: Element): Element {
  let el = node.parentElement;
  while (el && el !== root) {
    if (isBlock(el)) return el;
    el = el.parentElement;
  }
  return root;
}

/** 형광펜을 칠할 수 있는 글 상자들. PDF 쪽과 서로 겹친 상자는 뺀다. */
export function sideContainers(side: string): Element[] {
  const all = Array.from(document.querySelectorAll(`.reading-text [data-hl-side="${side}"]`));
  return all.filter((el) => !el.closest(".pdf-doc") && !el.parentElement?.closest(`[data-hl-side="${side}"]`));
}

export function buildModel(containers: Element[]): TextModel {
  let text = "";
  const map: TextModel["map"] = [];
  const nodeIndex = new Map<Text, number[]>();
  const nodes: Text[] = [];
  const rootOf = new Map<Text, Element>();
  let lastSpace = true;
  const space = () => {
    if (!lastSpace) {
      text += " ";
      map.push(null);
      lastSpace = true;
    }
  };

  for (const root of containers) {
    space();
    let lastBlock: Element | null = null;
    const walker = document.createTreeWalker(root, NodeFilter.SHOW_ELEMENT | NodeFilter.SHOW_TEXT, {
      acceptNode(n) {
        if (n.nodeType === Node.ELEMENT_NODE) {
          const el = n as Element;
          // KaTeX 는 같은 수식을 화면용(katex-html)과 읽기 도구용(katex-mathml) 두 번 넣는다. 화면용만 센다.
          if (el.classList.contains("katex-mathml") || el.tagName === "SCRIPT" || el.tagName === "STYLE") {
            return NodeFilter.FILTER_REJECT;
          }
        }
        return NodeFilter.FILTER_ACCEPT;
      }
    });
    for (let n = walker.nextNode(); n; n = walker.nextNode()) {
      if (n.nodeType === Node.ELEMENT_NODE) {
        if ((n as Element).tagName === "BR") space();
        continue;
      }
      const node = n as Text;
      const data = node.data;
      if (!data) continue;
      const block = blockOf(node, root);
      if (block !== lastBlock) {
        space();
        lastBlock = block;
      }
      const idx = new Array<number>(data.length + 1);
      for (let i = 0; i < data.length; i++) {
        idx[i] = text.length;
        const ch = data[i];
        if (/\s/.test(ch)) {
          if (!lastSpace) {
            text += " ";
            map.push({ node, off: i });
            lastSpace = true;
          }
        } else {
          text += ch;
          map.push({ node, off: i });
          lastSpace = false;
        }
      }
      idx[data.length] = text.length;
      nodeIndex.set(node, idx);
      nodes.push(node);
      rootOf.set(node, root);
    }
  }
  return { text, map, nodeIndex, nodes, rootOf };
}

/** 화면의 한 점(선택 시작·끝)을 model.text 의 위치로 바꾼다. */
export function pointToIndex(model: TextModel, container: Node, offset: number): number {
  if (container.nodeType === Node.TEXT_NODE) {
    const idx = model.nodeIndex.get(container as Text);
    if (idx) return idx[Math.max(0, Math.min(offset, idx.length - 1))];
  }
  const pt = document.createRange();
  try {
    pt.setStart(container, offset);
  } catch {
    return model.text.length;
  }
  pt.collapse(true);
  // 그 점보다 뒤에서 시작하는 첫 Text 노드를 찾는다 (노드는 문서 순서대로 들어 있다)
  let lo = 0;
  let hi = model.nodes.length;
  while (lo < hi) {
    const mid = (lo + hi) >> 1;
    let after = false;
    try {
      after = pt.comparePoint(model.nodes[mid], 0) >= 0;
    } catch {
      after = false;
    }
    if (after) hi = mid;
    else lo = mid + 1;
  }
  if (lo >= model.nodes.length) return model.text.length;
  return model.nodeIndex.get(model.nodes[lo])![0];
}

/** 선택한 구간 [s, e)를 저장할 꼴로. 앞뒤 빈칸은 뺀다. */
export function makeAnchor(model: TextModel, s: number, e: number): (Anchor & { s: number; e: number }) | null {
  while (s < e && model.text[s] === " ") s++;
  while (e > s && model.text[e - 1] === " ") e--;
  if (e <= s) return null;
  return {
    text: model.text.slice(s, e),
    prefix: model.text.slice(Math.max(0, s - AROUND), s),
    suffix: model.text.slice(e, e + AROUND),
    s,
    e
  };
}

function sameTail(a: string, b: string) {
  let n = 0;
  while (n < a.length && n < b.length && a[a.length - 1 - n] === b[b.length - 1 - n]) n++;
  return n;
}

function sameHead(a: string, b: string) {
  let n = 0;
  while (n < a.length && n < b.length && a[n] === b[n]) n++;
  return n;
}

function bestMatch(hay: string, a: Anchor): [number, number] | null {
  if (!a.text) return null;
  let best = -1;
  let bestScore = -1;
  let tries = 0;
  for (let i = hay.indexOf(a.text); i !== -1 && tries < 400; i = hay.indexOf(a.text, i + 1), tries++) {
    const before = hay.slice(Math.max(0, i - a.prefix.length), i);
    const after = hay.slice(i + a.text.length, i + a.text.length + a.suffix.length);
    const score = sameTail(before, a.prefix) + sameHead(after, a.suffix);
    if (score > bestScore) {
      bestScore = score;
      best = i;
    }
  }
  return best < 0 ? null : [best, best + a.text.length];
}

/** 저장한 형광펜이 지금 화면의 어디인지. 못 찾으면 null */
export function findAnchor(model: TextModel, a: Anchor): [number, number] | null {
  const exact = bestMatch(model.text, a);
  if (exact) return exact;
  // 빈칸 차이만 있는 경우(보기마다 줄바꿈·문단 나눔이 다를 때)를 위해 빈칸을 다 뺀 글자로 한 번 더 찾는다
  const pos: number[] = [];
  let compact = "";
  for (let i = 0; i < model.text.length; i++) {
    if (model.text[i] !== " ") {
      compact += model.text[i];
      pos.push(i);
    }
  }
  const strip = (s: string) => s.replace(/\s+/g, "");
  const hit = bestMatch(compact, { text: strip(a.text), prefix: strip(a.prefix), suffix: strip(a.suffix) });
  if (!hit) return null;
  return [pos[hit[0]], pos[hit[1] - 1] + 1];
}

/**
 * model.text 의 구간을 화면의 Range 들로.
 * 나란히 보기에서는 원문 문단 사이에 번역 문단이 끼어 있으므로, 글 상자가 바뀔 때마다 Range 를 끊는다.
 */
export function indexToRanges(model: TextModel, s: number, e: number): Range[] {
  const out: Range[] = [];
  let first: { node: Text; off: number } | null = null;
  let last: { node: Text; off: number } | null = null;
  let root: Element | null = null;
  const flush = (a: { node: Text; off: number } | null, b: { node: Text; off: number } | null) => {
    if (!a || !b) return;
    try {
      const r = document.createRange();
      r.setStart(a.node, a.off);
      r.setEnd(b.node, Math.min(b.off + 1, b.node.length));
      out.push(r);
    } catch {
      /* 그 사이 화면이 바뀌었으면 건너뛴다 */
    }
  };
  for (let i = Math.max(0, s); i < Math.min(e, model.map.length); i++) {
    const p = model.map[i];
    if (!p) continue;
    const r = model.rootOf.get(p.node) || null;
    if (r !== root) {
      flush(first, last);
      first = p;
      root = r;
    }
    last = p;
  }
  flush(first, last);
  return out;
}

/** 화면의 노드가 어느 쪽(원문 orig / 번역 ko) 글 상자 안인지. PDF 안이거나 상자 밖이면 null */
export function sideOf(node: Node | null): string | null {
  const el = node ? (node.nodeType === Node.ELEMENT_NODE ? (node as Element) : node.parentElement) : null;
  const box = el?.closest("[data-hl-side]");
  if (!box || box.closest(".pdf-doc") || !box.closest(".reading-text")) return null;
  return box.getAttribute("data-hl-side");
}
