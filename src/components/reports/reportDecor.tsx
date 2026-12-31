import React, { useId } from 'react';

export const ReportGoldSlantedLines: React.FC<{ tone?: 'gold' | 'ice' }> = ({ tone = 'gold' }) => {
  const strokeColor = tone === 'ice' ? '#DBEAFE' : '#F5BE3F';
  return (
    <svg
      className="report-title-slanted-lines"
      width="148"
      height="12"
      viewBox="0 0 156 13"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      aria-hidden="true"
    >
      <path
        d="M 6 7.0 Q 78 2.4 150 5.0"
        stroke={strokeColor}
        strokeWidth="2.1"
        strokeLinecap="round"
      />
      <path
        d="M 24 11.0 Q 82 6.8 138 9.0"
        stroke={strokeColor}
        strokeWidth="1.35"
        strokeLinecap="round"
        strokeOpacity="0.88"
      />
    </svg>
  );
};

export const ReportMastheadWatermarks: React.FC<{ tone?: 'gold' | 'ice' }> = ({ tone = 'gold' }) => {
  const uid = `svg-${useId().replace(/[^a-zA-Z0-9_-]/g, '')}`;
  const patternId = `${uid}-doodle-bg`;
  const accentColor = tone === 'ice' ? '#BFDBFE' : '#FDE68A';

  return (
    <div className="report-masthead-watermarks" aria-hidden="true">
      <svg
        className="report-masthead-doodle-svg"
        width="100%"
        height="100%"
        xmlns="http://www.w3.org/2000/svg"
        aria-hidden="true"
      >
        <defs>
          <pattern
            id={patternId}
            width="180"
            height="180"
            patternUnits="userSpaceOnUse"
          >
            {/* Mini Open Mushaf #1 (top-left) */}
            <g transform="translate(28 30) rotate(-12)" stroke="#FFFFFF" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" fill="none">
              <path d="M 0 -7 C -5 -10 -11 -9 -15 -6 V 9 C -11 6 -5 5 0 8 C 5 5 11 6 15 9 V -6 C 11 -9 5 -10 0 -7 Z" />
              <line x1="0" y1="-7" x2="0" y2="8" />
              <line x1="-11" y1="-2" x2="-4" y2="-3" stroke={accentColor} strokeWidth="1.1" />
              <line x1="-11" y1="2" x2="-4" y2="1" stroke={accentColor} strokeWidth="1.1" />
              <line x1="4" y1="-3" x2="11" y2="-2" stroke={accentColor} strokeWidth="1.1" />
              <line x1="4" y1="1" x2="11" y2="2" stroke={accentColor} strokeWidth="1.1" />
            </g>

            {/* Arabic Letter: ن */}
            <text
              x="92"
              y="32"
              transform="rotate(12 92 26)"
              fill="none"
              stroke="#FFFFFF"
              strokeWidth="0.9"
              fontFamily="'Amiri', 'Cairo', serif"
              fontSize="24"
              fontWeight="700"
              textAnchor="middle"
            >
              ن
            </text>

            {/* Mini Calligraphy Pen (top-right) */}
            <g transform="translate(148 34) rotate(32)" stroke={accentColor} strokeWidth="1.35" strokeLinecap="round" strokeLinejoin="round" fill="none">
              <rect x="-3" y="-12" width="6" height="19" rx="2" />
              <path d="M -3 7 L 0 14 L 3 7" />
              <line x1="-3" y1="-7" x2="3" y2="-7" stroke="#FFFFFF" strokeWidth="1.1" />
            </g>

            {/* Quranic Maddah Wave (~) */}
            <path
              d="M 8 88 C 13 82 18 82 22 87 C 26 92 31 92 36 86"
              transform="rotate(-8 22 87)"
              fill="none"
              stroke={accentColor}
              strokeWidth="1.8"
              strokeLinecap="round"
            />

            {/* Arabic Letter: ض */}
            <text
              x="62"
              y="84"
              transform="rotate(-14 62 76)"
              fill="none"
              stroke="#FFFFFF"
              strokeWidth="0.95"
              fontFamily="'Amiri', 'Cairo', serif"
              fontSize="25"
              fontWeight="700"
              textAnchor="middle"
            >
              ض
            </text>

            {/* Mini Crescent */}
            <path
              d="M 122 65 A 10 10 0 1 0 122 85 A 7.8 7.8 0 1 1 122 65 Z"
              transform="rotate(-18 118 75)"
              fill="none"
              stroke={accentColor}
              strokeWidth="1.35"
              strokeLinejoin="round"
            />

            {/* Arabic Letter: ق */}
            <text
              x="160"
              y="98"
              transform="rotate(10 160 90)"
              fill="none"
              stroke="#FFFFFF"
              strokeWidth="0.9"
              fontFamily="'Amiri', 'Cairo', serif"
              fontSize="23"
              fontWeight="700"
              textAnchor="middle"
            >
              ق
            </text>

            {/* Arabic Letter: ع */}
            <text
              x="36"
              y="138"
              transform="rotate(14 36 130)"
              fill="none"
              stroke="#FFFFFF"
              strokeWidth="0.9"
              fontFamily="'Amiri', 'Cairo', serif"
              fontSize="23"
              fontWeight="700"
              textAnchor="middle"
            >
              ع
            </text>

            {/* Mini Bookmark Ribbon */}
            <path
              d="M 86 112 H 100 V 135 L 93 129 L 86 135 Z"
              transform="rotate(-10 93 124)"
              fill="none"
              stroke={accentColor}
              strokeWidth="1.35"
              strokeLinejoin="round"
            />

            {/* Mini Open Mushaf #2 (bottom-right) */}
            <g transform="translate(144 148) rotate(10) scale(0.88)" stroke="#FFFFFF" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" fill="none">
              <path d="M 0 -7 C -5 -10 -11 -9 -15 -6 V 9 C -11 6 -5 5 0 8 C 5 5 11 6 15 9 V -6 C 11 -9 5 -10 0 -7 Z" />
              <line x1="0" y1="-7" x2="0" y2="8" />
              <line x1="-10" y1="-1" x2="-4" y2="-2" stroke={accentColor} strokeWidth="1.1" />
              <line x1="4" y1="-2" x2="10" y2="-1" stroke={accentColor} strokeWidth="1.1" />
            </g>

            {/* Cute Shadda diacritic */}
            <path
              d="M 10 156 C 10 163 18 163 18 156 C 18 163 26 163 26 156"
              transform="rotate(8 18 159)"
              fill="none"
              stroke={accentColor}
              strokeWidth="1.6"
              strokeLinecap="round"
            />

            {/* Arabic Letter: م */}
            <text
              x="76"
              y="168"
              transform="rotate(-8 76 160)"
              fill="none"
              stroke="#FFFFFF"
              strokeWidth="0.9"
              fontFamily="'Amiri', 'Cairo', serif"
              fontSize="22"
              fontWeight="700"
              textAnchor="middle"
            >
              م
            </text>

            {/* Subtle Tajweed marks: Fatha dashes, Sukun rings & 4-point sparkles */}
            <line x1="58" y1="22" x2="68" y2="17" stroke={accentColor} strokeWidth="1.6" strokeLinecap="round" />
            <line x1="120" y1="45" x2="129" y2="41" stroke="#FFFFFF" strokeWidth="1.5" strokeLinecap="round" />
            <line x1="130" y1="112" x2="139" y2="108" stroke="#FFFFFF" strokeWidth="1.5" strokeLinecap="round" />
            <circle cx="84" cy="56" r="3" fill="none" stroke="#FFFFFF" strokeWidth="1.25" />
            <circle cx="166" cy="60" r="2.6" fill="none" stroke={accentColor} strokeWidth="1.2" />
            <circle cx="116" cy="158" r="2.8" fill="none" stroke="#FFFFFF" strokeWidth="1.2" />
            <path d="M 22 57 L 23.5 61 L 27.5 62.5 L 23.5 64 L 22 68 L 20.5 64 L 16.5 62.5 L 20.5 61 Z" fill={accentColor} />
            <path d="M 60 112 L 61.2 115 L 64.2 116.2 L 61.2 117.4 L 60 120.4 L 58.8 117.4 L 55.8 116.2 L 58.8 115 Z" fill="#FFFFFF" />
            <circle cx="118" cy="14" r="1.4" fill="#FFFFFF" />
            <circle cx="166" cy="126" r="1.4" fill={accentColor} />
            <circle cx="48" cy="166" r="1.3" fill="#FFFFFF" />
            <circle cx="96" cy="96" r="1.3" fill={accentColor} />
          </pattern>
        </defs>
        <rect width="100%" height="100%" fill={`url(#${patternId})`} />
      </svg>
    </div>
  );
};
