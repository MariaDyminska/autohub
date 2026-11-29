/**
 * Гайка — єнот-механік, маскот AutoHub.
 * Один SVG-компонент із настроями (mood):
 *   happy — звичайний; party — радіє (замовлення, досягнення); sad — нічого не знайдено;
 *   oops — помилка; sleep — спить; work — з гайковим ключем (завантаження).
 * У темній темі кепка змінюється на нічний ковпак (CSS у theme.css).
 */
const DARK = '#1f2328';

function Eyes({ mood }) {
  if (mood === 'party') {
    return (
      <g fill="none" stroke="#fff" strokeWidth="3.2" strokeLinecap="round">
        <path d="M41 81 Q48 72 55 81" />
        <path d="M85 81 Q92 72 99 81" />
      </g>
    );
  }
  if (mood === 'sleep') {
    return (
      <g fill="none" stroke="#fff" strokeWidth="3" strokeLinecap="round">
        <path d="M41 78 Q48 84 55 78" />
        <path d="M85 78 Q92 84 99 78" />
      </g>
    );
  }
  const r = mood === 'oops' ? 10 : 8;
  const pupil = mood === 'oops' ? 3 : 4.5;
  const dy = mood === 'sad' ? 3 : 1;
  return (
    <g className="mascot-eyes">
      <circle cx="48" cy="78" r={r} fill="#fff" />
      <circle cx="92" cy="78" r={r} fill="#fff" />
      <circle cx="49" cy={78 + dy} r={pupil} fill={DARK} />
      <circle cx="91" cy={78 + dy} r={pupil} fill={DARK} />
      <circle cx="50.5" cy={76 + dy} r="1.5" fill="#fff" />
      <circle cx="92.5" cy={76 + dy} r="1.5" fill="#fff" />
    </g>
  );
}

function Mouth({ mood }) {
  const stroke = { fill: 'none', stroke: DARK, strokeWidth: 2.4, strokeLinecap: 'round' };
  if (mood === 'party') return <path d="M60 109 Q70 125 80 109 Z" fill="#9f1239" stroke={DARK} strokeWidth="2" strokeLinejoin="round" />;
  if (mood === 'sad') return <path d="M62 117 Q70 110 78 117" {...stroke} />;
  if (mood === 'sleep') return <path d="M66 114 L74 114" {...stroke} />;
  if (mood === 'oops') return <ellipse cx="70" cy="115" rx="4" ry="5" fill={DARK} />;
  return <path d="M62 111 Q70 118 78 111" {...stroke} />;
}

export default function Mascot({ mood = 'happy', size = 120, className = '', title = 'Гайка — єнот-механік AutoHub', animate = true }) {
  const motion = animate ? (mood === 'party' ? 'mascot-jump' : mood === 'sleep' ? 'mascot-breathe' : 'mascot-bob') : '';
  return (
    <svg viewBox="0 0 140 182" width={size} height={size * 1.3} className={`mascot ${motion} ${className}`} role="img" aria-label={title}>
      {/* смугастий хвіст */}
      <g transform="rotate(28 118 150)">
        <ellipse cx="118" cy="150" rx="11" ry="27" fill="#6b7280" />
        <ellipse cx="118" cy="135" rx="10.5" ry="4" fill={DARK} />
        <ellipse cx="118" cy="150" rx="11" ry="4" fill={DARK} />
        <ellipse cx="118" cy="165" rx="9" ry="3.5" fill={DARK} />
      </g>
      {/* тулуб і комбінезон механіка */}
      <path d="M20 176 Q16 130 40 120 L100 120 Q124 130 120 176 Z" fill="#6b7280" />
      <path d="M34 176 L34 140 Q34 132 42 132 L98 132 Q106 132 106 140 L106 176 Z" fill="#9f1239" />
      <rect x="54" y="144" width="32" height="16" rx="3" fill="#881337" />
      <circle cx="44" cy="140" r="2.5" fill="#fecdd3" />
      <circle cx="96" cy="140" r="2.5" fill="#fecdd3" />
      {/* вуха */}
      <path d="M16 58 L8 20 L42 44 Z" fill="#4b5563" />
      <path d="M124 58 L132 20 L98 44 Z" fill="#4b5563" />
      <path d="M19 50 L14 30 L32 44 Z" fill="#d1d5db" />
      <path d="M121 50 L126 30 L108 44 Z" fill="#d1d5db" />
      {/* голова і маска */}
      <ellipse cx="70" cy="82" rx="56" ry="46" fill="#9ca3af" />
      <path d="M18 78 Q30 64 52 72 L70 80 L88 72 Q110 64 122 78 Q114 98 88 94 L70 88 L52 94 Q26 98 18 78 Z" fill={DARK} />
      {mood === 'sad' && (
        <g stroke={DARK} strokeWidth="3" strokeLinecap="round">
          <path d="M38 64 L56 57" />
          <path d="M84 57 L102 64" />
        </g>
      )}
      <Eyes mood={mood} />
      <ellipse cx="70" cy="106" rx="22" ry="16" fill="#f3f4f6" />
      <ellipse cx="70" cy="100" rx="7" ry="5" fill={DARK} />
      <Mouth mood={mood} />
      {mood === 'party' && (
        <g>
          <ellipse cx="38" cy="102" rx="6" ry="3.5" fill="#f472b6" opacity="0.6" />
          <ellipse cx="102" cy="102" rx="6" ry="3.5" fill="#f472b6" opacity="0.6" />
        </g>
      )}
      {mood === 'sad' && <path d="M104 92 Q107 99 104 102 Q101 99 104 92 Z" fill="#7dd3fc" />}
      {mood === 'oops' && <path d="M122 54 Q127 64 122 68 Q117 64 122 54 Z" fill="#7dd3fc" />}
      {/* кепка (світла тема) і нічний ковпак (темна тема) */}
      <g className="mascot-cap">
        <path d="M20 50 Q70 12 120 50 L120 56 L20 56 Z" fill="#9f1239" />
        <rect x="100" y="50" width="38" height="8" rx="4" fill="#881337" />
        <circle cx="70" cy="31" r="4" fill="#fecdd3" />
      </g>
      <g className="mascot-nightcap">
        <path d="M18 56 Q30 18 84 20 Q118 24 128 66 L120 70 Q110 40 84 34 Q50 34 30 58 Z" fill="#4338ca" />
        <path d="M18 56 Q70 40 122 56 L122 62 Q70 48 18 62 Z" fill="#e0e7ff" />
        <circle cx="45" cy="36" r="2.2" fill="#fde68a" />
        <circle cx="74" cy="27" r="2" fill="#fde68a" />
        <circle cx="100" cy="38" r="2.2" fill="#fde68a" />
        <circle cx="125" cy="72" r="7" fill="#e0e7ff" />
      </g>
      {/* гайковий ключ */}
      {mood === 'work' && (
        <g className="mascot-wrench">
          <rect x="112" y="98" width="8" height="40" rx="3" fill="#cbd5e1" transform="rotate(25 116 118)" />
          <circle cx="124" cy="96" r="10" fill="#cbd5e1" />
          <rect x="120" y="84" width="8" height="11" fill="#9ca3af" />
          <circle cx="104" cy="138" r="7" fill="#9ca3af" />
        </g>
      )}
      {mood === 'sleep' && (
        <g fill="none" stroke="#64748b" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" className="mascot-zzz">
          <path d="M112 30 L122 30 L112 40 L122 40" />
          <path d="M126 12 L133 12 L126 19 L133 19" />
        </g>
      )}
      {mood === 'party' && (
        <g>
          <rect x="6" y="100" width="6" height="10" fill="#f43f5e" transform="rotate(-20 9 105)" />
          <rect x="128" y="100" width="6" height="10" fill="#fde68a" transform="rotate(25 131 105)" />
          <circle cx="14" cy="128" r="3.5" fill="#34d399" />
          <circle cx="128" cy="126" r="3.5" fill="#60a5fa" />
        </g>
      )}
    </svg>
  );
}

/** Гайка з реплікою в «бульбашці». */
export function MascotSay({ mood = 'happy', size = 90, children, className = '' }) {
  return (
    <div className={`flex items-end gap-3 ${className}`}>
      <Mascot mood={mood} size={size} className="shrink-0" />
      <div className="relative mb-6 rounded-2xl rounded-bl-sm border border-slate-200 bg-surface px-4 py-3 text-sm text-slate-700 shadow-sm">
        {children}
      </div>
    </div>
  );
}
