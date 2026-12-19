/**
 * Alignify's little furry guide. Soft, friendly and professional.
 * Pure SVG + CSS, so it is light, sharp on every screen and never blocks the page.
 */
export default function Creature({ size = 168, className = "" }: { size?: number; className?: string }) {
  const fur = Array.from({ length: 26 }, (_, i) => {
    const a = (i / 26) * Math.PI * 2;
    const x1 = 100 + Math.cos(a) * 54;
    const y1 = 108 + Math.sin(a) * 48;
    const x2 = 100 + Math.cos(a) * 66;
    const y2 = 108 + Math.sin(a) * 59;
    const bend = 8 * Math.sin(i * 1.7);
    return { x1, y1, x2: x2 + bend, y2: y2 - bend, i };
  });
  return (
    <svg
      className={`creature ${className}`}
      width={size}
      height={size}
      viewBox="0 0 200 200"
      role="img"
      aria-label="Alignify's furry guide"
    >
      <defs>
        <radialGradient id="cr-body" cx="42%" cy="34%" r="78%">
          <stop offset="0%" stopColor="#FFFDF8" />
          <stop offset="58%" stopColor="#F6EFE2" />
          <stop offset="100%" stopColor="#E6DAC6" />
        </radialGradient>
        <radialGradient id="cr-ear" cx="50%" cy="40%" r="70%">
          <stop offset="0%" stopColor="#FFF4F6" />
          <stop offset="100%" stopColor="#E8D6DC" />
        </radialGradient>
        <radialGradient id="cr-eye" cx="38%" cy="32%" r="72%">
          <stop offset="0%" stopColor="#4A4A57" />
          <stop offset="55%" stopColor="#25252B" />
          <stop offset="100%" stopColor="#101014" />
        </radialGradient>
        <radialGradient id="cr-cheek" cx="50%" cy="50%" r="50%">
          <stop offset="0%" stopColor="#F3B7C4" stopOpacity="0.55" />
          <stop offset="100%" stopColor="#F3B7C4" stopOpacity="0" />
        </radialGradient>
      </defs>

      <ellipse cx="100" cy="182" rx="54" ry="9" fill="#25252B" opacity="0.08" />

      <g aria-hidden="true">
        <path className="creature__spark" d="M0 -8 L2.4 -2.4 L8 0 L2.4 2.4 L0 8 L-2.4 2.4 L-8 0 L-2.4 -2.4 Z" transform="translate(164 44)" fill="#F5D77B" />
        <path className="creature__spark creature__spark--2" d="M0 -8 L2.4 -2.4 L8 0 L2.4 2.4 L0 8 L-2.4 2.4 L-8 0 L-2.4 -2.4 Z" transform="translate(30 78)" fill="#C9BCEB" />
        <path className="creature__spark creature__spark--3" d="M0 -8 L2.4 -2.4 L8 0 L2.4 2.4 L0 8 L-2.4 2.4 L-8 0 L-2.4 -2.4 Z" transform="translate(170 98)" fill="#BFD8ED" />
      </g>

      <g className="creature__float">
        <ellipse cx="58" cy="52" rx="17" ry="21" fill="url(#cr-ear)" transform="rotate(-18 58 52)" />
        <ellipse cx="142" cy="52" rx="17" ry="21" fill="url(#cr-ear)" transform="rotate(18 142 52)" />

        <g stroke="#EDE3D3" strokeWidth="3.2" strokeLinecap="round" fill="none">
          {fur.map((f) => (
            <path
              key={f.i}
              d={`M ${f.x1.toFixed(2)} ${f.y1.toFixed(2)} Q ${((f.x1 + f.x2) / 2 + 3).toFixed(2)} ${((f.y1 + f.y2) / 2 - 3).toFixed(2)} ${f.x2.toFixed(2)} ${f.y2.toFixed(2)}`}
            />
          ))}
        </g>

        <path
          d="M100 46 C146 46 168 76 166 112 C164 148 136 168 100 168 C64 168 36 148 34 112 C32 76 54 46 100 46 Z"
          fill="url(#cr-body)"
          stroke="#E4D9C6"
          strokeWidth="2"
        />

        <ellipse cx="100" cy="132" rx="38" ry="28" fill="#FFFDF9" opacity="0.75" />

        <g className="creature__paw">
          <path d="M64 140 Q42 134 38 114 Q36 101 48 99 Q60 97 64 116" fill="url(#cr-body)" stroke="#E4D9C6" strokeWidth="2" strokeLinejoin="round" />
          <ellipse cx="49" cy="102" rx="12" ry="11" fill="#F4ECDE" stroke="#E4D9C6" strokeWidth="1.6" />
          <path d="M43 97 Q46 95 49 97 M50 95 Q53 94 55 97" stroke="#D9CCB6" strokeWidth="1.8" fill="none" strokeLinecap="round" />
        </g>

        <ellipse cx="66" cy="118" rx="15" ry="10" fill="url(#cr-cheek)" />
        <ellipse cx="134" cy="118" rx="15" ry="10" fill="url(#cr-cheek)" />

        <g className="creature__eyes">
          <ellipse cx="76" cy="100" rx="12.5" ry="14" fill="url(#cr-eye)" />
          <ellipse cx="124" cy="100" rx="12.5" ry="14" fill="url(#cr-eye)" />
          <circle cx="71.5" cy="94.5" r="4" fill="#FFFFFF" opacity="0.95" />
          <circle cx="119.5" cy="94.5" r="4" fill="#FFFFFF" opacity="0.95" />
          <circle cx="80" cy="105" r="1.8" fill="#FFFFFF" opacity="0.7" />
          <circle cx="128" cy="105" r="1.8" fill="#FFFFFF" opacity="0.7" />
        </g>

        <ellipse cx="100" cy="118" rx="4.2" ry="3" fill="#3A3038" />
        <path d="M100 121 Q100 128 91 130 M100 121 Q100 128 109 130" stroke="#3A3038" strokeWidth="2.4" fill="none" strokeLinecap="round" />

        <ellipse cx="66" cy="160" rx="13" ry="8" fill="#F4ECDE" stroke="#E4D9C6" strokeWidth="1.5" />
        <ellipse cx="134" cy="160" rx="13" ry="8" fill="#F4ECDE" stroke="#E4D9C6" strokeWidth="1.5" />
      </g>
    </svg>
  );
}
