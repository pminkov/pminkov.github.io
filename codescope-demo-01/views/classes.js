import { escapeHtml as escape, formatText } from '../content.js';
import { groupGraphLevels } from '../graph-routing.js';
import { renderAnalysisControls, renderAnalysisFreshness } from '../ui/analysis-controls.js';
import { renderIcon } from '../ui/icons.js';
import { renderAnalysisSidebarHeading } from '../ui/new-analysis.js';
import { renderSourceList } from '../ui/source-links.js';
import { formatMemberCount, renderSymbolLink, scanStatus } from './code-scan.js';
const CLASS_CONNECTION_DIRECTIONS = ['From', 'To'];
const CLASS_RELATIONSHIPS = {
    composition: {
        label: 'Composition', marker: 'diamond', end: 'start',
        meaning: 'Class A owns Class B as one of its parts. B’s lifetime is tied to A. ' +
            'The filled diamond marks the owner.',
    },
    association: {
        label: 'Association', marker: 'arrow', end: 'end',
        meaning: 'Class A keeps a reference to Class B so it can use it later. ' +
            'Class B can exist independently of Class A.',
    },
    dependency: {
        label: 'Dependency', marker: 'arrow', end: 'end',
        meaning: 'Class A relies on Class B to do some work. The dashed arrow points to Class B.',
    },
    inheritance: {
        label: 'Inheritance', marker: 'triangle', end: 'end',
        meaning: 'Class A is a more specific kind of Class B and inherits behavior from it. ' +
            'The hollow triangle points to the base class, B.',
    },
};
// Draw the explicitly pinned classes and their connections, respecting diagram removals.
export function getClassDiagram(analysis) {
    const pinned = new Set(analysis.diagram?.expandedClassIds);
    for (const id of analysis.diagram?.hiddenClassIds ?? [])
        pinned.delete(id);
    const hiddenRelationships = new Set(analysis.diagram?.hiddenRelationshipIds);
    const nodes = analysis.classes.filter(
    // Keep every pinned class visible, including classes with no drawn connections.
    (entry) => pinned.has(entry.id));
    const edges = analysis.relationships.filter(
    // Draw a relationship once both of its endpoints are pinned.
    ({ id, from, to }) => pinned.has(from) && pinned.has(to) && !hiddenRelationships.has(id));
    return { nodes, edges, pinned };
}
// List the saved class catalogs beside the action to discover a new one.
function renderClassNavigation(analyses, selected, { projectUrl, actionsBusy }) {
    return /* HTML */ `
    <aside class="sidebar" aria-label="Saved Classes analyses">
      ${renderAnalysisSidebarHeading('classes', 'Classes', { busy: actionsBusy })}
      ${analyses.length ? /* HTML */ `
        <nav class="flow-options">
          ${analyses.map(
    // Link to each independent class catalog and diagram.
    (analysis) => /* HTML */ `
              <a
                class="flow-option ${analysis.id === selected?.id ? 'active' : ''}"
                href="${projectUrl('classes', analysis.id)}"
                ${analysis.id === selected?.id ? 'aria-current="page"' : ''}
              >
                <strong>${escape(analysis.title)}</strong>
                ${renderIcon('arrow')}
              </a>
            `).join('')}
        </nav>
      ` : ''}
    </aside>
  `;
}
// Render a class button in the inventory or in the diagram.
function renderClassCard(entry, inDiagram = false) {
    return /* HTML */ `
    <button
      type="button"
      class="${inDiagram ? 'system-node graph-node class-graph-node' : 'class-catalog-entry'}"
      ${inDiagram ? `id="graph-node-${escape(entry.id)}"` : ''}
      data-class-id="${escape(entry.id)}"
      aria-haspopup="dialog"
      aria-controls="class-details-dialog"
    >
      <strong class="class-card-name">${escape(entry.name)}</strong>
      <span class="class-card-source">${escape(entry.sources[0]?.path)}</span>
    </button>
  `;
}
// Show all cataloged declarations with their paths to disambiguate repeated names.
function renderClassCatalog(classes) {
    const ordered = classes.toSorted(
    // Sort repeated names by declaration path.
    (left, right) => left.name.localeCompare(right.name) ||
        (left.sources[0]?.path ?? '').localeCompare(right.sources[0]?.path ?? ''));
    return /* HTML */ `
    <section class="class-catalog" aria-labelledby="class-catalog-title">
      <div class="section-label">
        <h3 id="class-catalog-title" tabindex="-1">Class catalog</h3>
        <span>${classes.length} ${classes.length === 1 ? 'class' : 'classes'}</span>
      </div>
      ${classes.length ? /* HTML */ `
        <ul class="class-catalog-list">
          ${ordered.map(
    // Keep each declaration individually inspectable.
    (entry) => `<li>${renderClassCard(entry)}</li>`).join('')}
        </ul>
      ` : '<p class="lead">No classes were identified.</p>'}
    </section>
  `;
}
// Give help examples their own marker IDs so they also work from the class catalog.
function renderClassMarkers(scope = 'class') {
    return /* HTML */ `
    <defs>
      <marker
        id="${scope}-diamond"
        class="class-diamond-marker"
        viewBox="0 0 16 12"
        refX="1"
        refY="6"
        markerWidth="16"
        markerHeight="12"
        markerUnits="userSpaceOnUse"
        orient="auto"
      >
        <path d="M1 6 8 2 15 6 8 10Z" />
      </marker>
      <marker
        id="${scope}-arrow"
        class="class-arrow-marker"
        viewBox="0 0 12 12"
        refX="11"
        refY="6"
        markerWidth="12"
        markerHeight="12"
        markerUnits="userSpaceOnUse"
        orient="auto"
      >
        <path d="M2 2 10 6 2 10" />
      </marker>
      <marker
        id="${scope}-triangle"
        class="class-triangle-marker"
        viewBox="0 0 16 14"
        refX="15"
        refY="7"
        markerWidth="16"
        markerHeight="14"
        markerUnits="userSpaceOnUse"
        orient="auto"
      >
        <path d="M2 1 14 7 2 13Z" />
      </marker>
    </defs>
  `;
}
// Use the same marker direction and line style in diagrams, legends, and help examples.
function renderClassConnector(kind, { path, index, scope = 'class', className }) {
    const { marker, end } = CLASS_RELATIONSHIPS[kind];
    const classes = [className, kind === 'dependency' ? 'class-dependency-edge' : '']
        .filter(Boolean)
        .join(' ');
    return /* HTML */ `
    <path
      ${index === undefined ? '' : `id="graph-edge-${index}"`}
      ${path ? `d="${path}"` : ''}
      ${classes ? `class="${classes}"` : ''}
      marker-${end}="url(#${scope}-${marker})"
    />
  `;
}
// Open relationship help from a type label, with a connector sample in the diagram legend.
function renderClassRelationshipButton(kind, inLegend = false) {
    const { label } = CLASS_RELATIONSHIPS[kind];
    return /* HTML */ `
    <button
      type="button"
      class="class-relationship-button"
      data-class-relationship="${kind}"
      aria-haspopup="dialog"
      aria-controls="class-relationship-dialog"
      aria-label="Explain ${label.toLowerCase()}"
    >
      ${inLegend ? /* HTML */ `
        <svg class="class-lines" width="34" height="16" aria-hidden="true">
          ${renderClassConnector(kind, { path: 'M2 8H32' })}
        </svg>
      ` : renderIcon('info')}
      ${label}
    </button>
  `;
}
// Explain the selected notation with a self-contained two-class example.
export function renderClassRelationshipHelp(kind) {
    if (!kind || !Object.hasOwn(CLASS_RELATIONSHIPS, kind))
        return '';
    const relationshipKind = kind;
    const { label, meaning } = CLASS_RELATIONSHIPS[relationshipKind];
    return /* HTML */ `
    <form class="source-heading" method="dialog">
      <h2 id="class-relationship-title">${label}</h2>
      <button type="submit" class="icon-button" aria-label="Close relationship help" autofocus>
        ×
      </button>
    </form>
    <div class="node-dialog-body class-relationship-help">
      <figure class="class-relationship-example" aria-label="UML connector example">
        <span>Class A</span>
        <svg class="class-lines" viewBox="0 0 120 24" aria-hidden="true">
          ${renderClassMarkers('class-help')}
          ${renderClassConnector(relationshipKind, { path: 'M1 12H119', scope: 'class-help' })}
        </svg>
        <span>Class B</span>
      </figure>
      <p id="class-relationship-description">${meaning}</p>
    </div>
  `;
}
// Render one clickable UML edge with a wide transparent stroke for pointer hit testing.
function renderClassGraphEdge(edge, index, names) {
    const fromName = names.get(edge.from) ?? edge.from;
    const toName = names.get(edge.to) ?? edge.to;
    const { label } = CLASS_RELATIONSHIPS[edge.kind];
    const summary = `${fromName} → ${toName} · ${label}`;
    return /* HTML */ `
    <a
      class="class-graph-edge"
      href="#class-connection-dialog"
      data-class-edge="${escape(edge.id)}"
      data-edge="${index}"
      aria-haspopup="dialog"
      aria-controls="class-connection-dialog"
      aria-label="${escape(`${fromName} to ${toName}, ${label}. View connection details.`)}"
    >
      <title>${escape(summary)}</title>
      <path id="graph-edge-hit-${index}" class="class-graph-edge-hit" />
      ${renderClassConnector(edge.kind, { index, className: 'class-graph-edge-line' })}
    </a>
  `;
}
// Place the clickable UML symbol between the two class names in the connection heading.
export function renderClassConnectionTitle(fromName, toName, kind) {
    return /* HTML */ `
    <span>${escape(fromName)}</span>
    ${renderClassConnectionArrow(kind, 'class-connection')}
    <span>${escape(toName)}</span>
  `;
}
// Render a clicked graph arrow's description and source evidence.
export function renderClassConnectionDetails(relationship) {
    const evidence = renderSourceList(relationship.sources);
    return /* HTML */ `
    <p id="class-connection-description" class="node-description">
      ${formatText(relationship.description)}
    </p>
    ${evidence ? /* HTML */ `
      <div class="class-detail-sources">${evidence}</div>
    ` : ''}
  `;
}
// Render the diagram edit action for removing the inspected graph connection.
export function renderClassConnectionActions(relationship, busy) {
    return renderClassEdit('remove-relationship', 'Remove connection', busy, relationship.id);
}
// Render paths to be positioned by the same router used for Architecture.
function renderClassFigure(graph) {
    const relationshipKinds = new Set(graph.edges.map(
    // Show legend entries for the relationship types on this diagram.
    (edge) => edge.kind));
    const names = new Map(graph.nodes.map(
    // Resolve pinned class IDs for arrow tooltips and accessible labels.
    (node) => [node.id, node.name]));
    return /* HTML */ `
    <figure class="system-figure class-figure" aria-labelledby="class-diagram-title">
      <figcaption>
        <span id="class-diagram-title" tabindex="-1">Class diagram</span>
        <span class="diagram-legend">
          ${Object.keys(CLASS_RELATIONSHIPS).filter(
    // Keep the legend limited to relationships currently visible.
    (kind) => relationshipKinds.has(kind)).map(
    // Show the connector alongside its explanation trigger.
    (kind) => renderClassRelationshipButton(kind, true)).join('')}
        </span>
      </figcaption>
      <div class="graph-canvas">
        <svg
          class="graph-edges class-lines"
          role="group"
          aria-label="Class diagram connections"
        >
          ${renderClassMarkers()}
          ${graph.edges.map(
    // Attach each UML edge inside a clickable link with a wider hit target.
    (edge, index) => renderClassGraphEdge(edge, index, names)).join('')}
        </svg>
        ${groupGraphLevels(graph).map(
    // Render one row of measured class cards per dependency level.
    (nodes) => /* HTML */ `
            <div class="graph-level">
              ${nodes.map(
    // Give the router a measurable card for each pinned class.
    (entry) => renderClassCard(entry, true)).join('')}
            </div>
          `).join('')}
      </div>
    </figure>
  `;
}
// Render a control for an edit to the current diagram.
function renderClassEdit(action, label, busy, targetId = '', name) {
    return /* HTML */ `
    <button
      type="button"
      class="button ${action === 'pin' ? 'primary' : ''}"
      data-class-action="${action}"
      ${targetId ? `data-class-target="${escape(targetId)}"` : ''}
      ${name ? `aria-label="${escape(name)}"` : ''}
      ${action === 'reset' ? /* HTML */ `
        aria-haspopup="dialog"
        aria-controls="action-dialog"
      ` : ''}
      ${busy ? 'disabled' : ''}
    >${label}</button>
  `;
}
// Show the class list on first open, or restore the saved diagram on return.
export function renderClassesView(project, analysis, graph, showCatalog, { projectUrl, actionsBusy }) {
    const navigation = renderClassNavigation(project.classAnalyses ?? [], analysis, {
        projectUrl, actionsBusy,
    });
    if (!analysis || !graph)
        return /* HTML */ `
    <div class="workspace architecture-workspace classes-workspace">
      ${navigation}
      <article class="architecture-content classes-content">
        <h2>Classes</h2>
        <p class="lead">Discover project classes and pin them to a UML diagram.</p>
      </article>
    </div>
  `;
    const showingDiagram = graph.nodes.length > 0 && !showCatalog;
    return /* HTML */ `
    <div class="workspace architecture-workspace classes-workspace">
      ${navigation}
      <article class="architecture-content classes-content">
        <div class="content-heading">
          <div>
            <h2>${escape(analysis.title)}</h2>
            <p class="lead">${formatText(analysis.description)}</p>
          </div>
          ${renderAnalysisControls('classes', analysis.id, {
        busy: actionsBusy, sourceComparison: analysis.sourceComparison,
    })}
        </div>
        ${renderAnalysisFreshness(analysis.sourceComparison)}
        ${analysis.diagram ? /* HTML */ `
          <div class="class-view-actions">
            ${graph.nodes.length ? /* HTML */ `
              <button type="button" class="button" data-toggle-class-catalog>
                ${showingDiagram ? 'Browse classes' : 'Show diagram'}
              </button>
            ` : ''}
            ${renderClassEdit('reset', 'Reset diagram', actionsBusy)}
          </div>
        ` : ''}
        ${showingDiagram ? renderClassFigure(graph) : renderClassCatalog(analysis.classes)}
        <div class="scope-note">
          ${renderIcon('info')}
          <span>${formatText(analysis.scope)}</span>
        </div>
      </article>
    </div>
  `;
}
// Group the class's catalog connections by their direction.
function groupRelatedClassConnections(analysis, currentId) {
    const classes = new Map(analysis.classes.map(
    // Resolve each endpoint to a declaration in the catalog.
    (item) => [item.id, item]));
    const incoming = [];
    const outgoing = [];
    for (const relationship of analysis.relationships) {
        const { from, to } = relationship;
        if (from !== currentId && to !== currentId)
            continue;
        const isOutgoing = from === currentId;
        const entry = classes.get(isOutgoing ? to : from);
        if (!entry)
            continue;
        const group = isOutgoing ? outgoing : incoming;
        group.push({ entry, relationship });
    }
    return { incoming, outgoing };
}
// Toggle a connected class's membership in the diagram from its connection row.
function renderClassConnectionPin(entry, relationshipId, pinned, busy) {
    const label = escape(`Pin ${entry.name}`);
    return /* HTML */ `
    <button
      type="button"
      class="button class-detail-connection-pin"
      data-class-action="${pinned ? 'remove-class' : 'pin'}"
      data-class-target="${escape(entry.id)}"
      data-class-connection-pin="${escape(relationshipId)}"
      aria-label="${label}"
      aria-pressed="${pinned}"
      title="${pinned ? escape(`Unpin ${entry.name}`) : label}"
      ${busy ? 'disabled' : ''}
    >${pinned ? 'Pinned' : 'Pin'}</button>
  `;
}
// Render an interactive UML connector arrow that opens the relationship notation guide.
function renderClassConnectionArrow(kind, scope = 'class-detail') {
    const { label } = CLASS_RELATIONSHIPS[kind];
    return /* HTML */ `
    <button
      type="button"
      class="class-detail-connection-arrow"
      data-class-relationship="${kind}"
      aria-haspopup="dialog"
      aria-controls="class-relationship-dialog"
      aria-label="Explain ${label.toLowerCase()}"
      title="${label}"
    >
      <svg class="class-lines" width="46" height="16" viewBox="0 0 46 16" aria-hidden="true">
        ${scope === 'class-connection' ? renderClassMarkers(scope) : ''}
        ${renderClassConnector(kind, { path: 'M2 8H44', scope })}
      </svg>
    </button>
  `;
}
// Render the pin control, class link, UML arrow, and row disclosure for one connection.
function renderClassConnectionRow({ entry, relationship }, direction, { currentId, pinned, expanded, busy }) {
    const { id, kind, description, sources } = relationship;
    const detailsId = `class-connection-details-${escape(id)}`;
    const isExpanded = expanded.has(id);
    const evidence = renderSourceList(sources);
    const classLabel = `${direction} ${entry.name}`;
    const className = `<strong>${escape(entry.name)}</strong>`;
    const isFrom = direction === 'From';
    const pin = entry.id === currentId
        ? ''
        : renderClassConnectionPin(entry, id, pinned.has(entry.id), busy);
    const controls = `<div class="class-detail-connection-controls">${pin}</div>`;
    const classControl = /* HTML */ `
    <div class="class-detail-connection-class">
      ${entry.id === currentId ? /* HTML */ `
        <span class="class-detail-connection-name">${className}</span>
      ` : /* HTML */ `
        <button
          type="button"
          class="class-detail-connection-name"
          data-class-id="${escape(entry.id)}"
          data-class-connection-id="${escape(id)}"
          aria-label="${escape(classLabel)}"
        >
          ${className}
        </button>
      `}
    </div>
  `;
    const arrow = renderClassConnectionArrow(kind);
    return /* HTML */ `
    <li>
      <div
        class="class-detail-connection-row"
        data-class-connection-details="${escape(id)}"
        aria-expanded="${isExpanded}"
        aria-controls="${detailsId}"
      >
        ${isFrom ? `${controls}${classControl}${arrow}` : `${arrow}${classControl}${controls}`}
      </div>
      <div
        id="${detailsId}"
        class="class-detail-connection-body"
        ${isExpanded ? '' : 'hidden'}
      >
        <p class="node-description">${formatText(description)}</p>
        ${evidence}
      </div>
    </li>
  `;
}
// Render one side-by-side column of connections with its heading and empty state.
function renderClassConnectionDirection(direction, connections, options) {
    const side = direction.toLowerCase();
    const kind = direction === 'From' ? 'incoming' : 'outgoing';
    return /* HTML */ `
    <div
      id="class-connections-${side}"
      class="class-detail-connection-column class-detail-connection-column-${side}"
    >
      <h3 class="class-detail-column-heading">${direction}</h3>
      ${connections.length ? /* HTML */ `
        <ul class="class-detail-connection-list">
          ${connections.map(
    // Preserve the catalog's order within each direction.
    (connection) => renderClassConnectionRow(connection, direction, options)).join('')}
        </ul>
      ` : `<p class="node-description class-detail-empty">No ${kind} connections.</p>`}
    </div>
  `;
}
// Render the class summary and its side-by-side From and To connections inside the dialog.
export function renderClassDetails(analysis, entry, graph, busy, { expanded = new Set() } = {}) {
    const { incoming, outgoing } = groupRelatedClassConnections(analysis, entry.id);
    const options = { currentId: entry.id, pinned: graph.pinned, expanded, busy };
    const evidence = renderSourceList(entry.sources);
    return /* HTML */ `
    <p class="node-description">${formatText(entry.description)}</p>
    ${evidence ? /* HTML */ `
      <div class="class-detail-sources">${evidence}</div>
    ` : ''}
    <section class="node-relationships class-detail-connections">
      ${incoming.length || outgoing.length ? /* HTML */ `
        <svg class="class-detail-marker-defs" aria-hidden="true">
          ${renderClassMarkers('class-detail')}
        </svg>
        <div class="class-detail-connection-columns">
          ${renderClassConnectionDirection('From', incoming, options)}
          ${renderClassConnectionDirection('To', outgoing, options)}
        </div>
      ` : /* HTML */ `
        <p class="node-description">No relationships were identified for this class.</p>
      `}
    </section>
  `;
}
// Render one compact UML connector in the trail, matching the relationship's actual direction.
function renderClassTrailConnector({ kind, reversed }) {
    const { label } = CLASS_RELATIONSHIPS[kind];
    const path = reversed ? 'M36 8H2' : 'M2 8H36';
    return /* HTML */ `
    <button
      type="button"
      class="class-details-trail-connector"
      data-class-relationship="${kind}"
      aria-haspopup="dialog"
      aria-controls="class-relationship-dialog"
      aria-label="Explain ${label.toLowerCase()}"
      title="${label}"
    >
      <svg class="class-lines" width="38" height="16" viewBox="0 0 38 16" aria-hidden="true">
        ${renderClassConnector(kind, { path, scope: 'class-trail' })}
      </svg>
    </button>
  `;
}
// Render a clickable breadcrumb trail of visited classes with UML connectors between them.
export function renderClassDetailsTrail(trail) {
    if (!trail.length)
        return '';
    return /* HTML */ `
    <svg class="class-detail-marker-defs" aria-hidden="true">
      ${renderClassMarkers('class-trail')}
    </svg>
    <ol class="class-details-trail-list">
      ${trail.map(
    // Show each visited class followed by the connector taken to reach the next class.
    (step, index) => /* HTML */ `
          <li class="class-details-trail-item">
            <button
              type="button"
              class="class-details-trail-class"
              data-class-trail-index="${index}"
              aria-label="Return to ${escape(step.name)}"
            >${escape(step.name)}</button>
            ${step.connection ? renderClassTrailConnector(step.connection) : /* HTML */ `
              <span class="class-details-trail-fallback" aria-hidden="true">→</span>
            `}
          </li>
        `).join('')}
    </ol>
  `;
}
// Render the Back, Pin or Unpin, and Code Scan controls in the compact bar below the title.
export function renderClassDetailsActions(entry, graph, busy, canGoBack) {
    const pin = graph.pinned.has(entry.id)
        ? renderClassEdit('remove-class', 'Unpin', busy, entry.id, `Unpin ${entry.name}`)
        : renderClassEdit('pin', 'Pin', busy, entry.id, `Pin ${entry.name}`);
    return /* HTML */ `
    ${canGoBack ? /* HTML */ `
      <button
        type="button"
        class="button class-details-back"
        data-class-details-back
        aria-label="Back to previous class"
      >
        ${renderIcon('arrow')}
        Back
      </button>
    ` : ''}
    ${pin}
    ${entry.sources.length ? /* HTML */ `
      <button
        type="button"
        class="button class-details-code-scan"
        data-class-code-scan="${escape(entry.id)}"
        aria-haspopup="dialog"
        aria-controls="class-code-scan-dialog"
      >
        ${renderIcon('scan')}
        Code Scan
      </button>
    ` : ''}
  `;
}
// Flatten nested declarations so inner classes and types remain searchable.
function flattenSymbols(symbols) {
    const result = [];
    const stack = [...symbols].reverse();
    for (let symbol = stack.pop(); symbol; symbol = stack.pop()) {
        result.push(symbol);
        for (let i = symbol.children.length - 1; i >= 0; i -= 1)
            stack.push(symbol.children[i]);
    }
    return result;
}
// Measure distance from a symbol declaration to the closest cited source line.
function symbolDistance(symbol, lines) {
    if (!lines.length)
        return 0;
    let best = Number.POSITIVE_INFINITY;
    for (const line of lines) {
        if (line >= symbol.line && line <= symbol.endLine)
            return 0;
        const distance = Math.min(Math.abs(symbol.line - line), Math.abs(symbol.endLine - line));
        if (distance < best)
            best = distance;
    }
    return best;
}
// Extract the trailing identifier from a namespace- or module-qualified symbol name.
function shortSymbolName(name) {
    return name.split(/\.|::/).at(-1) || name;
}
// Locate the scanned declaration matching a cataloged class inside one source file.
export function findClassSymbols(entry, path, symbols) {
    const all = flattenSymbols(symbols);
    if (!all.length)
        return [];
    const fileSources = entry.sources.filter(
    // Restrict line and symbol hints to citations in this file.
    (source) => source.path === path);
    const citedLines = fileSources.map(
    // Collect cited line numbers to disambiguate repeated declaration names.
    (source) => source.line);
    const names = new Set([entry.name, shortSymbolName(entry.name)]);
    for (const source of fileSources) {
        if (!source.symbol)
            continue;
        names.add(source.symbol);
        names.add(shortSymbolName(source.symbol));
    }
    const pickMatches = (matches) => {
        if (matches.length <= 1 || !citedLines.length)
            return matches;
        const sorted = matches.toSorted(
        // Prefer the declaration whose range contains or lies closest to a cited line.
        (left, right) => symbolDistance(left, citedLines) - symbolDistance(right, citedLines));
        return [sorted[0]];
    };
    const classByName = all.filter(
    // Match class-like declarations by exact or trailing name first.
    (symbol) => symbol.kind === 'class' && names.has(symbol.name));
    if (classByName.length)
        return pickMatches(classByName);
    const classByLine = all.filter(
    // Fall back to a class declaration enclosing or starting near a cited line.
    (symbol) => symbol.kind === 'class' && symbolDistance(symbol, citedLines) <= 3);
    if (classByLine.length)
        return pickMatches(classByLine);
    const functionByName = all.filter(
    // Match factory or constructor functions when no class keyword was parsed.
    (symbol) => symbol.kind === 'function' && names.has(symbol.name));
    return pickMatches(functionByName);
}
// Render one symbol and its nested members inside the class Code Scan modal.
function renderScannedMember(path, symbol) {
    const isClass = symbol.kind === 'class';
    const children = symbol.children.length
        ? /* HTML */ `
        <ul class="scan-symbols">
          ${symbol.children.map(
        // Keep methods and nested declarations grouped beneath their parent.
        (child) => renderScannedMember(path, child)).join('')}
        </ul>
      `
        : '';
    return /* HTML */ `
    <li class="scan-symbol scan-${symbol.kind}">
      <span class="scan-symbol-kind">${isClass ? 'type' : 'fn'}</span>
      <div>${renderSymbolLink({ path }, symbol)}${children}</div>
    </li>
  `;
}
// Format a class declaration's line range and line count for the scan card header.
function formatClassLineSummary(symbol) {
    const range = symbol.endLine > symbol.line
        ? `L${symbol.line}–L${symbol.endLine}` : `L${symbol.line}`;
    const lineCount = Math.max(1, symbol.endLine - symbol.line + 1);
    return `${range} · ${lineCount.toLocaleString()} ${lineCount === 1 ? 'line' : 'lines'}`;
}
// Render one matched class declaration with its source link, starting line, and methods.
function renderMatchedClassSymbol(path, language, symbol) {
    const members = symbol.children.length ? formatMemberCount(symbol.children) : '0 methods';
    const kindBadge = symbol.kind === 'class' ? 'type' : 'fn';
    return /* HTML */ `
    <section class="scan-file class-code-scan-card">
      <header class="scan-file-heading">
        <div>
          <h4>
            <button
              type="button"
              class="file-button"
              data-source="${escape(path)}"
              data-line="${symbol.line}"
              data-symbol="${escape(symbol.name)}"
            >${escape(path)}</button>
          </h4>
          <span>${escape(language || 'Source')} · ${formatClassLineSummary(symbol)}</span>
        </div>
        <div class="scan-file-count">
          <strong>${members}</strong>
        </div>
      </header>
      <ul class="scan-symbols">
        <li class="scan-symbol scan-${symbol.kind}">
          <span class="scan-symbol-kind">${kindBadge}</span>
          <div>
            ${renderSymbolLink({ path }, symbol)}
            ${symbol.children.length ? /* HTML */ `
              <ul class="scan-symbols">
                ${symbol.children.map(
    // Render each method or nested declaration beneath the class definition.
    (child) => renderScannedMember(path, child)).join('')}
              </ul>
            ` : /* HTML */ `
              <p class="scan-empty class-code-scan-empty">No methods declared in this class.</p>
            `}
          </div>
        </li>
      </ul>
    </section>
  `;
}
// Render a fallback card when a file could not be parsed or no matching class was found.
function renderUnmatchedClassScan(entry, file) {
    const cited = entry.sources.find(
    // Link directly to the saved citation line when no AST declaration matched.
    (source) => source.path === file.path);
    const status = file.error || (file.scan ? scanStatus(file.scan) : '') ||
        `No matching class declaration found for ${entry.name} in this file.`;
    const language = file.scan?.language || 'Source';
    return /* HTML */ `
    <section class="scan-file class-code-scan-card">
      <header class="scan-file-heading">
        <div>
          <h4>
            <button
              type="button"
              class="file-button"
              data-source="${escape(file.path)}"
              ${cited ? `data-line="${cited.line}"` : ''}
              data-symbol="${escape(entry.name)}"
            >${escape(file.path)}</button>
          </h4>
          <span>
            ${escape(language)}${cited ? ` · Cited at L${cited.line}` : ''}
          </span>
        </div>
      </header>
      <p class="scan-status">${escape(status)}</p>
    </section>
  `;
}
// Render the Code Scan modal body for one class across its source files.
export function renderClassCodeScan(entry, files) {
    if (!files.length) {
        return '<p class="node-description">No source files are linked to this class.</p>';
    }
    const matched = files.flatMap(
    // Keep files whose scanned AST contains a matching declaration for this class.
    (file) => {
        if (!file.scan)
            return [];
        const symbols = findClassSymbols(entry, file.path, file.scan.symbols);
        return symbols.length ? [{ file, scan: file.scan, symbols }] : [];
    });
    if (matched.length) {
        return /* HTML */ `
      <p class="scan-count-note class-code-scan-note">
        Select the class or any method to open its definition in source.
      </p>
      <div class="scan-files">
        ${matched.map(
        // Show any partial-parse notice alongside each matched declaration card.
        ({ file, scan, symbols }) => {
            const status = scanStatus(scan);
            return (status ? `<p class="scan-status">${escape(status)}</p>` : '') +
                symbols.map(
                // Render each matching declaration and its methods.
                (symbol) => renderMatchedClassSymbol(file.path, scan.language, symbol)).join('');
        }).join('')}
      </div>
    `;
    }
    return /* HTML */ `
    <div class="scan-files">
      ${files.map(
    // Show parse errors or missing-symbol guidance with a direct file link.
    (file) => renderUnmatchedClassScan(entry, file)).join('')}
    </div>
  `;
}
