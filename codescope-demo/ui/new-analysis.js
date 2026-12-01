import { escapeHtml as escape } from '../content.js';
import { ANALYSIS_TYPES } from '../analysis-types.js';

// Render the shared dialog controls with the field expected by this analysis endpoint.
export function renderNewAnalysisFormContent(kind, projectName) {
  const { title, field, promptLabel, placeholder, submit } = ANALYSIS_TYPES[kind];
  const optional = field === 'scope';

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
      <p id="new-analysis-error" role="alert"></p>
    </div>
    <div class="action-dialog-buttons">
      <button type="button" class="button" data-close-new-analysis>Cancel</button>
      <button type="submit" class="button primary">${submit}</button>
    </div>
  `;
}
