import { escapeHtml as escape } from '../content.js';
import { renderIcon } from './icons.js';

// Describe the version that will open and whether the working file has since changed.
function sourcePreviewTitle(reference) {
  return reference.stale ? 'Open saved excerpt (source changed)' : 'Open saved excerpt';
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
      title="${sourcePreviewTitle(reference)}"
    >
      ${renderIcon('code')}
      <span>${escape(label || `${reference.path}:${reference.line}`)}</span>
      ${renderIcon('arrow')}
    </button>
  `;
}

// Group deduplicated source citations into a collapsible disclosure.
export function renderSourceDisclosure(sources = [], exclude = []) {
  const groups = new Map();

  for (const source of sources) {
    if (
      exclude.some(
        // Omit references that already have a visible source button.
        (reference) => reference.citationId === source.citationId,
      )
    )
      continue;
    if (!groups.has(source.path)) groups.set(source.path, []);
    const group = groups.get(source.path);
    if (
      !group.some(
        // Keep distinct excerpts of the same line available.
        (entry) => entry.citationId === source.citationId,
      )
    )
      group.push(source);
  }

  if (!groups.size) return '';

  return /* HTML */ `
    <details class="analysis-disclosure source-disclosure">
      <summary>
        ${renderIcon('chevron')}Sources
        <span>${groups.size} ${groups.size === 1 ? 'file' : 'files'}</span>
      </summary>
      <ul>
        ${[...groups]
          .map(
            // Render each file's grouped source references.
            ([path, references]) => renderSourceGroup(path, references),
          )
          .join('')}
      </ul>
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
                title="${sourcePreviewTitle(reference)}"
              >
                L${reference.line}${reference.endLine ? `–${reference.endLine}` : ''}
              </button>
            `,
          )
          .join('')}
      </div>
    </li>
  `;
}
