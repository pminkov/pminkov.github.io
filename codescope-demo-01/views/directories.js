import { escapeHtml as escape, formatText } from '../content.js';
import { renderDirectoryNavigation, renderSubdirectories } from '../ui/directory-navigation.js';
import { renderIcon } from '../ui/icons.js';
import { renderAnalysisSidebarHeading } from '../ui/new-analysis.js';
import { renderSourceDisclosure } from '../ui/source-links.js';
import { renderAnalysisControls, renderAnalysisFreshness } from '../ui/analysis-controls.js';
// Render an indexed file row with evidence and source preview controls.
function renderFileRow(file) {
    return /* HTML */ `
    <div class="file-row">
      <span class="file-icon">${renderIcon('file')}</span>
      <div>
        <strong>
          ${file.readable
        ? /* HTML */ `
                  <button class="file-button" data-source="${escape(file.path)}">
                    ${escape(file.name)}
                  </button>
                `
        : escape(file.name)}
        </strong>
        <p>${formatText(file.description)}</p>
        ${renderSourceDisclosure(file.sources)}
      </div>
      <span class="file-type">${escape(file.name.split('.').at(-1))}</span>
      ${file.readable
        ? /* HTML */ `
              <button
                class="icon-button file-open"
                data-source="${escape(file.path)}"
                aria-label="Preview ${escape(file.name)}"
              >
                ${renderIcon('arrow')}
              </button>
            `
        : /* HTML */ `
              <span class="binary-label">No preview</span>
            `}
    </div>
  `;
}
// Compose a directory's summary, evidence, folders, and file inventory.
function renderDirectoryContent(project, node, { projectUrl, directoryUrl, actionsBusy }) {
    const isProjectRoot = node.path === project.tree.path;
    const freshness = project.hasDirectoryAnalysis
        ? renderAnalysisFreshness(project.directorySourceComparison)
        : '';
    const folders = node.children.filter(
    // Select the current directory's subdirectories for their cards.
    (child) => child.type === 'directory');
    const files = node.children.filter(
    // Select the files directly inside the current directory.
    (child) => child.type === 'file');
    return /* HTML */ `
    <div class="content-heading">
      <div>
        ${isProjectRoot
        ? /* HTML */ `<h2 class="directory-overview-title">Directory overview</h2>`
        : /* HTML */ `
                <div class="eyebrow">DIRECTORY OVERVIEW <span>/</span> ${escape(node.kind)}</div>
                <h2>${escape(node.title)}</h2>
              `}
        <p class="lead">${project.hasDirectoryAnalysis ? formatText(node.description)
        : 'Run a directory analysis to add AI explanations to the project’s folder tree.'}</p>
      </div>
      ${project.hasDirectoryAnalysis ? renderAnalysisControls('directories', 'directories', {
        busy: actionsBusy,
        sourceComparison: project.directorySourceComparison,
    }) : ''}
    </div>
    ${freshness ? /* HTML */ `
      <div class="directory-analysis-controls">
        <div>${freshness}</div>
      </div>
    ` : ''}
    <div class="directory-summary">
      ${project.hasDirectoryAnalysis ? `<p>${formatText(node.detail || node.description)}</p>` : ''}
      <div class="directory-stats">
        <div>
          <strong>${node.fileCount}</strong>
          <span>${node.fileCount === 1 ? 'file' : 'files'} inside</span>
        </div>
        <div>
          <strong>${folders.length}</strong>
          <span>subdirectories</span>
        </div>
        <div>
          <strong>${files.length}</strong>
          <span>direct ${files.length === 1 ? 'file' : 'files'}</span>
        </div>
      </div>
    </div>
    ${node.highlights?.length
        ? /* HTML */ `
            <div class="notes-list">
              ${node.highlights
            .map(
        // Render an analyzed directory highlight.
        (note) => /* HTML */ `
                    <div>
                      ${renderIcon('check')}
                      <span>${formatText(note)}</span>
                    </div>
                  `)
            .join('')}
            </div>
          `
        : ''}
    ${renderSourceDisclosure(node.sources)}
    ${node.entry
        ? /* HTML */ `
            <div class="entrypoint">
              <span>${renderIcon('arrow')} START READING</span>
              <button class="source-link" type="button" data-source="${escape(node.entry)}">
                ${renderIcon('code')}
                <span>${escape(node.entry)}</span>
                ${renderIcon('arrow')}
              </button>
            </div>
          `
        : ''}
    ${renderSubdirectories(folders, directoryUrl)}
    <section class="files-section">
      <div class="section-label">
        <h3>Files in this directory</h3>
        <span>${files.length} ${files.length === 1 ? 'file' : 'files'}</span>
      </div>
      ${files.length
        ? /* HTML */ `
              <div class="file-list">${files.map(renderFileRow).join('')}</div>
            `
        : /* HTML */ `
              <div class="empty-small">This directory contains subdirectories only.</div>
            `}
    </section>
    ${project.flows.length
        ? /* HTML */ `
            <a class="related-link" href="${projectUrl('flows', project.flows[0]?.id)}">
              <span class="related-icon">${renderIcon('flow')}</span>
              <div>
                <strong>See how these pieces work together</strong>
                <p>${escape(project.flows[0]?.title)}</p>
              </div>
              ${renderIcon('arrow')}
            </a>
          `
        : ''}
  `;
}
// Compose directory navigation and content from the current selection and search state.
export function renderDirectoriesView(project, node, options) {
    const { query, expanded, projectUrl, actionsBusy } = options;
    // Keep every directory link in the current project.
    const directoryUrl = (path) => projectUrl('directories', path);
    const treeOptions = {
        query,
        expanded,
        projectName: project.name,
        directoryUrl,
    };
    return /* HTML */ `
    <div class="workspace directory-workspace">
      <aside class="sidebar" aria-label="Directory navigation">
        ${renderAnalysisSidebarHeading('directories', 'Directories', { busy: actionsBusy })}
        ${renderDirectoryNavigation(project.tree, node.path, treeOptions)}
      </aside>
      <article class="directory-content">
        ${renderDirectoryContent(project, node, { ...options, directoryUrl })}
      </article>
    </div>
  `;
}
