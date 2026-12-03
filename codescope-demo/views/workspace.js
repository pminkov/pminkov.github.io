import { escapeHtml } from '../content.js';
// Explain how to start using an empty workspace.
export function renderEmptyProjectWorkspace() {
    return /* HTML */ `
    <article class="empty-analysis">
      <h2>Understand a local project</h2>
      <p>Add a repository or directory to explore its structure, architecture, and code flows.</p>
      <button class="button primary" data-action="add">
        <span class="project-add-mark" aria-hidden="true">+</span> Add project
      </button>
    </article>
  `;
}
// Explain a failed project load while leaving navigation available.
export function renderProjectLoadError() {
    return /* HTML */ `
    <div class="error-state">
      <h2>Could not open this project</h2>
      <p>Select another project, or check that its directory is still available.</p>
      <button class="button" type="button" data-action="retry-load">Retry scan</button>
    </div>
  `;
}
// Show discovery immediately, then expose measured file counts as indexing advances.
export function renderScanProgress(name, initial) {
    const title = initial ? 'Initial code scan' : 'Code scan';
    return /* HTML */ `
    <section class="scan-progress" aria-label="${title}">
      <h2>${title} · ${escapeHtml(name)}</h2>
      <p role="status">Finding project files…</p>
      <progress aria-label="Files scanned"></progress>
    </section>
  `;
}
