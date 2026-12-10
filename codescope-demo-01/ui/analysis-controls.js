import { escapeHtml as escape } from '../content.js';
import { RENAMABLE_ANALYSIS_KINDS } from '../analysis-types.js';
import { renderIcon } from './icons.js';
// Number a saved analysis by its position in the same list used for navigation.
export function renderAnalysisLabel(label, analyses, selectedId) {
    const index = analyses.findIndex(
    // Match by ID so a refreshed or copied selection retains its list position.
    (analysis) => analysis.id === selectedId);
    const number = index >= 0 ? String(index + 1).padStart(2, '0') : '';
    return /* HTML */ `
    <div class="eyebrow">
      ${escape(label)}
      ${number ? `<span>/</span> ${number}` : ''}
    </div>
  `;
}
// Keep unavailable and incomplete comparisons visible when the header shows a compact count.
export function renderAnalysisFreshness(comparison) {
    if (comparison?.pending || comparison?.failed)
        return '';
    if (!comparison?.available)
        return /* HTML */ `
      <p class="analysis-freshness">Source comparison unavailable for this analysis.</p>
    `;
    return comparison.unknownFiles?.length
        ? /* HTML */ `
        <div class="analysis-freshness">
          <span class="analysis-incomplete">
            Comparison incomplete: some file hashes are unavailable.
          </span>
        </div>
      `
        : '';
}
// Keep the file check inside the analysis header through pending, failed, and completed states.
export function renderFileCheckBadge(comparison) {
    if (comparison?.pending)
        return /* HTML */ `
    <span class="analysis-changes is-checking" role="status">
      <span class="file-check-spinner" aria-hidden="true"></span>
      Checking files…
    </span>
  `;
    if (comparison?.failed)
        return /* HTML */ `
    <button type="button" class="analysis-changes" data-action="retry-load">
      File check failed · Retry
    </button>
  `;
    if (comparison?.available) {
        const changedPaths = [...(comparison.changedFiles ?? []), ...(comparison.newFiles ?? [])];
        const count = new Set(changedPaths).size;
        const label = `${count} ${count === 1 ? 'file' : 'files'} changed since this analysis`;
        const description = comparison.unknownFiles?.length
            ? `${label}. Comparison incomplete: some file hashes are unavailable.`
            : label;
        return /* HTML */ `
      <button
        type="button"
        class="analysis-changes ${!count && !comparison.unknownFiles?.length ? 'is-current' : ''}"
        data-analysis-changes
        aria-haspopup="dialog"
        aria-controls="analysis-changes-dialog"
        aria-label="${escape(description)}"
        title="${escape(description)}"
      >
        ${renderIcon('clock')}
        <span>${count}</span>
      </button>
    `;
    }
    return '';
}
// Place the file check beside the selected analysis's overflow menu.
export function renderAnalysisControls(kind, id, { sourceComparison, busy }) {
    return /* HTML */ `
    <div class="analysis-header-controls">
      ${renderFileCheckBadge(sourceComparison)}
      ${renderAnalysisMenu(kind, id, { busy })}
    </div>
  `;
}
// Render saved-result actions and keep prompt history readable during a background job.
export function renderAnalysisMenu(kind, id, { busy }) {
    const attributes = `data-analysis-kind="${kind}" data-analysis-id="${escape(id)}"`;
    const disabled = busy ? 'disabled' : '';
    return /* HTML */ `
    <details class="analysis-actions actions-dropdown">
      <summary class="overflow-trigger" aria-label="Analysis actions" title="Analysis actions">
        ${renderIcon('more')}
      </summary>
      <div class="actions-menu" role="group" aria-label="Analysis actions">
        <button
          type="button"
          data-analysis-action="prompts"
          aria-label="Prompts"
          aria-haspopup="dialog"
          aria-controls="analysis-prompts-dialog"
          ${attributes}
        >
          ${renderIcon('file')}
          <span><strong>Prompts</strong><small>Original request and modifications</small></span>
        </button>
        <div class="actions-divider" role="separator"></div>
        ${busy
        ? /* HTML */ `
                <p class="analysis-actions-status">Wait for the current operation to finish.</p>
              `
        : ''}
        ${kind === 'classes' ? '' : /* HTML */ `
          <button
            type="button"
            data-analysis-action="rerun"
            aria-label="Rerun analysis"
            ${attributes}
            ${disabled}
          >
            ${renderIcon('rerun')}
            <span>
              <strong>Rerun</strong>
              <small>Analyze the current source</small>
            </span>
          </button>
        `}
        ${!['directories', 'endpoints', 'classes'].includes(kind)
        ? /* HTML */ `
                <button
                  type="button"
                  data-analysis-action="modify"
                  aria-label="Modify analysis"
                  aria-haspopup="dialog"
                  aria-controls="modify-analysis-dialog"
                  ${attributes}
                  ${disabled}
                >
                  ${renderIcon('rename')}
                  <span>
                    <strong>Modify</strong>
                    <small>Describe changes to this result</small>
                  </span>
                </button>
              `
        : ''}
        ${!['directories', 'endpoints'].includes(kind)
        ? /* HTML */ `
                <button
                  type="button"
                  data-analysis-action="duplicate"
                  aria-label="Duplicate analysis"
                  ${attributes}
                  ${disabled}
                >
                  ${renderIcon('duplicate')}
                  <span>
                    <strong>Duplicate</strong>
                    <small>Create a saved copy</small>
                  </span>
                </button>
              `
        : ''}
        ${RENAMABLE_ANALYSIS_KINDS.has(kind) ? /* HTML */ `
          <button
            type="button"
            data-analysis-action="rename"
            aria-label="Rename analysis"
            aria-haspopup="dialog"
            aria-controls="rename-analysis-dialog"
            ${attributes}
            ${disabled}
          >
            ${renderIcon('rename')}
            <span><strong>Rename</strong><small>Change the analysis title</small></span>
          </button>
        ` : ''}
        <div class="actions-divider"></div>
        <button
          type="button"
          class="action-delete"
          data-analysis-action="delete"
          aria-label="Delete analysis"
          ${attributes}
          ${disabled}
        >
          ${renderIcon('delete')}
          <span>
            <strong>Delete</strong>
            <small>Remove this saved analysis</small>
          </span>
        </button>
      </div>
    </details>
  `;
}
// Render a prompt and its copy control together.
function renderCopyablePrompt(prompt, buttonId) {
    // Preserve saved carriage returns through HTML parsing for clipboard copies.
    const text = escape(prompt).replaceAll('\r', '&#13;');
    return /* HTML */ `
    <div class="prompt-copy-row">
      <blockquote class="prompt-quote">${text}</blockquote>
      <div class="prompt-copy-actions">
        <button class="button" id="${escape(buttonId)}" type="button" data-copy-prompt>
          Copy prompt
        </button>
        <p class="prompt-copy-status" role="status"></p>
      </div>
    </div>
  `;
}
// List applied modifications newest first while retaining their original numbers.
function renderPromptModifications(prompts) {
    const entries = prompts.toReversed().map(
    // Keep the copy button's ID stable when newer modifications are added.
    (prompt, index) => /* HTML */ `
      <li>
        ${renderCopyablePrompt(prompt, `copy-modification-prompt-${prompts.length - index}`)}
      </li>
    `);
    return /* HTML */ `
    <details class="prompt-section prompt-modifications">
      <summary id="prompt-modifications-toggle">
        Modifications <span>(${prompts.length})</span>
      </summary>
      <ol class="prompt-modification-list" reversed>
        ${entries.join('')}
      </ol>
    </details>
  `;
}
// Open the original request and keep applied modifications collapsed by default.
export function renderAnalysisPrompts(kind, analysis, isDemo = false) {
    if (isDemo)
        return /* HTML */ `
    <p class="prompt-unavailable">Prompt history is private to the local project.</p>
  `;
    const original = analysis.requestedQuestion ?? analysis.requestedScope ??
        analysis.requestedFeature ?? analysis.requestedTopic;
    const wholeProject = ['directories', 'endpoints', 'classes', 'database'].includes(kind) ||
        analysis.requestedQuestion === null || analysis.requestedScope === null ||
        (kind === 'architecture' && analysis.id === 'overview');
    const fallback = wholeProject
        ? 'This analysis used the whole-project default. Its original wording is unavailable.'
        : 'The original prompt is unavailable for this analysis.';
    const prompt = typeof original === 'string' && original.trim()
        ? original
        : analysis.builtInPrompt;
    const originalLabel = analysis.builtInPrompt ? 'Original prompt (built-in)' : 'Original prompt';
    const modifications = analysis.modificationPrompts || [];
    return /* HTML */ `
    <details class="prompt-section prompt-original" open>
      <summary id="prompt-original-toggle">${originalLabel}</summary>
      ${prompt
        ? renderCopyablePrompt(prompt, 'copy-original-prompt')
        : `<p class="prompt-unavailable">${fallback}</p>`}
    </details>
    ${modifications.length ? renderPromptModifications(modifications) : ''}
  `;
}
// Render changed paths with the existing comparison reason badges.
export function renderAnalysisChanges(paths, comparison) {
    const CHANGE_TYPES = {
        added: 'Added',
        modified: 'Modified',
        removed: 'Removed',
        unreadable: 'Could not read',
        changed: 'Changed',
    };
    return paths
        .map(
    // Keep badge styles limited to the known comparison reasons.
    (path) => {
        const reason = comparison.fileChanges?.[path];
        const status = reason && Object.hasOwn(CHANGE_TYPES, reason) ? reason : 'changed';
        const label = CHANGE_TYPES[status];
        return /* HTML */ `
          <li>
            <code>${escape(path)}</code>
            <span class="file-change-badge" data-change="${status}">${label}</span>
          </li>
        `;
    })
        .join('');
}
// Format analysis dates consistently in comparison details and the saved result list.
export function formatAnalysisDate(timestamp) {
    return timestamp
        ? new Date(timestamp).toLocaleString(undefined, {
            dateStyle: 'medium',
            timeStyle: 'short',
        })
        : '';
}
