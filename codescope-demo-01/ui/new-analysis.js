import { escapeHtml as escape } from '../content.js';
import { ANALYSIS_TYPES } from '../analysis-types.js';
// Offer New beside the sidebar title for types with independent saved results.
export function renderAnalysisSidebarHeading(kind, title, { busy }) {
    const type = ANALYSIS_TYPES[kind];
    const label = type.field ? type.title : `New analysis for ${type.label}`;
    return /* HTML */ `
    <div class="sidebar-heading analysis-sidebar-heading">
      <h2>${escape(title)}</h2>
      ${type.rerunTitle ? '' : /* HTML */ `
        <button
          type="button"
          class="button primary"
          data-new-analysis="${kind}"
          aria-label="${escape(label)}"
          ${type.field ? 'aria-haspopup="dialog" aria-controls="new-analysis-dialog"' : ''}
          ${busy ? 'disabled' : ''}
        >
          New
        </button>
      `}
    </div>
  `;
}
// Render the prompt and input rules for a scoped analysis.
function renderAnalysisPrompt({ field, promptLabel, placeholder, optionalHint }) {
    const hint = field === 'scope' ? 'Leave blank to analyze the whole project.' : optionalHint;
    return /* HTML */ `
    <label for="new-analysis-prompt">${promptLabel ?? 'Scope'}${hint ? ' (optional)' : ''}</label>
    <textarea
      id="new-analysis-prompt"
      name="${field}"
      rows="5"
      maxlength="4000"
      placeholder="${placeholder}"
      ${hint ? 'aria-describedby="new-analysis-hint"' : 'required'}
      autofocus
    ></textarea>
    ${hint ? /* HTML */ `
      <p id="new-analysis-hint" class="form-note">${hint}</p>
    ` : ''}
  `;
}
// Offer the saved result before replacing an existing project-wide analysis.
function renderSavedAnalysisChoice(name, url) {
    return /* HTML */ `
    <p>This project already has a saved ${name}. A new run will replace it when it finishes.</p>
    ${url ? /* HTML */ `
      <a class="saved-analysis-link" href="${escape(url)}">View saved ${name}</a>
    ` : ''}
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
