import { ANALYSIS_TYPES } from '../analysis-types.js';
import { escapeHtml } from '../content.js';
import { renderIcon } from './icons.js';
const REGEXP_METACHARACTERS = /[.*+?^${}()|[\]\\]/g;
// Highlight case-insensitive prefixes at word starts in a Saved type label.
export function renderSavedAnalysisLabel(label, query) {
    if (!query)
        return escapeHtml(label);
    const prefix = query.replace(REGEXP_METACHARACTERS, '\\$&');
    const wordPrefix = new RegExp(`(?<![\\p{L}\\p{M}\\p{N}])(${prefix})`, 'iu');
    const parts = label.split(wordPrefix);
    if (parts.length === 1)
        return null;
    return parts.map(
    // Captured prefixes alternate with the surrounding label text.
    (part, index) => index % 2
        ? `<mark class="saved-analysis-match">${escapeHtml(part)}</mark>`
        : escapeHtml(part)).join('');
}
// Build the Saved menu links in display-label order.
export function renderSavedAnalysisLinks() {
    const destinations = [
        { tab: 'all', label: 'All analyses', icon: 'all', showCount: false },
        { tab: 'code-scan', label: 'Code Scan', icon: 'scan', showCount: false },
        ...Object.entries(ANALYSIS_TYPES).map(
        // Show per-type counts for collections that can contain several results.
        ([tab, { label, icon, rerunTitle }]) => ({ tab, label, icon, showCount: !rerunTitle })),
    ];
    return destinations.sort(
    // Sort by display label so route names do not affect the order.
    (left, right) => left.label.localeCompare(right.label)).map(
    // Let the current project's state determine which links are available.
    ({ tab, label, icon, showCount }) => /* HTML */ `
      <a
        href="/${tab}"
        id="tab-${tab}"
        role="option"
        aria-selected="false"
        hidden
      >
        ${renderIcon(icon)}
        <span data-saved-label="${escapeHtml(label)}">${escapeHtml(label)}</span>
        ${showCount ? '<span class="count">0</span>' : ''}
      </a>
    `).join('');
}
