import { ANALYSIS_TYPES } from '../analysis-types.js';
import { renderIcon } from '../ui/icons.js';

// Offer a prompt for a scoped result or a direct run for a project-wide inventory.
function renderAnalysisChoice(kind, type, count, busy) {
  const action = type.field
    ? /* HTML */ `data-new-analysis="${kind}"
        aria-haspopup="dialog"
        aria-controls="new-analysis-dialog"`
    : /* HTML */ `data-analysis-action="run"
        data-analysis-kind="${kind}"`;

  return /* HTML */ `
    <li class="analysis-choice">
      <span class="analysis-list-icon">${renderIcon(type.icon)}</span>
      <div>
        <h3>${type.label}</h3>
        <p>${type.description}</p>
      </div>
      <button
        type="button"
        class="button primary"
        ${action}
        ${busy ? 'disabled' : ''}
      >
        ${count && type.rerunTitle ? type.rerunTitle : type.title}
      </button>
    </li>
  `;
}

// List every available analysis, including types that already have saved results.
export function renderNewAnalysisView(counts, busy) {
  return /* HTML */ `
    <article class="analysis-catalog" aria-labelledby="analysis-catalog-title">
      <h2 id="analysis-catalog-title">New Analysis</h2>
      <ul class="analysis-list">
        ${Object.entries(ANALYSIS_TYPES).map(
          // Keep choices in tab order regardless of how many results are saved.
          ([kind, type]) => renderAnalysisChoice(kind, type, counts[kind], busy),
        ).join('')}
      </ul>
    </article>
  `;
}
