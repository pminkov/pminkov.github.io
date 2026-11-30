import { escapeHtml as escape, formatText } from '../content.js';
import { renderIcon } from './icons.js';

// Match a directory or any descendant against the search query.
function treeMatches(node, query) {
  return (
    `${node.name} ${node.title || ''} ${node.description || ''} ${node.path}`
      .toLowerCase()
      .includes(query.toLowerCase()) ||
    node.children?.some(
      // Keep parent directories visible when a nested directory matches.
      (child) => child.type === 'directory' && treeMatches(child, query),
    )
  );
}

// Render a directory tree row and its expanded children.
export function renderDirectoryTree(node, selected, options, depth = 0) {
  const { expanded, query, projectName, directoryUrl } = options;
  if (!treeMatches(node, query)) return '';
  const children = node.children.filter(
    // Select only directory children for tree navigation.
    (child) => child.type === 'directory',
  );
  const isOpen = expanded.has(node.path) || Boolean(query);
  const label = node.path ? node.name : projectName;
  const slash = node.path ? '<span class="slash">/</span>' : '';

  return /* HTML */ `
    <li class="tree-item level-${Math.min(depth, 3)}">
      <div class="tree-row ${selected === node.path ? 'selected' : ''}">
        ${
          children.length
            ? /* HTML */ `
                <button
                  class="tree-toggle ${isOpen ? 'open' : ''}"
                  data-expand="${escape(node.path)}"
                  aria-expanded="${isOpen}"
                  aria-label="${isOpen ? 'Collapse' : 'Expand'} ${escape(label)}"
                >
                  ${renderIcon('chevron')}
                </button>
              `
            : /* HTML */ `
                <span class="tree-spacer"></span>
              `
        }
        <a
          href="${escape(directoryUrl(node.path))}"
          ${selected === node.path ? 'aria-current="page"' : ''}
        >
          ${renderIcon('folder')}
          <span>${escape(label)}${slash}</span>
          <small>${node.fileCount}</small>
        </a>
      </div>
      ${
        isOpen && children.length
          ? /* HTML */ `
              <ul>
                ${children
                  .map(
                    // Render each visible child with its selection and nesting depth.
                    (child) => renderDirectoryTree(child, selected, options, depth + 1),
                  )
                  .join('')}
              </ul>
            `
          : ''
      }
    </li>
  `;
}

// Render a subdirectory card with its description and file count.
function renderDirectoryCard(child, directoryUrl, fileLabel) {
  const SLASH = '<span class="slash">/</span>';

  return /* HTML */ `
    <a class="folder-card" href="${escape(directoryUrl(child.path))}">
      <div class="folder-card-top">
        ${renderIcon('folder')}
        <strong>${escape(child.name)}${SLASH}</strong>
        ${child.kind ? `<span class="kind">${escape(child.kind)}</span>` : ''}
        ${renderIcon('arrow')}
      </div>
      ${child.description ? `<p>${formatText(child.description)}</p>` : ''}
      <span class="file-count">
        ${child.fileCount} ${escape(fileLabel)}${child.fileCount === 1 ? '' : 's'}
      </span>
    </a>
  `;
}

// Preserve directory filtering feedback without rebuilding the selected content.
export function renderDirectorySearchResults(tree) {
  return tree
    ? /* HTML */ `
        <ul class="tree">
          ${tree}
        </ul>
      `
    : /* HTML */ `
        <p class="no-results">No directories match. Try another name or description.</p>
      `;
}

// Render the search field and the visible hierarchy for either directory browser.
export function renderDirectoryNavigation(root, selected, options) {
  const tree = renderDirectoryTree(root, selected, options);
  return /* HTML */ `
    <label class="search-field">
      ${renderIcon('search')}
      <input
        id="directory-search"
        type="search"
        placeholder="Find a directory…"
        aria-label="Find a directory"
        value="${escape(options.query)}"
      />
      <kbd>/</kbd>
    </label>
    <nav id="tree-container" aria-label="Directory tree">
      ${renderDirectorySearchResults(tree)}
    </nav>
  `;
}

// Link immediate child folders to their view and show their recursive file counts.
export function renderSubdirectories(folders, directoryUrl, fileLabel = 'file') {
  if (!folders.length) return '';
  return /* HTML */ `
    <section class="subdirectories">
      <div class="section-label">
        <h3>Subdirectories</h3>
        <span>${folders.length} ${folders.length === 1 ? 'directory' : 'directories'}</span>
      </div>
      <div class="folder-cards">
        ${folders.map(
          // Use the current view's route for each immediate child.
          (child) => renderDirectoryCard(child, directoryUrl, fileLabel),
        ).join('')}
      </div>
    </section>
  `;
}
