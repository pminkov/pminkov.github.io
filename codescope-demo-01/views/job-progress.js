import { escapeHtml as escape } from '../content.js';
import { renderIcon } from '../ui/icons.js';
import { formatJobElapsed, formatJobMessageTime } from '../job-progress.js';
import { formatAnalysisDate } from '../ui/analysis-controls.js';
// Describe the latest run using the details recorded by that version of the runner.
export function renderLastAnalysis(job, jobTypeLabels) {
    if (!job || job.kind === 'index')
        return /* HTML */ `<p>No analysis run is recorded for this project.</p>`;
    const failed = ['failed', 'interrupted'].includes(job.status);
    const diagnostics = job.diagnostics || {};
    const lastEvent = diagnostics.lastEvent;
    const messages = job.messages || [];
    const fields = [
        ['Analysis', jobTypeLabels[job.kind] || job.kind],
        ['Status', job.status],
        ['Reason', failed ? job.message : null],
        ['Stage', jobTypeLabels[job.stage] || job.stage],
        ['Request', job.feature],
        ['Modification', job.modificationPrompt],
        ['Assistant', job.assistant],
        job.startedAt ? ['Started', formatAnalysisDate(job.startedAt)]
            : ['Queued', formatAnalysisDate(job.createdAt)],
        ['Finished', formatAnalysisDate(job.finishedAt)],
        ['Elapsed', job.startedAt && job.finishedAt ? formatJobElapsed(job) : null],
    ];
    if (job.coverage)
        fields.push(['Snapshot', `${job.coverage.included} of ${job.coverage.total} text files`]);
    if (!messages.length && !failed)
        fields.push(['Last update', job.message]);
    if (lastEvent)
        fields.push([
            'Last CLI event',
            [formatJobMessageTime(lastEvent.timestamp), lastEvent.type, lastEvent.itemType]
                .filter(Boolean).join(' · '),
        ]);
    if (Number.isInteger(diagnostics.commandsStarted))
        fields.push([
            'Commands reported',
            `${diagnostics.commandsStarted} started, ${diagnostics.commandsCompleted} completed`,
        ]);
    if (diagnostics.exitSignal)
        fields.push(['Exit signal', diagnostics.exitSignal]);
    else if (Number.isInteger(diagnostics.exitCode))
        fields.push(['Exit code', diagnostics.exitCode]);
    if (diagnostics.assistantError !== job.message)
        fields.push(['Assistant error', diagnostics.assistantError]);
    if (diagnostics.stderr !== job.message && diagnostics.stderr !== diagnostics.assistantError)
        fields.push(['CLI error output', diagnostics.stderr]);
    return /* HTML */ `
    <dl class="last-analysis-fields">
      ${fields.map(
    // Omit unavailable fields and display assistant output as literal text.
    ([label, value]) => value == null || value === '' ? '' : /* HTML */ `
          <div>
            <dt>${escape(label)}</dt>
            <dd>${escape(value)}</dd>
          </div>
        `).join('')}
    </dl>
    ${messages.length ? /* HTML */ `
      <h3>Recent activity</h3>
      <ol class="job-messages" aria-label="Recent analysis activity">
        ${messages.map(
    // Include each recorded progress update with its original local time.
    (message) => renderJobMessage(message, false)).join('')}
      </ol>
    ` : ''}
  `;
}
// Render one recorded message with its original timestamp and arrival animation.
function renderJobMessage({ message, timestamp }, animate) {
    return /* HTML */ `
    <li ${animate ? 'class="job-message-new"' : ''}>
      <time class="job-message-time" datetime="${escape(timestamp)}">
        ${formatJobMessageTime(timestamp)}
      </time>
      <span>${escape(message)}</span>
    </li>
  `;
}
// Group result navigation and progress controls in the job's overflow menu.
function renderJobActions({ busy, resultLinks, actionsOpen, retry }) {
    return /* HTML */ `
    <details class="job-actions actions-dropdown" ${actionsOpen ? 'open' : ''}>
      <summary
        class="overflow-trigger"
        aria-label="Analysis progress actions"
        title="Analysis progress actions"
      >
        ${renderIcon('more')}
      </summary>
      <div class="actions-menu" role="group" aria-label="Analysis progress actions">
        ${resultLinks.map(
    // Ordinary links retain new-tab and copy-link behavior during and after a run.
    (link) => /* HTML */ `
            <a href="${escape(link.href)}">
              ${renderIcon('arrow')}
              <span>
                <strong>${escape(link.label)}</strong>
                <small>Go to this analysis</small>
              </span>
            </a>
          `).join('')}
        <button
          type="button"
          data-action="view-prompt"
          aria-haspopup="dialog"
          aria-controls="job-prompts-dialog"
        >
          ${renderIcon('file')}
          <span><strong>View prompt</strong><small>Inspect the analysis input</small></span>
        </button>
        ${retry ? /* HTML */ `
          <button type="button" data-action="retry">
            ${renderIcon('rerun')}
            <span><strong>Retry</strong><small>Run this analysis again</small></span>
          </button>
        ` : ''}
        ${busy ? /* HTML */ `
          <div class="actions-divider"></div>
          <button type="button" data-action="cancel">
            ${renderIcon('close')}
            <span><strong>Cancel</strong><small>Stop the current analysis</small></span>
          </button>
        ` : ''}
      </div>
    </details>
  `;
}
// Link completion to the saved result when available.
function renderJobStatus(job, completed, resultLink) {
    if (job.status === 'running') {
        return job.assistant
            ? /* HTML */ `<span class="job-assistant">Using ${escape(job.assistant)}</span>` : '';
    }
    const status = completed ? `${renderIcon('check')} Analysis complete` : escape(job.status);
    if (completed && resultLink)
        return /* HTML */ `<a class="job-status" href="${escape(resultLink.href)}">${status}</a>`;
    return /* HTML */ `<span class="job-status">${status}</span>`;
}
// Render progress without changing timers, dismissal state, or message history.
export function renderJobProgress(job, { busy, completed, messages, newMessage, jobTypeLabels, resultLinks = [], actionsOpen = false, }) {
    const stateClass = busy ? 'job-active' : completed ? 'job-completed' : '';
    const failedClass = ['failed', 'interrupted'].includes(job.status) ? 'job-failed' : '';
    const type = jobTypeLabels[job.kind] || 'Analysis';
    const label = `${job.modificationPrompt ? 'Modify · ' : ''}${type}`;
    const retry = Object.hasOwn(jobTypeLabels, job.kind) &&
        ['failed', 'cancelled', 'interrupted'].includes(job.status);
    return /* HTML */ `
    <div class="job-card ${stateClass} ${failedClass}">
      <div class="job-content">
        <div class="job-heading">
          <span class="job-type">${escape(label)}</span>
          ${renderJobStatus(job, completed, resultLinks.at(-1))}
          <span class="job-elapsed">
            ${renderIcon('clock')}
            <span>Elapsed</span>
            <span id="job-elapsed-time" aria-live="off">${formatJobElapsed(job)}</span>
          </span>
        </div>
        <ol
          class="job-messages ${messages.length === 4 ? 'has-four' : ''}"
          aria-label="Recent analysis progress"
          aria-live="polite"
        >
          ${messages
        .map(
    // Keep chronological order and animate only the newest incoming message.
    (message, index) => renderJobMessage(message, newMessage && index === messages.length - 1))
        .join('')}
        </ol>
        ${job.coverage?.limited
        ? /* HTML */ `
                <small class="job-coverage">
                  Analysis snapshot: ${job.coverage.included} of ${job.coverage.total} text files.
                  Large files and instruction files may be omitted.
                </small>
              `
        : ''}
      </div>
      <div class="job-controls">
        ${renderJobActions({ busy, resultLinks, actionsOpen, retry })}
        ${!busy ? /* HTML */ `
          <button
            type="button"
            class="job-close"
            data-action="dismiss-job"
            aria-label="Close analysis progress"
            title="Close analysis progress"
          >
            ${renderIcon('close')}
          </button>
        ` : ''}
      </div>
    </div>
  `;
}
