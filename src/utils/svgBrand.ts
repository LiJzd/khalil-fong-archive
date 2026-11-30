// Brand & Retro VHS SVG Marks tailored for Khalil Fong · Soulboy Tape Archive

export const SOUL_BANDS_SVG = `<svg viewBox="0 0 67 30" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
  <defs>
    <linearGradient id="soulGrad0" x1="0" y1="15" x2="66.5" y2="15" gradientUnits="userSpaceOnUse">
      <stop offset="0" stop-color="#0094BA"/>
      <stop offset="0.48" stop-color="#FCE71C"/>
      <stop offset="1" stop-color="#FA6425"/>
    </linearGradient>
  </defs>
  <polygon points="8,0.4 66.5,0.4 63.3,9.25 4.8,9.25" fill="url(#soulGrad0)"/>
  <polygon points="4.5,10.0 63.0,10.0 59.8,19.2 1.3,19.2" fill="url(#soulGrad0)"/>
  <polygon points="1.0,20.0 59.5,20.0 56.3,29.3 0,29.3" fill="url(#soulGrad0)"/>
</svg>`;

export const SOUL_LOGO_SVG = `<svg viewBox="0 0 164 32" fill="none" xmlns="http://www.w3.org/2000/svg" aria-label="方大同 灵魂档案馆">
  <defs>
    <linearGradient id="soulLogoGrad" x1="0" y1="16" x2="64" y2="16" gradientUnits="userSpaceOnUse">
      <stop offset="0" stop-color="#0094BA"/>
      <stop offset="0.48" stop-color="#FCE71C"/>
      <stop offset="1" stop-color="#FA6425"/>
    </linearGradient>
  </defs>
  <polygon points="7,1 64,1 61.4,9.6 4.4,9.6" fill="url(#soulLogoGrad)"/>
  <polygon points="4.1,10.6 61.1,10.6 58.5,19.4 1.5,19.4" fill="url(#soulLogoGrad)"/>
  <polygon points="1.2,20.4 58.2,20.4 55.6,29.2 0,29.2" fill="url(#soulLogoGrad)"/>
  <text x="69" y="25.5" fill="#F6F5EE" font-family="'Noto Serif SC', 'Songti SC', serif" font-weight="700" font-size="26" letter-spacing="3">方大同</text>
</svg>`;

export const LOGO_RULE_SVG = `<svg viewBox="0 0 164 2" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
  <line y1="1" x2="164" y2="1" stroke="#F6F5EE" stroke-opacity="0.52" stroke-width="1.5"/>
</svg>`;

export const ARROW_NEXT_SVG = `<svg viewBox="0 0 17.1429 22.8571" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
  <path d="M0 22.8571V0H5.71428L17.1429 11.8681L5.71428 22.8571H0Z" fill="#FBFBFB"/>
</svg>`;

export const COVER_FU_MARK_SVG = `<svg viewBox="0 0 88 16" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
  <polygon points="3.5,1 28,1 26.5,5 2,5" fill="#F6F5EE" fill-opacity="0.9"/>
  <polygon points="2,6 26.5,6 25,10 0.5,10" fill="#F6F5EE" fill-opacity="0.9"/>
  <polygon points="0.5,11 25,11 23.5,15 0,15" fill="#F6F5EE" fill-opacity="0.9"/>
  <text x="31" y="13.5" fill="#F6F5EE" font-family="'Noto Serif SC', serif" font-weight="700" font-size="13" letter-spacing="1">赋音乐</text>
</svg>`;

export function coverVhsSvg(color = '#F6F5EE'): string {
  return `<svg viewBox="0 0 72 38" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
    <rect x="1.5" y="1.5" width="69" height="35" stroke="${color}" stroke-width="2.4"/>
    <line x1="1.5" y1="7.5" x2="70.5" y2="7.5" stroke="${color}" stroke-width="1.4"/>
    <line x1="1.5" y1="30.5" x2="70.5" y2="30.5" stroke="${color}" stroke-width="1.4"/>
    <text x="36" y="25.5" text-anchor="middle" fill="${color}" font-family="'Arial Black', Impact, sans-serif" font-weight="900" font-size="21" letter-spacing="1.2">VHS</text>
  </svg>`;
}

export function coverMpaSvg(color = '#F6F5EE'): string {
  return `<svg viewBox="0 0 138 98" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
    <ellipse cx="69" cy="49" rx="64" ry="34" stroke="${color}" stroke-width="3.2"/>
    <ellipse cx="69" cy="49" rx="52" ry="26" stroke="${color}" stroke-width="2"/>
    <circle cx="69" cy="49" r="24" stroke="${color}" stroke-width="2.6"/>
    <ellipse cx="69" cy="49" rx="12" ry="24" stroke="${color}" stroke-width="2"/>
    <line x1="5" y1="49" x2="133" y2="49" stroke="${color}" stroke-width="2"/>
    <line x1="18" y1="35" x2="120" y2="35" stroke="${color}" stroke-width="1.6"/>
    <line x1="18" y1="63" x2="120" y2="63" stroke="${color}" stroke-width="1.6"/>
    <circle cx="69" cy="49" r="6" fill="${color}"/>
  </svg>`;
}

export const BARCODE_SVG = `<svg viewBox="0 0 98 40" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
  <rect width="98" height="40" fill="#ECE9E1"/>
  <g fill="#0A0A0A">
    <rect x="6" y="4" width="2" height="32"/>
    <rect x="10" y="4" width="1" height="32"/>
    <rect x="13" y="4" width="3" height="27"/>
    <rect x="18" y="4" width="1" height="27"/>
    <rect x="21" y="4" width="2" height="27"/>
    <rect x="25" y="4" width="4" height="27"/>
    <rect x="31" y="4" width="1" height="27"/>
    <rect x="34" y="4" width="2" height="27"/>
    <rect x="38" y="4" width="3" height="27"/>
    <rect x="43" y="4" width="1" height="27"/>
    <rect x="47" y="4" width="2" height="32"/>
    <rect x="51" y="4" width="1" height="32"/>
    <rect x="55" y="4" width="3" height="27"/>
    <rect x="60" y="4" width="1" height="27"/>
    <rect x="63" y="4" width="4" height="27"/>
    <rect x="69" y="4" width="2" height="27"/>
    <rect x="73" y="4" width="1" height="27"/>
    <rect x="76" y="4" width="3" height="27"/>
    <rect x="81" y="4" width="2" height="27"/>
    <rect x="85" y="4" width="1" height="27"/>
    <rect x="88" y="4" width="2" height="32"/>
    <rect x="92" y="4" width="1" height="32"/>
  </g>
</svg>`;
