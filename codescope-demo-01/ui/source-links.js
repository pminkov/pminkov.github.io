import { escapeHtml as escape } from '../content.js';
import { renderIcon } from './icons.js';
// Describe the version that will open and whether the working file has since changed.
export function sourcePreviewTitle(stale) {
    return stale ? 'Open saved excerpt (source changed)' : 'Open saved excerpt';
}
// Render a link to the excerpt saved with an analysis.
export function renderSourceButton(reference, label) {
    return /* HTML */ `
    <button
      type="button"
      class="source-link ${reference.stale ? 'stale-source' : ''}"
      data-path="${escape(reference.path)}"
      data-citation-id="${escape(reference.citationId)}"
      data-line="${reference.line}"
      ${reference.endLine ? `data-end-line="${reference.endLine}"` : ''}
      data-symbol="${escape(reference.symbol || '')}"
      title="${sourcePreviewTitle(reference.stale)}"
    >
      ${renderIcon('code')}
      <span>${escape(label || `${reference.path}:${reference.line}`)}</span>
      ${renderIcon('arrow')}
    </button>
  `;
}
// Group citations by file and skip duplicates and separately displayed references.
function groupSourceReferences(sources, exclude) {
    const groups = new Map();
    for (const source of sources) {
        if (exclude.some(
        // Omit references that already have a visible source button.
        (reference) => reference.citationId === source.citationId))
            continue;
        let group = groups.get(source.path);
        if (!group) {
            group = [];
            groups.set(source.path, group);
        }
        if (!group.some(
        // Keep distinct excerpts of the same line available.
        (entry) => entry.citationId === source.citationId))
            group.push(source);
    }
    return groups;
}
// Render the grouped references for a disclosure body.
function renderSourceGroups(groups) {
    return /* HTML */ `
    <ul class="source-list">
      ${[...groups]
        .map(
    // Render each file's grouped source references.
    ([path, references]) => renderSourceGroup(path, references))
        .join('')}
    </ul>
  `;
}
// Render citations inside a caller's disclosure without adding a second toggle.
export function renderSourceList(sources = []) {
    const groups = groupSourceReferences(sources, []);
    return groups.size ? renderSourceGroups(groups) : '';
}
// Present source references in the standard compact disclosure.
export function renderSourceDisclosure(sources = [], exclude = []) {
    const groups = groupSourceReferences(sources, exclude);
    if (!groups.size)
        return '';
    return /* HTML */ `
    <details class="analysis-disclosure source-disclosure">
      <summary>
        ${renderIcon('chevron')}Sources
        <span>${groups.size} ${groups.size === 1 ? 'file' : 'files'}</span>
      </summary>
      ${renderSourceGroups(groups)}
    </details>
  `;
}
// Render the source line controls belonging to one file.
function renderSourceGroup(path, references) {
    return /* HTML */ `
    <li>
      <span class="source-file-name">${escape(path)}</span>
      <div class="source-line-links">
        ${references
        .map(
    // Render each link with its original file and line range.
    (reference) => /* HTML */ `
              <button
                type="button"
                class="line-reference ${reference.stale ? 'stale-source' : ''}"
                data-path="${escape(path)}"
                data-citation-id="${escape(reference.citationId)}"
                data-line="${reference.line}"
                data-symbol="${escape(reference.symbol || '')}"
                ${reference.endLine ? `data-end-line="${reference.endLine}"` : ''}
                aria-label="Open ${escape(path)} at line ${reference.line}"
                title="${sourcePreviewTitle(reference.stale)}"
              >
                L${reference.line}${reference.endLine ? `–${reference.endLine}` : ''}
              </button>
            `)
        .join('')}
      </div>
    </li>
  `;
}
