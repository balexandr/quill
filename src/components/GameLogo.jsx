// Quill: a feather pen with its nib on an ink line.
export function GameLogo() {
  const ink = '#ffcf33';
  const light = '#f4f2ec';

  return (
    <svg viewBox="0 0 48 48" width="26" height="26" aria-hidden="true" style={{ flexShrink: 0 }}>
      {/* Feather vane */}
      <path d="M 42 5 C 28 7 17 17 13 31 C 22 30 33 24 38 15 C 34 16 31 16 29 15 C 34 13 39 10 42 5 Z" fill={light} />
      {/* Shaft */}
      <path d="M 42 5 C 30 14 20 25 12 37" fill="none" stroke={ink} strokeWidth="2.6" strokeLinecap="round" />
      {/* Nib */}
      <path d="M 12 37 L 8 43 L 14.5 39.5 Z" fill={ink} />
      {/* Ink line */}
      <path d="M 6 45 H 30" stroke={ink} strokeWidth="2.6" strokeLinecap="round" />
    </svg>
  );
}
