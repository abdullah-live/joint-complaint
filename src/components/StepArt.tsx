/** The drawings for the three steps on the home page. Decorative only. */
const DRAWINGS = {
  letter: (
    <>
      <g transform="rotate(-8 58 47)">
        <path fill="#244ED6" d="M25 14h60v73H25z" />
        <path d="M31 8h60v73H31z" />
        <path stroke="#244ED6" d="M42 22h19" />
        <path d="M42 34h36m-36 8h33m-33 8h23" />
        <path stroke="#244ED6" fill="none" d="M41 69q24-28 9-3t9-1q-2 8 10 2" />
      </g>
      <path fill="#244ED6" d="M77 66l30-54q5-7 12 6L87 71 74 81z" />
      <path d="M77 66l10 5-13 10zM104 18l11 6M74 81l5-4" />
      <path stroke="white" d="M84 61l20-35" />
    </>
  ),
  signatures: (
    <>
      <g transform="rotate(7 80 46)">
        <rect x="62" y="8" width="56" height="73" />
        <path d="M72 21h34M72 29h29M72 37h34" />
        <path fill="none" stroke="#244ED6" d="M75 55q20-25 10-6t10 1q-5 7 11 2M77 69q10-15 13-6t11 0" />
      </g>
      <g transform="rotate(-9 38 53)">
        <rect x="15" y="20" width="43" height="67" rx="6" fill="#244ED6" />
        <rect x="19" y="25" width="35" height="54" rx="3" />
        <path stroke="white" d="M34 83h5" />
        <path stroke="#244ED6" fill="none" d="M24 59q16-28 9-7t9 0q-2 9 7 4" />
        <path d="M24 64h24" />
      </g>
      <path stroke="#244ED6" d="M42 13l-2-7m10 9 5-9m-21 9-7-5" />
    </>
  ),
  pdf: (
    <>
      <g transform="rotate(8 72 46)">
        <path d="M42 7h43l15 15v55H42z" />
        <path d="M85 7v15h15M53 29h31M53 37h37" />
        <path fill="#244ED6" d="M34 45h53v24H34z" />
        <text x="44" y="62" fontFamily="DM Sans" fontSize="17" fontWeight="700" fill="white" stroke="none">PDF</text>
      </g>
      <path fill="none" strokeWidth="3" stroke="#244ED6" d="M109 49v27m-10-10 10 10 10-10M93 78v7h32v-7" />
    </>
  ),
};

export type StepName = keyof typeof DRAWINGS;

export function StepArt({ name }: { name: StepName }) {
  return (
    <svg className="art" viewBox="0 0 140 94" stroke="#17243C" strokeWidth="2" fill="white" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      {DRAWINGS[name]}
    </svg>
  );
}
