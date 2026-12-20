const COLOR_MAP = {
  Білий: '#f8fafc',
  Чорний: '#1e293b',
  Сірий: '#94a3b8',
  Сріблястий: '#cbd5e1',
  Синій: '#2563eb',
  Червоний: '#dc2626',
  Зелений: '#16a34a',
  Бежевий: '#d6c4a1',
  Коричневий: '#78523a',
  Жовтий: '#facc15',
  Помаранчевий: '#f97316',
  Блакитний: '#38bdf8',
  Бордовий: '#9f1239',
};

// Силуети кузовів (спрощені контури, viewBox 0 0 240 110)
const BODIES = {
  sedan: 'M20 72 L34 52 Q40 46 52 45 L78 44 Q92 28 108 26 L150 26 Q166 27 178 42 L206 47 Q220 50 222 62 L224 74 Z',
  hatchback: 'M22 72 L34 52 Q40 46 52 45 L80 43 Q94 26 112 24 L168 24 Q182 26 190 44 L204 50 Q214 54 214 66 L214 74 Z',
  wagon: 'M18 72 L30 52 Q36 46 48 45 L76 43 Q90 26 108 24 L196 24 Q206 26 210 40 L216 52 Q222 58 222 74 Z',
  suv: 'M18 74 L24 48 Q28 40 42 39 L70 38 Q82 18 100 16 L184 16 Q198 18 206 34 L214 44 Q224 48 224 62 L224 76 Z',
  coupe: 'M18 72 L32 54 Q40 48 56 47 L88 44 Q108 28 130 28 L150 28 Q170 30 186 44 L210 50 Q224 54 224 66 L224 74 Z',
  minivan: 'M18 74 L22 46 Q26 34 40 30 L64 20 Q74 14 90 14 L196 14 Q210 16 214 34 L220 50 Q224 56 224 76 Z',
  pickup: 'M16 74 L22 50 Q26 44 38 43 L66 42 Q76 22 92 20 L128 20 Q138 22 140 40 L140 46 L222 46 L224 76 Z',
};

/** Ілюстрація авто: силует кузова, пофарбований у колір авто. Використовується замість фото. */
export default function CarImage({ bodyType = 'sedan', color = 'Сірий', className = '' }) {
  const fill = COLOR_MAP[color] || '#94a3b8';
  const path = BODIES[bodyType] || BODIES.sedan;
  return (
    <div className={`relative overflow-hidden bg-gradient-to-br from-slate-100 to-slate-200 ${className}`}>
      <svg viewBox="0 0 240 110" className="h-full w-full" role="img" aria-label="Ілюстрація автомобіля">
        <ellipse cx="120" cy="88" rx="104" ry="6" fill="#0f172a" opacity="0.12" />
        <path d={path} fill={fill} stroke="rgb(var(--c-ink))" strokeOpacity="0.3" strokeWidth="1.5" />
        <path d="M86 44 Q98 31 110 30 L146 30 Q158 31 168 43 Z" fill="#0f172a" opacity="0.18" />
        <circle cx="62" cy="76" r="14" fill="#1e293b" />
        <circle cx="62" cy="76" r="6" fill="#cbd5e1" />
        <circle cx="182" cy="76" r="14" fill="#1e293b" />
        <circle cx="182" cy="76" r="6" fill="#cbd5e1" />
      </svg>
    </div>
  );
}
