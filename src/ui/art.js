// Placeholder art (SDD §17, DB-01 to DB-04): one function per sprite, each
// returning an inline SVG string, so the real art can be swapped in later
// without touching screen code.
//
// Colours: CSS custom properties can't be used in SVG presentation
// attributes, so the hex values below are copied from src/styles/tokens.css
// (pandan-dark #145A38, turmeric #F2B33D, turmeric-soft #FDF1D6,
// robo #2F6FB2, ink #1D2B22, surface #FFFFFF, pandan #1F7A4D, mint #E7F1E9,
// alert-ink #9A3412, star #B07A0C, locked #E4E9E5, locked-ink #6A786F). Keep them in step.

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

/**
 * Pak Abu's avatar for the story strip (Figma avatar/pak-abu): a round
 * portrait with a songkok. Decorative (his name is in the story text).
 * @param {number} [size] px, default 56
 * @returns {string} SVG markup
 */
export function pakAbuAvatar(size = 56) {
  return `<svg class="art art-pak-abu" viewBox="0 0 56 56" width="${size}" height="${size}" aria-hidden="true" focusable="false" xmlns="http://www.w3.org/2000/svg">
  <circle cx="28" cy="28" r="28" fill="#E7F1E9"/>
  <path d="M10 50c2-10 9-15 18-15s16 5 18 15a28 28 0 0 1-36 0z" fill="#1F7A4D"/>
  <rect x="24" y="31" width="8" height="6" fill="#C68B59"/>
  <circle cx="28" cy="24" r="10" fill="#C68B59"/>
  <path d="M17.5 19.5h21v-6c0-1.5-1-2.5-2.5-2.5H20c-1.5 0-2.5 1-2.5 2.5z" fill="#1D2B22"/>
  <circle cx="24.5" cy="25" r="1.3" fill="#1D2B22"/>
  <circle cx="31.5" cy="25" r="1.3" fill="#1D2B22"/>
  <path d="M24.5 29.5c2 1.4 5 1.4 7 0" fill="none" stroke="#1D2B22" stroke-width="1.4" stroke-linecap="round"/>
</svg>`;
}

/**
 * Confused Robo for the friendly error card (Figma robo-confused, 40 px):
 * Robo's head with flat eyes and a small "!" badge. Decorative.
 * @param {number} [size] px, default 40
 * @returns {string} SVG markup
 */
export function roboConfused(size = 40) {
  return `<svg class="art art-robo-confused" viewBox="0 0 40 40" width="${size}" height="${size}" aria-hidden="true" focusable="false" xmlns="http://www.w3.org/2000/svg">
  <rect x="5" y="12" width="28" height="22" rx="6" fill="#2F6FB2"/>
  <rect x="11" y="20" width="6" height="3" rx="1.5" fill="#FFFFFF"/>
  <rect x="21" y="20" width="6" height="3" rx="1.5" fill="#FFFFFF"/>
  <path d="M13 29q6-3 12 0" fill="none" stroke="#FFFFFF" stroke-width="2" stroke-linecap="round"/>
  <circle cx="32" cy="9" r="7" fill="#9A3412"/>
  <rect x="31" y="5" width="2" height="5" rx="1" fill="#FFFFFF"/>
  <circle cx="32" cy="12.3" r="1.1" fill="#FFFFFF"/>
</svg>`;
}

/**
 * Happy Robo for a passed run in the Output card (same frame as roboConfused).
 * @param {number} [size] px, default 40
 * @returns {string} SVG markup
 */
export function roboHappy(size = 40) {
  return `<svg class="art art-robo-happy" viewBox="0 0 40 40" width="${size}" height="${size}" aria-hidden="true" focusable="false" xmlns="http://www.w3.org/2000/svg">
  <rect x="6" y="12" width="28" height="22" rx="6" fill="#2F6FB2"/>
  <path d="M12 22q2.5-3 5 0M23 22q2.5-3 5 0" fill="none" stroke="#FFFFFF" stroke-width="2" stroke-linecap="round"/>
  <path d="M14 27q6 4 12 0" fill="none" stroke="#FFFFFF" stroke-width="2" stroke-linecap="round"/>
  <line x1="20" y1="5" x2="20" y2="12" stroke="#2F6FB2" stroke-width="2"/>
  <circle cx="20" cy="5" r="3" fill="#F2B33D"/>
</svg>`;
}

/**
 * Celebrating Robo for the Level passed dialog (Figma robo-celebrates,
 * 120 x 104): arms up, holding a durian, with little rays. Decorative.
 * @returns {string} SVG markup
 */
export function roboCelebrates() {
  return `<svg class="art art-robo-celebrates" viewBox="0 0 120 104" width="120" height="104" aria-hidden="true" focusable="false" xmlns="http://www.w3.org/2000/svg">
  <g stroke="#F2B33D" stroke-width="3" stroke-linecap="round">
    <line x1="60" y1="4" x2="60" y2="13"/>
    <line x1="34" y1="10" x2="40" y2="17"/>
    <line x1="86" y1="10" x2="80" y2="17"/>
    <line x1="22" y1="28" x2="30" y2="31"/>
  </g>
  <rect x="42" y="24" width="36" height="30" rx="7" fill="#2F6FB2"/>
  <path d="M49 37q3.5-4 7 0M64 37q3.5-4 7 0" fill="none" stroke="#FFFFFF" stroke-width="2.4" stroke-linecap="round"/>
  <path d="M51 44q9 6 18 0" fill="none" stroke="#FFFFFF" stroke-width="2.4" stroke-linecap="round"/>
  <path d="M44 66 28 46" stroke="#2F6FB2" stroke-width="7" stroke-linecap="round"/>
  <path d="M76 66 90 46" stroke="#2F6FB2" stroke-width="7" stroke-linecap="round"/>
  <rect x="42" y="58" width="36" height="34" rx="9" fill="#2F6FB2"/>
  <ellipse cx="93" cy="39" rx="8" ry="10" fill="#F2B33D" stroke="#C98A12" stroke-width="2"/>
  <path d="M93 29v-4" stroke="#8A5A2B" stroke-width="2" stroke-linecap="round"/>
</svg>`;
}

/**
 * Big star for the Level passed dialog (56 px). On: turmeric with a star-colour
 * edge; off: locked grey. Decorative: the dialog says "n of 3 stars" in text.
 * @param {boolean} on
 * @param {number} [size] px, default 56
 * @returns {string} SVG markup
 */
export function starBig(on, size = 56) {
  const fill = on ? '#F2B33D' : '#E4E9E5';
  const stroke = on ? '#B07A0C' : '#6A786F';
  return `<svg class="art art-star art-star--${on ? 'on' : 'off'}" viewBox="0 0 56 56" width="${size}" height="${size}" aria-hidden="true" focusable="false" xmlns="http://www.w3.org/2000/svg"><path d="M28 5l6.9 14.6 15.9 2-11.7 11 3 15.8L28 40.6l-14.1 7.8 3-15.8-11.7-11 15.9-2z" fill="${fill}" stroke="${stroke}" stroke-width="2.5" stroke-linejoin="round"/></svg>`;
}

/**
 * Check mark, stroke in currentColor.
 * @param {number} [size] px, default 22
 * @returns {string} SVG markup
 */
export function iconCheck(size = 22) {
  return `<svg class="icon icon-check" viewBox="0 0 22 22" width="${size}" height="${size}" aria-hidden="true" focusable="false" xmlns="http://www.w3.org/2000/svg"><path d="M5 11.5l4 4 8-9" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/></svg>`;
}

/**
 * Clock (a star still to earn), stroke in currentColor.
 * @param {number} [size] px, default 22
 * @returns {string} SVG markup
 */
export function iconClock(size = 22) {
  return `<svg class="icon icon-clock" viewBox="0 0 22 22" width="${size}" height="${size}" aria-hidden="true" focusable="false" xmlns="http://www.w3.org/2000/svg"><circle cx="11" cy="11" r="8" fill="none" stroke="currentColor" stroke-width="1.8"/><path d="M11 6.5V11l3 2" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/></svg>`;
}

/**
 * Chevron pointing down (rotate it in CSS for "up"), 20 x 20, currentColor.
 * @returns {string} SVG markup
 */
export function iconChevronDown() {
  return '<svg class="icon icon-chevron-down" viewBox="0 0 20 20" width="20" height="20" aria-hidden="true" focusable="false" xmlns="http://www.w3.org/2000/svg"><path d="M4.5 7.5 10 13l5.5-5.5" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>';
}

/**
 * Padlock for locked level nodes (Figma lock icon, 22 px), stroke in currentColor.
 * Decorative: the node's aria-label says "locked".
 * @param {number} [size] px, default 22
 * @returns {string} SVG markup
 */
export function iconLock(size = 22) {
  return `<svg class="icon icon-lock" viewBox="0 0 22 22" width="${size}" height="${size}" aria-hidden="true" focusable="false" xmlns="http://www.w3.org/2000/svg"><rect x="4.5" y="9.5" width="13" height="9" rx="2" fill="none" stroke="currentColor" stroke-width="1.8"/><path d="M7.5 9.5V7a3.5 3.5 0 0 1 7 0v2.5" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/><circle cx="11" cy="14" r="1.3" fill="currentColor"/></svg>`;
}

/**
 * Small medal for badge chips (turmeric disc with a star on a pandan ribbon).
 * Decorative: the chip names the badge in text.
 * @param {number} [size] px, default 18
 * @returns {string} SVG markup
 */
export function iconMedal(size = 18) {
  return `<svg class="icon icon-medal" viewBox="0 0 18 18" width="${size}" height="${size}" aria-hidden="true" focusable="false" xmlns="http://www.w3.org/2000/svg"><path d="M5 1h3l1.5 4.5L11 1h3l-3 6.5H8z" fill="#1F7A4D"/><circle cx="9" cy="11.5" r="5.5" fill="#F2B33D" stroke="#B07A0C" stroke-width="1.2"/><path d="M9 8.4l.95 1.95 2.15.3-1.55 1.5.37 2.13L9 13.27l-1.92 1.01.37-2.13-1.55-1.5 2.15-.3z" fill="#FFFFFF"/></svg>`;
}
