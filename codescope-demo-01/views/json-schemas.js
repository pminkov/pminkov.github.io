import { escapeHtml as escape, formatText } from '../content.js';
import { renderAnalysisControls, renderAnalysisFreshness, renderAnalysisLabel, } from '../ui/analysis-controls.js';
import { renderIcon } from '../ui/icons.js';
import { renderAnalysisSidebarHeading } from '../ui/new-analysis.js';
import { renderSourceButton, renderSourceList } from '../ui/source-links.js';
const MAX_PREVIEW_DEPTH = 10;
const MAX_PREVIEW_FIELDS = 250;
const INLINE_ELEMENT_TYPES = new Set(['object', 'string', 'number', 'integer', 'boolean', 'null']);
const REFERENCE_METADATA = new Set([
    '$ref', '$schema', '$id', '$anchor', '$comment', '$defs', 'definitions',
    'title', 'description', 'default', 'examples', 'deprecated', 'readOnly', 'writeOnly',
]);
const SCHEMA_MAPS = {
    patternProperties: 'Applies to properties with names matching this pattern.',
    dependentSchemas: 'Applies this rule when the named property is present.',
};
const SCHEMA_LISTS = {
    prefixItems: 'Defines what the array item at this position can contain.',
    items: 'Defines what the array item at this position can contain.',
    oneOf: 'The value must satisfy exactly one of these rules.',
    anyOf: 'The value must satisfy at least one of these rules.',
    allOf: 'The value must satisfy all of these rules.',
};
const SCHEMA_KEYWORDS = {
    items: 'Defines what array items can contain.',
    contains: 'Defines which array items count toward the containment requirement.',
    additionalProperties: 'Defines what values extra properties can contain.',
    propertyNames: 'Constrains the names of properties in the object.',
    not: 'Defines a rule the value must fail.',
    if: 'Tests the condition that selects the then or else rule.',
    then: 'Applies this rule when the if condition matches.',
    else: 'Applies this rule when the if condition fails.',
};
const LEGACY_JSON_LOCATION = /^(.+?\.json)(?:\s+(?:→|\/)\s+([A-Za-z_$][\w$]*)( \/ item)?)?$/i;
const PROJECT_UNDERSTANDING_PATH = /^(?:\.codescope\/)?projects\/<(?:project[-_]?)?id>\/understanding\.json$/i;
// Recognize a JSON Schema object without interpreting arbitrary values as schemas.
function isSchemaObject(value) {
    return value !== null && typeof value === 'object' && !Array.isArray(value);
}
// Accept both object and boolean schemas in field and root positions.
function isJsonSchema(value) {
    return typeof value === 'boolean' || isSchemaObject(value);
}
// A single-entry type list declares the same type as its scalar form.
function singleSchemaType(type) {
    return Array.isArray(type) && type.length === 1 ? type[0] : type;
}
// Read a local fragment pointer, including percent-encoded property names.
function localReferencePointer(reference) {
    if (!reference.startsWith('#'))
        return;
    try {
        const pointer = decodeURIComponent(reference.slice(1));
        if (!pointer || pointer.startsWith('/'))
            return pointer;
    }
    catch {
        // The reference remains visible as text when its fragment cannot be decoded.
    }
}
// Walk a JSON Pointer and record the nearest embedded schema resource along the way.
function schemaAtPointer(root, pointer) {
    let value = root;
    let resourcePointer = '';
    let currentPointer = '';
    for (const token of pointer ? pointer.slice(1).split('/') : []) {
        if (!value || typeof value !== 'object' || /~(?![01])/.test(token))
            return;
        const key = token.replaceAll('~1', '/').replaceAll('~0', '~');
        if (!Object.hasOwn(value, key))
            return;
        value = value[key];
        currentPointer += `/${token}`;
        if (isSchemaObject(value) && typeof value.$id === 'string' &&
            value.$id && !value.$id.startsWith('#')) {
            resourcePointer = currentPointer;
        }
    }
    if (isJsonSchema(value))
        return { schema: value, pointer, resourcePointer };
}
// Follow local aliases while leaving references with their own validation rules intact.
function resolveSchemaNode(root, node) {
    let resolved = node;
    const visited = new Set([node.pointer]);
    while (isSchemaObject(resolved.schema) && typeof resolved.schema.$ref === 'string') {
        if (Object.keys(resolved.schema).some(
        // A reference with sibling rules still has its own structure to display.
        (key) => !REFERENCE_METADATA.has(key)))
            break;
        const pointer = localReferencePointer(resolved.schema.$ref);
        if (pointer === undefined)
            break;
        const resourcePointer = schemaAtPointer(root, resolved.pointer)?.resourcePointer || '';
        const target = schemaAtPointer(root, `${resourcePointer}${pointer}`);
        if (!target)
            break;
        if (visited.has(target.pointer))
            return node;
        visited.add(target.pointer);
        resolved = target;
    }
    return resolved;
}
// Summarize uniform arrays whose element type fits on the array row.
function inlineArrayElements(root, { schema, pointer }) {
    if (!isSchemaObject(schema) || singleSchemaType(schema.type) !== 'array')
        return;
    if (Array.isArray(schema.prefixItems) && schema.prefixItems.length)
        return;
    if (!isJsonSchema(schema.items))
        return;
    const items = { schema: schema.items, pointer: `${pointer}/items` };
    const target = resolveSchemaNode(root, items);
    if (!isSchemaObject(target.schema))
        return;
    // Nested arrays retain a separate rule so each level can describe its own elements.
    const type = singleSchemaType(target.schema.type);
    if (typeof type === 'string' && INLINE_ELEMENT_TYPES.has(type))
        return { items, target, type };
}
// Append escaped JSON Pointer segments so punctuation in property names stays unambiguous.
function appendSchemaPointer(pointer, ...segments) {
    return pointer + segments.map(
    // Escape tildes before slashes to preserve existing escape-like names.
    (segment) => `/${segment.replaceAll('~', '~0').replaceAll('/', '~1')}`).join('');
}
// Find fields and applicators, starting with any fields promoted from array items.
function schemaFields({ schema, pointer }, inlineItems) {
    if (typeof schema === 'boolean')
        return [];
    const properties = isSchemaObject(schema.properties) ? schema.properties : {};
    const requiredNames = Array.isArray(schema.required) ? schema.required : [];
    const required = new Set(requiredNames);
    const fields = inlineItems ? schemaFields(inlineItems) : [];
    for (const [name, value] of Object.entries(properties)) {
        if (isJsonSchema(value))
            fields.push({
                name, schema: value, pointer: appendSchemaPointer(pointer, 'properties', name),
                required: required.has(name),
            });
    }
    for (const [index, name] of requiredNames.entries()) {
        if (typeof name === 'string' && !Object.hasOwn(properties, name))
            fields.push({
                name, schema: true, pointer: `${pointer}/required/${index}`, required: true,
                fallback: 'A required property of the object.',
            });
    }
    for (const [keyword, fallback] of Object.entries(SCHEMA_MAPS)) {
        const entries = schema[keyword];
        if (!isSchemaObject(entries))
            continue;
        for (const [name, value] of Object.entries(entries)) {
            if (isJsonSchema(value))
                fields.push({
                    name: `${keyword}.${name}`, schema: value,
                    pointer: appendSchemaPointer(pointer, keyword, name), fallback,
                });
        }
    }
    for (const [keyword, fallback] of Object.entries(SCHEMA_LISTS)) {
        const entries = schema[keyword];
        if (!Array.isArray(entries))
            continue;
        const isElementRule = keyword === 'items' || keyword === 'prefixItems';
        for (const [index, value] of entries.entries()) {
            if (isJsonSchema(value))
                fields.push({
                    name: isElementRule ? `Element ${index + 1}` : `${keyword}[${index}]`,
                    schema: value, pointer: `${pointer}/${keyword}/${index}`, fallback, isElementRule,
                });
        }
    }
    const elementName = Array.isArray(schema.prefixItems) && schema.prefixItems.length
        ? 'Remaining elements' : 'Each element';
    for (const [keyword, fallback] of Object.entries(SCHEMA_KEYWORDS)) {
        const value = schema[keyword];
        if (!isJsonSchema(value))
            continue;
        const isElementRule = keyword === 'items';
        if (isElementRule && inlineItems)
            continue;
        fields.push({
            name: isElementRule ? elementName : keyword,
            schema: value, pointer: `${pointer}/${keyword}`, isElementRule,
            fallback: keyword === 'additionalProperties' && value === false
                ? 'Allows only named properties and properties that match a pattern.' : fallback,
        });
    }
    return fields;
}
// Summarize a schema without assigning a type the producer never specified.
function schemaTypeLabel(schema) {
    if (schema === true)
        return 'any value';
    if (schema === false)
        return 'no values';
    if (typeof schema.type === 'string')
        return schema.type;
    if (Array.isArray(schema.type))
        return schema.type.filter(
        // Display only valid text labels from the declared union.
        (type) => typeof type === 'string').join(' | ');
    if (typeof schema.$ref === 'string')
        return schema.$ref;
    if (typeof schema.$dynamicRef === 'string')
        return schema.$dynamicRef;
    if (Array.isArray(schema.enum))
        return `enum · ${schema.enum.length} values`;
    if (Object.hasOwn(schema, 'const'))
        return 'constant';
    return '';
}
// Show a single-line description with a separate popover for the full text.
function renderFieldDescription(name, id, { description, elementDescription, maxLength }) {
    const html = formatText(description);
    const preview = html.replaceAll('<br>', ' ');
    const limitHtml = maxLength === undefined ? ''
        : `<br><br>Maximum length ${maxLength} characters.`;
    const elementHtml = elementDescription
        ? `<br><br><strong>Each element</strong><br>${formatText(elementDescription)}` : '';
    return /* HTML */ `
    <button
      type="button"
      class="json-schema-description-preview"
      popovertarget="${id}"
    >${preview}</button>
    <div
      class="json-schema-description-popover"
      id="${id}"
      popover
      tabindex="0"
      role="group"
      aria-label="${escape(name)} description"
    >${html}${limitHtml}${elementHtml}</div>
  `;
}
// Render a bounded field tree with separate controls for branches and descriptions.
function renderSchemaFields(schema, entry, index) {
    const explanations = new Map((entry.fieldExplanations || []).map(
    // Key explanations by structural position, since a name can appear in several objects.
    ({ pointer, description }) => [pointer, description]));
    let remaining = MAX_PREVIEW_FIELDS;
    let truncated = false;
    // Older saved analyses can still supply their schema's built-in description annotations.
    function savedFieldDescription({ schema, pointer }) {
        const annotation = isSchemaObject(schema) && typeof schema.description === 'string'
            ? schema.description.trim() : '';
        return explanations.get(pointer) || annotation;
    }
    // Fill in an explanation when the saved result and schema both omit one.
    function fieldDescription(node, target, fallback) {
        const description = savedFieldDescription(node) || savedFieldDescription(target) || fallback;
        if (description)
            return description;
        if (target.schema === true)
            return 'Allows any value.';
        if (target.schema === false)
            return 'Disallows every value.';
        return 'Rerun the analysis to explain this field.';
    }
    // Display the referenced shape while giving the usage site's description priority.
    function prepareSchemaRow(node, fallback) {
        const target = resolveSchemaNode(schema, node);
        const elements = inlineArrayElements(schema, target);
        const maxLength = isSchemaObject(target.schema) ? target.schema.maxLength : undefined;
        const arrayType = elements?.type === 'object' ? 'Array of objects'
            : elements && `${elements.type}[]`;
        return {
            type: arrayType ?? schemaTypeLabel(target.schema),
            description: fieldDescription(node, target, fallback),
            elementDescription: elements && (savedFieldDescription(elements.items) ||
                savedFieldDescription(elements.target)),
            maxLength: typeof maxLength === 'number' && Number.isSafeInteger(maxLength) && maxLength >= 0
                ? maxLength : undefined,
            fields: schemaFields(target, elements?.target),
        };
    }
    // Render a row and defer its children behind a disclosure when present.
    function renderField(field, depth) {
        const { name, required, fallback, isElementRule } = field;
        remaining--;
        const id = `schema-field-${index}-${remaining}`;
        const row = prepareSchemaRow(field, fallback);
        const { type, fields } = row;
        const children = renderFieldList(fields, depth + 1);
        const label = isElementRule ? escape(name) : `<code>${escape(name)}</code>`;
        return /* HTML */ `
      <li>
        <div class="json-schema-field-row">
          ${children ? /* HTML */ `
            <button
              type="button"
              class="json-schema-field-name json-schema-field-toggle"
              data-schema-field-toggle
              aria-expanded="false"
              aria-controls="${id}-children"
            >
              ${renderIcon('chevron')}${label}
            </button>
          ` : `<span class="json-schema-field-name">${label}</span>`}
          ${type || required ? /* HTML */ `
            <span class="json-schema-field-meta">
              ${type ? `<code class="json-schema-field-type">${escape(type)}</code>` : ''}
              ${required ? '<span class="json-schema-required">Required</span>' : ''}
            </span>
          ` : ''}
          ${renderFieldDescription(name, id, row)}
        </div>
        ${children ? /* HTML */ `
          <div class="json-schema-branch" id="${id}-children" hidden>${children}</div>
        ` : ''}
      </li>
    `;
    }
    // Limit rendered rows while keeping the full schema available as raw JSON.
    function renderFieldList(fields, depth) {
        const rows = [];
        for (const field of fields) {
            if (!remaining || depth > MAX_PREVIEW_DEPTH) {
                truncated = true;
                break;
            }
            rows.push(renderField(field, depth));
        }
        return rows.length ? `<ul class="json-schema-fields">${rows.join('')}</ul>` : '';
    }
    const row = prepareSchemaRow({ schema, pointer: '' });
    const { type, fields } = row;
    return /* HTML */ `
    <div class="json-schema-field-row json-schema-root-type">
      <code class="json-schema-field-name">${escape(type || 'Schema')}</code>
      ${renderFieldDescription(entry.name, `schema-field-${index}-root`, row)}
    </div>
    ${renderFieldList(fields, 0)}
    ${truncated ? '<p class="json-schema-preview-note">See Raw JSON for the full schema.</p>' : ''}
  `;
}
// Show the output location, recovering it from the name for older entries.
function schemaLocation(entry) {
    if (entry.location) {
        // The per-project directory template adds no detail to the document's name.
        const { output, path } = entry.location;
        return { output: output.replace(PROJECT_UNDERSTANDING_PATH, 'understanding.json'), path };
    }
    if (entry.name === 'SCHEMAS.classes' && entry.sources.some(
    // Identify the CodeScope response schema by its defining source file.
    ({ path }) => path === 'src/schemas.mts'))
        return { output: 'Classes analysis response', path: '$' };
    const [, output, member, item] = entry.name.match(LEGACY_JSON_LOCATION) || [];
    if (!output)
        return;
    const path = member ? `$.${member}${item ? '[*]' : ''}` : '$';
    return { output, path };
}
// Render the summary, source evidence, field tree, and exact schema text for one output.
function renderSchemaEntry(entry, index, open) {
    const { name, sources, schemaJson } = entry;
    const location = schemaLocation(entry);
    const [source, ...otherSources] = sources;
    let schema;
    try {
        schema = JSON.parse(schemaJson);
    }
    catch {
        // A damaged saved result can still show its raw text and evidence.
    }
    return /* HTML */ `
    <details class="json-schema-card" ${open ? 'open' : ''}>
      <summary class="json-schema-summary">
        ${renderIcon('chevron')}
        <span class="json-schema-identity">
          <strong class="json-schema-name">${escape(name)}</strong>
          <span class="json-schema-location">
            <span>Location</span>
            <span>
              ${location ? `${escape(location.output)} · <code>${escape(location.path)}</code>`
        : 'Unknown'}
            </span>
          </span>
        </span>
        <button type="button" class="button json-schema-copy" data-copy-schema="${index}">
          ${renderIcon('duplicate')}
          Copy JSON
        </button>
        <span class="json-schema-copy-status" role="status"></span>
      </summary>
      <div class="json-schema-body">
        ${isJsonSchema(schema) ? renderSchemaFields(schema, entry, index) : ''}
        <details class="json-schema-disclosure json-schema-raw">
          <summary>${renderIcon('chevron')}Raw JSON</summary>
          <pre><code>${escape(schemaJson)}</code></pre>
        </details>
        ${source ? /* HTML */ `
          <details class="json-schema-disclosure">
            <summary>${renderIcon('chevron')}Relevant source code</summary>
            <div class="json-schema-source-links">
              ${renderSourceButton(source)}
              ${renderSourceList(otherSources)}
            </div>
          </details>
        ` : ''}
      </div>
    </details>
  `;
}
// Show saved queries alongside the schemas returned for the selected query.
export function renderJsonSchemasView(analyses, selected, { projectUrl, actionsBusy }) {
    const { schemas, title, description, id, sourceComparison } = selected;
    return /* HTML */ `
    <div class="workspace json-schemas-workspace">
      <aside class="sidebar" aria-label="JSON Schema analyses">
        ${renderAnalysisSidebarHeading('json-schemas', 'JSON Schemas', { busy: actionsBusy })}
        <nav class="flow-options json-schemas-saved" aria-label="Saved queries">
          ${analyses.map(
    // Link to each saved query independently of the outputs it matched.
    (analysis, index) => /* HTML */ `
              <a
                class="flow-option ${analysis.id === id ? 'active' : ''}"
                href="${projectUrl('json-schemas', analysis.id)}"
                ${analysis.id === id ? 'aria-current="page"' : ''}
              >
                <span class="flow-option-number">${String(index + 1).padStart(2, '0')}</span>
                <strong>${escape(analysis.title)}</strong>
              </a>
            `).join('')}
        </nav>
      </aside>
      <article>
        <div class="content-heading">
          <div>
            ${renderAnalysisLabel('JSON SCHEMAS', analyses, id)}
            <h2>${escape(title)}</h2>
            <p class="lead">${formatText(description)}</p>
          </div>
          ${renderAnalysisControls('json-schemas', id, { busy: actionsBusy, sourceComparison })}
        </div>
        ${renderAnalysisFreshness(sourceComparison)}
        ${schemas.length ? /* HTML */ `
          <div class="section-label">
            <h3>${schemas.length} ${schemas.length === 1 ? 'schema' : 'schemas'}</h3>
          </div>
          <div class="json-schema-list">
            ${schemas.map(
    // Open a single result immediately and let multi-result queries start compact.
    (entry, index) => renderSchemaEntry(entry, index, schemas.length === 1)).join('')}
          </div>
        ` : '<p class="json-schema-empty">No matching JSON schemas found.</p>'}
      </article>
    </div>
  `;
}
