import React, { useId } from 'react';

export type SafaraLogoVariant = 'modern' | 'original' | 'onLight';

/**
 * الشعار الرسمي المعتمد لمنصة «حَقَّ تِلَاوَتِهِ»
 * - خط Zain 800 الحيّ + التشكيل القرآني المضبوط بالكامل بدون أي تعديل
 * - أيقونة المصحف المفتوح الأصلية بنفس الارتفاع الأصلي بالملي (0.857em ارتفاع الحبر الفعلي، بدون أي زيادة في الطول)
 *   مع تضييق أفقي بسيط ومتوازن (المنتصف بين الأصلي والنسخة الضيقة) وثبات سُمك الخط (8.4) والشريط الذهبي الأصلي.
 */
export const ACTIVE_LOGO_VARIANT: SafaraLogoVariant = 'original';

export const HAQQ_MUSHAF_RIBBON_PATH =
  'M44.40 10.00C44.50 16.50 46.30 20.10 49.45 25.80C53.10 32.45 52.40 35.80 49.00 42.60C45.25 50.10 43.95 55.60 44.75 64.60L49.15 57.85L53.55 64.10C52.60 56.90 53.35 52.60 56.50 46.20C60.60 37.90 61.95 32.90 57.05 24.40C54.05 19.20 51.90 16.10 51.60 10.00Z';

export const HAQQ_MUSHAF_BOOK_PATH =
  'M63.16 48.91C70.15 48.34 77.13 49.88 83.88 53.50C86.71 55.00 89.00 52.80 89.00 49.50V18.50C89.00 15.20 88.53 12.50 86.20 11.00C76.89 5.00 61.98 3.00 48.00 11.00C34.02 3.00 19.11 5.00 9.80 11.00C7.47 12.50 7.00 15.20 7.00 18.50V49.50C7.00 52.80 9.29 55.00 12.13 53.50C20.70 48.90 29.62 47.66 38.49 49.83';

export const HaqqMushafIcon: React.FC<{
  inkColor: string;
  ribbonColor?: string;
  className?: string;
  style?: React.CSSProperties;
}> = ({
  inkColor,
  ribbonColor = '#F59E0B',
  className = 'haqq-tilawat-book',
  style,
}) => (
  <svg
    className={className}
    style={style}
    viewBox="2.0 1.2 92.0 64.0"
    fill="none"
    xmlns="http://www.w3.org/2000/svg"
    aria-hidden="true"
  >
    <path d={HAQQ_MUSHAF_RIBBON_PATH} fill={ribbonColor} />
    <path
      d={HAQQ_MUSHAF_BOOK_PATH}
      fill="none"
      stroke={inkColor}
      strokeWidth={8.4}
      strokeLinejoin="round"
      strokeLinecap="round"
    />
  </svg>
);

/**
 * شعار الشَّدَّة والفتحة الذهبية المطوّر المعتمد لمنصة «حَقَّ تِلَاوَتِهِ»
 * - شدة متطورة متناسقة ومتوازنة بكفتين عميقتين واضحتين، مع فتحة كاليغرافية مائلة متناغمة مع روح الشعار
 * - تدرج ذهبي مصقول متعدد الدرجات + لمعة حافة علوية رفيعة (Rim Light) + حواف سفلية برونزية ناعمة مقصوصة بدقة داخل الشكل
 * - ظل هادي جداً يُفعّل فقط في الأيقونات المستقلة (elevated) ليبقى الشعار نظيفاً وهادئاً بجانب اسم الأكاديمية
 */
export const HAQQ_EMBLEM_FATHA_PATH =
  'M 80.00 8.62 C 84.70 7.62, 88.49 10.09, 89.33 14.00 C 90.16 17.91, 87.41 21.36, 82.72 22.36 C 61.59 26.85, 39.56 30.92, 17.99 35.29 C 13.50 36.25, 9.82 34.37, 9.08 30.85 C 8.33 27.33, 11.11 24.08, 15.81 23.08 C 37.05 18.16, 58.48 13.19, 80.00 8.62 Z';

export const HAQQ_EMBLEM_SHADDAH_PATH =
  'M 19.51 55.77 C 18.50 50.06, 21.10 46.35, 25.03 45.66 C 28.97 44.96, 32.65 47.36, 33.58 52.68 C 34.82 59.67, 38.45 66.44, 43.57 65.54 C 48.69 64.64, 49.76 58.05, 48.63 51.65 C 47.80 46.92, 50.14 44.07, 53.88 43.41 C 57.63 42.75, 60.80 44.63, 61.63 49.36 C 62.76 55.76, 66.02 61.58, 71.14 60.68 C 76.26 59.78, 77.36 52.17, 76.13 45.18 C 75.19 39.86, 77.82 36.35, 81.76 35.66 C 85.70 34.96, 89.41 37.56, 90.41 43.27 C 92.93 57.55, 88.10 73.94, 73.92 76.44 C 67.23 77.62, 61.87 74.91, 58.54 69.81 C 57.15 75.74, 53.04 80.12, 46.35 81.30 C 32.17 83.80, 22.02 70.05, 19.51 55.77 Z';

export const HaqqShaddahEmblem: React.FC<{
  isLight?: boolean;
  elevated?: boolean;
  className?: string;
  style?: React.CSSProperties;
}> = ({ isLight = false, elevated = false, className = 'haqq-shaddah-emblem', style }) => {
  const uid = useId().replace(/[^a-zA-Z0-9_-]/g, '');
  const gradId = `haqq-emb-gold-${uid}`;
  const rimId = `haqq-emb-rim-${uid}`;
  const bevelId = `haqq-emb-bevel-${uid}`;
  const clipFathaId = `haqq-emb-clip-f-${uid}`;
  const clipShaddahId = `haqq-emb-clip-s-${uid}`;
  const shadowId = `haqq-emb-shadow-${uid}`;

  return (
    <svg
      className={className}
      style={style}
      viewBox="0 0 100 90"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      aria-hidden="true"
    >
      <defs>
        <linearGradient id={gradId} x1="100%" y1="0%" x2="0%" y2="100%">
          <stop offset="0%" stopColor={isLight ? '#F59E0B' : '#FCD34D'} />
          <stop offset="35%" stopColor={isLight ? '#D97706' : '#FBBF24'} />
          <stop offset="70%" stopColor={isLight ? '#B45309' : '#F59E0B'} />
          <stop offset="100%" stopColor={isLight ? '#92400E' : '#D97706'} />
        </linearGradient>
        <linearGradient id={rimId} x1="65%" y1="0%" x2="35%" y2="62%">
          <stop
            offset="0%"
            stopColor={isLight ? '#FDE68A' : '#FEF3C7'}
            stopOpacity={isLight ? 0.40 : 0.50}
          />
          <stop
            offset="55%"
            stopColor={isLight ? '#F59E0B' : '#FCD34D'}
            stopOpacity={isLight ? 0.12 : 0.16}
          />
          <stop offset="100%" stopColor={isLight ? '#F59E0B' : '#FCD34D'} stopOpacity={0} />
        </linearGradient>
        <linearGradient id={bevelId} x1="45%" y1="45%" x2="55%" y2="100%">
          <stop offset="0%" stopColor="#92400E" stopOpacity={0} />
          <stop
            offset="100%"
            stopColor={isLight ? '#78350F' : '#92400E'}
            stopOpacity={isLight ? 0.20 : 0.24}
          />
        </linearGradient>
        <clipPath id={clipFathaId}>
          <path d={HAQQ_EMBLEM_FATHA_PATH} />
        </clipPath>
        <clipPath id={clipShaddahId}>
          <path d={HAQQ_EMBLEM_SHADDAH_PATH} />
        </clipPath>
        {elevated && (
          <filter id={shadowId} x="-18%" y="-18%" width="136%" height="148%">
            <feDropShadow
              dx="0"
              dy="2.4"
              stdDeviation="2.6"
              floodColor={isLight ? '#78350F' : '#021048'}
              floodOpacity={isLight ? 0.18 : 0.36}
            />
          </filter>
        )}
      </defs>
      <g filter={elevated ? `url(#${shadowId})` : undefined}>
        {/* Fathah: sculpted gold fill + clipped top rim light + subtle bottom bevel */}
        <path fill={`url(#${gradId})`} d={HAQQ_EMBLEM_FATHA_PATH} />
        <g clipPath={`url(#${clipFathaId})`}>
          <path
            d={HAQQ_EMBLEM_FATHA_PATH}
            fill="none"
            stroke={`url(#${rimId})`}
            strokeWidth={2.6}
            transform="translate(0 0.55)"
          />
          <path
            d={HAQQ_EMBLEM_FATHA_PATH}
            fill="none"
            stroke={`url(#${bevelId})`}
            strokeWidth={2.2}
            transform="translate(0 -0.45)"
          />
        </g>

        {/* Shaddah: sculpted gold fill + clipped top rim light + subtle bottom bevel */}
        <path fill={`url(#${gradId})`} d={HAQQ_EMBLEM_SHADDAH_PATH} />
        <g clipPath={`url(#${clipShaddahId})`}>
          <path
            d={HAQQ_EMBLEM_SHADDAH_PATH}
            fill="none"
            stroke={`url(#${rimId})`}
            strokeWidth={2.6}
            transform="translate(0 0.55)"
          />
          <path
            d={HAQQ_EMBLEM_SHADDAH_PATH}
            fill="none"
            stroke={`url(#${bevelId})`}
            strokeWidth={2.2}
            transform="translate(0 -0.45)"
          />
        </g>
      </g>
    </svg>
  );
};

interface SafaraLogoProps {
  className?: string;
  size?: 'sm' | 'portal' | 'md' | 'lg';
  variant?: SafaraLogoVariant;
  diacriticsStyle?: 'original' | 'calligraphic';
  diacriticsFill?: 'auto' | 'gradient' | 'solid';
  showEmblem?: boolean;
  showTagline?: boolean;
  taglineText?: string;
  showBadge?: boolean;
  interactive?: boolean;
  animateEntrance?: boolean;
  instanceId?: string;
}

export const FathaMark: React.FC<{
  className?: string;
  strokeWidth?: string;
  color: string;
  calligraphic?: boolean;
  useGradient?: boolean;
  opticalLarge?: boolean;
  isLight?: boolean;
  style?: React.CSSProperties;
}> = ({
  className = '',
  strokeWidth = '7.0',
  color,
  calligraphic = false,
  useGradient = false,
  opticalLarge = false,
  isLight = false,
  style,
}) => {
  const gradId = `haqq-fatha-${useId().replace(/[^a-zA-Z0-9_-]/g, '')}`;
  const fillPaint = calligraphic && useGradient ? `url(#${gradId})` : color;
  const calligraphicPath = opticalLarge
    ? 'M 26.7 0.7 C 29.3 0.1, 31.3 1.7, 30.9 4.0 C 30.6 5.7, 29.4 6.7, 27.6 7.2 C 21.4 8.7, 13.8 10.6, 6.3 13.1 C 4.2 13.7, 2.7 12.3, 3.1 10.4 C 3.4 9.0, 4.4 8.2, 5.9 7.7 C 12.9 4.5, 20.0 2.2, 26.7 0.7 Z'
    : 'M 27.2 0.4 C 30.0 0.0, 32.1 1.6, 31.6 4.1 C 31.3 6.0, 29.9 7.2, 28.0 7.7 C 21.5 9.3, 13.6 11.2, 5.9 13.5 C 3.7 14.0, 2.1 12.5, 2.5 10.4 C 2.9 8.8, 4.0 7.9, 5.7 7.3 C 12.9 4.0, 20.3 1.7, 27.2 0.4 Z';
  return (
    <svg
      className={`haqq-mark haqq-mark-fatha ${className}`.trim()}
      style={style}
      viewBox="0 0 34 14"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      aria-hidden="true"
    >
      {calligraphic ? (
        <>
          {useGradient && (
            <defs>
              <linearGradient id={gradId} x1="100%" y1="0%" x2="0%" y2="100%">
                <stop offset="0%" stopColor={isLight ? '#F59E0B' : '#FCD34D'} />
                <stop offset="35%" stopColor={isLight ? '#D97706' : '#FBBF24'} />
                <stop offset="70%" stopColor={isLight ? '#B45309' : '#F59E0B'} />
                <stop offset="100%" stopColor={isLight ? '#92400E' : '#D97706'} />
              </linearGradient>
            </defs>
          )}
          <path fill={fillPaint} d={calligraphicPath} />
        </>
      ) : (
        <path
          d="M 5.8 10.3 L 28.2 3.7"
          stroke={color}
          strokeWidth={strokeWidth}
          strokeLinecap="round"
        />
      )}
    </svg>
  );
};

export const ShaddaFathaMark: React.FC<{
  className?: string;
  strokeWidth?: string;
  color: string;
  calligraphic?: boolean;
  useGradient?: boolean;
  opticalLarge?: boolean;
  isLight?: boolean;
  style?: React.CSSProperties;
}> = ({
  className = '',
  strokeWidth = '6.2',
  color,
  calligraphic = false,
  useGradient = false,
  opticalLarge = false,
  isLight = false,
  style,
}) => {
  const gradId = `haqq-shadda-${useId().replace(/[^a-zA-Z0-9_-]/g, '')}`;
  const fillPaint = calligraphic && useGradient ? `url(#${gradId})` : color;
  const calligraphicPath = opticalLarge
    ? 'M 34.4 1.1 C 37.1 0.4, 39.2 2.2, 38.7 4.7 C 38.3 6.5, 37.0 7.6, 35.1 8.2 C 26.9 10.4, 16.7 13.0, 6.3 16.2 C 4.0 16.8, 2.4 15.3, 2.8 13.3 C 3.1 11.7, 4.3 10.8, 5.9 10.2 C 15.5 6.1, 25.1 3.1, 34.4 1.1 Z'
    : 'M 34.8 0.6 C 37.7 0.0, 39.8 1.9, 39.3 4.6 C 38.9 6.6, 37.5 7.9, 35.5 8.5 C 27.1 10.8, 16.6 13.4, 6.0 16.6 C 3.6 17.2, 2.0 15.6, 2.4 13.4 C 2.8 11.7, 4.0 10.7, 5.8 10.0 C 15.6 5.7, 25.4 2.6, 34.8 0.6 Z';
  return (
    <svg
      className={`haqq-mark haqq-mark-shadda ${className}`.trim()}
      style={style}
      viewBox="0 0 42 34"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      aria-hidden="true"
    >
      {calligraphic ? (
        <>
          {useGradient && (
            <defs>
              <linearGradient id={gradId} x1="100%" y1="0%" x2="0%" y2="100%">
                <stop offset="0%" stopColor={isLight ? '#F59E0B' : '#FCD34D'} />
                <stop offset="35%" stopColor={isLight ? '#D97706' : '#FBBF24'} />
                <stop offset="70%" stopColor={isLight ? '#B45309' : '#F59E0B'} />
                <stop offset="100%" stopColor={isLight ? '#92400E' : '#D97706'} />
              </linearGradient>
            </defs>
          )}
          <path fill={fillPaint} d={calligraphicPath} />
        </>
      ) : (
        <path
          d="M 5.0 14.2 L 36.2 4.8"
          stroke={color}
          strokeWidth={strokeWidth}
          strokeLinecap="round"
        />
      )}
      <path
        fill={fillPaint}
        d="M 13.7 19.0
           C 15.6 18.6, 17.3 19.8, 17.6 21.8
           L 17.9 23.6
           C 18.0 24.4, 18.9 24.5, 19.6 23.8
           L 21.0 22.3
           C 21.8 21.4, 22.2 20.1, 22.6 18.8
           C 23.2 17.1, 24.7 16.3, 26.5 16.8
           C 28.0 17.2, 28.6 18.6, 28.6 20.3
           C 28.6 21.2, 29.5 21.4, 30.3 20.8
           L 31.6 19.7
           C 32.4 19.0, 32.6 17.9, 32.5 16.5
           C 32.4 14.5, 33.7 13.0, 35.7 13.0
           C 37.6 13.0, 38.9 14.6, 38.8 16.9
           C 38.6 22.5, 35.9 27.6, 31.5 28.9
           C 28.6 29.8, 26.3 28.9, 25.0 26.8
           C 23.9 29.8, 21.3 31.9, 17.7 32.1
           C 12.8 32.3, 10.0 28.4, 10.2 23.0
           C 10.3 20.7, 11.7 19.4, 13.7 19.0 Z"
      />
    </svg>
  );
};

export const SafaraLogo: React.FC<SafaraLogoProps> = ({
  className = '',
  size = 'md',
  variant = ACTIVE_LOGO_VARIANT,
  diacriticsStyle = 'calligraphic',
  diacriticsFill = 'auto',
  showEmblem = false,
  showTagline = false,
  taglineText = 'الَّذِينَ آتَيْنَاهُمُ الْكِتَابَ يَتْلُونَهُ حَقَّ تِلَاوَتِهِ',
  showBadge = false,
  interactive = true,
  animateEntrance: _animateEntrance = false,
  instanceId = 'safara-header-brand-logo',
}) => {
  const isLight = variant === 'onLight';
  const isCalligraphic = diacriticsStyle === 'calligraphic';
  const isOpticalLarge = size === 'lg';
  const useGradient =
    isCalligraphic &&
    (diacriticsFill === 'gradient' || diacriticsFill === 'auto');
  const markColor = isLight ? '#D97706' : '#F59E0B';
  const fathaStroke = '7.0';
  const shaddaStroke = '6.2';

  return (
    <div
      className={`safara-brand-container haqq-brand-container size-${size} is-original-preset ${showEmblem ? 'has-shaddah-emblem' : 'is-wordmark-only'} ${isLight ? 'is-on-light' : ''} ${isCalligraphic ? 'is-calligraphic-diacritics' : ''} ${interactive ? 'is-interactive' : ''} ${className}`.trim()}
      id={instanceId}
      title="أكاديمية حَقَّ تِلَاوَتِهِ"
      dir="rtl"
    >
      <div className="safara-brand-column">
        <div className="safara-brand-inner haqq-tilawat-lockup" style={{ filter: 'none', gap: 0 }}>
          {showEmblem && (
            <HaqqShaddahEmblem
              isLight={isLight}
              style={{
                width: '1.02em',
                height: '0.92em',
                marginInlineEnd: '0.16em',
                flexShrink: 0,
                display: 'block',
                alignSelf: 'center',
                transform: 'translateY(-0.03em)',
              }}
            />
          )}
          <span style={{ display: 'inline-flex' }}>
            <span
              className="haqq-tilawat-words"
              style={isLight ? { color: '#003BE0' } : undefined}
              aria-label="حَقَّ تِلَاوَتِهِ"
            >
              <span className="haqq-tilawat-word is-haqq">
                حق
                <FathaMark
                  className="is-haqq-ha"
                  strokeWidth={fathaStroke}
                  color={markColor}
                  calligraphic={isCalligraphic}
                  useGradient={useGradient}
                  opticalLarge={isOpticalLarge}
                  isLight={isLight}
                />
                <ShaddaFathaMark
                  className="is-haqq-qaf"
                  strokeWidth={shaddaStroke}
                  color={markColor}
                  calligraphic={isCalligraphic}
                  useGradient={useGradient}
                  opticalLarge={isOpticalLarge}
                  isLight={isLight}
                />
              </span>
              <span className="haqq-tilawat-word is-tilawat">
                تلاوته
                <FathaMark
                  className="is-tilawat-ta1"
                  strokeWidth={fathaStroke}
                  color={markColor}
                  calligraphic={isCalligraphic}
                  useGradient={useGradient}
                  opticalLarge={isOpticalLarge}
                  isLight={isLight}
                />
                <FathaMark
                  className={isCalligraphic ? 'is-tilawat-lam' : ''}
                  strokeWidth={fathaStroke}
                  color={markColor}
                  calligraphic={isCalligraphic}
                  useGradient={useGradient}
                  opticalLarge={isOpticalLarge}
                  isLight={isLight}
                  style={isCalligraphic ? undefined : { top: '-0.11em', left: '1.86em' }}
                />
                <FathaMark
                  className="is-tilawat-waw"
                  strokeWidth={fathaStroke}
                  color={markColor}
                  calligraphic={isCalligraphic}
                  useGradient={useGradient}
                  opticalLarge={isOpticalLarge}
                  isLight={isLight}
                />
                <FathaMark
                  className={isCalligraphic ? 'is-tilawat-ta2' : ''}
                  strokeWidth={fathaStroke}
                  color={markColor}
                  calligraphic={isCalligraphic}
                  useGradient={useGradient}
                  opticalLarge={isOpticalLarge}
                  isLight={isLight}
                  style={isCalligraphic ? undefined : { bottom: '0.06em', left: '0.58em' }}
                />
                <FathaMark
                  className="is-tilawat-ha"
                  strokeWidth={fathaStroke}
                  color={markColor}
                  calligraphic={isCalligraphic}
                  useGradient={useGradient}
                  opticalLarge={isOpticalLarge}
                  isLight={isLight}
                />
              </span>
            </span>
          </span>

          {/* Optional Verified Quality Badge */}
          {showBadge && (
            <span className="safara-brand-badge" title="الإصدار الرسمي المعتمد">
              الْمُعْتَمَدَة
            </span>
          )}
        </div>

        {/* Sub-brand Tagline (if enabled) */}
        {showTagline && (
          <div className="safara-brand-tagline" aria-hidden="true">
            <span className="tagline-bullet">✦</span>
            <span className="tagline-text">{taglineText}</span>
            <span className="tagline-bullet">✦</span>
          </div>
        )}
      </div>
    </div>
  );
};

export const SafaraTypographyLogo = SafaraLogo;
export default SafaraLogo;
