import type { ReactNode } from "react";

/** 쪽수·날짜 같은 짧은 정보를 가운뎃점으로 잇지 않고, 간격을 둔 항목으로 늘어놓는다. 빈 항목은 건너뛴다. */
export default function Meta({ items, className = "" }: { items: (ReactNode | false | null | undefined)[]; className?: string }) {
  const list = items.filter((x) => x !== false && x !== null && x !== undefined && x !== "");
  return (
    <span className={`meta-list ${className}`.trim()}>
      {list.map((x, i) => <span key={i}>{x}</span>)}
    </span>
  );
}
