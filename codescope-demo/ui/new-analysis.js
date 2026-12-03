import { escapeHtml as escape } from '../content.js';
import { ANALYSIS_TYPES } from '../analysis-types.js';
// Render the prompt and input rules for a scoped analysis.
function renderAnalysisPrompt({ field, promptLabel, placeholder }) {
    const optional = field === 'scope';
    return /* HTML */ `
    <label for="new-analysis-prompt">${optional ? 'Scope (optional)' : promptLabel}</label>
    <textarea
      id="new-analysis-prompt"
      name="${field}"
      rows="5"
      maxlength="4000"
      placeholder="${placeholder}"
      ${optional ? 'aria-describedby="new-analysis-hint"' : 'required'}
      autofocus
    ></textarea>
    ${optional ? /* HTML */ `
      <p id="new-analysis-hint" class="form-note">Leave blank to analyze the whole project.</p>
    ` : ''}
  `;
}
// Offer the saved result before replacing an existing project-wide analysis.
function renderSavedAnalysisChoice(name, url) {
    return /* HTML */ `
    <p>This project already has a saved ${name}. A new run will replace it when it finishes.</p>
    <a class="saved-analysis-link" href="${escape(url)}">View saved ${name}</a>
  `;
}
// Share the dialog shell between scoped prompts and project-wide rerun confirmations.
export function renderNewAnalysisFormContent(kind, projectName, savedUrl) {
    const type = ANALYSIS_TYPES[kind];
    const title = type.field ? type.title : `Run the ${type.savedName} again?`;
    const body = type.field ? renderAnalysisPrompt(type) : renderSavedAnalysisChoice(type.savedName, savedUrl);
    const submit = type.field ? type.submit : 'Yes, run again';
    return /* HTML */ `
    <div class="source-heading">
      <div>
        <span class="eyebrow">${escape(projectName)}</span>
        <h2 id="new-analysis-title">${title}</h2>
      </div>
      <button
        type="button"
        class="icon-button"
        aria-label="Close dialog"
        data-close-new-analysis
      >×</button>
    </div>
    <div class="project-form-body">
      ${body}
      <p id="new-analysis-error" role="alert"></p>
    </div>
    <div class="action-dialog-buttons">
      <button type="button" class="button" data-close-new-analysis ${type.field ? '' : 'autofocus'}>
        ${type.field ? 'Cancel' : 'No'}
      </button>
      <button type="submit" class="button primary">${submit}</button>
    </div>
  `;
}
