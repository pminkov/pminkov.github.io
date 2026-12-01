import { escapeHtml as escape } from './content.js';
import { renderIcon } from './ui/icons.js';
import {
  renderDirectoryBreadcrumb, renderDirectoryNavigation, renderSubdirectories,
} from './ui/directory-navigation.js';
import { summarizeScanLanguages } from './views/scan-languages.js';

const CODE_SCAN_LABEL = /* HTML */ `
  <div class="scan-heading-label">
    <span class="eyebrow">CODE SCAN</span>
    <span class="scan-note" role="note">Runs locally without AI</span>
  </div>
`;

// Link a symbol to its current source line using the shared source preview dialog.
function renderSymbolLink(file, symbol) {
  return `<button type="button" class="scan-symbol-link" data-source="${escape(file.path)}" data-line="${symbol.line}" data-symbol="${escape(symbol.name)}"><code>${escape(symbol.name)}</code><span class="scan-line">L${symbol.line}</span></button>`;
}

// Render nested classes and named functions without flattening their ownership.
function renderSymbols(file, symbols) {
  return `<ul class="scan-symbols">${symbols.map(
    // Class methods and nested named functions stay beneath their containing symbol.
    (symbol) => `<li class="scan-symbol scan-${symbol.kind}"><span class="scan-symbol-kind">${symbol.kind === 'class' ? 'type' : 'fn'}</span><div>${symbol.kind === 'class'
      ? `<details open><summary>${renderSymbolLink(file, symbol)}</summary>${symbol.children.length ? renderSymbols(file, symbol.children) : '<p class="scan-empty">No declared methods.</p>'}</details>`
      : `${renderSymbolLink(file, symbol)}${symbol.children.length ? renderSymbols(file, symbol.children) : ''}`}</div></li>`,
  ).join('')}</ul>`;
}

// Explain incomplete inventories rather than presenting them as empty source files.
function scanStatus(file) {
  if (file.status === 'unsupported') return 'Symbol extraction is not yet supported for this language. Open the file to inspect its source.';
  if (file.status === 'unavailable') return 'Could not scan this file. It may be unreadable, binary, or over the 1 MB preview limit.';
  if (file.status === 'partial') return 'Some syntax could not be parsed. The symbol list may be incomplete.';

  return '';
}

// Link readable filenames to their preview and show other names as plain text.
function renderFileName(file) {
  return file.readable
    ? /* HTML */ `
        <button type="button" class="file-button" data-source="${escape(file.path)}">
          ${escape(file.name)}
        </button>
      `
    : escape(file.name);
}

// Show a source file's counts, declarations, and scan status.
function renderScanFile(file) {
  const status = scanStatus(file);
  return /* HTML */ `
    <section class="scan-file">
      <header class="scan-file-heading">
        <div>
          <h4>${renderFileName(file)}</h4>
          <span>${escape(file.language || 'Source')}</span>
        </div>
        <div class="scan-file-count">
          ${file.lines === null ? 'Line count unavailable' : /* HTML */ `
            <strong>${file.lines.toLocaleString()}</strong> lines
            <span>· ${file.nonBlankLines.toLocaleString()} nonblank</span>
          `}
        </div>
      </header>
      ${status ? `<p class="scan-status">${escape(status)}</p>` : ''}
      ${file.symbols.length ? renderSymbols(file, file.symbols) : file.status === 'complete'
        ? '<p class="scan-empty">No named functions or classes declared in this file.</p>' : ''}
    </section>
  `;
}

// Show source outlines and group the remaining filenames under one compact heading.
function renderDirectoryFiles(files) {
  const sourceFiles = [];
  const otherFiles = [];
  for (const file of files) {
    if (file.symbols) sourceFiles.push(file);
    else otherFiles.push(file);
  }

  return /* HTML */ `
    ${sourceFiles.length ? /* HTML */ `
      <p class="scan-count-note">
        Line counts include comments and blank lines. Select a linked name to open its source.
      </p>
      <div class="scan-files">${sourceFiles.map(renderScanFile).join('')}</div>
    ` : /* HTML */ `
      <span class="scan-note" role="note">No source files directly in this folder.</span>
    `}
    ${otherFiles.length ? /* HTML */ `
      <section class="scan-other-files">
        <h4>Non-source files</h4>
        <ul>
          ${otherFiles.map(
            // Keep the directory's filename order and preview availability.
            (file) => `<li>${renderFileName(file)}</li>`,
          ).join('')}
        </ul>
      </section>
    ` : ''}
  `;
}

// Format recursive source counts, identifying totals that omit unreadable files.
function formatScanCounts({ fileCount, lines, missing }) {
  const files = fileCount.toLocaleString() + (fileCount === 1 ? ' source file' : ' source files');
  if (missing && missing === fileCount) return files + ' · line count unavailable';

  const unit = lines === 1 ? 'line' : 'lines';
  return files + ' · ' + lines.toLocaleString() + (missing ? ' known ' : ' ') + unit;
}

// Join local scan results to the indexed tree, keeping every folder and file navigable.
export function buildScanDirectoryView(project, selection) {
  const directories = project.codeScan?.directories || [];
  const scannedFiles = new Map();
  for (const directory of directories) {
    for (const file of directory.files) scannedFiles.set(file.path, file);
  }
  let selected;

  // Count scanned files up the hierarchy while keeping direct file inventories separate.
  function visitDirectory({ path, name, children }) {
    const node = {
      path, name, type: 'directory', children: [], files: [], fileCount: 0, lines: 0, missing: 0,
    };
    for (const entry of children) {
      if (entry.type === 'directory') {
        const child = visitDirectory(entry);
        node.children.push(child);
        node.fileCount += child.fileCount;
        node.lines += child.lines;
        node.missing += child.missing;
      } else {
        const scan = scannedFiles.get(entry.path);
        if (scan) {
          node.fileCount++;
          if (scan.lines == null) node.missing++;
          else node.lines += scan.lines;
        }
        node.files.push(scan || entry);
      }
    }
    if (path === selection) selected = node;
    return node;
  }

  const root = visitDirectory(project.tree);
  return { root, selected: selected || root, totals: summarizeScanLanguages(directories) };
}

// Render the selected folder's contents and project-wide source totals.
export function renderCodeScan({ root, selected, totals }, treeOptions) {
  const { projectName, directoryUrl } = treeOptions;
  const languageList = totals.languages.map(
    // Show the alphabetical language list in the sidebar.
    (row) => row.language,
  ).join(', ');

  return /* HTML */ `
    <div class="workspace scan-workspace">
      <aside class="sidebar" aria-label="Code Scan directories">
        <div class="sidebar-heading">
          <h2>Directories</h2>
        </div>
        <div class="scan-summary" aria-label="Project source totals">
          <span class="eyebrow">PROJECT TOTALS</span>
          <dl>
            <div><dt>Source files</dt><dd>${totals.files.toLocaleString()}</dd></div>
            <div><dt>Lines</dt><dd>${totals.lines.toLocaleString()}</dd></div>
          </dl>
          ${totals.files ? /* HTML */ `
            <button
              type="button"
              class="scan-languages"
              aria-labelledby="scan-languages-label"
              aria-describedby="scan-language-names"
              aria-haspopup="dialog"
              aria-controls="scan-languages-dialog"
            >
              <span id="scan-languages-label">Languages ${renderIcon('chevron')}</span>
              <span id="scan-language-names">${escape(languageList)}</span>
            </button>
          ` : '<p>No source code found.</p>'}
          ${totals.missing ? /* HTML */ `
            <p>${totals.missing.toLocaleString()} ${totals.missing === 1 ? 'file' : 'files'}
              without line counts</p>
          ` : ''}
        </div>
        <p class="sidebar-description">
          Folder counts include source files in subdirectories.
        </p>
        ${renderDirectoryNavigation(root, selected.path, treeOptions)}
      </aside>
      <article class="scan-content">
        <div class="content-heading">
          <div>
            ${CODE_SCAN_LABEL}
            ${renderDirectoryBreadcrumb(selected.path, projectName, directoryUrl)}
            <p class="lead">${formatScanCounts(selected)}</p>
          </div>
          <button type="button" class="button" data-scan-refresh>Rescan</button>
        </div>
        ${renderSubdirectories(selected.children, directoryUrl, formatScanCounts)}
        <section class="files-section">
          <div class="section-label">
            <h3>Files in this directory</h3>
            <span>${selected.files.length} ${selected.files.length === 1 ? 'file' : 'files'}</span>
          </div>
          ${renderDirectoryFiles(selected.files)}
        </section>
      </article>
    </div>
  `;
}
