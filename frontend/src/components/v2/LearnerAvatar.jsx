// Geometric learner identities (triangle / layers / sphere) preserved from the existing
// learner cards, with subtle state-based motion that respects prefers-reduced-motion.
const NAME_SHAPES = { maya: 'triangle', omar: 'layers', lian: 'sphere', 'مايا': 'triangle', 'عمر': 'layers', 'ليان': 'sphere' };
const SHAPES = ['triangle', 'layers', 'sphere'];

export function learnerShape({ avatar, name, index = 0 }) {
  if (SHAPES.includes(avatar)) return avatar;
  return NAME_SHAPES[String(name ?? '').trim().toLowerCase()] ?? SHAPES[index % SHAPES.length];
}

export function LearnerAvatar({ name, avatar, index = 0, state = 'idle', size = 64, label }) {
  const shape = learnerShape({ avatar, name, index });
  const gradientId = `ath-av-${shape}-${index}`;
  return (
    <span
      className="ath-avatar"
      data-shape={shape}
      data-state={state}
      style={{ '--size': `${size}px`, '--i': index }}
      role={label ? 'img' : undefined}
      aria-label={label}
      aria-hidden={label ? undefined : 'true'}
    >
      <span className="ath-avatar-ring" />
      <svg viewBox="0 0 48 48" fill="none">
        <defs>
          <linearGradient id={gradientId} x1="0" y1="0" x2="1" y2="1">
            <stop offset="0" stopColor="#5df5fb" />
            <stop offset="1" stopColor="#1587c9" />
          </linearGradient>
        </defs>
        {shape === 'triangle' ? (
          <g className="ath-avatar-shape">
            <path d="M24 6 L42 38 H6 Z" stroke={`url(#${gradientId})`} strokeWidth="2.6" strokeLinejoin="round" fill="rgba(45,227,235,.12)" />
            <circle cx="24" cy="27" r="3.2" fill="#ffd15b" />
          </g>
        ) : null}
        {shape === 'layers' ? (
          <g className="ath-avatar-shape">
            <rect x="9" y="28" width="30" height="8" rx="2.5" stroke={`url(#${gradientId})`} strokeWidth="2.4" fill="rgba(45,227,235,.10)" />
            <rect x="12" y="19" width="24" height="8" rx="2.5" stroke={`url(#${gradientId})`} strokeWidth="2.4" fill="rgba(45,227,235,.16)" />
            <rect x="15" y="10" width="18" height="8" rx="2.5" stroke="#ffd15b" strokeWidth="2.4" fill="rgba(255,209,91,.16)" />
          </g>
        ) : null}
        {shape === 'sphere' ? (
          <>
            <g className="ath-avatar-shape">
              <circle cx="24" cy="24" r="12" fill={`url(#${gradientId})`} opacity=".9" />
              <circle cx="20" cy="20" r="3.5" fill="#e9feff" opacity=".7" />
            </g>
            <g className="ath-avatar-orbit">
              <ellipse cx="24" cy="24" rx="19" ry="7" stroke="#2de3eb" strokeWidth="1.3" opacity=".55" transform="rotate(-20 24 24)" />
              <circle cx="41" cy="18" r="2.4" fill="#ffd15b" />
            </g>
          </>
        ) : null}
      </svg>
    </span>
  );
}
