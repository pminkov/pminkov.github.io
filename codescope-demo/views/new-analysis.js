import { ANALYSIS_TYPES, } from '../analysis-types.js';
import { renderIcon } from '../ui/icons.js';
// Align each type's creation, discovery, or rerun action beside its name.
function renderAnalysisChoice(kind, type, count, busy) {
    const rerun = Boolean(count && type.rerunTitle);
    const actionLabel = rerun ? `Rerun ${type.savedName}` : type.title;
    const buttonText = rerun ? 'Rerun' : type.shortAction || 'New';
    return /* HTML */ `
    <li class="analysis-choice">
      <span class="analysis-list-icon">${renderIcon(type.icon)}</span>
      <h3>${type.label}</h3>
      <button
        type="button"
        class="button primary"
        data-new-analysis="${kind}"
        aria-label="${actionLabel}"
        aria-describedby="choice-description-${kind}"
        ${type.field || rerun ? 'aria-haspopup="dialog" aria-controls="new-analysis-dialog"' : ''}
        ${busy ? 'disabled' : ''}
      >
        ${buttonText}
      </button>
      <p id="choice-description-${kind}">${type.description}</p>
    </li>
  `;
}
// List every available analysis, including types that already have saved results.
export function renderNewAnalysisView(counts, busy) {
    return /* HTML */ `
    <article class="analysis-catalog" aria-labelledby="analysis-catalog-title">
      <h2 id="analysis-catalog-title">New Analysis</h2>
      <ul class="analysis-choice-list">
        ${Object.keys(ANALYSIS_TYPES).map(
    // Keep choices in tab order regardless of how many results are saved.
    (kind) => renderAnalysisChoice(kind, ANALYSIS_TYPES[kind], counts[kind], busy)).join('')}
      </ul>
    </article>
  `;
}
