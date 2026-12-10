import { escapeHtml as escape, formatText } from '../content.js';
import { renderAnalysisControls, renderAnalysisFreshness } from '../ui/analysis-controls.js';
import { renderIcon } from '../ui/icons.js';
import { renderAnalysisSidebarHeading } from '../ui/new-analysis.js';
import { renderSourceDisclosure, renderSourceList } from '../ui/source-links.js';
// Build a directory or prefix tree from the writer's relative paths.
function buildStorageTree(entries) {
    const root = { entries: [], children: new Map() };
    for (const entry of entries) {
        const segments = entry.path?.split('/') ?? [];
        let parent = root;
        for (const [index, segment] of segments.entries()) {
            const container = index < segments.length - 1 ||
                entry.kind === 'directory' || entry.kind === 'prefix';
            // An object key can share its name with the prefix of other keys.
            const name = container ? `${segment}/` : segment;
            let node = parent.children.get(name);
            if (!node) {
                node = { name, container, entries: [], children: new Map() };
                parent.children.set(name, node);
            }
            parent = node;
        }
        parent.entries.push(entry);
    }
    return root;
}
// Resolve the clicked root or tree node within its own storage destination.
export function getDiskLayoutPath(analysis, selection) {
    const [groupIndex, destinationIndex, ...nodeIndexes] = selection.split('/').map(Number);
    const destination = analysis.groups[groupIndex]?.destinations[destinationIndex];
    if (!destination)
        return;
    const { backend, rootPath, entries } = destination;
    let node = buildStorageTree(entries);
    let path = '';
    for (const index of nodeIndexes) {
        const child = [...node.children.values()][index];
        if (!child)
            return;
        path += child.name || '""';
        node = child;
    }
    return {
        node,
        title: path || rootPath || 'Root path unknown',
        context: path && rootPath ? `${backend} · ${rootPath}` : backend,
    };
}
// Gather evidence for implied containers from the writes below them.
function collectStorageWrites(tree) {
    const writes = [];
    const pending = [tree];
    for (const node of pending) {
        writes.push(...node.entries);
        pending.push(...node.children.values());
    }
    return writes;
}
// Keep the source list visible alongside the description it supports.
function renderStorageWrite(description, sources, sourceHeading = 'Sources') {
    const sourceList = renderSourceList(sources);
    return /* HTML */ `
    <div class="disk-layout-write">
      <p class="node-description">${formatText(description)}</p>
      ${sourceList ? /* HTML */ `
        <h3>${escape(sourceHeading)}</h3>
        ${sourceList}
      ` : ''}
    </div>
  `;
}
// Render direct write details or summarize the writes under an implied container.
export function renderDiskLayoutPathDetails(node) {
    if (node.entries.length)
        return node.entries.map(
        // Keep each writer's description with its own references.
        ({ description, sources }) => renderStorageWrite(description, sources)).join('');
    const writes = collectStorageWrites(node);
    const description = writes.length === 1 ? 'This path contains one documented write.'
        : `This path contains ${writes.length} documented writes.`;
    const sources = writes.flatMap(
    // Cite the documented descendants without attributing a direct write to the container.
    (entry) => entry.sources);
    return renderStorageWrite(description, sources, 'Sources for writes under this path');
}
// Present nested paths, including shared parent directories and prefixes.
function renderStorageTree(children, parentSelection) {
    if (!children.size)
        return '';
    return /* HTML */ `
    <ul class="disk-layout-tree" role="list">
      ${[...children.values()].map(
    // Distinguish sibling objects and prefixes even when their names overlap.
    (node, index) => {
        const selection = `${parentSelection}/${index}`;
        return /* HTML */ `
            <li>
              <button
                type="button"
                class="disk-layout-path"
                data-disk-layout-path="${selection}"
                aria-haspopup="dialog"
                aria-controls="disk-layout-path-dialog"
              >
                ${renderIcon(node.container ? 'folder' : 'file')}
                <code>${escape(node.name || '""')}</code>
              </button>
              ${renderStorageTree(node.children, selection)}
            </li>
          `;
    }).join('')}
    </ul>
  `;
}
// Label each destination with its backend and the base path used by its writers.
function renderStorageDestination(destination, selection) {
    const { backend, rootPath, entries } = destination;
    const tree = buildStorageTree(entries);
    return /* HTML */ `
    <section class="disk-layout-destination">
      <h3 class="disk-layout-root">
        <button
          type="button"
          class="disk-layout-path"
          data-disk-layout-path="${selection}"
          aria-haspopup="dialog"
          aria-controls="disk-layout-path-dialog"
        >
          <strong>${escape(backend)}</strong>
          ${rootPath === null
        ? '<span>Root path unknown</span>'
        : `<code>${escape(rootPath)}</code>`}
        </button>
      </h3>
      ${renderStorageTree(tree.children, selection)}
    </section>
  `;
}
// Show related writes together, with a backend summary before the group is expanded.
function renderStorageGroup({ name, description, destinations }, groupIndex, open) {
    const backends = new Set(destinations.map(
    // List each backend once even when the group uses several roots on it.
    (destination) => destination.backend));
    return /* HTML */ `
    <details class="disk-layout-group" ${open ? 'open' : ''}>
      <summary>
        <span class="disk-layout-group-title">${escape(name)}</span>
        <span class="disk-layout-backends">
          ${Array.from(backends, 
    // Render each backend as its own tag.
    (backend) => `<span class="disk-layout-backend-tag">${escape(backend)}</span>`).join('\n')}
        </span>
        ${renderIcon('chevron')}
      </summary>
      <div class="disk-layout-group-body">
        <p>${formatText(description)}</p>
        ${destinations.map(
    // Scope each path selection to its owning group and destination.
    (destination, index) => renderStorageDestination(destination, `${groupIndex}/${index}`)).join('')}
      </div>
    </details>
  `;
}
// Show saved queries and the storage layout for the selected analysis.
export function renderDiskLayoutView(analyses, selected, { projectUrl, actionsBusy }) {
    const { id, title, description, sources, groups, notes, sourceComparison } = selected;
    return /* HTML */ `
    <div class="workspace disk-layout-workspace">
      <aside class="sidebar" aria-label="Disk Layout analyses">
        ${renderAnalysisSidebarHeading('disk-layout', 'Disk Layout', { busy: actionsBusy })}
        <nav class="flow-options" aria-label="Saved analyses">
          ${analyses.map(
    // Mark the saved analysis that owns the visible storage groups.
    (analysis) => /* HTML */ `
              <a
                class="flow-option ${analysis.id === id ? 'active' : ''}"
                href="${escape(projectUrl('disk-layout', analysis.id))}"
                ${analysis.id === id ? 'aria-current="page"' : ''}
              >
                <strong>${escape(analysis.title)}</strong>
              </a>
            `).join('')}
        </nav>
      </aside>
      <article>
        <div class="content-heading">
          <div>
            <h2>${escape(title)}</h2>
            <p class="lead">${formatText(description)}</p>
            ${renderSourceDisclosure(sources)}
          </div>
          ${renderAnalysisControls('disk-layout', id, { busy: actionsBusy, sourceComparison })}
        </div>
        ${renderAnalysisFreshness(sourceComparison)}
        ${groups.length ? /* HTML */ `
          <div class="disk-layout-groups">
            ${groups.map(
    // Open a single group so its paths are immediately visible.
    (group, index) => renderStorageGroup(group, index, groups.length === 1)).join('')}
          </div>
        ` : '<p class="disk-layout-empty">No matching storage writes found.</p>'}
        ${notes.length ? /* HTML */ `
          <section class="disk-layout-notes">
            <h3>Notes</h3>
            <ul>
              ${notes.map(
    // Preserve source and runtime limitations after the layout.
    (note) => `<li>${formatText(note)}</li>`).join('')}
            </ul>
          </section>
        ` : ''}
      </article>
    </div>
  `;
}
