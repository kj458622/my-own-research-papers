/**
 * 개념·비교 페이지가 자라는 단계를 그린 작은 그림. 글자 표시(AI 초안·확인함·다시 볼 것) 옆에 붙인다.
 * 새싹 = AI가 쓴 초안, 나무 = 내가 확인함, 시든 잎 = 원문이 바뀌어 다시 볼 것.
 */
export type GrowthStage = "sprout" | "tree" | "wilt";

export function growthStage(checked: boolean, stale?: boolean): GrowthStage {
  if (stale) return "wilt";
  return checked ? "tree" : "sprout";
}

export default function Growth({ stage, size = 14 }: { stage: GrowthStage; size?: number }) {
  const common = { width: size, height: size, viewBox: "0 0 16 16", "aria-hidden": true, focusable: false, className: `growth ${stage}` } as const;
  if (stage === "sprout") {
    return (
      <svg {...common}>
        <path d="M8 15V8.5" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" fill="none" />
        <path d="M8 9.2C8 6.4 6.2 4.8 2.8 4.8c0 2.9 2 4.4 5.2 4.4z" fill="currentColor" />
        <path d="M8 8.4c0-2.7 1.9-4.4 5.2-4.4 0 2.8-2 4.4-5.2 4.4z" fill="currentColor" opacity=".7" />
      </svg>
    );
  }
  if (stage === "tree") {
    return (
      <svg {...common}>
        <path d="M8 15.2v-4.6" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
        <path d="M8 1.2c2.6 0 4.6 2 4.6 4.4 1.1.6 1.8 1.7 1.8 3 0 2-1.7 3.4-3.7 3.4H5.3c-2 0-3.7-1.4-3.7-3.4 0-1.3.7-2.4 1.8-3C3.4 3.2 5.4 1.2 8 1.2z" fill="currentColor" />
      </svg>
    );
  }
  return (
    <svg {...common}>
      <path d="M5 15.2V8c0-2.6 1.8-4.2 4.6-4" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" fill="none" />
      <path d="M9.6 4c2.2.4 3.5 2.3 3.2 5.3-2.2-.7-3.4-2.6-3.2-5.3z" fill="currentColor" opacity=".85" />
    </svg>
  );
}
