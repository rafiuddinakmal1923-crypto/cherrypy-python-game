// Report card (SRS FR-29 to FR-31, FR-33; SDD §10.1; UI.md §4.5, Figma frame 5).
// buildReportModel turns a progress object into plain view data; renderReportBody
// writes the card's markup (also used for the on-screen preview) and
// renderReportHtml wraps it into a complete, self-contained HTML document:
// one inline <style>, no scripts, no external URLs, every text HTML-escaped.
// Pure: no DOM, no storage, no network.
import templateHtml from './template.html?raw';
import printCss from './print.css?raw';
import { isPassed } from '../store/unlock.js';
import { awardBadges } from '../store/badges.js';
import { escapeHtml, formatDate, formatDuration, starCount, starString, totalTimeSec } from './format.js';

/** Level ids used when no level data is given (the 16 workshop levels). */
const FALLBACK_IDS = Object.freeze([...Array(16)].map((_, i) => i + 1));

/** Concepts whose report row also shows the level title ("Checkpoint: Lunch rush"). */
const TITLED_CONCEPTS = new Set(['checkpoint', 'capstone']);

/** A code block with at most this many lines is kept on one printed page. */
const SHORT_CODE_LINES = 30;

const textOf = (obj, lang) => (obj && typeof obj === 'object' ? obj[lang] ?? obj.en ?? '' : String(obj ?? ''));
const firstWord = (name) => String(name ?? '').trim().split(/\s+/)[0] ?? '';

/**
 * Status key of one level row (report.status.*).
 * @param {object} progress
 * @param {number} id
 * @returns {'passed'|'passedFacilitator'|'unlockedFacilitator'|'notPassed'|'notStarted'}
 */
export function rowStatus(progress, id) {
  const entry = progress?.levels?.[String(id)];
  const byFacilitator = entry?.unlockedBy === 'facilitator';
  if (isPassed(progress, id)) return byFacilitator ? 'passedFacilitator' : 'passed';
  if (byFacilitator) return 'unlockedFacilitator';
  const opened = !!entry && (
    !!entry.firstOpenedAt
    || Number(entry.runs) > 0
    || (typeof entry.code === 'string' && entry.code.trim() !== '')
  );
  return opened ? 'notPassed' : 'notStarted';
}

/**
 * The report card as plain data.
 * @param {object} args
 * @param {object} args.progress the student's progress object (src/store/store.js)
 * @param {object[]} [args.levels] level objects (id, title, concept); default: ids 1..16 without data
 * @param {string} args.lang 'en' or 'ms'
 * @param {(key: string, params?: object) => string} args.t text lookup in that language
 * @param {Date|string} [args.now] date shown on the card (default: today)
 * @returns {{
 *   lang: string,
 *   student: { name: string, school: string, class: string },
 *   firstName: string,
 *   dateText: string,
 *   done: number, total: number, stars: number, maxStars: number, timeText: string,
 *   badges: string[],
 *   rows: { id: number, concept: string, stars: string, starCount: number, status: string, statusKey: string }[],
 *   code: { id: number, title: string, concept: string, code: string }[]
 * }}
 */
export function buildReportModel({ progress, levels, lang, t, now = new Date() }) {
  const list = Array.isArray(levels) && levels.length > 0
    ? [...levels].sort((a, b) => a.id - b.id)
    : FALLBACK_IDS.map((id) => ({ id }));
  const s = progress?.student ?? {};
  const student = { name: String(s.name ?? ''), school: String(s.school ?? ''), class: String(s.class ?? '') };

  const rows = [];
  const code = [];
  let stars = 0;
  let done = 0;
  for (const level of list) {
    const id = Number(level.id);
    const entry = progress?.levels?.[String(id)];
    const conceptName = level.concept ? t(`concept.${level.concept}`) : '';
    const title = textOf(level.title, lang);
    const concept = TITLED_CONCEPTS.has(level.concept) && title
      ? t('report.conceptWithTitle', { concept: conceptName, title })
      : conceptName;
    const passed = isPassed(progress, id);
    const n = passed ? starCount(entry?.stars) : 0;
    if (passed) done += 1;
    stars += n;
    const statusKey = rowStatus(progress, id);
    rows.push({
      id,
      concept,
      stars: passed ? starString(entry?.stars) : starString(null),
      starCount: n,
      status: t(`report.status.${statusKey}`),
      statusKey,
    });
    const text = typeof entry?.code === 'string' ? entry.code.replace(/\r\n?/g, '\n') : '';
    if (text.trim() !== '') {
      code.push({ id, title: title || t('report.levelN', { n: id }), concept: conceptName, code: text.replace(/\s+$/, '') });
    }
  }

  return {
    lang,
    student,
    firstName: firstWord(student.name),
    dateText: formatDate(now, lang),
    done,
    total: list.length,
    stars,
    maxStars: list.length * 3,
    timeText: formatDuration(totalTimeSec(progress), lang),
    badges: awardBadges(progress ?? {}).badges.map((k) => t(`badge.${k}`)),
    rows,
    code,
  };
}

function statTile(value, label) {
  return `<div class="rc-stat"><span class="rc-stat__value">${escapeHtml(value)}</span>`
    + `<span class="rc-stat__label">${escapeHtml(label)}</span></div>`;
}

function codeBlock(item, t) {
  const lines = item.code.split('\n').length;
  const head = item.concept
    ? t('report.codeHeader', { n: item.id, title: item.title, concept: item.concept })
    : t('report.codeHeaderNoConcept', { n: item.id, title: item.title });
  return `<article class="rc-code${lines <= SHORT_CODE_LINES ? ' rc-code--short' : ''}">`
    + `<h3 class="rc-code__head">${escapeHtml(head)}</h3>`
    + `<pre class="rc-pre"><code>${escapeHtml(item.code)}</code></pre></article>`;
}

/**
 * The report card markup (an <article class="rc">): header, student, stat tiles,
 * badges, level table, appendix note and the code appendix. All text escaped.
 * @param {ReturnType<typeof buildReportModel>} model
 * @param {(key: string, params?: object) => string} t
 * @returns {string}
 */
export function renderReportBody(model, t) {
  const m = model;
  const meta = [m.student.school, m.student.class].filter((x) => x.trim() !== '').join(' · ');
  const badges = m.badges.length > 0
    ? `<ul class="rc-badges">${m.badges.map((b) => `<li class="rc-badge">${escapeHtml(b)}</li>`).join('')}</ul>`
    : `<p class="rc-empty">${escapeHtml(t('report.noBadges'))}</p>`;
  const rows = m.rows.map((r) => `<tr><td>${r.id}</td><td>${escapeHtml(r.concept)}</td>`
    + `<td><span class="rc-stars" role="img" aria-label="${escapeHtml(t('report.starsAria', { n: r.starCount }))}">${r.stars}</span></td>`
    + `<td>${escapeHtml(r.status)}</td></tr>`).join('');
  const appendix = m.code.length > 0
    ? m.code.map((c) => codeBlock(c, t)).join('')
    : `<p class="rc-empty">${escapeHtml(t('report.noCode'))}</p>`;

  return `<article class="rc" lang="${escapeHtml(m.lang)}">
<header class="rc-head"><span class="rc-head__brand">${escapeHtml(t('report.header'))}</span><span class="rc-head__date">${escapeHtml(m.dateText)}</span></header>
<section class="rc-student"><h1 class="rc-title">${escapeHtml(t('report.title'))}</h1><p class="rc-name">${escapeHtml(m.student.name)}</p><p class="rc-meta">${escapeHtml(meta)}</p></section>
<section class="rc-stats">${statTile(t('report.ofTotal', { n: m.done, total: m.total }), t('report.statLevels'))}${statTile(t('report.ofTotal', { n: m.stars, total: m.maxStars }), t('report.statStars'))}${statTile(m.timeText, t('report.statTime'))}</section>
<section class="rc-section"><h2 class="rc-h2">${escapeHtml(t('report.badges'))}</h2>${badges}</section>
<section class="rc-section"><h2 class="rc-h2">${escapeHtml(t('report.levels'))}</h2>
<table class="rc-table"><colgroup><col class="rc-col-level"><col class="rc-col-concept"><col class="rc-col-stars"><col></colgroup>
<thead><tr><th scope="col">${escapeHtml(t('report.col.level'))}</th><th scope="col">${escapeHtml(t('report.col.concept'))}</th><th scope="col">${escapeHtml(t('report.col.stars'))}</th><th scope="col">${escapeHtml(t('report.col.status'))}</th></tr></thead>
<tbody>${rows}</tbody></table></section>
<p class="rc-note">${escapeHtml(t('report.appendixNote', { name: m.firstName }))}</p>
<section class="rc-appendix"><h2 class="rc-h2">${escapeHtml(t('report.appendixTitle'))}</h2>${appendix}</section>
</article>`;
}

/**
 * Fill {{name}} placeholders in one pass. The values are inserted as they are
 * (a function replacer, so `$&` or `$1` in them is not special, and a value
 * that contains "{{body}}" is not filled again).
 * @param {string} template
 * @param {Record<string, string>} values
 * @returns {string}
 */
export function fillTemplate(template, values) {
  return String(template).replace(/\{\{(\w+)\}\}/g, (whole, key) => (
    Object.prototype.hasOwnProperty.call(values, key) ? String(values[key]) : ''
  ));
}

/**
 * The downloadable report: a complete standalone HTML document.
 * @param {ReturnType<typeof buildReportModel>} model
 * @param {{ css?: string, t: (key: string, params?: object) => string }} opts
 *   css defaults to src/report/print.css
 * @returns {string}
 */
export function renderReportHtml(model, { css = printCss, t }) {
  const lang = model.lang === 'ms' ? 'ms' : 'en';
  const title = t('report.docTitle', { name: model.student.name });
  return fillTemplate(templateHtml.replace(/\r\n?/g, '\n'), {
    lang,
    title: escapeHtml(title),
    // No "<" in the stylesheet, so nothing in it can close the <style> element early.
    css: String(css).replace(/\r\n?/g, '\n').replace(/</g, '\\3C ').trim(),
    body: renderReportBody(model, t),
  });
}
