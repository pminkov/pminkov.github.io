import { isActiveJob } from '../job-progress.js';
import { escapeHtml as escape, formatText } from '../content.js';
import { renderIcon } from '../ui/icons.js';
import { renderSourceDisclosure, renderSourceList } from '../ui/source-links.js';
import { renderAnalysisControls, renderAnalysisFreshness, renderAnalysisLabel, } from '../ui/analysis-controls.js';
import { renderAnalysisSidebarHeading } from '../ui/new-analysis.js';
import { renderSequenceDiagram, renderSequenceZoomControls } from '../sequence-diagram.js';
// Render a saved sequence diagram's navigation entry.
function renderSequenceOption(analysis, index, selected, projectUrl) {
    return /* HTML */ `
    <a
      class="flow-option ${analysis.id === selected?.id ? 'active' : ''}"
      href="${projectUrl('sequences', analysis.id)}"
      ${analysis.id === selected?.id ? 'aria-current="page"' : ''}
    >
      <span class="flow-option-number">${String(index + 1).padStart(2, '0')}</span>
      <strong>${escape(analysis.title)}</strong>
      ${renderIcon('arrow')}
    </a>
  `;
}
// Share message explanations and evidence between the timeline and the dialog.
function renderSequenceMessageBody(message) {
    return /* HTML */ `
    <p class="node-description">${formatText(message.description)}</p>
    ${renderSourceDisclosure(message.sources)}
  `;
}
// Explain one numbered interaction with its branch condition and source evidence.
function renderSequenceMessage(message, index, names) {
    return /* HTML */ `
    <details class="edge-row" id="sequence-message-${index + 1}">
      <summary>
        <span class="edge-number">${String(index + 1).padStart(2, '0')}</span>
        <div>
          <span class="edge-ends">
            ${escape(names.get(message.from))} → ${escape(names.get(message.to))} ·
            ${escape(message.kind)}${message.inferred ? ' · Inferred' : ''}
          </span>
          <strong>${escape(message.label)}</strong>
          ${message.condition ? /* HTML */ `
            <span class="sequence-branch">[${escape(message.condition)}]</span>
          ` : ''}
        </div>
        ${renderIcon('chevron')}
      </summary>
      <div class="edge-details">${renderSequenceMessageBody(message)}</div>
    </details>
  `;
}
// Present the diagram and its controls when the analysis found an interaction.
function renderSequenceFigure(analysis) {
    if (!analysis.messages.length || !analysis.participants.length)
        return /* HTML */ `
      <div class="sequence-section-body">
        <p class="sequence-empty">No implemented interaction was found for this request.</p>
      </div>
    `;
    return /* HTML */ `
    <figure class="sequence-figure">
      <figcaption>
        <span>Solid: call · Dashed: reply · Open arrow: async · Amber: inferred</span>
        ${renderSequenceZoomControls()}
      </figcaption>
      <div
        class="sequence-scroll"
        tabindex="0"
        role="region"
        aria-label="Scrollable sequence diagram"
      >
        ${renderSequenceDiagram(analysis)}
      </div>
    </figure>
  `;
}
// Describe the participants and retain their implementation evidence.
function renderSequenceParticipants(participants) {
    return /* HTML */ `
    <div class="sequence-section-body sequence-participants">
      ${participants.length
        ? participants
            .map(
        // Render each participant with its source references.
        (participant) => /* HTML */ `
                <section>
                  <h3>${escape(participant.name)}</h3>
                  <p>${formatText(participant.description)}</p>
                  ${renderSourceDisclosure(participant.sources)}
                </section>
              `)
            .join('')
        : /* HTML */ `<p class="sequence-empty">No participants were identified.</p>`}
    </div>
  `;
}
// Match message numbers and endpoint names to the arrows in the diagram.
function renderSequenceMessages(analysis) {
    const names = new Map(analysis.participants.map(
    // Translate message endpoint IDs into readable participant names.
    (participant) => [participant.id, participant.name]));
    return /* HTML */ `
    <div class="sequence-section-body sequence-messages">
      ${analysis.messages.length
        ? analysis.messages
            .map(
        // Render message details in diagram order.
        (message, index) => renderSequenceMessage(message, index, names))
            .join('')
        : /* HTML */ `<p class="sequence-empty">No events were identified.</p>`}
    </div>
  `;
}
// Present citations for the overall sequence directly in the section body.
function renderSequenceSources(sources) {
    const citations = renderSourceList(sources);
    return /* HTML */ `
    <div class="sequence-section-body">
      ${citations || /* HTML */ `<p class="sequence-empty">No source references were recorded.</p>`}
    </div>
  `;
}
// List branches, loops, and other observations about the interaction.
function renderSequenceNotes(notes) {
    return /* HTML */ `
    <div class="sequence-section-body sequence-notes">
      ${notes.length
        ? /* HTML */ `
            <ul>
              ${notes
            .map(
        // Preserve inline formatting in each observation.
        (note) => /* HTML */ `<li>${formatText(note)}</li>`)
            .join('')}
            </ul>
          `
        : /* HTML */ `<p class="sequence-empty">No notes or branches were recorded.</p>`}
    </div>
  `;
}
// Give every top-level sequence section the same disclosure control.
function renderSequenceSections(analysis, sectionStates) {
    const sections = [
        { id: 'diagram', title: 'Diagram', body: renderSequenceFigure(analysis) },
        {
            id: 'participants',
            title: `Participants · ${analysis.participants.length}`,
            body: renderSequenceParticipants(analysis.participants),
        },
        {
            id: 'messages',
            title: `Events timeline · ${analysis.messages.length}`,
            body: renderSequenceMessages(analysis),
        },
        {
            id: 'sources',
            title: 'Relevant source code',
            body: renderSequenceSources(analysis.sources),
        },
        { id: 'notes', title: 'Notes and branches', body: renderSequenceNotes(analysis.notes) },
    ];
    return /* HTML */ `
    <div class="sequence-sections" data-sequence-analysis="${escape(analysis.id)}">
      ${sections
        .map(
    // Open only the diagram on first view and restore choices on a refresh.
    ({ id, title, body }) => /* HTML */ `
            <details
              class="analysis-disclosure sequence-section"
              data-sequence-section="${id}"
              ${(sectionStates?.get(id) ?? (id === 'diagram')) ? 'open' : ''}
            >
              <summary>
                ${renderIcon('chevron')}
                ${escape(title)}
              </summary>
              ${body}
            </details>
          `)
        .join('')}
    </div>
  `;
}
// Compose sequence navigation, lifelines, and evidence without installing controls.
export function renderSequencesView(project, selected, { projectUrl, actionsBusy, sectionStates }) {
    const analyses = project.sequences || [];
    const busy = isActiveJob(project.job);
    const navigation = /* HTML */ `
    <aside class="sidebar sequence-sidebar" aria-label="Sequence diagram navigation">
      ${renderAnalysisSidebarHeading('sequences', 'Sequence diagrams', { busy: actionsBusy })}
      <h3 class="tiny-label saved-analysis-count">${analyses.length} SAVED</h3>
      <div class="flow-options">
        ${analyses
        .map(
    // Keep earlier diagrams available while another analysis is running.
    (analysis, index) => renderSequenceOption(analysis, index, selected, projectUrl))
        .join('')}
      </div>
    </aside>
  `;
    let content = /* HTML */ `
    <span class="eyebrow">SEQUENCES</span>
    <h2>Follow an interaction in ${escape(project.name)}</h2>
    <p class="lead">
      Describe an action to see its participants, calls, replies, and asynchronous handoffs in
      order.
    </p>
    ${busy
        ? /* HTML */ `
            <p class="lead">Analysis is in progress. Saved diagrams will appear here when ready.</p>
          `
        : ''}
  `;
    if (selected) {
        content = /* HTML */ `
      <div class="content-heading">
        <div>
          ${renderAnalysisLabel('SEQUENCE DIAGRAMS', analyses, selected.id)}
          <h2>${escape(selected.title)}</h2>
          <p class="lead">${formatText(selected.description)}</p>
        </div>
        ${renderAnalysisControls('sequences', selected.id, {
            busy: actionsBusy,
            sourceComparison: selected.sourceComparison,
        })}
      </div>
      ${renderAnalysisFreshness(selected.sourceComparison)}
      <div class="precondition">
        <span>STARTS WITH</span>
        <p>${formatText(selected.precondition)}</p>
      </div>
      ${renderSequenceSections(selected, sectionStates)}
      <div class="precondition">
        <span>OUTCOME</span>
        <p>${formatText(selected.outcome)}</p>
      </div>
    `;
    }
    return /* HTML */ `
    <div class="workspace sequence-workspace">
      ${navigation}
      <article class="sequence-content">${content}</article>
    </div>
  `;
}
// Render either a message with readable endpoints or a participant's evidence.
export function renderSequenceDetails(analysis, message, participant) {
    if (!message && !participant)
        return '';
    if (!message && participant)
        return /* HTML */ `
      <p class="node-description">${formatText(participant.description)}</p>
      ${renderSourceDisclosure(participant.sources)}
    `;
    if (!message)
        return '';
    const names = new Map(analysis.participants.map(
    // Resolve endpoints in the selected diagram only.
    (entry) => [entry.id, entry.name]));
    return /* HTML */ `
    <p class="sequence-message-endpoints">
      ${escape(names.get(message.from))} → ${escape(names.get(message.to))}
    </p>
    ${message.condition ? /* HTML */ `
      <p class="sequence-branch">When: ${escape(message.condition)}</p>
    ` : ''}
    ${renderSequenceMessageBody(message)}
  `;
}
