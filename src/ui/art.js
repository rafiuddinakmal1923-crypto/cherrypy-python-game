// Placeholder art (SDD §17, DB-01 to DB-04): one function per sprite, each
// returning an inline SVG string, so the real art can be swapped in later
// without touching screen code.
//
// Colours: CSS custom properties can't be used in SVG presentation
// attributes, so the hex values below are copied from src/styles/tokens.css
// (pandan-dark #145A38, turmeric #F2B33D, turmeric-soft #FDF1D6,
// robo #2F6FB2, ink #1D2B22, surface #FFFFFF). Keep them in step.

/**
 * Login hero illustration (Figma frame 1): Pak Abu's stall, Robo and a fruit
 * tree on a strip of ground. 520 x 220, decorative.
 * @returns {string} SVG markup
 */
export function heroIllustration() {
  return `<svg class="art art-hero" viewBox="0 0 520 220" preserveAspectRatio="xMinYMid meet" width="520" height="220" aria-hidden="true" focusable="false" xmlns="http://www.w3.org/2000/svg">
  <rect x="0" y="174" width="520" height="40" rx="6" fill="#145A38"/>
  <g class="art-stall">
    <rect x="20" y="66" width="190" height="108" rx="4" fill="#FDF1D6"/>
    <rect x="40" y="86" width="150" height="32" rx="6" fill="#FFFFFF"/>
    <rect x="40" y="132" width="150" height="42" fill="#E9D3A6"/>
    <polygon points="8,68 112,18 222,68" fill="#F2B33D"/>
  </g>
  <g class="art-robo">
    <line x1="255" y1="74" x2="255" y2="88" stroke="#2F6FB2" stroke-width="3"/>
    <circle cx="255" cy="72" r="5" fill="#F2B33D"/>
    <rect x="234" y="88" width="42" height="32" rx="7" fill="#2F6FB2"/>
    <circle cx="246" cy="103" r="4.5" fill="#FFFFFF"/>
    <circle cx="264" cy="103" r="4.5" fill="#FFFFFF"/>
    <rect x="230" y="124" width="50" height="42" rx="9" fill="#2F6FB2"/>
    <rect x="238" y="166" width="11" height="8" rx="2" fill="#1D2B22"/>
    <rect x="261" y="166" width="11" height="8" rx="2" fill="#1D2B22"/>
  </g>
  <g class="art-tree">
    <rect x="401" y="108" width="20" height="66" fill="#8A5A2B"/>
    <circle cx="411" cy="72" r="58" fill="#4A9468"/>
    <circle cx="386" cy="94" r="14" fill="#B5D67A"/>
    <circle cx="436" cy="84" r="16" fill="#F2B33D" stroke="#C98A12" stroke-width="2"/>
  </g>
</svg>`;
}

/**
 * Chevron pointing right, 20 x 20, stroke in currentColor.
 * @returns {string} SVG markup
 */
export function iconChevronRight() {
  return '<svg class="icon" viewBox="0 0 20 20" width="20" height="20" aria-hidden="true" focusable="false" xmlns="http://www.w3.org/2000/svg"><path d="M7.5 4.5 13 10l-5.5 5.5" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>';
}

/**
 * Download arrow into a tray, 18 x 18, stroke in currentColor.
 * @returns {string} SVG markup
 */
export function iconDownload() {
  return '<svg class="icon" viewBox="0 0 18 18" width="18" height="18" aria-hidden="true" focusable="false" xmlns="http://www.w3.org/2000/svg"><path d="M9 2.5v9M5 8l4 4 4-4M3 15.5h12" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/></svg>';
}
