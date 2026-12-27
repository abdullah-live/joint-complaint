const PATHS = {
  back: 'M20 12H4m7-7-7 7 7 7',
  chevron: 'M9 5l7 7-7 7',
  copy: 'M9 9h12v12H9zM15 5V3H3v12h2',
  document: 'M6 3h8l5 5v13H6zM14 3v6h5M9 13h7m-7 4h5',
  download: 'M12 3v12m-5-5 5 5 5-5M4 15v5h16v-5',
  forward: 'M4 12h16m-7-7 7 7-7 7',
  leave: 'M10 4H4v16h6M9 12h12m-5-5 5 5-5 5',
  pen: 'M4 16 17 3l4 4L8 20l-5 1zM14 6l4 4',
  photo: 'M3 5h18v14H3zM3 16l5-5 4 4 3-3 6 5M15 8.5h1',
  plus: 'M4 12h16M12 4v16',
  trash: 'M3 6h18M9 6V3h6v3M6 6l1 15h10l1-15M10 10v7m4-7v7',
};

/** Decorative only: every icon stands next to a text or inside a labelled control. */
export function Icon({ name }: { name: keyof typeof PATHS }) {
  return <svg className="icon" viewBox="0 0 24 24" aria-hidden="true"><path d={PATHS[name]} /></svg>;
}

export function Logo() {
  return (
    <svg className="logo" viewBox="0 0 40 40" aria-hidden="true">
      <path fill="#244ED6" d="M1 8l22-6 7 27-22 6z" />
      <path fill="#244ED6" stroke="#fff" strokeWidth="2" d="M12 6h25v32H12z" />
      <path fill="none" stroke="#fff" strokeWidth="2" d="M17 14h15m-15 5h11m-12 11c11-15 1 4 9-3s-2 5 8 0" />
    </svg>
  );
}
