import { errorMessage, findElement, requireElement } from './ui/dom.js';
import { renderIcon } from './ui/icons.js';
import { renderAnalysisChanges, renderAnalysisFreshness, renderAnalysisPrompts, renderFileCheckBadge, formatAnalysisDate, } from './ui/analysis-controls.js';
import { sourcePreviewTitle } from './ui/source-links.js';
import { renderNewAnalysisFormContent } from './ui/new-analysis.js';
import { renderSavedAnalysisLabel, renderSavedAnalysisLinks } from './ui/saved-analyses.js';
import { renderSourcePreview } from './ui/source-preview.js';
import { renderEmptyProjectWorkspace, renderProjectLoadError, renderScanProgress, } from './views/workspace.js';
import { renderDirectoriesView } from './views/directories.js';
import { renderDirectoryTree, renderDirectorySearchResults, } from './ui/directory-navigation.js';
import { renderFlowsView } from './views/flows.js';
import { renderNounsView, renderNounDetails } from './views/nouns.js';
import { renderAreasView } from './views/areas.js';
import { renderEndpointsView } from './views/endpoints.js';
import { renderJsonSchemasView } from './views/json-schemas.js';
import { getDiskLayoutPath, renderDiskLayoutPathDetails, renderDiskLayoutView, } from './views/disk-layout.js';
import { renderDatabaseView } from './views/database.js';
import { renderSequencesView, renderSequenceDetails } from './views/sequences.js';
import { renderPresentationsView, renderPresentationSlide, renderPresentationNotes, } from './views/presentations.js';
import { renderArchitectureView, renderNodeDetails } from './views/architecture.js';
import { getClassDiagram, renderClassCodeScan, renderClassConnectionActions, renderClassConnectionDetails, renderClassConnectionTitle, renderClassDetails, renderClassDetailsActions, renderClassDetailsTrail, renderClassesView, renderClassRelationshipHelp, } from './views/classes.js';
import { renderAllAnalysesView } from './views/all-analyses.js';
import { renderNewAnalysisView } from './views/new-analysis.js';
import { renderJobProgress, renderLastAnalysis } from './views/job-progress.js';
import { escapeHtml as escape } from './content.js';
import { createJobDismissals, formatJobElapsed, getJobMessages, getJobDismissalDelay, getJobAnalysisTargets, isActiveJob, } from './job-progress.js';
import { setupSequenceZoom } from './sequence-diagram.js';
import { routeGraphEdges } from './graph-routing.js';
import { ANALYSIS_TYPES, DEFAULT_PROJECT_TAB, MAX_ANALYSIS_TITLE_LENGTH, PROJECT_TABS, getProjectTabCounts, isAnalysisKind, isProjectTab, } from './analysis-types.js';
import { buildScanDirectoryView } from './code-scan.js';
import { renderCodeScan } from './views/code-scan.js';
import { renderScanLanguageRows } from './views/scan-languages.js';
import { setupAsk } from './ask.js';
import { setupDialogStack } from './dialog-stack.js';
// Populate static icon placeholders when the page loads.
document.querySelectorAll('[data-icon]').forEach((element) => {
    element.innerHTML = renderIcon(element.dataset.icon);
});
const IS_DEMO = document.documentElement.hasAttribute('data-demo');
const STORAGE_SIZE_UNITS = ['B', 'KB', 'MB', 'GB', 'TB', 'PB'];
const BYTES_PER_STORAGE_UNIT = 1000;
const DEMO_PROJECTS = JSON.parse(findElement('#demo-projects')?.textContent || '[]');
const DEMO_SNAPSHOT_URL = getDemoSnapshotUrl();
let demoCitations = {};
let demoSourceFiles = new Map();
let data;
let directoryNavigation = { expanded: new Set(['']), query: '' };
let scanNavigation = { expanded: new Set(['']), query: '' };
const hiddenScanLanguages = new Set();
let sourceRequest = 0;
let classCodeScanRequest = 0;
const detailState = new Map();
let diagramObserver;
let openClassCatalogId;
const classDetailsHistory = [];
let disposeSequenceZoom;
const sequenceZoomPreferences = new Map();
let projects = [];
let pollTimer;
const ANALYSIS_NOTIFICATION_INTERVAL_MS = 2000;
const ANALYSIS_NOTIFICATION_PREFERENCE = 'codescope-analysis-notifications';
const ANALYSIS_NOTIFICATION_WORKER = '/analysis-notification-worker.js';
const notificationJobs = new Map();
let notificationPollTimer;
let notificationPollPending = false;
let desktopNotificationsEnabled = false;
let notificationRegistration;
let notificationPermissionPending = false;
let notificationTestPending = false;
let jobElapsedTimer;
let jobDismissalTimer;
let jobPromptRequest = 0;
let jobPromptFiles = [];
let jobInputKind = 'prompt';
const jobDismissals = createJobDismissals();
let loadSequence = 0;
let projectRequest;
const SCAN_PROGRESS_DELAY_MS = 1000;
const SCAN_PROGRESS_INTERVAL_MS = 500;
let isAddingProject = false;
let settingsRequest = 0;
let deletingNode = false;
let deletingProject = false;
let renamingProject = false;
let analysisActionPending = false;
const analysisDrafts = new Map();
const newAnalysisDialog = requireElement('#new-analysis-dialog');
const newAnalysisForm = requireElement('#new-analysis-form');
const projectTabBar = requireElement('.tabs');
const savedAnalyses = requireElement('#saved-analyses');
const savedAnalysesTrigger = requireElement('summary', savedAnalyses);
const savedAnalysesSearch = requireElement('#saved-analyses-search');
const savedAnalysesResults = requireElement('#saved-analyses-results');
const savedAnalysesEmpty = requireElement('#saved-analyses-empty');
let highlightedSavedAnalysis = null;
savedAnalysesResults.insertAdjacentHTML('afterbegin', renderSavedAnalysisLinks());
const projectTabLinks = PROJECT_TABS.map(
// Keep each destination's link in place when counts or routes change.
(tab) => [tab, requireElement(`#tab-${tab}`)]);
const scanLanguagesDialog = requireElement('#scan-languages-dialog');
const scanLanguageRows = requireElement('#scan-language-rows', scanLanguagesDialog);
const analysisPromptsDialog = requireElement('#analysis-prompts-dialog');
const renameAnalysisDialog = requireElement('#rename-analysis-dialog');
const diskLayoutPathDialog = requireElement('#disk-layout-path-dialog');
let analysisPromptsMarkup;
const presentationSlides = new Map();
const modificationDrafts = new Map();
const JOB_TYPE_LABELS = {
    directories: 'Directories',
    architecture: 'Architecture',
    classes: 'Classes',
    flow: 'Code flow',
    nouns: 'Nouns',
    areas: 'Areas',
    sequence: 'Sequence diagram',
    endpoints: 'Endpoints',
    'json-schemas': 'JSON Schemas',
    'disk-layout': 'Disk Layout',
    database: 'Database',
    presentation: 'Presentation',
};
const JOB_TABS = {
    flow: 'flows', sequence: 'sequences', presentation: 'presentations',
};
const CLASS_DETAILS_BACK = '[data-class-details-back]';
const dialogStack = setupDialogStack();
// Describe the actual selected result, including the UI's default selections.
function currentAskContext() {
    if (!data || currentRoute().id !== data.id || deletingProject)
        return null;
    const { tab, selection } = currentRoute();
    const selected = getSelectedAnalysis();
    let selectedPath;
    let selectedTitle = selected?.title;
    if (tab === 'directories' || tab === 'code-scan') {
        if (!data.tree)
            return null;
        const folder = flattenTree(data.tree).find(
        // Both directory browsers display the root when a selected folder disappears.
        (entry) => entry.type === 'directory' && entry.path === selection) || data.tree;
        selectedPath = folder.path;
        selectedTitle = tab === 'directories' && folder.type === 'directory' ? folder.title : undefined;
    }
    const viewLabel = isAnalysisKind(tab) ? ANALYSIS_TYPES[tab].label : {
        'code-scan': 'Code Scan', 'new-analysis': 'Add Analysis', all: 'All analyses',
    }[tab];
    const detailDialog = dialogStack.latestDialog();
    const detail = detailDialog?.querySelector('h2')?.textContent;
    const area = tab === 'areas' ? getSelectedAreasAnalysis()?.areas.find(
    // Keep Ask focused on the same responsibility as the visible drill-down level.
    (entry) => entry.id === selection.split('/')[1]) : null;
    const title = selectedTitle || selectedPath || viewLabel;
    const contextLabel = `${data.name} · ${viewLabel}`;
    const selectionLabel = title !== viewLabel ? ` · ${title}` : '';
    const activeDetail = detail || area?.name;
    const detailLabel = activeDetail ? ` · ${activeDetail}` : '';
    return {
        projectId: data.id,
        view: tab,
        selection: area && selected ? `${selected.id}/${area.id}` : selectedPath ?? selected?.id ?? '',
        label: `${contextLabel}${selectionLabel}${detailLabel}`.slice(0, 500),
    };
}
const ask = setupAsk(currentAskContext, openSource, dialogStack, blockDemoAction);
// Return every node in the browser's directory tree.
function flattenTree(node) {
    return [node, ...(node.type === 'directory' ? node.children.flatMap(flattenTree) : [])];
}
// Build a project route with safely encoded selection segments.
function projectUrl(tab, selection = '', id = data?.id) {
    const path = selection.split('/').map(encodeURIComponent).join('/');
    const prefix = IS_DEMO ? '#' : `/projects/${id}`;
    return `${prefix}/${tab}${selection ? `/${path}` : ''}`;
}
// Build the directory view URL for a source path.
function directoryUrl(path) {
    return projectUrl('directories', path);
}
// Compare routes by fragment on a static host and by pathname on the local server.
function currentRouteLocation() {
    return IS_DEMO ? location.hash : location.pathname;
}
// Read the selected project, view, and item from the current URL.
function currentRoute() {
    const parts = currentRouteLocation().slice(IS_DEMO ? 2 : 1).split('/');
    const id = IS_DEMO ? data?.id : parts[0] === 'projects' ? parts.splice(0, 2)[1] : null;
    const [tab, ...selection] = parts;
    let path = '';
    try {
        path = decodeURIComponent(selection.join('/'));
    }
    catch {
        /* Invalid selections fall back to the root. */
    }
    return {
        id,
        tab: isProjectTab(tab) ? tab : DEFAULT_PROJECT_TAB,
        selection: path,
    };
}
// Load current source state whenever navigation opens an analysis or directory.
async function navigate(url, replace = false) {
    if (replace)
        history.replaceState(null, '', url);
    else if (url !== currentRouteLocation())
        history.pushState(null, '', url);
    await loadCurrentProject({ showCachedRoute: true });
    if (currentRoute().tab === 'areas' && document.activeElement !== savedAnalysesTrigger)
        findElement('.area-breadcrumb [aria-current="page"]')?.focus({ preventScroll: true });
}
// Apply the chosen theme and remember the browser preference.
function setTheme(theme) {
    document.documentElement.dataset.theme = theme;
    syncPresentationDownloadTheme();
    const toggle = requireElement('#theme-toggle');
    toggle.innerHTML = renderIcon(theme === 'dark' ? 'sun' : 'moon');
    toggle.setAttribute('aria-label', `Switch to ${theme === 'dark' ? 'light' : 'dark'} theme`);
    try {
        localStorage.setItem('codescope-theme', theme);
    }
    catch {
        /* A blocked store should not block the app. */
    }
}
let savedTheme;
try {
    savedTheme = localStorage.getItem('codescope-theme');
}
catch {
    /* Use the default theme. */
}
setTheme(savedTheme === 'light' ? 'light' : 'dark');
// Switch between the light and dark themes.
requireElement('#theme-toggle').addEventListener('click', () => setTheme(document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark'));
// Resolve the saved result shared by the visible analysis controls and Ask context.
function getSelectedAnalysis() {
    const { tab, selection } = currentRoute();
    if (tab === 'directories' && data?.hasDirectoryAnalysis)
        return {
            id: 'directories', title: 'Directory analysis',
            sourceComparison: data.directorySourceComparison,
            builtInPrompt: data.directoryBuiltInPrompt,
        };
    if (tab === 'areas')
        return getSelectedAreasAnalysis();
    if (tab === 'endpoints')
        return getSelectedEndpointsAnalysis();
    const collection = isAnalysisKind(tab) ? ANALYSIS_TYPES[tab].collection : undefined;
    const analyses = collection ? data?.[collection] : undefined;
    return analyses?.find(
    // Unselected and obsolete URLs display the first saved result in the collection.
    (analysis) => analysis.id === selection) || analyses?.[0];
}
// Show the request history for the selected result and refresh it after an applied edit.
function showAnalysisPrompts(id) {
    const analysis = getSelectedAnalysis();
    if (!analysis || analysis.id !== id || currentRoute().id !== data?.id) {
        analysisPromptsDialog.close();
        return;
    }
    requireElement('#analysis-prompts-name').textContent = analysis.title;
    const body = requireElement('#analysis-prompts-body');
    const markup = renderAnalysisPrompts(currentRoute().tab, analysis, IS_DEMO);
    const isOpen = analysisPromptsDialog.open;
    // Leave selection and scroll position alone when a project refresh has no new prompts.
    if (!isOpen || markup !== analysisPromptsMarkup) {
        const sectionStates = new Map();
        if (isOpen) {
            for (const summary of body.querySelectorAll('.prompt-section > summary')) {
                if (summary.parentElement instanceof HTMLDetailsElement)
                    sectionStates.set(summary.id, summary.parentElement.open);
            }
        }
        const scrollTop = body.scrollTop;
        const focused = document.activeElement;
        const focusedId = focused && body.contains(focused) ? focused.id : '';
        body.innerHTML = markup;
        analysisPromptsMarkup = markup;
        for (const [summaryId, expanded] of sectionStates) {
            const summary = document.getElementById(summaryId);
            if (summary?.parentElement instanceof HTMLDetailsElement)
                summary.parentElement.open = expanded;
        }
        if (focusedId)
            document.getElementById(focusedId)?.focus({ preventScroll: true });
        body.scrollTop = scrollTop;
    }
    analysisPromptsDialog.dataset.route = currentRouteLocation();
    analysisPromptsDialog.dataset.analysis = id;
    if (!isOpen) {
        analysisPromptsDialog.showModal();
        body.scrollTop = 0;
    }
}
// Copy the chosen prompt verbatim, or select the text for manual copying.
async function copyAnalysisPrompt(event) {
    const target = event.target;
    if (!(target instanceof Element))
        return;
    const button = target.closest('[data-copy-prompt]');
    const row = button?.closest('.prompt-copy-row');
    if (!row)
        return;
    const quote = requireElement('.prompt-quote', row);
    const status = requireElement('.prompt-copy-status', row);
    status.textContent = '';
    try {
        await navigator.clipboard.writeText(quote.textContent);
        status.textContent = 'Prompt copied.';
    }
    catch {
        if (!analysisPromptsDialog.open || !row.isConnected)
            return;
        const range = document.createRange();
        range.selectNodeContents(quote);
        const selection = window.getSelection();
        selection?.removeAllRanges();
        selection?.addRange(range);
        status.textContent = selection ? 'Copy the selected text.' : 'Select text to copy.';
    }
}
// Show the selected analysis's timestamp and full source comparison without changing results.
function openAnalysisChanges() {
    const analysis = getSelectedAnalysis();
    const comparison = analysis?.sourceComparison;
    if (!analysis || !comparison?.available)
        return;
    const { analyzedAt, changedFiles, newFiles } = comparison;
    const paths = [...new Set([...(changedFiles ?? []), ...(newFiles ?? [])])].sort();
    const dialog = requireElement('#analysis-changes-dialog');
    const date = requireElement('#analysis-changes-date');
    date.hidden = !analyzedAt;
    date.dateTime = analyzedAt || '';
    date.textContent = analyzedAt ? `Analyzed ${formatAnalysisDate(analyzedAt)}` : '';
    requireElement('#analysis-changes-name').textContent = analysis.title;
    requireElement('#analysis-changes-title').textContent =
        `${paths.length} ${paths.length === 1 ? 'file' : 'files'} changed since this analysis`;
    requireElement('#analysis-changes-list').innerHTML = renderAnalysisChanges(paths, comparison);
    dialog.dataset.route = currentRouteLocation();
    if (!dialog.open)
        dialog.showModal();
}
// Expand a deep-linked directory's ancestors so its row is visible in the tree.
function revealDirectoryAncestors(path, expanded) {
    const segments = path.split('/');
    for (let index = 0; index < segments.length; index++)
        expanded.add(segments.slice(0, index).join('/'));
}
// Filter or expand the current tree without replacing the folder contents or search input.
function bindDirectoryNavigation(root, selected, state, makeUrl, projectName) {
    const container = requireElement('#tree-container');
    // Update only the list so typing or toggling a folder keeps its place in the view.
    function refreshTree() {
        const tree = renderDirectoryTree(root, selected, {
            ...state, projectName, directoryUrl: makeUrl,
        });
        container.innerHTML = renderDirectorySearchResults(tree);
    }
    // Filter both matching directories and their ancestors while the query is active.
    const search = requireElement('#directory-search');
    search.addEventListener('input', () => {
        state.query = search.value;
        refreshTree();
    });
    // Keep branch expansion independent of selecting a folder.
    container.addEventListener('click', (event) => {
        const toggle = event.target?.closest('[data-expand]');
        const path = toggle?.dataset.expand;
        if (path === undefined)
            return;
        if (state.expanded.has(path))
            state.expanded.delete(path);
        else
            state.expanded.add(path);
        refreshTree();
        findElement(`[data-expand="${CSS.escape(path)}"]`, container)?.focus({ preventScroll: true });
    });
}
// Render the selected directory and attach its navigation.
function renderDirectories(project) {
    const { tree } = project;
    if (!tree)
        return;
    const node = flattenTree(tree).find(
    // A missing directory falls back to the project root.
    (entry) => entry.type === 'directory' && entry.path === currentRoute().selection) || tree;
    if (node.type !== 'directory')
        return;
    revealDirectoryAncestors(node.path, directoryNavigation.expanded);
    requireElement('#view').innerHTML = renderDirectoriesView({ ...project, tree }, node, {
        ...directoryNavigation,
        projectUrl,
        actionsBusy: isAnalysisBusy(),
    });
    bindDirectoryNavigation(tree, node.path, directoryNavigation, directoryUrl, project.name);
}
// Render the filtered source view and refresh the language inventory when the project updates.
function renderCodeScanView(project, { refreshLanguageRows = true } = {}) {
    if (!project.tree)
        return;
    const view = buildScanDirectoryView({ tree: project.tree, codeScan: project.codeScan }, currentRoute().selection, hiddenScanLanguages);
    const { root, selected, totals } = view;
    if (scanNavigation.selection !== selected.path) {
        revealDirectoryAncestors(selected.path, scanNavigation.expanded);
        scanNavigation.expanded.add(selected.path);
        scanNavigation.selection = selected.path;
    }
    // Link tree rows and subdirectory cards to the same bookmarkable Code Scan route.
    const scanUrl = (path) => projectUrl('code-scan', path);
    const workspace = requireElement('#view');
    workspace.innerHTML = renderCodeScan(view, {
        ...scanNavigation, projectName: project.name, directoryUrl: scanUrl,
    });
    bindDirectoryNavigation(root, selected.path, scanNavigation, scanUrl, project.name);
    if (IS_DEMO)
        updateDemoSourceControls(workspace);
    if (!refreshLanguageRows)
        return;
    const focusedLanguage = scanLanguageRows.querySelector('[data-scan-language]:focus')?.value;
    scanLanguageRows.innerHTML = renderScanLanguageRows(totals.languages, hiddenScanLanguages);
    if (!totals.languages.length && scanLanguagesDialog.open)
        scanLanguagesDialog.close();
    else if (focusedLanguage !== undefined) {
        const checkbox = findElement(`[data-scan-language][value="${CSS.escape(focusedLanguage)}"]`, scanLanguageRows);
        (checkbox ?? findElement('.icon-button', scanLanguagesDialog))?.focus({ preventScroll: true });
    }
}
// Resolve a saved deck using the same default as its navigation and Ask context.
function getSelectedPresentation() {
    const decks = data?.presentations || [];
    return decks.find(
    // Stable IDs preserve independent presentations across reloads and browser history.
    (deck) => deck.id === currentRoute().selection) || decks[0];
}
// Restore slide position per deck while accommodating shorter regenerated presentations.
function selectedPresentationIndex(deck) {
    return Math.min(presentationSlides.get(`${data?.id}:${deck.id}`) || 0, deck.slides.length - 1);
}
// Keep the portable deck in the theme currently shown in the workspace.
function syncPresentationDownloadTheme() {
    const link = findElement('#presentation-html-download');
    if (!link)
        return;
    const url = new URL(link.href);
    url.searchParams.set('theme', document.documentElement.dataset.theme ?? 'dark');
    link.search = url.search;
}
// Render the selected presentation at its current slide.
function renderPresentations(project) {
    const deck = getSelectedPresentation();
    requireElement('#view').innerHTML = renderPresentationsView(project, deck, {
        projectUrl,
        actionsBusy: isAnalysisBusy(),
        slideIndex: deck ? selectedPresentationIndex(deck) : 0,
    });
    syncPresentationDownloadTheme();
}
// Change only the slide and its supporting UI so fullscreen survives navigation.
function changePresentationSlide(index) {
    const deck = getSelectedPresentation();
    if (!data || !deck || !Number.isInteger(index))
        return;
    const position = Math.max(0, Math.min(index, deck.slides.length - 1));
    presentationSlides.set(`${data.id}:${deck.id}`, position);
    requireElement('#presentation-slide').innerHTML = renderPresentationSlide(deck.slides[position], position, deck.slides.length, data.name);
    requireElement('.presentation-notes').innerHTML = renderPresentationNotes(deck.slides[position]);
    if (IS_DEMO)
        updateDemoSourceControls(requireElement('.presentation-notes'));
    requireElement('[data-slide-position]').textContent =
        `Slide ${position + 1} of ${deck.slides.length}`;
    const previous = requireElement('[data-presentation-action="previous"]');
    const next = requireElement('[data-presentation-action="next"]');
    previous.disabled = position === 0;
    next.disabled = position === deck.slides.length - 1;
    // Keep the outline's accessible selection in sync without moving the page scroll position.
    document.querySelectorAll('[data-presentation-slide]').forEach((button) => {
        if (Number(button.dataset.presentationSlide) === position)
            button.setAttribute('aria-current', 'step');
        else
            button.removeAttribute('aria-current');
    });
    requireElement('.presentation-stage').focus({ preventScroll: true });
}
// Enter native fullscreen when supported, retaining a usable in-page fallback.
async function runPresentationAction(action) {
    const deck = getSelectedPresentation();
    const stage = findElement('.presentation-stage');
    if (!deck || !stage)
        return;
    const index = selectedPresentationIndex(deck);
    if (action === 'previous' || action === 'next') {
        changePresentationSlide(index + (action === 'next' ? 1 : -1));
        return;
    }
    if (action === 'exit') {
        stage.classList.remove('is-presenting');
        if (document.fullscreenElement === stage)
            await document.exitFullscreen();
        stage.focus({ preventScroll: true });
        return;
    }
    if (action !== 'present')
        return;
    try {
        if (!stage.requestFullscreen)
            throw new Error('Fullscreen unavailable.');
        await stage.requestFullscreen();
    }
    catch {
        stage.classList.add('is-presenting');
    }
    stage.focus({ preventScroll: true });
}
// Render the selected flow and attach expansion tracking to its steps.
function renderFlows(project) {
    const selected = project.flows.find(
    // Restore a saved flow URL or select the first walkthrough.
    (flow) => flow.id === currentRoute().selection) || project.flows[0];
    requireElement('#view').innerHTML = renderFlowsView(project, selected, {
        detailState,
        projectUrl,
        actionsBusy: isAnalysisBusy(),
    });
    if (!selected)
        return;
    const steps = selected.phases.flatMap(
    // Track every step across the entire walkthrough.
    (phase) => phase.steps);
    // Expand or collapse all steps based on their current state.
    requireElement('#toggle-details').addEventListener('click', () => {
        const currentlyOpen = [...document.querySelectorAll('[data-detail]')].every(
        // Check the visible step controls before toggling them together.
        (detail) => detail.open);
        for (const step of steps)
            detailState.set(`${selected.id}:${step.id}`, !currentlyOpen);
        render();
    });
    // Register expansion tracking for each rendered step.
    document.querySelectorAll('[data-detail]').forEach((element) => {
        // Remember a step's open state and update the group toggle label.
        element.addEventListener('toggle', () => {
            if (!element.isConnected)
                return;
            if (element.dataset.detail)
                detailState.set(element.dataset.detail, element.open);
            const open = [...document.querySelectorAll('[data-detail]')].every(
            // Check whether all remaining step disclosures are open.
            (detail) => detail.open);
            const toggle = findElement('#toggle-details');
            if (toggle)
                toggle.textContent = `${open ? 'Collapse' : 'Expand'} details`;
        });
    });
}
// Disable analysis actions while a request or worker is active.
function isAnalysisBusy() {
    return analysisActionPending || isActiveJob(data?.job);
}
// Resolve a saved map independently of its selected nested area.
function getSelectedAreasAnalysis() {
    const id = currentRoute().selection.split('/')[0];
    const analyses = data?.areaAnalyses || [];
    return analyses.find(
    // The first selection segment identifies the saved map; the second identifies a box.
    (analysis) => analysis.id === id) || analyses[0];
}
// Render only the selected map level while keeping its hierarchy in the URL.
function renderAreas(project) {
    requireElement('#view').innerHTML = renderAreasView(project, getSelectedAreasAnalysis(), {
        areaId: currentRoute().selection.split('/')[1] || '',
        projectUrl,
        actionsBusy: isAnalysisBusy(),
    });
}
// Resolve the active nouns analysis consistently for cards and their detail dialog.
function getSelectedNounsAnalysis() {
    const analyses = data?.nounAnalyses || [];
    return (analyses.find(
    // Saved URLs select an analysis before falling back to the first available result.
    (analysis) => analysis.id === currentRoute().selection) || analyses[0]);
}
// Show the complete concept card, including responsibilities and source evidence.
function openNounDetails(id) {
    if (currentRoute().tab !== 'nouns')
        return;
    const analysis = getSelectedNounsAnalysis();
    const noun = analysis?.nouns.find(
    // Resolve IDs only inside the analysis currently visible in the inventory.
    (entry) => entry.id === id);
    if (!analysis || !noun)
        return;
    const dialog = requireElement('#noun-details-dialog');
    dialog.dataset.route = currentRouteLocation();
    dialog.dataset.analysis = analysis.id;
    dialog.dataset.nounId = noun.id;
    requireElement('#noun-details-title').textContent = noun.name;
    requireElement('#noun-details-body').innerHTML = renderNounDetails(noun);
    // Show the complete evidence immediately, retaining the shared source-preview controls.
    dialog.querySelectorAll('.source-disclosure').forEach((disclosure) => {
        disclosure.open = true;
    });
    if (IS_DEMO)
        updateDemoSourceControls(dialog);
    requireElement('#noun-details-body').scrollTop = 0;
    if (!dialog.open)
        dialog.showModal();
}
// Render the selected noun inventory and its saved scopes.
function renderNouns(project) {
    requireElement('#view').innerHTML = renderNounsView(project, getSelectedNounsAnalysis(), {
        projectUrl,
        actionsBusy: isAnalysisBusy(),
    });
}
// Resolve the single project-wide inventory for rendering, Ask, and saved-result actions.
function getSelectedEndpointsAnalysis() {
    return data?.endpointAnalyses?.at(-1);
}
// Show the saved endpoint inventory with its freshness and rerun controls.
function renderEndpoints(project) {
    requireElement('#view').innerHTML = renderEndpointsView(project, getSelectedEndpointsAnalysis(), {
        actionsBusy: isAnalysisBusy(),
    });
}
// Resolve the saved query that owns the visible schema list and its copy controls.
function getSelectedJsonSchemaAnalysis() {
    const analyses = data?.jsonSchemaAnalyses || [];
    const { selection } = currentRoute();
    return analyses.find(
    // Use the selected query ID before falling back to the first saved query.
    (analysis) => analysis.id === selection) || analyses[0];
}
// Render the schemas produced for the current saved query.
function renderJsonSchemas(project) {
    const selected = getSelectedJsonSchemaAnalysis();
    if (!selected)
        return;
    requireElement('#view').innerHTML = renderJsonSchemasView(project.jsonSchemaAnalyses, selected, {
        projectUrl,
        actionsBusy: isAnalysisBusy(),
    });
}
// Resolve the layout used by the tree and its path details.
function getSelectedDiskLayout() {
    const analyses = data?.diskLayoutAnalyses || [];
    const { selection } = currentRoute();
    return analyses.find(
    // Fall back to the first saved layout when no specific result is selected.
    (analysis) => analysis.id === selection) || analyses[0];
}
// Show the saved layout selected in the project's Disk Layout tab.
function renderDiskLayout(project) {
    const selected = getSelectedDiskLayout();
    if (!selected)
        return;
    requireElement('#view').innerHTML = renderDiskLayoutView(project.diskLayoutAnalyses, selected, { projectUrl, actionsBusy: isAnalysisBusy() });
}
// Show the database inventory that owns the selected saved result.
function renderDatabase(project) {
    const analyses = project.databaseAnalyses || [];
    const { selection } = currentRoute();
    const selected = analyses.find(
    // Keep explicit result links independent from the default inventory.
    (analysis) => analysis.id === selection) || analyses[0];
    if (!selected)
        return;
    requireElement('#view').innerHTML = renderDatabaseView(analyses, selected, {
        projectUrl,
        actionsBusy: isAnalysisBusy(),
    });
}
// Open the clicked path with its description and source references already visible.
function openDiskLayoutPathDetails(selection) {
    const { tab, id } = currentRoute();
    if (tab !== 'disk-layout' || id !== data?.id)
        return;
    const analysis = getSelectedDiskLayout();
    if (!analysis)
        return;
    const details = getDiskLayoutPath(analysis, selection);
    if (!details)
        return;
    diskLayoutPathDialog.dataset.route = currentRouteLocation();
    diskLayoutPathDialog.dataset.analysis = analysis.id;
    diskLayoutPathDialog.dataset.path = selection;
    requireElement('#disk-layout-path-title').textContent = details.title;
    requireElement('#disk-layout-path-context').textContent = details.context;
    const body = requireElement('#disk-layout-path-body');
    body.innerHTML = renderDiskLayoutPathDetails(details.node);
    if (IS_DEMO)
        updateDemoSourceControls(diskLayoutPathDialog);
    body.scrollTop = 0;
    if (!diskLayoutPathDialog.open)
        diskLayoutPathDialog.showModal();
}
// Copy the schema text verbatim, or select it in the raw view if clipboard access fails.
async function copyJsonSchema(button) {
    const index = Number(button.dataset.copySchema);
    const entry = getSelectedJsonSchemaAnalysis()?.schemas[index];
    const card = button.closest('.json-schema-card');
    if (!entry || !card)
        return;
    const status = requireElement('.json-schema-copy-status', card);
    try {
        await navigator.clipboard.writeText(entry.schemaJson);
        status.textContent = 'Copied.';
    }
    catch {
        if (!button.isConnected)
            return;
        card.open = true;
        requireElement('.json-schema-raw', card).open = true;
        const range = document.createRange();
        range.selectNodeContents(requireElement('.json-schema-raw code', card));
        const selection = window.getSelection();
        selection?.removeAllRanges();
        selection?.addRange(range);
        status.textContent = 'Copy the selected JSON.';
    }
}
// Restore the selected sequence diagram using the same fallback as its navigation.
function getSelectedSequence() {
    const analyses = data?.sequences || [];
    return (analyses.find(
    // Resolve saved bookmarks before falling back to the first diagram.
    (analysis) => analysis.id === currentRoute().selection) || analyses[0]);
}
// Show a message or participant's evidence without moving the diagram viewport.
function openSequenceDetails({ messageNumber, participantId }) {
    if (currentRoute().tab !== 'sequences')
        return;
    const analysis = getSelectedSequence();
    if (!analysis)
        return;
    const message = messageNumber !== undefined && Number.isInteger(messageNumber)
        ? analysis.messages[messageNumber - 1] : undefined;
    const participant = analysis.participants.find(
    // Resolve only participants belonging to the selected diagram.
    (entry) => entry.id === participantId);
    if (!message && !participant)
        return;
    const dialog = requireElement('#sequence-details-dialog');
    dialog.dataset.route = currentRouteLocation();
    dialog.dataset.analysis = analysis.id;
    dialog.dataset.messageNumber = message ? String(messageNumber) : '';
    requireElement('#sequence-details-title').textContent = message?.label ?? participant?.name ?? '';
    const messageLabel = message
        ? `MESSAGE ${String(messageNumber).padStart(2, '0')} · ${message.kind}`
        : '';
    requireElement('#sequence-details-kind').textContent = message
        ? `${messageLabel}${message.inferred ? ' · Inferred' : ''}`
        : 'PARTICIPANT';
    requireElement('#sequence-message-navigation').hidden = !message;
    requireElement('#sequence-message-previous').disabled =
        !message || messageNumber === 1;
    requireElement('#sequence-message-next').disabled =
        !message || messageNumber === analysis.messages.length;
    requireElement('#sequence-message-position').textContent = message
        ? `Message ${messageNumber} of ${analysis.messages.length}`
        : '';
    requireElement('#sequence-details-body').innerHTML = renderSequenceDetails(analysis, message, participant);
    if (IS_DEMO)
        updateDemoSourceControls(dialog);
    requireElement('#sequence-details-body').scrollTop = 0;
    if (!dialog.open)
        dialog.showModal();
}
// Step through this diagram's messages while retaining the open modal and its focus.
function stepSequenceMessage(direction) {
    const dialog = requireElement('#sequence-details-dialog');
    const analysis = getSelectedSequence();
    if (!dialog.open ||
        !dialog.dataset.messageNumber ||
        dialog.dataset.route !== currentRouteLocation() ||
        dialog.dataset.analysis !== analysis?.id)
        return;
    const messageNumber = Number(dialog.dataset.messageNumber) + direction;
    if (!analysis || !Number.isInteger(messageNumber) || !analysis.messages[messageNumber - 1])
        return;
    const focusedControl = document.activeElement;
    openSequenceDetails({ messageNumber });
    // Keep keyboard focus usable when the pressed button reaches a sequence boundary.
    if (focusedControl instanceof HTMLButtonElement && focusedControl.disabled)
        requireElement(direction > 0 ? '#sequence-message-previous' : '#sequence-message-next').focus({
            preventScroll: true,
        });
}
// Render the selected sequence while keeping open sections and zoom on a refresh.
function renderSequences(project) {
    const selected = getSelectedSequence();
    const view = requireElement('#view');
    const sections = findElement('.sequence-sections', view);
    const sectionStates = new Map();
    if (selected && sections?.dataset.sequenceAnalysis === selected.id) {
        const disclosures = sections.querySelectorAll('[data-sequence-section]');
        for (const section of disclosures) {
            if (section.dataset.sequenceSection)
                sectionStates.set(section.dataset.sequenceSection, section.open);
        }
    }
    view.innerHTML = renderSequencesView(project, selected, {
        projectUrl,
        actionsBusy: isAnalysisBusy(),
        sectionStates,
    });
    const figure = findElement('.sequence-figure', view);
    if (figure && selected) {
        const key = `${project.id}:${selected.id}`;
        const preference = sequenceZoomPreferences.get(key) ?? { mode: 'fit', scale: 1 };
        sequenceZoomPreferences.set(key, preference);
        disposeSequenceZoom = setupSequenceZoom(figure, preference);
        setupSequenceParticipantHighlighting(figure, selected.messages);
    }
}
// Highlight the participant cards for the active message in this diagram.
function setupSequenceParticipantHighlighting(figure, messages) {
    const headers = figure.querySelectorAll('[data-sequence-participant]');
    let hoveredMessage;
    let focusedMessage;
    // Use keyboard focus as a fallback when the pointer is outside a message.
    const updateParticipantHighlights = (event) => {
        const link = event.currentTarget;
        const message = messages[Number(link.dataset.sequenceMessage) - 1];
        if ('pointerType' in event) {
            if (event.pointerType === 'touch')
                return;
            hoveredMessage = event.type === 'pointerenter' ? message : undefined;
        }
        else {
            focusedMessage = event.type === 'focus' && link.matches(':focus-visible')
                ? message : undefined;
        }
        const activeMessage = hoveredMessage ?? focusedMessage;
        for (const header of headers) {
            const id = header.dataset.sequenceParticipant;
            const isParticipant = activeMessage && (id === activeMessage.from || id === activeMessage.to);
            header.classList.toggle('is-message-participant', Boolean(isParticipant));
        }
    };
    // Bind to the link so a move between the arrow and its label stays on the same message.
    for (const link of figure.querySelectorAll('[data-sequence-message]')) {
        for (const event of ['pointerenter', 'pointerleave', 'focus', 'blur'])
            link.addEventListener(event, updateParticipantHighlights);
    }
}
// Read the single ordered list of saved architecture diagrams.
function getArchitectureViews() {
    return data?.architectures || [];
}
// Find the selected architecture view or fall back to the first.
function getSelectedArchitecture() {
    const views = getArchitectureViews();
    return (views.find(
    // Match a saved diagram to the URL selection.
    (graph) => graph.id === currentRoute().selection) || views[0]);
}
// Measure diagram cards and update SVG connection paths.
function drawGraphEdges(canvas, graph) {
    if (!canvas.isConnected)
        return;
    const bounds = canvas.getBoundingClientRect();
    const svg = requireElement('.graph-edges', canvas);
    svg.setAttribute('viewBox', `0 0 ${bounds.width} ${bounds.height}`);
    const nodes = graph.nodes.map(
    // Convert each component's DOM bounds into canvas coordinates.
    (node) => {
        const card = requireElement(`#graph-node-${CSS.escape(node.id)}`, canvas);
        const rect = card.getBoundingClientRect();
        return {
            id: node.id,
            x: rect.left - bounds.left,
            y: rect.top - bounds.top,
            width: rect.width,
            height: rect.height,
        };
    });
    for (const edge of routeGraphEdges(nodes, graph.edges, bounds)) {
        document.getElementById(`graph-edge-${edge.index}`)?.setAttribute('d', edge.path);
        document.getElementById(`graph-edge-hit-${edge.index}`)?.setAttribute('d', edge.path);
    }
}
// Render the selected graph and attach measurement and highlighting behavior.
function renderArchitecture(project) {
    const graph = getSelectedArchitecture();
    requireElement('#view').innerHTML = renderArchitectureView(project, graph, {
        projectUrl,
        actionsBusy: isAnalysisBusy(),
    });
    if (graph)
        observeGraph(graph);
}
// Measure and highlight graph connections within the active view.
function observeGraph(graph) {
    const view = requireElement('#view');
    const canvas = requireElement('.graph-canvas', view);
    diagramObserver = new ResizeObserver(
    // Redraw against the mounted cards after layout or resize.
    () => drawGraphEdges(canvas, graph));
    diagramObserver.observe(canvas);
    for (const target of view.querySelectorAll('.graph-node, [data-edge]')) {
        for (const event of ['mouseenter', 'mouseleave', 'focusin', 'focusout'])
            // Update connection highlighting when hover or keyboard focus changes.
            target.addEventListener(event, () => highlightGraphEdges(graph));
    }
}
// Highlight connections belonging to active components or connection rows.
function highlightGraphEdges(graph) {
    const active = new Set(graph.nodes
        .filter(
    // Select components currently hovered or focused.
    (node) => document.getElementById(`graph-node-${node.id}`)?.matches(':hover, :focus-within'))
        .map(
    // Collect the identifiers of active components.
    (node) => node.id));
    let highlighted = false;
    // Update each connection's active state and track whether any are highlighted.
    graph.edges.forEach((edge, index) => {
        const enabled = active.has(edge.from) ||
            active.has(edge.to) ||
            Boolean(findElement(`[data-edge="${index}"]:is(:hover, :focus-within)`));
        document.getElementById(`graph-edge-${index}`)?.classList.toggle('highlight-edge', enabled);
        highlighted ||= enabled;
    });
    findElement('.graph-canvas')?.classList.toggle('is-highlighting', highlighted);
}
// Resolve the Classes catalog selected by the current tab URL.
function getSelectedClassesAnalysis() {
    const analyses = data?.classAnalyses || [];
    return analyses.find(
    // Keep separate saved catalogs addressable by ID.
    (analysis) => analysis.id === currentRoute().selection) ?? analyses[0];
}
// Show the starting catalog or attach graph behavior to the edited diagram.
function renderClasses(project) {
    const analysis = getSelectedClassesAnalysis();
    const graph = analysis && getClassDiagram(analysis);
    const showCatalog = openClassCatalogId === analysis?.id;
    requireElement('#view').innerHTML = renderClassesView(project, analysis, graph, showCatalog, {
        projectUrl, actionsBusy: isAnalysisBusy(),
    });
    if (graph?.nodes.length && !showCatalog)
        observeGraph(graph);
}
// Capture the open disclosures and scroll position for a class visit.
function captureClassDetailsVisit(id, body) {
    const expanded = new Set();
    const disclosures = body.querySelectorAll('[data-class-connection-details][aria-expanded="true"]');
    for (const disclosure of disclosures) {
        const relationshipId = disclosure.dataset.classConnectionDetails;
        if (relationshipId)
            expanded.add(relationshipId);
    }
    return { id, expanded, scrollTop: body.scrollTop };
}
// Resolve the relationship and direction used when navigating between two classes.
function resolveClassConnection(analysis, currentId, nextId, connectionId) {
    const relationship = analysis.relationships.find(
    // Match the clicked relationship ID first, or fall back to any link between the pair.
    (item) => connectionId
        ? item.id === connectionId
        : (item.from === currentId && item.to === nextId) ||
            (item.from === nextId && item.to === currentId));
    if (!relationship)
        return undefined;
    return { kind: relationship.kind, reversed: relationship.from !== currentId };
}
// Open a class's relationships and remember visits made within this dialog.
function openClassDetails(id, { focusConnectionPin, backVisit, connectionId } = {}) {
    if (currentRoute().tab !== 'classes')
        return;
    const analysis = getSelectedClassesAnalysis();
    const entry = analysis?.classes.find(
    // Resolve cards and relationship links against the selected catalog.
    (item) => item.id === id);
    if (!analysis || !entry)
        return;
    const dialog = requireElement('#class-details-dialog');
    const body = requireElement('#class-details-body');
    const route = currentRouteLocation();
    const currentId = dialog.open && dialog.dataset.route === route &&
        dialog.dataset.analysisId === analysis.id ? dialog.dataset.classId : undefined;
    let visit = backVisit;
    if (!currentId)
        classDetailsHistory.length = 0;
    else if (!backVisit) {
        // Refreshes preserve the current view without becoming a separate visit.
        const current = captureClassDetailsVisit(currentId, body);
        if (currentId === entry.id)
            visit = current;
        else {
            current.connection = resolveClassConnection(analysis, currentId, entry.id, connectionId);
            classDetailsHistory.push(current);
        }
    }
    const graph = getClassDiagram(analysis);
    const busy = isAnalysisBusy();
    const classesById = new Map(analysis.classes.map(
    // Resolve visited class IDs to their display names in the trail.
    (item) => [item.id, item.name]));
    const trail = classDetailsHistory.map(
    // Preserve the connection taken out of each previously visited class.
    (item) => ({
        id: item.id,
        name: classesById.get(item.id) ?? item.id,
        connection: item.connection,
    }));
    dialog.dataset.route = route;
    dialog.dataset.analysisId = analysis.id;
    dialog.dataset.classId = entry.id;
    const trailElement = requireElement('#class-details-trail');
    trailElement.innerHTML = renderClassDetailsTrail(trail);
    trailElement.hidden = trail.length === 0;
    requireElement('#class-details-title').textContent = entry.name;
    requireElement('#class-diagram-error').textContent = '';
    const actions = requireElement('#class-details-actions');
    actions.innerHTML = renderClassDetailsActions(entry, graph, busy, classDetailsHistory.length > 0);
    body.innerHTML = renderClassDetails(analysis, entry, graph, busy, visit);
    body.scrollTop = visit?.scrollTop ?? 0;
    if (IS_DEMO)
        updateDemoSourceControls(dialog);
    if (dialog.open) {
        const pin = focusConnectionPin && findElement(`[data-class-connection-pin="${CSS.escape(focusConnectionPin)}"]`, body);
        const back = backVisit && findElement(CLASS_DETAILS_BACK, actions);
        const returnLink = backVisit && currentId && findElement(`[data-class-id="${CSS.escape(currentId)}"]`, body);
        const focusTarget = pin || back || returnLink ||
            requireElement('#close-class-details');
        focusTarget.focus({ preventScroll: true });
    }
    else
        dialog.showModal();
}
// Jump back to a previously visited class in this dialog's history trail.
function jumpToClassDetailsVisit(index) {
    const dialog = requireElement('#class-details-dialog');
    if (!dialog.open || dialog.dataset.route !== currentRouteLocation() ||
        dialog.dataset.analysisId !== getSelectedClassesAnalysis()?.id)
        return;
    if (!Number.isInteger(index) || index < 0 || index >= classDetailsHistory.length)
        return;
    const backVisit = classDetailsHistory[index];
    classDetailsHistory.length = index;
    openClassDetails(backVisit.id, { backVisit });
}
// Scan one source file via the server API, or reuse the bundled snapshot in demo mode.
async function fetchClassFileCodeScan(projectId, path) {
    if (IS_DEMO) {
        const file = data?.codeScan?.directories.flatMap(
        // Collect scanned files from the static snapshot.
        (directory) => directory.files).find(
        // Locate the class's source file in the snapshot inventory.
        (candidate) => candidate.path === path);
        return file
            ? { path, scan: file }
            : { path, error: 'Code Scan is not available for this file in demo mode.' };
    }
    try {
        const scan = await fetchJson(projectApiUrl(`code-scan?path=${encodeURIComponent(path)}`, projectId));
        return { path, scan };
    }
    catch (error) {
        return { path, error: errorMessage(error) };
    }
}
// Open the Code Scan modal above class details to inspect the class definition and methods.
async function openClassCodeScan(id) {
    const { id: projectId, tab } = currentRoute();
    const analysis = getSelectedClassesAnalysis();
    const entry = analysis?.classes.find(
    // Resolve the selected class against the active catalog.
    (item) => item.id === id);
    if (!projectId || tab !== 'classes' || !analysis || !entry)
        return;
    const dialog = requireElement('#class-code-scan-dialog');
    const body = requireElement('#class-code-scan-body');
    const route = currentRouteLocation();
    const requestId = ++classCodeScanRequest;
    dialog.dataset.route = route;
    dialog.dataset.analysisId = analysis.id;
    dialog.dataset.classId = entry.id;
    requireElement('#class-code-scan-title').textContent = entry.name;
    body.innerHTML = '<div class="loading"><span class="loading-dot"></span>Scanning class…</div>';
    body.scrollTop = 0;
    if (!dialog.open)
        dialog.showModal();
    const paths = [...new Set(entry.sources.map(
        // Deduplicate source file paths when a class has multiple citations in one file.
        (source) => source.path))];
    const files = await Promise.all(paths.map(
    // Scan each cited file in parallel using the server's CodeScanner.
    (path) => fetchClassFileCodeScan(projectId, path)));
    if (requestId !== classCodeScanRequest || !dialog.open ||
        dialog.dataset.route !== currentRouteLocation())
        return;
    body.innerHTML = renderClassCodeScan(entry, files);
    if (IS_DEMO)
        updateDemoSourceControls(dialog);
}
// Show the clicked graph arrow's description, UML kind, sources, and remove control.
function openClassConnectionDetails(relationshipId) {
    if (currentRoute().tab !== 'classes' || !relationshipId)
        return;
    const analysis = getSelectedClassesAnalysis();
    if (!analysis)
        return;
    const graph = getClassDiagram(analysis);
    const relationship = graph.edges.find(
    // Resolve only connections currently drawn in the active class diagram.
    (edge) => edge.id === relationshipId);
    if (!relationship)
        return;
    const names = new Map(analysis.classes.map(
    // Resolve endpoint identifiers to readable class names for the dialog title.
    (entry) => [entry.id, entry.name]));
    const fromName = names.get(relationship.from) ?? relationship.from;
    const toName = names.get(relationship.to) ?? relationship.to;
    const dialog = requireElement('#class-connection-dialog');
    const title = requireElement('#class-connection-title');
    const body = requireElement('#class-connection-body');
    dialog.dataset.route = currentRouteLocation();
    dialog.dataset.analysisId = analysis.id;
    dialog.dataset.relationshipId = relationship.id;
    title.innerHTML = renderClassConnectionTitle(fromName, toName, relationship.kind);
    requireElement('#class-connection-error').textContent = '';
    body.innerHTML = renderClassConnectionDetails(relationship);
    body.scrollTop = 0;
    requireElement('#class-connection-actions').innerHTML = renderClassConnectionActions(relationship, isAnalysisBusy());
    if (IS_DEMO)
        updateDemoSourceControls(dialog);
    if (!dialog.open)
        dialog.showModal();
    title.scrollLeft = 0;
}
// Show the notation guide above the diagram or the already open class details dialog.
function openClassRelationshipHelp(kind) {
    if (currentRoute().tab !== 'classes')
        return;
    const dialog = requireElement('#class-relationship-dialog');
    const markup = renderClassRelationshipHelp(kind);
    if (!markup || dialog.open)
        return;
    dialog.dataset.route = currentRouteLocation();
    dialog.innerHTML = markup;
    dialog.showModal();
}
// Browse a saved catalog while retaining the current diagram.
function toggleClassCatalog() {
    const analysis = getSelectedClassesAnalysis();
    if (!analysis || currentRoute().tab !== 'classes')
        return;
    openClassCatalogId = analysis.id === openClassCatalogId ? undefined : analysis.id;
    render();
    findElement('[data-toggle-class-catalog]')?.focus({ preventScroll: true });
}
// Save one diagram action and redraw it only for the project and result that initiated it.
async function editClassDiagram(action, targetId, connectionId) {
    const { id, tab } = currentRoute();
    const analysis = getSelectedClassesAnalysis();
    if (!id || tab !== 'classes' || !analysis || data?.id !== id || isAnalysisBusy() ||
        deletingProject || blockDemoAction())
        return;
    const route = currentRouteLocation();
    if (action === 'reset') {
        const confirmed = await showActionConfirmation({
            title: 'Reset diagram?',
            description: 'This clears all pins and diagram edits and returns you to the class catalog.',
            confirmLabel: 'Reset diagram',
            cancelLabel: 'Cancel',
        });
        if (!confirmed || currentRouteLocation() !== route || data?.id !== id ||
            getSelectedClassesAnalysis()?.id !== analysis.id || isAnalysisBusy() || deletingProject)
            return;
    }
    const dialog = requireElement('#class-details-dialog');
    const connectionDialog = requireElement('#class-connection-dialog');
    const detailsClassId = dialog.open ? dialog.dataset.classId : undefined;
    // Keep the dialog open when a connection row changes diagram membership.
    const keepClassDetails = Boolean(detailsClassId && connectionId);
    const buttons = document.querySelectorAll('[data-class-action]:enabled');
    for (const button of buttons)
        button.disabled = true;
    requireElement('#class-diagram-error').textContent = '';
    requireElement('#class-connection-error').textContent = '';
    analysisActionPending = true;
    let saved = false;
    try {
        const path = `classes/${encodeURIComponent(analysis.id)}/diagram`;
        const { diagram } = await postJson(projectApiUrl(path, id), { action, targetId });
        if (data?.id !== id || currentRoute().id !== id)
            return;
        const current = data.classAnalyses.find(
        // Apply the edit even if the user switched views while its request was pending.
        (entry) => entry.id === analysis.id);
        if (current)
            current.diagram = diagram ?? undefined;
        if (currentRouteLocation() === route) {
            if (action === 'pin' || action === 'reset')
                openClassCatalogId = undefined;
            if (!keepClassDetails)
                dialog.close();
            connectionDialog.close();
        }
        saved = true;
        await loadCurrentProject({ quiet: true });
    }
    catch (error) {
        if (currentRouteLocation() !== route)
            return;
        if (connectionDialog.open)
            requireElement('#class-connection-error').textContent = errorMessage(error);
        else if (dialog.open)
            requireElement('#class-diagram-error').textContent = errorMessage(error);
        else
            showError(errorMessage(error));
    }
    finally {
        analysisActionPending = false;
        for (const button of buttons)
            button.disabled = isAnalysisBusy();
        if (saved && currentRoute().id === id) {
            render();
            if (currentRouteLocation() === route) {
                if (keepClassDetails && dialog.open) {
                    const focus = dialog.dataset.classId === detailsClassId ? connectionId : undefined;
                    openClassDetails(dialog.dataset.classId, { focusConnectionPin: focus });
                }
                else {
                    const pin = action === 'pin' && targetId
                        ? findElement(`#graph-node-${CSS.escape(targetId)}`) : undefined;
                    (pin || findElement('#class-diagram-title, #class-catalog-title'))?.focus();
                }
            }
        }
    }
}
// Open the selected component's details and related connections.
function openNodeDetails(id) {
    if (deletingNode)
        return;
    const graph = getSelectedArchitecture();
    const node = graph?.nodes.find(
    // Find the component requested by the card or connection control.
    (entry) => entry.id === id);
    if (!graph || !node || !data)
        return;
    const dialog = requireElement('#node-dialog');
    if (dialog.open)
        dialog.close();
    dialog.dataset.project = data.id;
    dialog.dataset.graph = graph.id;
    dialog.dataset.nodeId = node.id;
    requireElement('#node-delete-error').textContent = '';
    requireElement('#delete-node').disabled = isActiveJob(data.job);
    requireElement('#delete-node').textContent = 'Delete node';
    requireElement('#node-kind').textContent = node.kind;
    requireElement('#node-title').textContent = node.title;
    requireElement('#node-body').innerHTML = renderNodeDetails(graph, node);
    if (IS_DEMO)
        updateDemoSourceControls(dialog);
    requireElement('#node-body').scrollTop = 0;
    dialog.showModal();
}
// Confirm and delete the selected diagram node while guarding against stale UI state.
async function deleteCurrentNode() {
    const details = requireElement('#node-dialog'), confirmation = requireElement('#delete-node-dialog');
    if (deletingNode || confirmation.open || !details.open)
        return;
    const graph = getSelectedArchitecture();
    const node = graph?.nodes.find(
    // Find the component still selected in the details dialog.
    (entry) => entry.id === details.dataset.nodeId);
    if (!graph || !node || !data)
        return;
    const projectId = data.id, diagramId = graph.id;
    const connections = graph.edges.filter(
    // Count the connections that deletion would remove.
    (edge) => edge.from === node.id || edge.to === node.id).length;
    const connectionLabel = connections === 1 ? 'its connection' : `its ${connections} connections`;
    const lastNodeNotice = graph.nodes.length === 1 ? ' This is the last node, so the diagram will be empty.' : '';
    requireElement('#delete-node-description').textContent =
        `Delete “${node.title}”${connections ? ` and ${connectionLabel}` : ''}` +
            ` from “${graph.title}”?${lastNodeNotice}`;
    confirmation.returnValue = '';
    const confirmed = await new Promise(
    // Wait for the deletion confirmation dialog to close.
    (resolve) => {
        // Resolve deletion confirmation only for an explicit yes response.
        confirmation.addEventListener('close', () => resolve(confirmation.returnValue === 'yes'), {
            once: true,
        });
        confirmation.showModal();
    });
    if (!confirmed ||
        !details.open ||
        data?.id !== projectId ||
        details.dataset.graph !== diagramId ||
        details.dataset.nodeId !== node.id)
        return;
    deletingNode = true;
    requireElement('#delete-node').disabled = true;
    requireElement('#delete-node').textContent = 'Deleting…';
    requireElement('#node-delete-error').textContent = '';
    const links = details.querySelectorAll('.node-connection');
    for (const link of links)
        link.disabled = true;
    try {
        const graphUrl = `/api/projects/${projectId}/architecture/${encodeURIComponent(diagramId)}`;
        await postJson(`${graphUrl}/nodes/${encodeURIComponent(node.id)}/delete`);
        if (data?.id === projectId) {
            details.close();
            await loadCurrentProject();
        }
    }
    catch (error) {
        if (details.open && details.dataset.project === projectId && details.dataset.nodeId === node.id)
            requireElement('#node-delete-error').textContent = errorMessage(error);
        else
            showError(errorMessage(error));
    }
    finally {
        deletingNode = false;
        requireElement('#delete-node').disabled = isActiveJob(data?.job);
        requireElement('#delete-node').textContent = 'Delete node';
        for (const link of details.querySelectorAll('.node-connection'))
            link.disabled = false;
    }
}
// Show saved results in analysis date order.
function renderAllAnalyses(project) {
    requireElement('#view').innerHTML = renderAllAnalysesView(project, projectUrl);
}
// Highlight and reveal a result while the search field keeps keyboard focus.
function highlightSavedAnalysis(link) {
    if (highlightedSavedAnalysis === link)
        return;
    highlightedSavedAnalysis?.setAttribute('aria-selected', 'false');
    highlightedSavedAnalysis = link;
    if (!link) {
        savedAnalysesSearch.removeAttribute('aria-activedescendant');
        return;
    }
    link.setAttribute('aria-selected', 'true');
    savedAnalysesSearch.setAttribute('aria-activedescendant', link.id);
    link.scrollIntoView({ block: 'nearest', inline: 'nearest' });
}
// Filter available Saved destinations and highlight the matching word prefixes.
function filterSavedAnalyses(counts = data && getProjectTabCounts(data)) {
    if (!counts)
        return;
    const query = savedAnalysesSearch.value.trim();
    let hasMatch = false;
    for (const [name, link] of projectTabLinks) {
        if (name === 'new-analysis')
            continue;
        const label = requireElement('[data-saved-label]', link);
        const matchingLabel = renderSavedAnalysisLabel(label.dataset.savedLabel ?? '', query);
        const visible = Object.hasOwn(counts, name) && matchingLabel !== null;
        if (!visible && link === document.activeElement)
            savedAnalysesTrigger.focus({ preventScroll: true });
        if (visible && label.innerHTML !== matchingLabel)
            label.innerHTML = matchingLabel;
        link.hidden = !visible;
        hasMatch ||= visible;
    }
    if (highlightedSavedAnalysis?.hidden)
        highlightSavedAnalysis(null);
    savedAnalysesResults.hidden = !hasMatch;
    const emptyMessage = query ? 'No matching types' : 'No saved analyses yet';
    if (savedAnalysesEmpty.textContent !== emptyMessage)
        savedAnalysesEmpty.textContent = emptyMessage;
    savedAnalysesEmpty.hidden = query ? hasMatch : Boolean(counts.all);
}
// Keep project links, saved counts, and the active route in sync as results appear or disappear.
function updateProjectTabs(counts) {
    let { tab } = currentRoute();
    const missingTab = !Object.hasOwn(counts, tab);
    if (missingTab) {
        tab = DEFAULT_PROJECT_TAB;
        history.replaceState(null, '', projectUrl(tab));
    }
    for (const [name, link] of projectTabLinks) {
        link.href = projectUrl(name);
        link.classList.toggle('active', tab === name);
        if (tab === name)
            link.setAttribute('aria-current', 'page');
        else
            link.removeAttribute('aria-current');
        const counter = link.querySelector('.count');
        if (counter)
            counter.textContent = String(counts[name] ?? 0);
    }
    filterSavedAnalyses(counts);
    const total = counts.all ?? 0;
    requireElement('#saved-analyses-count').textContent = String(total);
    const currentLabel = isAnalysisKind(tab) ? ANALYSIS_TYPES[tab].label : {
        'code-scan': 'Code Scan', 'new-analysis': '', all: 'All analyses',
    }[tab];
    const countLabel = `${total} ${total === 1 ? 'analysis' : 'analyses'}`;
    const currentView = currentLabel ? `, current view: ${currentLabel}` : '';
    savedAnalysesTrigger.classList.toggle('active', Boolean(currentLabel));
    savedAnalysesTrigger.setAttribute('aria-label', `Saved, ${countLabel}${currentView}`);
    projectTabBar.hidden = false;
    if (missingTab)
        savedAnalysesTrigger.focus({ preventScroll: true });
    return tab;
}
// Render the current project view and close dialogs tied to an obsolete selection.
function render() {
    if (!data || currentRoute().id !== data.id)
        return;
    disposeSequenceZoom?.();
    disposeSequenceZoom = undefined;
    diagramObserver?.disconnect();
    diagramObserver = undefined;
    const counts = getProjectTabCounts(data);
    const tab = updateProjectTabs(counts);
    if (!IS_DEMO && !canRenderProjectTab(data, tab))
        return;
    if (newAnalysisDialog.open && newAnalysisDialog.dataset.route !== currentRouteLocation())
        newAnalysisDialog.close();
    const changesDialog = requireElement('#analysis-changes-dialog');
    if (analysisPromptsDialog.open) {
        if (analysisPromptsDialog.dataset.route === currentRouteLocation())
            showAnalysisPrompts(analysisPromptsDialog.dataset.analysis);
        else
            analysisPromptsDialog.close();
    }
    if (changesDialog.open && changesDialog.dataset.route !== currentRouteLocation())
        changesDialog.close();
    const sequenceDialog = requireElement('#sequence-details-dialog');
    if (sequenceDialog.open && sequenceDialog.dataset.route !== currentRouteLocation()) {
        requireElement('#source-dialog').close();
        sequenceDialog.close();
    }
    const nounDialog = requireElement('#noun-details-dialog');
    const nounsAnalysis = getSelectedNounsAnalysis();
    if (nounDialog.open &&
        (nounDialog.dataset.route !== currentRouteLocation() ||
            nounDialog.dataset.analysis !== nounsAnalysis?.id ||
            !nounsAnalysis?.nouns.some(
            // Close details when the selected concept no longer belongs to this result.
            (noun) => noun.id === nounDialog.dataset.nounId))) {
        requireElement('#source-dialog').close();
        nounDialog.close();
    }
    if (diskLayoutPathDialog.open &&
        (tab !== 'disk-layout' ||
            diskLayoutPathDialog.dataset.route !== currentRouteLocation() ||
            diskLayoutPathDialog.dataset.analysis !== getSelectedDiskLayout()?.id)) {
        requireElement('#source-dialog').close();
        diskLayoutPathDialog.close();
    }
    const nodeDialog = requireElement('#node-dialog');
    const relationshipDialog = requireElement('#class-relationship-dialog');
    if (relationshipDialog.open && (tab !== 'classes' ||
        relationshipDialog.dataset.route !== currentRouteLocation()))
        relationshipDialog.close();
    const selectedClasses = getSelectedClassesAnalysis();
    const classConnectionDialog = requireElement('#class-connection-dialog');
    if (classConnectionDialog.open &&
        (tab !== 'classes' ||
            classConnectionDialog.dataset.route !== currentRouteLocation() ||
            classConnectionDialog.dataset.analysisId !== selectedClasses?.id ||
            openClassCatalogId === selectedClasses?.id ||
            !selectedClasses ||
            !getClassDiagram(selectedClasses).edges.some(
            // Close connection details if the inspected edge is no longer on this diagram.
            (edge) => edge.id === classConnectionDialog.dataset.relationshipId))) {
        relationshipDialog.close();
        requireElement('#source-dialog').close();
        classConnectionDialog.close();
    }
    const classCodeScanDialog = requireElement('#class-code-scan-dialog');
    if (classCodeScanDialog.open && (tab !== 'classes' ||
        classCodeScanDialog.dataset.route !== currentRouteLocation() ||
        classCodeScanDialog.dataset.analysisId !== getSelectedClassesAnalysis()?.id))
        classCodeScanDialog.close();
    const classDialog = requireElement('#class-details-dialog');
    if (classDialog.open && (tab !== 'classes' ||
        classDialog.dataset.route !== currentRouteLocation() ||
        classDialog.dataset.analysisId !== getSelectedClassesAnalysis()?.id)) {
        requireElement('#source-dialog').close();
        classDialog.close();
    }
    const modificationDialog = requireElement('#modify-analysis-dialog');
    if (modificationDialog.open && modificationDialog.dataset.route !== currentRouteLocation())
        modificationDialog.close('cancel');
    if (nodeDialog.open &&
        (tab !== 'architecture' ||
            nodeDialog.dataset.project !== data.id ||
            nodeDialog.dataset.graph !== getSelectedArchitecture()?.id)) {
        requireElement('#delete-node-dialog').close('no');
        requireElement('#source-dialog').close();
        nodeDialog.close();
    }
    if (tab === 'new-analysis')
        requireElement('#view').innerHTML = renderNewAnalysisView(counts, isAnalysisBusy());
    else if (tab === 'flows')
        renderFlows(data);
    else if (tab === 'architecture')
        renderArchitecture(data);
    else if (tab === 'classes')
        renderClasses(data);
    else if (tab === 'areas')
        renderAreas(data);
    else if (tab === 'nouns')
        renderNouns(data);
    else if (tab === 'endpoints')
        renderEndpoints(data);
    else if (tab === 'json-schemas')
        renderJsonSchemas(data);
    else if (tab === 'disk-layout')
        renderDiskLayout(data);
    else if (tab === 'database')
        renderDatabase(data);
    else if (tab === 'sequences')
        renderSequences(data);
    else if (tab === 'presentations')
        renderPresentations(data);
    else if (tab === 'code-scan')
        renderCodeScanView(data);
    else if (tab === 'all')
        renderAllAnalyses(data);
    else
        renderDirectories(data);
    if (IS_DEMO && tab !== 'code-scan')
        updateDemoSourceControls(requireElement('#view'));
    ask.refresh();
}
// Stop a local operation at its point of execution while keeping the visitor's form open.
function blockDemoAction() {
    if (!IS_DEMO)
        return false;
    requireElement('#demo-notice-dialog').showModal();
    return true;
}
// Fetch JSON and surface API errors as readable exceptions.
async function fetchJson(url, options) {
    if (IS_DEMO) {
        const asset = url === DEMO_SNAPSHOT_URL || /^\.\/sources\/[a-f0-9]{64}\.json$/.test(url);
        if (!asset || options)
            throw new Error('Available in the local app.');
    }
    const response = await fetch(url, options);
    if (IS_DEMO && !response.ok)
        throw new Error('Could not load the exported file.');
    const body = await response.json();
    if (!response.ok) {
        const message = body && typeof body === 'object' && 'error' in body ? body.error : null;
        throw new Error(typeof message === 'string' && message ? message : 'Could not load the project.');
    }
    return body;
}
// Send a JSON mutation request through the shared response handler.
const postJson = (url, body = {}) => fetchJson(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
});
// Build an API URL for the current project and optional action.
const projectApiUrl = (action = '', id = data?.id) => `/api/projects/${id}${action ? `/${action}` : ''}`;
// Show a request error in the project notice area.
function showError(message) {
    requireElement('#notice').innerHTML = /* HTML */ `
    <div class="warning">${escape(message)}</div>
  `;
}
// Use registry progress for the selected project while its source scan is loading.
function currentJobProject() {
    const { id } = currentRoute();
    if (data?.id === id)
        return data;
    // The registry includes the latest job even before the full workspace is available.
    return projects.find((project) => project.id === id);
}
// Tick only the elapsed label so the progress list and analysis view stay in place.
function updateJobElapsedTime() {
    const timer = requireElement('#job-elapsed-time');
    if (timer)
        timer.textContent = formatJobElapsed(currentJobProject()?.job);
}
// Close a finished job's panel without changing its results or saved progress history.
function dismissJobProgress() {
    const project = currentJobProject();
    if (!project || !jobDismissals.dismiss(project.id, project.job))
        return;
    renderJob();
    const nextControl = requireElement('.analysis-actions > summary') || requireElement('#project-actions > summary');
    nextControl?.focus({ preventScroll: true });
}
// Display the selected stage's prompt or readable JSON schema as plain text.
function renderSelectedJobPrompt() {
    const stage = requireElement('#job-prompt-stage').value;
    const prompt = jobPromptFiles.find(
    // Match the user's stage selection to the saved input.
    (entry) => entry.stage === stage);
    if (!prompt)
        return;
    const schemaSelected = jobInputKind === 'schema';
    const input = schemaSelected ? prompt.schema : prompt;
    requireElement('#job-input-prompt').setAttribute('aria-pressed', String(!schemaSelected));
    requireElement('#job-input-schema').setAttribute('aria-pressed', String(schemaSelected));
    requireElement('#job-input-label').textContent = schemaSelected
        ? 'Saved output schema'
        : 'Saved prompt';
    requireElement('#job-prompt-path').textContent = input?.path || '';
    let content = input?.content ?? 'No saved output schema is available for this stage.';
    if (schemaSelected && input) {
        try {
            content = JSON.stringify(JSON.parse(content), null, 2);
        }
        catch {
            // Keep damaged or legacy files inspectable instead of hiding their contents.
        }
    }
    const preview = requireElement('#job-prompt-text');
    preview.setAttribute('aria-label', schemaSelected ? 'Output schema supplied to the assistant'
        : 'Exact prompt sent to the assistant');
    if (preview.textContent !== content)
        preview.textContent = content;
}
// Refresh available prompts while the job advances, preserving the selected stage.
async function loadJobPrompts() {
    const dialog = requireElement('#job-prompts-dialog');
    const request = ++jobPromptRequest;
    const { projectId, jobId } = dialog.dataset;
    try {
        const result = await fetchJson(`/api/projects/${projectId}/jobs/${jobId}/prompts`);
        if (request !== jobPromptRequest || !dialog.open)
            return;
        jobPromptFiles = result.prompts;
        const status = requireElement('#job-prompts-status');
        status.hidden = result.prompts.length > 0;
        requireElement('#job-prompts-content').hidden = !result.prompts.length;
        if (!result.prompts.length) {
            const pending = isActiveJob(currentJobProject()?.job);
            const message = pending
                ? 'The prompt will appear when the analysis stage starts.'
                : 'No saved prompt is available for this job.';
            status.textContent = `${message} Job files: ${result.directory}`;
            return;
        }
        const stage = requireElement('#job-prompt-stage');
        const options = result.prompts
            .map(
        // Name each generated stage using the progress panel's labels.
        (prompt) => /* HTML */ `
          <option value="${escape(prompt.stage)}">
            ${escape(JOB_TYPE_LABELS[prompt.stage] || prompt.stage)}
          </option>
        `)
            .join('');
        if (stage.innerHTML !== options) {
            const selected = stage.value;
            stage.innerHTML = options;
            stage.value = result.prompts.some(
            // Keep a manually selected earlier stage available as later stages start.
            (prompt) => prompt.stage === selected)
                ? selected
                : result.prompts.at(-1)?.stage ?? '';
        }
        renderSelectedJobPrompt();
    }
    catch (error) {
        if (request !== jobPromptRequest || !dialog.open)
            return;
        requireElement('#job-prompts-status').hidden = false;
        requireElement('#job-prompts-status').textContent = errorMessage(error);
    }
}
// Open the current job's exact input and its saved file location.
function openJobPrompts() {
    const project = currentJobProject();
    if (!project?.job)
        return;
    const dialog = requireElement('#job-prompts-dialog');
    dialog.dataset.projectId = project.id;
    dialog.dataset.jobId = project.job.id;
    requireElement('#job-prompts-status').textContent = 'Loading prompt…';
    requireElement('#job-prompts-status').hidden = false;
    requireElement('#job-prompts-content').hidden = true;
    requireElement('#job-prompt-stage').innerHTML = '';
    requireElement('#job-prompt-text').textContent = '';
    jobPromptFiles = [];
    jobInputKind = 'prompt';
    dialog.showModal();
    loadJobPrompts();
}
// Retain finished progress until it is closed manually or five minutes have passed.
function renderJob() {
    clearInterval(jobElapsedTimer);
    clearTimeout(jobDismissalTimer);
    const panel = requireElement('#job-panel');
    const project = currentJobProject();
    const job = project?.job;
    requireElement('#last-analysis').disabled = !project || deletingProject;
    const analysisDialog = requireElement('#last-analysis-dialog');
    if (analysisDialog.open) {
        if (project && analysisDialog.dataset.projectId === project.id)
            updateLastAnalysisDialog(project);
        else
            analysisDialog.close();
    }
    const promptDialog = requireElement('#job-prompts-dialog');
    if (promptDialog.open) {
        if (promptDialog.dataset.projectId !== project?.id || promptDialog.dataset.jobId !== job?.id)
            promptDialog.close();
        else
            loadJobPrompts();
    }
    if (!project || !job || job.kind === 'index' || jobDismissals.isDismissed(project.id, job)) {
        panel.innerHTML = '';
        delete panel.dataset.signature;
        delete panel.dataset.jobId;
        delete panel.dataset.latestMessage;
        return;
    }
    const busy = isActiveJob(job);
    const completed = job.status === 'completed';
    const messages = getJobMessages(job);
    const resultLinks = getJobAnalysisTargets(project).map(
    // Open the active analysis view or its saved result from any other tab.
    (target) => ({
        href: projectUrl(target.tab, target.selection, project.id),
        label: target.label,
    }));
    const signature = JSON.stringify([
        project.id,
        job.id,
        job.kind,
        job.assistant,
        job.status,
        job.stage,
        job.startedAt,
        job.finishedAt,
        messages,
        job.coverage,
        resultLinks,
    ]);
    // Polling unchanged progress must not replay the incoming-message animation.
    if (!panel.firstElementChild || panel.dataset.signature !== signature) {
        const newMessage = panel.dataset.jobId === job.id && panel.dataset.latestMessage !== messages.at(-1)?.message;
        panel.innerHTML = renderJobProgress(job, {
            busy,
            completed,
            messages,
            newMessage,
            jobTypeLabels: JOB_TYPE_LABELS,
            resultLinks,
            actionsOpen: panel.dataset.jobId === job.id &&
                Boolean(panel.querySelector('.job-actions[open]')),
        });
        panel.dataset.signature = signature;
        panel.dataset.jobId = job.id;
        panel.dataset.latestMessage = messages.at(-1)?.message || '';
    }
    updateJobElapsedTime();
    if (job.status === 'running')
        jobElapsedTimer = setInterval(updateJobElapsedTime, 1000);
    const dismissalDelay = getJobDismissalDelay(job);
    if (dismissalDelay !== null)
        jobDismissalTimer = setTimeout(renderJob, dismissalDelay);
}
// Update project metadata, action availability, and source freshness notices.
function updateHeader() {
    if (!data)
        return;
    const busy = isActiveJob(data.job);
    document.title = `${data.name} · CodeScope`;
    requireElement('#project-info-title').textContent = data.name;
    requireElement('#project-actions-name').textContent = data.name;
    requireElement('#project-path').textContent = data.root || '';
    requireElement('#project-path').title = data.root || '';
    requireElement('#project-info').disabled = deletingProject;
    requireElement('#delete-project').disabled = deletingProject;
    requireElement('#rename-project').disabled =
        deletingProject || renamingProject;
    requireElement('#delete-node').disabled = busy || deletingNode;
    requireElement('#delete-node').title = busy
        ? 'Wait for the current analysis to finish before editing this diagram.'
        : 'Delete this node and its connections from the saved diagram';
    requireElement('.brand').href = projectUrl(DEFAULT_PROJECT_TAB);
    const messages = [];
    if (data.warnings?.length)
        messages.push(data.warnings.join(' '));
    requireElement('#notice').innerHTML = messages.length
        ? /* HTML */ `
        <div class="warning">${escape(messages.join(' '))}</div>
      `
        : '';
    renderJob();
}
// Reload the registered projects and update the project picker.
async function loadProjects() {
    const sequence = loadSequence;
    const result = await fetchJson('/api/projects');
    if (sequence !== loadSequence)
        return;
    const sameOptions = projects.length > 0 && projects.length === result.projects.length &&
        result.projects.every(
        // Keep the native picker open when only job metadata changes.
        (project, index) => project.id === projects[index].id && project.name === projects[index].name);
    projects = result.projects;
    watchActiveAnalysisJobs(projects);
    if (!sameOptions)
        renderProjectPicker();
    if (currentRoute().id !== data?.id)
        renderJob();
}
// Check whether this browser can display a notification from a background tab.
function supportsDesktopNotifications() {
    return typeof window.Notification?.requestPermission === 'function';
}
// Respect the browser's current permission as well as the CodeScope preference.
function canSendAnalysisNotifications() {
    return desktopNotificationsEnabled && supportsDesktopNotifications() &&
        Notification.permission === 'granted';
}
// Follow running jobs from the project picker, even after navigating to another project.
function watchActiveAnalysisJobs(registry) {
    if (!canSendAnalysisNotifications())
        return;
    for (const { id, job } of registry) {
        if (isActiveJob(job))
            watchAnalysisJob(id, job);
    }
}
// Track a job as soon as the server accepts it, including runs that finish between polls.
function watchAnalysisJob(projectId, job) {
    if (!canSendAnalysisNotifications() || !job?.id || !Object.hasOwn(JOB_TYPE_LABELS, job.kind))
        return;
    notificationJobs.set(job.id, projectId);
    scheduleAnalysisNotificationPoll();
}
// Check the lightweight registry only while there are analysis jobs to follow.
function scheduleAnalysisNotificationPoll() {
    if (notificationPollPending || notificationPollTimer || !notificationJobs.size ||
        !canSendAnalysisNotifications())
        return;
    notificationPollTimer = setTimeout(pollAnalysisNotifications, ANALYSIS_NOTIFICATION_INTERVAL_MS);
}
// Match each watched job by ID and alert once when it completes or fails in the background.
async function pollAnalysisNotifications() {
    notificationPollTimer = undefined;
    if (!canSendAnalysisNotifications())
        return;
    notificationPollPending = true;
    const watched = new Map(notificationJobs);
    try {
        const { projects: registry } = await fetchJson('/api/projects');
        for (const [jobId, id] of watched) {
            if (!notificationJobs.has(jobId))
                continue;
            const project = registry.find(
            // A removed project or a replacement job ends this watch.
            (entry) => entry.id === id && entry.job?.id === jobId);
            if (isActiveJob(project?.job))
                continue;
            notificationJobs.delete(jobId);
            if (project?.job && ['completed', 'failed'].includes(project.job.status) &&
                !document.hasFocus())
                void showAnalysisNotification(project);
        }
        watchActiveAnalysisJobs(registry);
    }
    catch {
        // Keep pending watches for the next check if the server is temporarily unavailable.
    }
    finally {
        notificationPollPending = false;
        scheduleAnalysisNotificationPoll();
    }
}
// Prepare persistent notifications when the server and browser can serve the worker.
function getAnalysisNotificationRegistration() {
    const worker = navigator.serviceWorker;
    if (!worker || !window.ServiceWorkerRegistration?.prototype.showNotification)
        return;
    notificationRegistration ??= worker.register(ANALYSIS_NOTIFICATION_WORKER)
        .then(
    // Wait for the worker to activate before sending an alert.
    () => worker.ready)
        .catch(
    // A server started before the asset was added can still serve page-based alerts.
    (error) => console.info('Using browser notifications:', errorMessage(error)));
    return notificationRegistration;
}
// Alert the user about a finished analysis and link to its saved result.
async function showAnalysisNotification({ id, name, job }) {
    if (!job)
        return;
    const kind = JOB_TABS[job.kind] ?? job.kind;
    if (!isAnalysisKind(kind))
        return;
    const completed = job.status === 'completed';
    const tab = completed ? kind : 'new-analysis';
    const selection = completed && !['directories', 'endpoints'].includes(job.kind)
        ? job.resultId || job.analysisId || ''
        : '';
    const title = completed ? 'Analysis ready' : 'Analysis failed';
    const href = projectUrl(tab, selection, id);
    try {
        await deliverDesktopNotification(title, {
            body: `${name} · ${JOB_TYPE_LABELS[job.kind] || 'Analysis'}`,
            tag: `codescope-analysis-${job.id}`,
        }, href, { backgroundOnly: true });
    }
    catch (error) {
        console.warn('Could not show the desktop notification:', errorMessage(error));
    }
}
// Try the service worker first and fall back to a notification from the open tab.
async function deliverDesktopNotification(title, options, href, { backgroundOnly = false } = {}) {
    const registration = await getAnalysisNotificationRegistration();
    if (registration) {
        try {
            // Tabs watching the same job share a tag, so the browser can reuse its alert.
            if (backgroundOnly && (await registration.getNotifications({ tag: options.tag })).length)
                return true;
            if (!canSendAnalysisNotifications() || (backgroundOnly && document.hasFocus()))
                return false;
            await registration.showNotification(title, { ...options, data: { href } });
            return true;
        }
        catch (error) {
            console.info('Using browser notifications:', errorMessage(error));
        }
    }
    if (!canSendAnalysisNotifications() || (backgroundOnly && document.hasFocus()))
        return false;
    const alert = new Notification(title, { ...options, requireInteraction: true });
    // Bring the existing tab forward and open the result when the alert has one.
    alert.addEventListener('click', () => {
        window.focus();
        alert.close();
        if (href !== currentRouteLocation())
            void navigate(href);
    });
    return true;
}
// Populate the project picker from the current registry or the exported project.
function renderProjectPicker() {
    requireElement('#project-picker').innerHTML = projects.length
        ? projects
            .map(
        // Render a registered project as a picker option.
        (project) => /* HTML */ `
            <option value="${project.id}">${escape(project.name)}</option>
          `)
            .join('')
        : /* HTML */ `
        <option value="">No projects yet</option>
      `;
    requireElement('#project-picker').disabled =
        projects.length < (IS_DEMO ? 2 : 1);
    requireElement('#project-actions').hidden = !projects.length;
    const { id } = currentRoute();
    if (projects.length && id)
        requireElement('#project-picker').value = id;
}
// Open a newly finished analysis and keep the chooser reachable through browser Back.
function selectCompletedAnalysis(previous, project) {
    const job = project.job;
    if (job?.status !== 'completed' || job.analysisId)
        return;
    if (previous?.id !== project.id || previous.job?.id !== job.id ||
        !isActiveJob(previous.job))
        return;
    const [target] = getJobAnalysisTargets(project);
    if (!target)
        return;
    const { tab } = currentRoute();
    const url = projectUrl(target.tab, target.selection);
    if (tab === 'new-analysis' && !newAnalysisDialog.open)
        history.pushState(null, '', url);
    else if (tab === target.tab)
        history.replaceState(null, '', url);
}
// Show and poll scan progress only if the inventory is still loading after one second.
function scheduleScanProgress(id, initial, signal) {
    const panel = requireElement('#scan-panel');
    // Keep the last known count if a progress request fails while the inventory is loading.
    async function pollScanProgress() {
        try {
            const { progress } = await fetchJson(projectApiUrl('scan-progress', id), { signal });
            if (!signal.aborted && progress) {
                const { processed, total } = progress;
                const bar = requireElement('progress', panel);
                const label = requireElement('[role="status"]', panel);
                bar.max = total || 1;
                bar.value = processed;
                const count = `${processed.toLocaleString()} of ${total.toLocaleString()} files scanned`;
                if (label.textContent !== count)
                    label.textContent = count;
            }
        }
        catch {
            // The inventory request reports any terminal scan error.
        }
        if (!signal.aborted)
            timer = setTimeout(pollScanProgress, SCAN_PROGRESS_INTERVAL_MS);
    }
    // Fast scans finish before either the panel or a progress request is needed.
    let timer = setTimeout(() => {
        panel.innerHTML = renderScanProgress(currentJobProject()?.name || id, initial);
        pollScanProgress();
    }, SCAN_PROGRESS_DELAY_MS);
    // Remove this project's indicator before a newer request takes over the panel.
    signal.addEventListener('abort', () => {
        clearTimeout(timer);
        panel.replaceChildren();
    }, { once: true });
}
// Remove stale content and actions before displaying a different project's first scan.
function clearPreviousProject(id) {
    data = undefined;
    const name = currentJobProject()?.name || id;
    directoryNavigation = { expanded: new Set(['']), query: '' };
    scanNavigation = { expanded: new Set(['']), query: '' };
    hiddenScanLanguages.clear();
    detailState.clear();
    ++sourceRequest;
    for (const dialog of [
        'source', 'action', 'modify-analysis', 'rename-project', 'project-info', 'delete-node',
        'node', 'noun-details', 'disk-layout-path', 'sequence-details', 'class-connection',
        'analysis-changes', 'analysis-prompts', 'rename-analysis',
    ])
        requireElement(`#${dialog}-dialog`).close('cancel');
    projectTabBar.hidden = true;
    requireElement('#view').replaceChildren();
    requireElement('#notice').replaceChildren();
    requireElement('#project-actions').open = false;
    requireElement('#project-actions-name').textContent = name;
    requireElement('.brand').href = projectUrl(DEFAULT_PROJECT_TAB, '', id);
    document.title = `${name} · CodeScope`;
    for (const button of ['project-info', 'rename-project', 'delete-project'])
        requireElement(`#${button}`).disabled = true;
    ask.refresh();
}
// Check whether this response contains the inventory required by the destination tab.
function canRenderProjectTab(project, tab) {
    if (!project || !Object.hasOwn(getProjectTabCounts(project), tab))
        return false;
    if (tab === 'code-scan')
        return Boolean(project.codeScan);
    return tab !== 'directories' || Boolean(project.tree);
}
// Update only the status and evidence links so open menus, slides, and fullscreen survive.
function refreshVisibleFileCheck() {
    const controls = findElement('#view .analysis-header-controls');
    const comparison = getSelectedAnalysis()?.sourceComparison;
    if (!controls || !comparison)
        return;
    const badge = controls.querySelector('.analysis-changes');
    const focused = badge && document.activeElement === badge;
    badge?.remove();
    controls.insertAdjacentHTML('afterbegin', renderFileCheckBadge(comparison));
    if (focused)
        findElement('button.analysis-changes', controls)?.focus({ preventScroll: true });
    const notice = findElement('#view .analysis-freshness');
    if (notice)
        (notice.closest('.directory-analysis-controls') || notice).remove();
    controls.closest('.content-heading')?.insertAdjacentHTML('afterend', renderAnalysisFreshness(comparison));
    const stale = new Set(comparison.staleCitations);
    const links = document.querySelectorAll('#view [data-citation-id], dialog[open] [data-citation-id]');
    for (const link of links) {
        const changed = stale.has(link.dataset.citationId ?? '');
        link.classList.toggle('stale-source', changed);
        link.title = sourcePreviewTitle(changed);
    }
    const source = requireElement('#source-dialog');
    if (source.open && source.dataset.excerptId)
        requireElement('#source-stale-status').hidden = !stale.has(source.dataset.excerptId);
    if (comparison.available && requireElement('#analysis-changes-dialog').open)
        openAnalysisChanges();
}
// Display a project response, preserving the active view when only its source check changed.
function displayProject(next, forceRender) {
    const previous = data;
    const route = currentRouteLocation();
    data = next;
    updateHeader();
    selectCompletedAnalysis(previous, next);
    let { tab } = currentRoute();
    if (!Object.hasOwn(getProjectTabCounts(next), tab)) {
        tab = DEFAULT_PROJECT_TAB;
        history.replaceState(null, '', projectUrl(tab));
    }
    if (!canRenderProjectTab(next, tab))
        return false;
    const changed = previous?.id !== next.id || previous?.version !== next.version ||
        previous?.name !== next.name || previous?.job?.status !== next.job?.status ||
        (tab === 'directories' && previous?.treeVersion !== next.treeVersion) ||
        (tab === 'code-scan' && previous?.sourceVersion !== next.sourceVersion);
    if (forceRender || changed || route !== currentRouteLocation())
        render();
    else
        refreshVisibleFileCheck();
    return true;
}
// Fetch saved content for reading, and request the inventory only for views that use it.
function projectReadPath(tab, checkFiles) {
    if (tab === 'code-scan' || (tab === 'directories' && checkFiles))
        return '';
    if (tab === 'directories')
        return 'saved?directories=1';
    if (checkFiles && Object.hasOwn(ANALYSIS_TYPES, tab))
        return 'file-check';
    return 'saved';
}
// Complete a saved view's background check without disturbing the reader on failure.
async function loadFileCheck(id, tab, comparison, signal) {
    let checked;
    try {
        checked = await fetchJson(projectApiUrl(projectReadPath(tab, true), id), { signal });
    }
    catch (error) {
        if (signal.aborted || id !== currentRoute().id)
            return;
        if (!comparison?.pending)
            throw error;
        Object.assign(comparison, { pending: false, failed: true });
        refreshVisibleFileCheck();
        return;
    }
    if (signal.aborted || id !== currentRoute().id)
        return;
    if (!displayProject(checked, false))
        await loadCurrentProject();
}
// Render the static snapshot or load the current local project and poll active jobs.
async function loadCurrentProject({ quiet = false, initial = false, showCachedRoute = false, } = {}) {
    if (deletingProject)
        return;
    if (!quiet)
        savedAnalyses.open = false;
    if (analysisPromptsDialog.open && analysisPromptsDialog.dataset.route !== currentRouteLocation())
        analysisPromptsDialog.close();
    if (scanLanguagesDialog.open && scanLanguagesDialog.dataset.route !== currentRouteLocation())
        scanLanguagesDialog.close();
    if (newAnalysisDialog.open && newAnalysisDialog.dataset.route !== currentRouteLocation())
        newAnalysisDialog.close();
    if (renameAnalysisDialog.open && renameAnalysisDialog.dataset.route !== currentRouteLocation())
        renameAnalysisDialog.close('cancel');
    if (IS_DEMO)
        return render();
    clearTimeout(pollTimer);
    projectRequest?.abort();
    const request = new AbortController();
    projectRequest = request;
    const sequence = ++loadSequence;
    const { id, tab } = currentRoute();
    if (!id)
        return;
    const opening = id !== data?.id;
    const cachedRoute = showCachedRoute && !opening && canRenderProjectTab(data, tab);
    if (opening)
        clearPreviousProject(id);
    else if (showCachedRoute && !cachedRoute)
        requireElement('#view').replaceChildren();
    if (tab === 'code-scan' && (opening || !data?.codeScan))
        scheduleScanProgress(id, initial, request.signal);
    if (cachedRoute)
        render();
    if (!quiet) {
        requireElement('#project-picker').value = id;
        renderJob();
    }
    // Refresh picker metadata independently so a slow scan cannot hold up the progress card.
    const registryUpdate = loadProjects().catch(() => {
        // The last registry remains usable and the project response also includes its job.
    });
    try {
        const path = projectReadPath(tab, quiet);
        const next = await fetchJson(projectApiUrl(path, id), { signal: request.signal });
        if (request.signal.aborted || id !== currentRoute().id)
            return;
        try {
            localStorage.setItem('codescope-project', id);
        }
        catch {
            /* Preference storage is optional. */
        }
        if (!displayProject(next, !quiet && !cachedRoute))
            return loadCurrentProject();
        const visibleTab = currentRoute().tab;
        const comparison = getSelectedAnalysis()?.sourceComparison;
        if (path.startsWith('saved') && (comparison?.pending || visibleTab === 'directories'))
            await loadFileCheck(id, visibleTab, comparison, request.signal);
        if (request.signal.aborted || id !== currentRoute().id)
            return;
        if (isActiveJob(data?.job))
            pollTimer = setTimeout(
            // Poll an active job without rebuilding an unchanged view.
            () => loadCurrentProject({ quiet: true }), 2000);
    }
    catch (error) {
        if (sequence !== loadSequence || id !== currentRoute().id)
            return;
        showError(errorMessage(error));
        if (data?.id !== id || !canRenderProjectTab(data, currentRoute().tab))
            requireElement('#view').innerHTML = renderProjectLoadError();
        await registryUpdate;
        if (sequence !== loadSequence || id !== currentRoute().id)
            return;
        if (quiet || isActiveJob(currentJobProject()?.job))
            pollTimer = setTimeout(
            // Retry a failed background poll after a short delay.
            () => loadCurrentProject({ quiet: true }), 4000);
    }
    finally {
        request.abort();
    }
}
// Fill the shared confirmation dialog and accept only its explicit confirm button.
function showActionConfirmation({ title, description, confirmLabel, cancelLabel = 'No, go back', usage = '', result = '', confirmClass = 'button danger', }) {
    const dialog = requireElement('#action-dialog');
    if (!data || dialog.open)
        return Promise.resolve(false);
    requireElement('#action-project').textContent = data.name;
    requireElement('#action-title').textContent = title;
    requireElement('#action-description').textContent = description;
    requireElement('#cancel-action').textContent = cancelLabel;
    const usageText = requireElement('#action-usage');
    usageText.textContent = usage;
    usageText.hidden = !usage;
    const resultText = requireElement('#action-result');
    resultText.textContent = result;
    resultText.hidden = !result;
    const confirmButton = requireElement('#confirm-action');
    confirmButton.textContent = confirmLabel;
    confirmButton.className = confirmClass;
    dialog.returnValue = '';
    return new Promise(
    // Wait for the confirmation dialog to close.
    (resolve) => {
        // Cancel, Escape, and closing the backdrop all leave the action unconfirmed.
        dialog.addEventListener('close', () => resolve(dialog.returnValue === 'yes'), { once: true });
        dialog.showModal();
    });
}
// Explain the consequences of deleting the current project.
function confirmProjectDeletion() {
    if (!data)
        return Promise.resolve(false);
    return showActionConfirmation({
        title: 'Delete project?',
        description: `Delete “${data.name}” from CodeScope? This removes all saved analyses and ` +
            'debugging job history. This cannot be undone.',
        usage: 'Any queued or running analysis for this project will be stopped.',
        result: data.root ? `Your source directory stays in place: ${data.root}.`
            : 'Your source directory stays in place.',
        confirmLabel: 'Yes, delete project',
    });
}
// Resolve the selected result's title by its stable ID.
function analysisTitle(kind, id) {
    if (kind === 'directories')
        return 'Directories';
    const collection = ANALYSIS_TYPES[kind].collection;
    return ((collection ? data?.[collection] : undefined)?.find(
    // Use the captured ID so changing selection cannot delete a different result.
    (analysis) => analysis.id === id)?.title || 'this analysis');
}
// Confirm removal of one saved analysis using the shared confirmation dialog.
function confirmAnalysisDeletion(title) {
    return showActionConfirmation({
        title: 'Delete analysis?',
        description: `Delete “${title}”? This removes its saved result and cannot be undone.`,
        usage: 'Your other analyses and source files stay in place.',
        result: 'You can run a new analysis later.',
        confirmLabel: 'Delete analysis',
        confirmClass: 'button danger delete-analysis-confirm',
    });
}
// Build the endpoint for one saved analysis rather than starting a new result.
function analysisActionUrl(projectId, kind, id, action) {
    return `/api/projects/${projectId}/analyses/${kind}/${encodeURIComponent(id)}/${action}`;
}
// Restore this project's prompt and keep edits when its dialog is dismissed.
function restoreAnalysisDraft(input, id, kind) {
    const drafts = analysisDrafts.get(id) ?? new Map();
    analysisDrafts.set(id, drafts);
    input.value = drafts.get(kind) ?? '';
    // Retain the user's draft and clear errors as they edit.
    input.addEventListener('input', () => {
        drafts.set(kind, input.value);
        input.setCustomValidity('');
        requireElement('#new-analysis-error').textContent = '';
    });
}
// Start the first inventory directly or open its confirmation or the scoped prompt.
function chooseNewAnalysis(kind) {
    const { id, tab } = currentRoute();
    if (!id || !isAnalysisKind(kind) || (tab !== 'new-analysis' && tab !== kind))
        return;
    if (!data || deletingProject || isAnalysisBusy() || newAnalysisDialog.open ||
        id !== data.id)
        return;
    const type = ANALYSIS_TYPES[kind];
    if (!type.field && (!type.rerunTitle || !getProjectTabCounts(data)[kind])) {
        runAnalysisAction('run', kind);
        return;
    }
    const savedUrl = tab === 'new-analysis' ? projectUrl(kind) : undefined;
    newAnalysisForm.innerHTML = renderNewAnalysisFormContent(kind, data.name, savedUrl);
    if (type.field) {
        const input = requireElement('textarea', newAnalysisForm);
        restoreAnalysisDraft(input, id, kind);
    }
    newAnalysisDialog.dataset.route = currentRouteLocation();
    newAnalysisDialog.dataset.kind = kind;
    newAnalysisDialog.showModal();
}
// Start the requested analysis and hand the accepted job to the existing progress view.
async function submitNewAnalysis(event) {
    event.preventDefault();
    const { id } = currentRoute();
    const { kind } = newAnalysisDialog.dataset;
    if (!id || !isAnalysisKind(kind) || !newAnalysisDialog.open ||
        newAnalysisDialog.dataset.route !== currentRouteLocation() ||
        data?.id !== id || deletingProject || isAnalysisBusy())
        return;
    const input = newAnalysisForm.querySelector('textarea');
    const prompt = input?.value.trim();
    if (input?.required && !prompt) {
        input.setCustomValidity('Enter a request before starting the analysis.');
        input.reportValidity();
        return;
    }
    if (blockDemoAction())
        return;
    const button = requireElement('[type="submit"]', newAnalysisForm);
    const label = button.textContent;
    const errorNotice = requireElement('#new-analysis-error');
    errorNotice.textContent = '';
    analysisActionPending = true;
    if (input)
        input.readOnly = true;
    button.disabled = true;
    button.textContent = 'Starting…';
    try {
        const job = await postJson(projectApiUrl(kind, id), input ? { [input.name]: prompt } : {});
        watchAnalysisJob(id, job);
        analysisDrafts.get(id)?.delete(kind);
        if (data?.id !== id || currentRoute().id !== id)
            return;
        data.job = job;
        newAnalysisDialog.close();
        renderJob();
    }
    catch (error) {
        if (newAnalysisDialog.open)
            errorNotice.textContent = errorMessage(error);
        else if (currentRoute().id === id)
            showError(errorMessage(error));
        return;
    }
    finally {
        analysisActionPending = false;
        if (input)
            input.readOnly = false;
        button.disabled = false;
        button.textContent = label;
        if (data && data.id === currentRoute().id)
            render();
    }
    await loadCurrentProject();
}
// Collect a modification request while preserving an unsent draft for this result.
function promptForAnalysisModification(kind, id) {
    const dialog = requireElement('#modify-analysis-dialog');
    if (!data || dialog.open)
        return Promise.resolve(null);
    const key = `${data.id}:${kind}:${id}`;
    const input = requireElement('#modification-prompt');
    requireElement('#modify-analysis-name').textContent = analysisTitle(kind, id);
    input.value = modificationDrafts.get(key) || '';
    input.setCustomValidity('');
    dialog.returnValue = '';
    dialog.dataset.route = currentRouteLocation();
    return new Promise(
    // Resolve only an explicit submission and retain the text after cancellation.
    (resolve) => {
        // Store the draft before the next rendering can change the selected analysis.
        dialog.addEventListener('close', () => {
            modificationDrafts.set(key, input.value);
            resolve(dialog.returnValue === 'modify' ? input.value.trim() : null);
        }, { once: true });
        dialog.showModal();
    });
}
// Collect a new display title for the selected analysis.
function promptForAnalysisTitle(kind, id) {
    const input = requireElement('#analysis-title');
    input.value = analysisTitle(kind, id);
    input.maxLength = MAX_ANALYSIS_TITLE_LENGTH;
    renameAnalysisDialog.dataset.route = currentRouteLocation();
    renameAnalysisDialog.returnValue = '';
    return new Promise(
    // Read the new title only after an explicit save.
    (resolve) => {
        // Dismissal leaves the saved title alone.
        renameAnalysisDialog.addEventListener('close', () => resolve(renameAnalysisDialog.returnValue === 'save' ? input.value.trim() : null), { once: true });
        renameAnalysisDialog.showModal();
        input.select();
    });
}
// Apply one menu action and select its resulting copy or remaining analyses.
async function runAnalysisAction(action, kind, id = '') {
    if (!data ||
        data.id !== currentRoute().id ||
        analysisActionPending ||
        deletingProject ||
        isActiveJob(data.job))
        return;
    if (!['modify', 'delete'].includes(action) && blockDemoAction())
        return;
    const projectId = data.id;
    const pathname = currentRouteLocation();
    analysisActionPending = true;
    try {
        if (action === 'delete' && !(await confirmAnalysisDeletion(analysisTitle(kind, id))))
            return;
        let body = {};
        if (action === 'modify') {
            const prompt = await promptForAnalysisModification(kind, id);
            if (!prompt)
                return;
            body = { prompt };
        }
        else if (action === 'rename') {
            const title = await promptForAnalysisTitle(kind, id);
            if (!title)
                return;
            body = { title };
        }
        if (data?.id !== projectId || currentRouteLocation() !== pathname)
            return;
        render();
        const url = action === 'run' ? projectApiUrl(kind, projectId)
            : analysisActionUrl(projectId, kind, id, action);
        const result = await postJson(url, body);
        const startsJob = 'status' in result;
        if (startsJob)
            watchAnalysisJob(projectId, result);
        if (action === 'modify')
            modificationDrafts.delete(`${projectId}:${kind}:${id}`);
        if (data?.id !== projectId || currentRoute().id !== projectId)
            return;
        if (startsJob)
            data.job = result;
        else if (['duplicate', 'delete'].includes(action) && currentRouteLocation() === pathname)
            history.replaceState(null, '', projectUrl(kind, action === 'duplicate' ? result.analysisId : ''));
        await loadCurrentProject();
    }
    catch (error) {
        showError(errorMessage(error));
    }
    finally {
        analysisActionPending = false;
        if (data && data.id === currentRoute().id) {
            render();
            if (data.id === projectId && (currentRouteLocation() === pathname ||
                currentRoute().tab === kind)) {
                const trigger = action === 'run'
                    ? `[data-new-analysis="${kind}"]:enabled`
                    : '.analysis-actions > summary';
                findElement(trigger)?.focus({ preventScroll: true });
            }
        }
    }
}
// Confirm, submit, or retry a project job and refresh its state.
async function runAction(action) {
    const project = ['retry', 'cancel'].includes(action) ? currentJobProject() : data;
    if (!project || project.id !== currentRoute().id || deletingProject || analysisActionPending)
        return;
    const projectId = project.id;
    try {
        if (action === 'delete' && !(await confirmProjectDeletion()))
            return;
        if (currentRoute().id !== projectId || blockDemoAction())
            return;
        if (action === 'delete') {
            await deleteCurrentProject(projectId);
            return;
        }
        if (action === 'retry') {
            const job = project.job;
            if (!job)
                return;
            const kind = JOB_TABS[job.kind] || job.kind;
            if (!isAnalysisKind(kind))
                return;
            const field = ANALYSIS_TYPES[kind].field;
            const retry = await postJson(job.analysisId
                ? analysisActionUrl(projectId, kind, job.analysisId, job.modificationPrompt ? 'modify' : 'rerun')
                : projectApiUrl(kind, projectId), job.modificationPrompt
                ? { prompt: job.modificationPrompt }
                : field ? { [field]: job.feature ?? '' } : {});
            watchAnalysisJob(projectId, retry);
        }
        else
            await postJson(projectApiUrl(action, projectId));
        await loadCurrentProject();
    }
    catch (error) {
        showError(errorMessage(error));
    }
}
// Delete saved project data and select a remaining project or the empty workspace.
async function deleteCurrentProject(id) {
    deletingProject = true;
    projectRequest?.abort();
    requireElement('#project-info').disabled = true;
    requireElement('#last-analysis').disabled = true;
    clearTimeout(pollTimer);
    ++loadSequence;
    requireElement('#delete-project').disabled = true;
    requireElement('#delete-project-label').textContent = 'Deleting…';
    requireElement('#rename-project').disabled = true;
    requireElement('#project-picker').disabled = true;
    try {
        await postJson(`/api/projects/${id}/delete`);
        analysisDrafts.delete(id);
        await loadProjects();
        if (currentRoute().id === id) {
            ++sourceRequest;
            for (const dialog of document.querySelectorAll('dialog[open]'))
                dialog.close('no');
            data = undefined;
            history.replaceState(null, '', projects.length ? projectUrl(DEFAULT_PROJECT_TAB, '', projects[0].id) : '/');
            try {
                localStorage.removeItem('codescope-project');
            }
            catch {
                /* Browser preference storage is optional. */
            }
        }
    }
    finally {
        deletingProject = false;
        requireElement('#delete-project-label').textContent = 'Delete';
        requireElement('#delete-project').disabled = !data;
        requireElement('#project-picker').disabled = !projects.length;
        if (projects.length)
            await loadCurrentProject();
        else
            renderEmptyWorkspace();
    }
}
// Clear project-specific UI when the workspace has no registered projects.
function renderEmptyWorkspace() {
    projectRequest?.abort();
    clearInterval(jobElapsedTimer);
    clearTimeout(jobDismissalTimer);
    disposeSequenceZoom?.();
    disposeSequenceZoom = undefined;
    clearTimeout(pollTimer);
    ++loadSequence;
    ++sourceRequest;
    data = undefined;
    ask.refresh();
    diagramObserver?.disconnect();
    diagramObserver = undefined;
    document.title = 'CodeScope · Understand your projects';
    requireElement('#project-actions').open = false;
    requireElement('#project-info-dialog').close();
    requireElement('#last-analysis-dialog').close();
    requireElement('#project-info-title').textContent = '';
    requireElement('#project-actions-name').textContent = '';
    requireElement('#project-path').textContent = '';
    requireElement('#project-path').title = '';
    requireElement('#notice').innerHTML = '';
    requireElement('#job-panel').innerHTML = '';
    requireElement('.brand').href = '/';
    savedAnalyses.open = false;
    projectTabBar.hidden = true;
    for (const button of ['project-info', 'last-analysis', 'rename-project', 'delete-project'])
        requireElement(`#${button}`).disabled = true;
    requireElement('#view').innerHTML = renderEmptyProjectWorkspace();
}
// Reflect the saved preference and the browser's current notification permission.
function renderAnalysisNotificationSettings(message = '') {
    const checkbox = requireElement('#analysis-notifications-enabled');
    const supported = supportsDesktopNotifications();
    const blocked = supported && Notification.permission === 'denied';
    const enabled = canSendAnalysisNotifications();
    checkbox.checked = enabled;
    checkbox.disabled = !supported || blocked || notificationPermissionPending;
    requireElement('#send-test-notification').disabled =
        !enabled || notificationTestPending;
    requireElement('#analysis-notification-status').textContent = message ||
        (!supported ? 'Desktop notifications are unavailable in this browser.' :
            blocked ? 'Allow notifications for CodeScope in your browser’s site settings.' : '');
}
// Start or stop watching jobs when the browser-wide CodeScope preference changes.
function applyAnalysisNotificationPreference(enabled) {
    desktopNotificationsEnabled = enabled;
    if (enabled) {
        watchActiveAnalysisJobs(projects);
        if (data)
            watchActiveAnalysisJobs([data]);
    }
    else {
        clearTimeout(notificationPollTimer);
        notificationPollTimer = undefined;
        notificationJobs.clear();
    }
    renderAnalysisNotificationSettings();
}
// Ask for permission when checked, then persist the choice across visits.
async function changeAnalysisNotificationPreference(event) {
    const checkbox = event.currentTarget;
    if (!(checkbox instanceof HTMLInputElement))
        return;
    const enabled = checkbox.checked;
    if (enabled && Notification.permission !== 'granted') {
        notificationPermissionPending = true;
        checkbox.disabled = true;
        let permission;
        let message = '';
        try {
            permission = await Notification.requestPermission();
            if (permission === 'default')
                message = 'Choose Allow in the browser prompt to enable notifications.';
        }
        catch (error) {
            console.warn('Could not request notification permission:', errorMessage(error));
            message = 'Could not open the permission prompt. Check your browser’s site settings.';
        }
        finally {
            notificationPermissionPending = false;
        }
        if (permission !== 'granted') {
            renderAnalysisNotificationSettings(message);
            return;
        }
    }
    try {
        localStorage.setItem(ANALYSIS_NOTIFICATION_PREFERENCE, enabled ? 'on' : 'off');
    }
    catch {
        // Keep the preference for this tab when the browser blocks local storage.
    }
    applyAnalysisNotificationPreference(enabled);
    if (enabled)
        void getAnalysisNotificationRegistration();
}
// Check the same delivery path as finished analyses, even while CodeScope has focus.
async function sendTestNotification() {
    if (notificationTestPending || !canSendAnalysisNotifications())
        return;
    notificationTestPending = true;
    renderAnalysisNotificationSettings('Sending test notification…');
    let message = '';
    try {
        const sent = await deliverDesktopNotification('CodeScope test notification', {
            body: 'This is how CodeScope will alert you when an analysis finishes.',
            tag: 'codescope-notification-test',
            renotify: true,
        }, currentRouteLocation());
        if (sent)
            message = 'Test sent to your browser. Look for a desktop banner.';
    }
    catch (error) {
        console.warn('Could not send the test notification:', errorMessage(error));
        message = 'Could not send the test. Check notification permissions in your browser.';
    }
    finally {
        notificationTestPending = false;
        renderAnalysisNotificationSettings(message);
    }
}
// Format a byte count using decimal units and up to two fractional digits.
function formatStorageSize(bytes) {
    let size = bytes;
    let unit = 0;
    while (size >= BYTES_PER_STORAGE_UNIT && unit < STORAGE_SIZE_UNITS.length - 1) {
        size /= BYTES_PER_STORAGE_UNIT;
        unit++;
    }
    const formatted = size.toLocaleString(undefined, { maximumFractionDigits: 2 });
    return `${formatted}${STORAGE_SIZE_UNITS[unit]}`;
}
// Load application settings and the browser permission when the dialog opens.
async function showAppSettings() {
    const dialog = requireElement('#settings-dialog');
    if (dialog.open)
        return;
    const request = ++settingsRequest;
    const storage = requireElement('#settings-storage');
    const status = requireElement('#settings-status');
    const { id } = currentRoute();
    const query = id ? `?${new URLSearchParams({ projectId: id })}` : '';
    storage.hidden = true;
    status.textContent = 'Loading storage usage…';
    renderAnalysisNotificationSettings();
    dialog.showModal();
    void loadAssistantPicker(dialog);
    try {
        const { dataDirectory, totalBytes, projectBytes } = await fetchJson(`/api/settings${query}`);
        if (!dialog.open || request !== settingsRequest)
            return;
        requireElement('#settings-data-directory').textContent = dataDirectory;
        requireElement('#settings-total-size').textContent = formatStorageSize(totalBytes);
        requireElement('#settings-project-storage').hidden = projectBytes === null;
        if (projectBytes !== null)
            requireElement('#settings-project-size').textContent = formatStorageSize(projectBytes);
        storage.hidden = false;
        status.textContent = '';
    }
    catch {
        if (!dialog.open || request !== settingsRequest)
            return;
        status.textContent = 'Could not load the data folder. Close and reopen Settings to retry.';
    }
}
// Copy the displayed path and report the result within the current settings dialog.
async function copyDataDirectory() {
    const dialog = requireElement('#settings-dialog');
    const request = settingsRequest;
    const path = requireElement('#settings-data-directory').textContent;
    let message;
    try {
        await navigator.clipboard.writeText(path);
        message = 'Path copied.';
    }
    catch {
        message = 'Could not copy automatically. You can select and copy the path above.';
    }
    if (dialog.open && request === settingsRequest)
        requireElement('#settings-status').textContent = message;
}
// Show the current project's directory in the Info dialog.
function showProjectInfo() {
    if (!data || deletingProject)
        return;
    requireElement('#project-actions').open = false;
    requireElement('#project-actions > summary').focus();
    requireElement('#project-info-body').scrollTop = 0;
    requireElement('#project-info-dialog').showModal();
}
// Refresh the open report when a poll delivers new progress, preserving text selection otherwise.
function updateLastAnalysisDialog(project) {
    requireElement('#last-analysis-project').textContent = project.name;
    const body = requireElement('#last-analysis-body');
    const job = project.job;
    const revision = JSON.stringify([project.id, job?.id, job?.updatedAt, job?.status]);
    if (body.dataset.revision === revision)
        return;
    body.innerHTML = renderLastAnalysis(job, JOB_TYPE_LABELS);
    body.dataset.revision = revision;
}
// Open the selected project's latest analysis independently of progress-card dismissal.
function showLastAnalysis() {
    const project = currentJobProject();
    if (!project || deletingProject)
        return;
    requireElement('#project-actions').open = false;
    requireElement('#project-actions > summary').focus();
    const dialog = requireElement('#last-analysis-dialog');
    dialog.dataset.projectId = project.id;
    updateLastAnalysisDialog(project);
    dialog.showModal();
    requireElement('#last-analysis-body').scrollTop = 0;
}
// Open display-name editing for the current project with its name selected.
function showRenameProject() {
    if (!data || deletingProject || renamingProject)
        return;
    requireElement('#project-actions').open = false;
    requireElement('#project-actions > summary').focus();
    const dialog = requireElement('#rename-project-dialog');
    dialog.dataset.projectId = data.id;
    requireElement('#renamed-project-name').value = data.name;
    requireElement('#rename-project-error').textContent = '';
    dialog.showModal();
    requireElement('#renamed-project-name').focus();
    requireElement('#renamed-project-name').select();
}
// Save the dialog's project name and refresh visible project labels.
async function saveProjectName(event) {
    event.preventDefault();
    const dialog = requireElement('#rename-project-dialog');
    const id = dialog.dataset.projectId;
    if (renamingProject || deletingProject || !data || data.id !== id)
        return;
    if (blockDemoAction())
        return;
    const button = requireElement('#save-project-name');
    renamingProject = true;
    button.disabled = true;
    button.textContent = 'Saving…';
    requireElement('#rename-project').disabled = true;
    requireElement('#rename-project-error').textContent = '';
    try {
        await postJson(`/api/projects/${id}/rename`, {
            name: requireElement('#renamed-project-name').value.trim(),
        });
        dialog.close();
        if (currentRoute().id === id)
            await loadCurrentProject();
        else
            await loadProjects();
    }
    catch (error) {
        requireElement('#rename-project-error').textContent = errorMessage(error);
    }
    finally {
        renamingProject = false;
        button.disabled = false;
        button.textContent = 'Save name';
        requireElement('#rename-project').disabled = !data || deletingProject;
    }
}
// Open the form for a new local project.
function showAddProject() {
    updateAddProjectButton();
    requireElement('#project-form-error').textContent = '';
    requireElement('#project-dialog').showModal();
}
// Show readiness and save the app-wide preference in Settings.
async function loadAssistantPicker(dialog) {
    const picker = requireElement('[data-assistant]', dialog);
    const status = requireElement('[data-assistant-status]', dialog);
    const options = requireElement('.assistant-options', picker);
    const radios = options.querySelectorAll('input');
    options.hidden = true;
    const info = requireElement('#assistant-checks-info');
    info.disabled = true;
    let savedSelection;
    options.inert = true;
    status.textContent = 'Checking assistants…';
    const ASSISTANT_LABELS = {
        codex: 'Codex',
        claude: 'Claude Code',
        antigravity: 'Antigravity',
    };
    // Reflect only choices that can start a local CLI session.
    function displayAssistants(state) {
        savedSelection = state.selected;
        for (const radio of radios) {
            const isReady = state.ready.includes(radio.value);
            radio.checked = radio.value === savedSelection;
            radio.disabled = !isReady;
            if (radio.parentElement)
                radio.parentElement.hidden = !isReady;
        }
        options.hidden = state.ready.length < 2;
        options.inert = false;
        for (const check of state.checks) {
            const command = check.command.map(
            // Quote executable paths and arguments as a shell would require.
            (arg) => /^[a-zA-Z0-9_./-]+$/.test(arg) ? arg : "'" + arg.replaceAll("'", "'\\''") + "'").join(' ');
            requireElement(`#${check.id}-check-command`).textContent = command;
            requireElement(`#${check.id}-check-result`).textContent = check.result;
        }
        info.disabled = false;
        if (state.ready.length === 1) {
            status.textContent = state.selected ? ASSISTANT_LABELS[state.selected] : state.message;
        }
        else {
            status.textContent = savedSelection ? '' : state.message;
        }
    }
    try {
        displayAssistants(await fetchJson('/api/runner'));
    }
    catch (error) {
        status.textContent = errorMessage(error);
    }
    // Save the preference for every project and Ask conversation.
    picker.onchange = async (event) => {
        if (!(event.target instanceof HTMLInputElement))
            return;
        options.inert = true;
        try {
            const { value } = event.target;
            displayAssistants(await postJson('/api/runner', { assistant: value }));
        }
        catch (error) {
            options.inert = false;
            for (const radio of radios)
                radio.checked = radio.value === savedSelection;
            status.textContent = errorMessage(error);
        }
    };
}
// Enable registration when a name is present and the form is ready.
function updateAddProjectButton() {
    const name = requireElement('#new-project-name').value.trim();
    const button = requireElement('#submit-project');
    button.disabled = !name || isAddingProject;
    button.textContent = isAddingProject ? 'Adding project…' : 'Add project';
}
// Follow the folder name until the user enters a custom project name.
function syncProjectNameFromDirectory() {
    const name = requireElement('#new-project-name');
    if (name.value && name.value !== name.dataset.folderName)
        return;
    const path = requireElement('#project-directory').value.trim();
    const folderName = path.split(/[/\\]+/).filter(Boolean).at(-1) || '';
    name.value = folderName === '.' || folderName === '..' ? '' : folderName;
    name.dataset.folderName = name.value;
    updateAddProjectButton();
}
// Load projects and restore a saved project or legacy route on startup.
async function initializeApp() {
    try {
        if (IS_DEMO) {
            await initializeDemo();
            return;
        }
        try {
            desktopNotificationsEnabled = localStorage.getItem(ANALYSIS_NOTIFICATION_PREFERENCE) === 'on';
        }
        catch {
            // Keep notifications off until enabled in this tab.
        }
        await loadProjects();
        if (!projects.length) {
            renderEmptyWorkspace();
            return;
        }
        if (!currentRoute().id) {
            let saved;
            try {
                saved = localStorage.getItem('codescope-project');
            }
            catch {
                /* Use the first project. */
            }
            const id = projects.find(
            // Find the browser's previously selected project if it still exists.
            (project) => project.id === saved)?.id || projects[0].id;
            const oldHash = location.hash.match(new RegExp(`^#(${PROJECT_TABS.join('|')})(?:/(.*))?$`));
            const current = currentRoute();
            history.replaceState(null, '', projectUrl(isProjectTab(oldHash?.[1]) ? oldHash[1] : current.tab, oldHash?.[2] ? decodeURIComponent(oldHash[2]) : current.selection, id));
        }
        // Select the registered project before its slower source scan finishes.
        const project = projects.find(
        // Match direct links and restored project selections against the registry.
        (entry) => entry.id === currentRoute().id);
        if (project)
            requireElement('#project-picker').value = project.id;
        await loadCurrentProject();
    }
    catch (error) {
        showError(errorMessage(error));
    }
}
// Resolve a shared demo link against the published catalog before fetching its snapshot.
function getDemoSnapshotUrl() {
    const id = new URLSearchParams(location.search).get('project');
    // The first project also serves earlier links that only specify a tab.
    const index = DEMO_PROJECTS.findIndex((project) => project.id === id);
    const file = index > 0 ? `project-${id}.json` : 'project.json';
    return `./${file}${new URL(import.meta.url).search}`;
}
// Load the exported display data once, including on a direct link to a saved result.
async function initializeDemo() {
    const snapshot = await fetchJson(DEMO_SNAPSHOT_URL);
    data = snapshot.project;
    demoCitations = snapshot.citations || {};
    demoSourceFiles = new Map(Object.entries(snapshot.sourceFiles || {}));
    projects = DEMO_PROJECTS.length ? DEMO_PROJECTS : [data];
    renderProjectPicker();
    requireElement('.demo-label').hidden = false;
    if (!location.hash.startsWith('#/'))
        history.replaceState(null, '', projectUrl(DEFAULT_PROJECT_TAB));
    updateHeader();
    render();
}
// Mark unpublished sources where their controls appear, including inside detail dialogs.
function updateDemoSourceControls(container) {
    const controls = container.querySelectorAll('[data-source], [data-citation-id]');
    for (const control of controls) {
        const { source, citationId } = control.dataset;
        control.disabled = citationId === undefined
            ? !source || !demoSourceFiles.has(source)
            : !Object.hasOwn(demoCitations, citationId);
        if (control.disabled)
            control.title = 'Source omitted from this demo';
        else if (citationId === undefined)
            control.title = 'View exported source file';
    }
}
// Load saved evidence by ID or retrieve the requested full file.
async function loadSourcePreview(path, citationId, sourceHash) {
    if (citationId !== undefined) {
        const excerpt = IS_DEMO ? demoCitations[citationId]
            : await fetchJson(`${projectApiUrl('source')}?citationId=${encodeURIComponent(citationId)}`);
        if (!excerpt)
            throw new Error('Saved excerpt unavailable.');
        return excerpt;
    }
    const url = IS_DEMO ? `./sources/${sourceHash}.json`
        : `${projectApiUrl('source')}?path=${encodeURIComponent(path)}`;
    const result = await fetchJson(url);
    return { lines: result.content.split('\n'), excerptStartLine: 1, hasMoreAfter: false };
}
// Open a read-only source preview and ignore obsolete fetch responses.
async function openSource(path, line, symbol = '', endLine = line, stale = false, citationId) {
    const requestId = ++sourceRequest;
    const dialog = requireElement('#source-dialog');
    const targetLine = Math.max(1, Number(line) || 1);
    requireElement('#source-title').textContent = `/${path.replace(/^\/+/, '')}`;
    const finalLine = Math.max(targetLine, Number(endLine) || targetLine);
    const sourceLabel = symbol.endsWith('()') || symbol.includes(' ') ? symbol : `${symbol}()`;
    const sourceHash = demoSourceFiles?.get(path);
    const savedExcerpt = citationId !== undefined;
    dialog.dataset.excerptId = citationId || '';
    requireElement('#source-body').classList.toggle('saved-excerpt', savedExcerpt);
    const origin = savedExcerpt ? 'Saved analysis excerpt'
        : IS_DEMO ? 'Exported source file' : 'Current local source';
    const lineContext = `line ${targetLine} · ${origin}`;
    const sourceContext = requireElement('#source-context');
    sourceContext.textContent = symbol ? `${sourceLabel} · ${lineContext}` : origin;
    requireElement('#source-stale-status').hidden = !stale;
    requireElement('#source-body').innerHTML = /* HTML */ `
    <div class="loading">Loading source…</div>
  `;
    if (!dialog.open)
        dialog.showModal();
    try {
        const { lines, excerptStartLine: startLine, hasMoreAfter, method } = await loadSourcePreview(path, citationId, sourceHash);
        if (requestId !== sourceRequest || !dialog.open)
            return;
        if (method)
            sourceContext.textContent = `${method.className}.${method.name}() · ${lineContext}`;
        requireElement('#source-body').innerHTML =
            renderSourcePreview(lines, targetLine, finalLine, startLine, hasMoreAfter);
        const scrollLine = Math.min(targetLine, startLine + lines.length - 1);
        findElement(`#source-line-${scrollLine}`)?.scrollIntoView({ block: 'center' });
    }
    catch (error) {
        if (requestId === sourceRequest)
            requireElement('#source-body').innerHTML = /* HTML */ `
        <div class="source-error">${escape(errorMessage(error))}</div>
      `;
    }
}
// Recognize internal project views using the same tabs as route parsing.
function isProjectViewUrl(pathname) {
    const match = pathname.match(/^\/projects\/[a-zA-Z0-9_-]+\/([^/]+)(?:\/|$)/);
    return Boolean(match && isProjectTab(match[1]));
}
// Bring the saved analysis into view even when completion already opened its route.
async function openCompletedAnalysis(url) {
    if (url !== currentRouteLocation())
        await navigate(url);
    if (url !== currentRouteLocation())
        return;
    const heading = findElement('#view .content-heading h2');
    if (!heading)
        return;
    heading.tabIndex = -1;
    heading.focus({ preventScroll: true });
    heading.scrollIntoView({ block: 'start' });
}
// Handle internal navigation, project actions, source links, and tree expansion.
document.addEventListener('click', (event) => {
    const target = event.target;
    if (!(target instanceof Element))
        return;
    // Dismiss navigation and action disclosures before dispatching an outside click.
    document.querySelectorAll('.actions-dropdown[open]').forEach((menu) => {
        if (!menu.contains(target))
            menu.open = false;
    });
    const schemaToggle = target.closest('[data-schema-field-toggle]');
    if (schemaToggle) {
        const children = document.getElementById(schemaToggle.getAttribute('aria-controls') || '');
        if (children) {
            const expanded = children.hidden;
            children.hidden = !expanded;
            schemaToggle.setAttribute('aria-expanded', String(expanded));
        }
        return;
    }
    const slideButton = target.closest('[data-presentation-slide]');
    if (slideButton) {
        changePresentationSlide(Number(slideButton.dataset.presentationSlide));
        return;
    }
    const copySchemaButton = target.closest('[data-copy-schema]');
    if (copySchemaButton) {
        event.preventDefault();
        void copyJsonSchema(copySchemaButton);
        return;
    }
    const presentationAction = target.closest('[data-presentation-action]');
    if (presentationAction) {
        runPresentationAction(presentationAction.dataset.presentationAction).catch(
        // Surface fullscreen errors without interrupting ordinary slide navigation.
        (error) => showError(errorMessage(error)));
        return;
    }
    const menuAction = target.closest('[data-analysis-action]');
    if (menuAction) {
        if (menuAction.disabled)
            return;
        const menu = menuAction.closest('.analysis-actions');
        if (menu) {
            menu.open = false;
            findElement('summary', menu)?.focus({ preventScroll: true });
        }
        const { analysisAction, analysisKind, analysisId } = menuAction.dataset;
        if (analysisAction === 'prompts')
            showAnalysisPrompts(analysisId);
        else if (isAnalysisKind(analysisKind) && analysisId &&
            (analysisAction === 'rerun' || analysisAction === 'modify' || analysisAction === 'rename' ||
                analysisAction === 'duplicate' || analysisAction === 'delete'))
            runAnalysisAction(analysisAction, analysisKind, analysisId);
        return;
    }
    const newAnalysis = target.closest('[data-new-analysis]');
    if (newAnalysis) {
        chooseNewAnalysis(newAnalysis.dataset.newAnalysis);
        return;
    }
    const nounButton = target.closest('[data-noun]');
    if (nounButton) {
        openNounDetails(nounButton.dataset.noun);
        return;
    }
    const diskLayoutPath = target.closest('[data-disk-layout-path]');
    if (diskLayoutPath?.dataset.diskLayoutPath) {
        openDiskLayoutPathDetails(diskLayoutPath.dataset.diskLayoutPath);
        return;
    }
    const sequenceItem = target.closest('[data-sequence-message], [data-sequence-participant]');
    if (sequenceItem && !event.metaKey && !event.ctrlKey && !event.shiftKey && !event.altKey) {
        event.preventDefault();
        openSequenceDetails({
            messageNumber: Number(sequenceItem.dataset.sequenceMessage),
            participantId: sequenceItem.dataset.sequenceParticipant,
        });
        return;
    }
    const classEdge = target.closest('[data-class-edge]');
    if (classEdge && !event.metaKey && !event.ctrlKey && !event.shiftKey && !event.altKey) {
        event.preventDefault();
        openClassConnectionDetails(classEdge.dataset.classEdge);
        return;
    }
    const link = target.closest('a[href]');
    if (link &&
        !event.defaultPrevented &&
        event.button === 0 &&
        !event.metaKey &&
        !event.ctrlKey &&
        !event.shiftKey &&
        !event.altKey &&
        !link.target &&
        !link.hasAttribute('download')) {
        link.closest('.job-actions')?.removeAttribute('open');
        const url = new URL(link.href, location.href);
        const internal = IS_DEMO
            ? url.pathname === location.pathname && url.hash.startsWith('#/')
            : isProjectViewUrl(url.pathname);
        if (url.origin === location.origin && internal) {
            event.preventDefault();
            if (savedAnalyses.contains(link))
                savedAnalysesTrigger.focus({ preventScroll: true });
            const destination = IS_DEMO ? url.hash : url.pathname;
            if (link.matches('#job-panel .job-status'))
                openCompletedAnalysis(destination);
            else
                navigate(destination);
            return;
        }
    }
    const action = target.closest('[data-action]');
    if (action) {
        action.closest('.job-actions')?.removeAttribute('open');
        if (action.dataset.action === 'add')
            showAddProject();
        else if (action.dataset.action === 'retry-load')
            loadCurrentProject();
        else if (action.dataset.action === 'view-prompt')
            openJobPrompts();
        else if (action.dataset.action === 'dismiss-job')
            dismissJobProgress();
        else if (action.dataset.action)
            runAction(action.dataset.action);
        return;
    }
    if (target.closest('[aria-controls="scan-help-dialog"]')) {
        requireElement('#scan-help-dialog').showModal();
        return;
    }
    if (target.closest('[aria-controls="scan-languages-dialog"]')) {
        if (data?.id !== currentRoute().id || currentRoute().tab !== 'code-scan')
            return;
        scanLanguagesDialog.dataset.route = currentRouteLocation();
        scanLanguagesDialog.showModal();
        return;
    }
    const scanToggle = target.closest('button[data-scan-toggle]');
    if (scanToggle) {
        const members = document.getElementById(scanToggle.getAttribute('aria-controls') ?? '');
        if (members) {
            members.hidden = !members.hidden;
            const expanded = !members.hidden;
            scanToggle.setAttribute('aria-expanded', String(expanded));
            const label = scanToggle.dataset.scanToggle || 'members';
            scanToggle.setAttribute('aria-label', `${expanded ? 'Collapse' : 'Expand'} ${label}`);
        }
        return;
    }
    const source = target.closest('[data-source], [data-citation-id]');
    if (source && !source.disabled) {
        const { path, source: file, line, symbol, endLine, citationId } = source.dataset;
        const sourcePath = path ?? file;
        if (sourcePath !== undefined) {
            const popover = source.closest('[popover]:popover-open');
            if (popover) {
                // Return focus to the popover trigger when the source preview closes.
                popover.hidePopover();
                findElement(`[popovertarget="${CSS.escape(popover.id)}"]`)?.focus({ preventScroll: true });
            }
            openSource(sourcePath, line, symbol, endLine, source.classList.contains('stale-source'), citationId);
        }
    }
    if (target.closest('[data-analysis-changes]'))
        openAnalysisChanges();
    const node = target.closest('button[data-node]');
    if (node)
        openNodeDetails(node.dataset.node);
    const connectionRow = target.closest('.class-detail-connection-row');
    // Clicks on the row background toggle the connection's description and sources.
    if (connectionRow && !target.closest('button')) {
        const details = document.getElementById(connectionRow.getAttribute('aria-controls') ?? '');
        if (details) {
            details.hidden = !details.hidden;
            connectionRow.setAttribute('aria-expanded', String(!details.hidden));
        }
        return;
    }
    const classCodeScan = target.closest('button[data-class-code-scan]');
    if (classCodeScan) {
        openClassCodeScan(classCodeScan.dataset.classCodeScan);
        return;
    }
    const relationship = target.closest('button[data-class-relationship]');
    if (relationship)
        openClassRelationshipHelp(relationship.dataset.classRelationship);
    const trailStep = target.closest('button[data-class-trail-index]');
    if (trailStep) {
        jumpToClassDetailsVisit(Number(trailStep.dataset.classTrailIndex));
        return;
    }
    if (target.closest(CLASS_DETAILS_BACK)) {
        jumpToClassDetailsVisit(classDetailsHistory.length - 1);
        return;
    }
    const classCard = target.closest('button[data-class-id]');
    if (classCard) {
        openClassDetails(classCard.dataset.classId, {
            connectionId: classCard.dataset.classConnectionId,
        });
    }
    if (target.closest('[data-toggle-class-catalog]'))
        toggleClassCatalog();
    const classEdit = target.closest('button[data-class-action]:enabled');
    if (!classEdit)
        return;
    const { classAction, classTarget, classConnectionPin } = classEdit.dataset;
    if (classAction === 'pin' || classAction === 'remove-class' ||
        classAction === 'remove-relationship' || classAction === 'reset')
        editClassDiagram(classAction, classTarget, classConnectionPin);
});
// Switch between the actual inputs generated for this job's analysis stages.
requireElement('#job-prompt-stage')
    .addEventListener('change', renderSelectedJobPrompt);
// Inspect either artifact while retaining the currently selected analysis stage.
requireElement('.job-input-controls').addEventListener('click', (event) => {
    const button = event.target?.closest('[data-job-input]');
    const kind = button?.dataset.jobInput;
    if (kind !== 'prompt' && kind !== 'schema')
        return;
    jobInputKind = kind;
    renderSelectedJobPrompt();
});
// Dismiss the prompt viewer with its close control.
requireElement('#close-job-prompts').addEventListener('click', () => requireElement('#job-prompts-dialog').close());
// Invalidate pending prompt reads and restore focus when its trigger still exists.
requireElement('#job-prompts-dialog').addEventListener('close', () => {
    jobPromptRequest++;
    const dialog = requireElement('#job-prompts-dialog');
    if (dialog.dataset.projectId === data?.id && dialog.dataset.jobId === data?.job?.id)
        findElement('[data-action="view-prompt"]')?.focus({ preventScroll: true });
});
// Treat only clicks outside a dialog's content as backdrop cancellation.
function closeOnBackdrop(event, returnValue) {
    const dialog = event.currentTarget;
    if (!(dialog instanceof HTMLDialogElement) || event.target !== dialog)
        return;
    const bounds = dialog.getBoundingClientRect();
    if (event.clientX < bounds.left || event.clientX > bounds.right ||
        event.clientY < bounds.top || event.clientY > bounds.bottom)
        dialog.close(returnValue);
}
// Close the prompt viewer only when the click falls outside its content bounds.
requireElement('#job-prompts-dialog').addEventListener('click', closeOnBackdrop);
// Close the analysis comparison and return focus to its trigger.
requireElement('#close-analysis-changes').addEventListener('click', () => requireElement('#analysis-changes-dialog').close());
// Dismiss the filename list only when the click is outside its visible bounds.
requireElement('#analysis-changes-dialog')
    .addEventListener('click', closeOnBackdrop);
// Close the source preview from its close button.
requireElement('#close-source').addEventListener('click', () => requireElement('#source-dialog').close());
// Close the source preview when its backdrop is clicked.
requireElement('#source-dialog').addEventListener('click', (event) => {
    const dialog = event.currentTarget;
    if (dialog instanceof HTMLDialogElement && event.target === dialog)
        dialog.close();
});
// Close concept details while leaving the inventory at its current scroll position.
requireElement('#close-noun-details').addEventListener('click', () => requireElement('#noun-details-dialog').close());
// Return focus to the matching card even if the inventory was refreshed while open.
requireElement('#noun-details-dialog').addEventListener('close', (event) => {
    const dialog = event.currentTarget;
    if (!(dialog instanceof HTMLDialogElement) || dialog.dataset.route !== currentRouteLocation() ||
        !dialog.dataset.nounId)
        return;
    findElement(`[data-noun="${CSS.escape(dialog.dataset.nounId)}"]`)?.focus({
        preventScroll: true,
    });
});
// Dismiss concept details only when the pointer is outside the dialog's bounds.
requireElement('#noun-details-dialog')
    .addEventListener('click', closeOnBackdrop);
// Dismiss Disk Layout details without changing the selected analysis or tree.
requireElement('#close-disk-layout-path').addEventListener('click', () => diskLayoutPathDialog.close());
// Dismiss path details only when a click falls outside the modal bounds.
diskLayoutPathDialog.addEventListener('click', closeOnBackdrop);
// Return keyboard focus to the clicked path when the dialog closes.
diskLayoutPathDialog.addEventListener('close', () => {
    const { route, analysis, path } = diskLayoutPathDialog.dataset;
    if (!path || route !== currentRouteLocation() || analysis !== getSelectedDiskLayout()?.id)
        return;
    findElement(`[data-disk-layout-path="${CSS.escape(path)}"]`)?.focus({ preventScroll: true });
});
// Dismiss the modification prompt without submitting a job.
requireElement('#close-modify-analysis').addEventListener('click', () => requireElement('#modify-analysis-dialog').close('cancel'));
// Dismiss the title form from either close control or its backdrop.
renameAnalysisDialog.addEventListener('click', (event) => {
    const target = event.target;
    if (target === renameAnalysisDialog ||
        (target instanceof Element && target.closest('[data-close-rename-analysis]')))
        renameAnalysisDialog.close('cancel');
});
// Reject whitespace-only modification requests before closing the dialog.
requireElement('#modify-analysis-form').addEventListener('submit', (event) => {
    if (!(event.submitter instanceof HTMLButtonElement) || event.submitter.value !== 'modify')
        return;
    const input = requireElement('#modification-prompt');
    input.setCustomValidity(input.value.trim() ? '' : 'Describe what you would like to change.');
    if (!input.reportValidity())
        event.preventDefault();
});
// Clear a validation message as soon as the modification text is edited.
requireElement('#modification-prompt').addEventListener('input', (event) => requireElement('#modification-prompt').setCustomValidity(''));
// Close component details from their close button.
requireElement('#close-node')
    .addEventListener('click', () => requireElement('#node-dialog').close());
// Return focus to the diagram when sequence details are dismissed.
requireElement('#close-sequence-details').addEventListener('click', () => requireElement('#sequence-details-dialog').close());
// Show the preceding message without closing the sequence details modal.
requireElement('#sequence-message-previous').addEventListener('click', () => stepSequenceMessage(-1));
// Show the following message without closing the sequence details modal.
requireElement('#sequence-message-next')
    .addEventListener('click', () => stepSequenceMessage(1));
// Dismiss sequence details only when the click falls outside the modal bounds.
requireElement('#sequence-details-dialog')
    .addEventListener('click', closeOnBackdrop);
// Delete the component selected in the architecture details dialog.
requireElement('#delete-node').addEventListener('click', deleteCurrentNode);
// Confirm deletion of the currently selected project.
requireElement('#delete-project').addEventListener('click', () => {
    requireElement('#project-actions').open = false;
    requireElement('#project-actions > summary').focus();
    runAction('delete');
});
// Cancel node deletion from its close button.
requireElement('#close-delete-node').addEventListener('click', () => requireElement('#delete-node-dialog').close('no'));
// Cancel node deletion only when the click lies outside the dialog bounds.
requireElement('#delete-node-dialog')
    .addEventListener('click', (event) => closeOnBackdrop(event, 'no'));
// Close component details only for clicks outside their bounds.
requireElement('#node-dialog').addEventListener('click', closeOnBackdrop);
// Close class details from the close button.
requireElement('#close-class-details').addEventListener('click', () => requireElement('#class-details-dialog').close());
// Dismiss class details only when a backdrop click falls outside the dialog.
requireElement('#class-details-dialog')
    .addEventListener('click', closeOnBackdrop);
// Close class Code Scan from the close button.
requireElement('#close-class-code-scan').addEventListener('click', () => requireElement('#class-code-scan-dialog').close());
// Dismiss class Code Scan from its backdrop without closing class details underneath.
requireElement('#class-code-scan-dialog')
    .addEventListener('click', closeOnBackdrop);
// Close class connection details from the close button.
requireElement('#close-class-connection').addEventListener('click', () => requireElement('#class-connection-dialog').close());
// Dismiss class connection details only when a backdrop click falls outside the dialog.
requireElement('#class-connection-dialog')
    .addEventListener('click', closeOnBackdrop);
// Return focus to the clicked graph arrow if connection details close on the same diagram.
requireElement('#class-connection-dialog').addEventListener('close', () => {
    const dialog = requireElement('#class-connection-dialog');
    const { route, analysisId, relationshipId } = dialog.dataset;
    if (!relationshipId || route !== currentRouteLocation() ||
        analysisId !== getSelectedClassesAnalysis()?.id)
        return;
    findElement(`[data-class-edge="${CSS.escape(relationshipId)}"]`)?.focus({ preventScroll: true });
});
// Dismiss relationship help from its backdrop without closing any underlying dialog.
requireElement('#class-relationship-dialog')
    .addEventListener('click', closeOnBackdrop);
// Cancel a project action from its close button.
requireElement('#close-action').addEventListener('click', () => requireElement('#action-dialog').close('no'));
// Cancel a project action only when its backdrop is clicked.
requireElement('#action-dialog')
    .addEventListener('click', (event) => closeOnBackdrop(event, 'no'));
// Open application settings from the toolbar, independent of the current project.
// Copy the displayed shell command, including any quoted executable path.
async function copyAssistantCommand(event) {
    const button = event.target
        ?.closest('[data-copy-command]');
    const id = button?.dataset.copyCommand;
    if (!id)
        return;
    const command = document.getElementById(id);
    const status = requireElement('#command-copy-status');
    try {
        await navigator.clipboard.writeText(command?.textContent ?? '');
        status.textContent = 'Command copied.';
    }
    catch {
        status.textContent = 'Could not copy automatically. Select and copy the command above.';
    }
}
requireElement('#assistant-checks-dialog')
    .addEventListener('click', copyAssistantCommand);
// Open the results of the same checks shown in the Settings picker.
requireElement('#assistant-checks-info').addEventListener('click', () => {
    requireElement('#command-copy-status').textContent = '';
    requireElement('#assistant-checks-dialog').showModal();
});
requireElement('#app-settings').addEventListener('click', showAppSettings);
// Save the opt-in when the desktop notifications checkbox changes.
requireElement('#analysis-notifications-enabled')
    .addEventListener('change', changeAnalysisNotificationPreference);
// Send a desktop alert without starting or waiting for an analysis.
requireElement('#send-test-notification')
    .addEventListener('click', sendTestNotification);
// Open notification troubleshooting above Settings, even if alerts are disabled.
requireElement('#open-notification-help').addEventListener('click', (event) => {
    event.preventDefault();
    requireElement('#notification-help-dialog').showModal();
});
// Keep the notification preference in sync across open CodeScope tabs.
window.addEventListener('storage', (event) => {
    if (!IS_DEMO && event.key === ANALYSIS_NOTIFICATION_PREFERENCE)
        applyAnalysisNotificationPreference(event.newValue === 'on');
});
// Copy the exact storage path shown in Settings.
requireElement('#copy-data-directory')
    .addEventListener('click', copyDataDirectory);
// Open project metadata from the first item in its overflow menu.
requireElement('#project-info').addEventListener('click', showProjectInfo);
requireElement('#last-analysis').addEventListener('click', showLastAnalysis);
// Dismiss project info and restore focus to the project's overflow trigger.
requireElement('#close-project-info').addEventListener('click', () => requireElement('#project-info-dialog').close());
// Close metadata only when clicking outside the dialog's content bounds.
requireElement('#project-info-dialog')
    .addEventListener('click', closeOnBackdrop);
// Open the rename dialog beside the other project actions.
requireElement('#rename-project').addEventListener('click', showRenameProject);
// Persist a name only when the rename form is submitted.
requireElement('#rename-project-form').addEventListener('submit', saveProjectName);
// Dismiss name editing from its close button.
requireElement('#close-rename-project').addEventListener('click', () => requireElement('#rename-project-dialog').close());
// Dismiss name editing without submitting the form.
requireElement('#cancel-rename-project').addEventListener('click', () => requireElement('#rename-project-dialog').close());
// Close name editing only for clicks outside the dialog bounds.
requireElement('#rename-project-dialog')
    .addEventListener('click', closeOnBackdrop);
// Return focus to the menu trigger when the registration dialog closes.
requireElement('#add-project').addEventListener('click', () => {
    requireElement('#project-actions').open = false;
    requireElement('#project-actions > summary').focus();
    showAddProject();
});
requireElement('#project-directory')
    .addEventListener('input', syncProjectNameFromDirectory);
requireElement('#new-project-name')
    .addEventListener('input', updateAddProjectButton);
// Close project registration from its close button.
requireElement('#close-project').addEventListener('click', () => requireElement('#project-dialog').close());
// Close project registration when its backdrop is clicked.
requireElement('#project-dialog').addEventListener('click', (event) => {
    const dialog = event.currentTarget;
    if (dialog instanceof HTMLDialogElement && event.target === dialog)
        dialog.close();
});
// Open the selected source inventory, retaining its project in shareable demo links.
requireElement('#project-picker').addEventListener('change', (event) => {
    const picker = event.currentTarget;
    if (!(picker instanceof HTMLSelectElement))
        return;
    const id = picker.value;
    const route = projectUrl(DEFAULT_PROJECT_TAB, '', id);
    if (!IS_DEMO)
        return navigate(route);
    const url = new URL(location.href);
    if (id === projects[0].id)
        url.searchParams.delete('project');
    else
        url.searchParams.set('project', id);
    url.hash = route;
    // Back/forward cache restores this document and its form controls together.
    picker.value = data?.id ?? '';
    location.assign(url);
});
// Register the project and open Code Scan without requiring an assistant.
requireElement('#project-form').addEventListener('submit', async (event) => {
    event.preventDefault();
    const name = requireElement('#new-project-name').value.trim();
    if (!name || isAddingProject || blockDemoAction())
        return;
    isAddingProject = true;
    updateAddProjectButton();
    requireElement('#project-form-error').textContent = '';
    try {
        const project = await postJson('/api/projects', {
            path: requireElement('#project-directory').value.trim(),
            name,
        });
        requireElement('#project-dialog').close();
        requireElement('#project-form').reset();
        projects.push(project);
        history.pushState(null, '', projectUrl(DEFAULT_PROJECT_TAB, '', project.id));
        renderProjectPicker();
        loadCurrentProject({ initial: true });
    }
    catch (error) {
        requireElement('#project-form-error').textContent = errorMessage(error);
    }
    finally {
        isAddingProject = false;
        updateAddProjectButton();
    }
});
// Submit the shared form to the current analysis endpoint.
newAnalysisForm.addEventListener('submit', submitNewAnalysis);
// Keep native confirmation dialogs open when their accepted action needs the local app.
document.addEventListener('submit', (event) => {
    if (!event.defaultPrevented && event.submitter?.hasAttribute('data-local-confirm') &&
        blockDemoAction())
        event.preventDefault();
});
// Dismiss the new-analysis form from either close control or its backdrop.
newAnalysisDialog.addEventListener('click', (event) => {
    const target = event.target;
    if (target === newAnalysisDialog ||
        (target instanceof Element && target.closest('[data-close-new-analysis]')))
        newAnalysisDialog.close();
});
// Return focus to the current trigger even if the project view refreshed behind the dialog.
newAnalysisDialog.addEventListener('close', () => {
    if (!newAnalysisDialog.open && newAnalysisDialog.dataset.route === currentRouteLocation()) {
        const { kind } = newAnalysisDialog.dataset;
        findElement(`[data-new-analysis="${kind}"]:enabled`)?.focus({ preventScroll: true });
    }
});
// Filter the workspace immediately and keep focus on the toggled checkbox.
scanLanguageRows.addEventListener('change', (event) => {
    const checkbox = event.target;
    if (!(checkbox instanceof HTMLInputElement) || !checkbox.hasAttribute('data-scan-language') ||
        !data || scanLanguagesDialog.dataset.route !== currentRouteLocation())
        return;
    if (checkbox.checked)
        hiddenScanLanguages.delete(checkbox.value);
    else
        hiddenScanLanguages.add(checkbox.value);
    renderCodeScanView(data, { refreshLanguageRows: false });
});
// Apply a bulk selection while keeping the dialog controls and their focus in place.
scanLanguagesDialog.addEventListener('click', (event) => {
    const target = event.target;
    if (!(target instanceof Element) || !data ||
        scanLanguagesDialog.dataset.route !== currentRouteLocation())
        return;
    const action = target.closest('[data-scan-select]');
    if (!action)
        return;
    const checked = action.dataset.scanSelect === 'all';
    const checkboxes = scanLanguageRows.querySelectorAll('[data-scan-language]');
    hiddenScanLanguages.clear();
    for (const checkbox of checkboxes) {
        checkbox.checked = checked;
        if (!checked)
            hiddenScanLanguages.add(checkbox.value);
    }
    renderCodeScanView(data, { refreshLanguageRows: false });
});
// Restore focus when the workspace replaced the Languages button while its dialog was open.
scanLanguagesDialog.addEventListener('close', () => {
    if (!scanLanguagesDialog.open && scanLanguagesDialog.dataset.route === currentRouteLocation())
        findElement('[aria-controls="scan-languages-dialog"]')?.focus({ preventScroll: true });
});
analysisPromptsDialog.addEventListener('click', copyAnalysisPrompt);
// Return to the analysis overflow trigger even when polling has replaced the header.
analysisPromptsDialog.addEventListener('close', () => {
    if (!analysisPromptsDialog.open && analysisPromptsDialog.dataset.route === currentRouteLocation())
        findElement('.analysis-actions > summary')?.focus({ preventScroll: true });
});
// Restore the current project view after browser history navigation.
window.addEventListener('popstate', () => loadCurrentProject({ showCachedRoute: true }));
// Start each opening with the full list and focus ready for typing.
savedAnalyses.addEventListener('toggle', () => {
    highlightSavedAnalysis(null);
    if (!savedAnalyses.open)
        return;
    savedAnalysesSearch.value = '';
    filterSavedAnalyses();
    savedAnalysesResults.scrollTop = 0;
    savedAnalysesSearch.focus({ preventScroll: true });
});
// Update the visible destinations as the query changes.
savedAnalysesSearch.addEventListener('input', () => {
    highlightSavedAnalysis(null);
    filterSavedAnalyses();
    savedAnalysesResults.scrollTop = 0;
});
// Cycle through visible results in display order and open the highlighted link on Enter.
savedAnalysesSearch.addEventListener('keydown', (event) => {
    const { key } = event;
    if ((key !== 'ArrowDown' && key !== 'ArrowUp' && key !== 'Enter') || event.isComposing ||
        event.altKey || event.ctrlKey || event.metaKey || event.shiftKey)
        return;
    event.preventDefault();
    const matches = Array.from(savedAnalysesResults.querySelectorAll('a:not([hidden])'));
    if (!matches.length)
        return;
    const currentIndex = highlightedSavedAnalysis ? matches.indexOf(highlightedSavedAnalysis) : -1;
    if (key === 'Enter') {
        const match = matches[currentIndex] ?? matches[0];
        match.click();
        return;
    }
    const nextIndex = key === 'ArrowDown'
        ? (currentIndex + 1) % matches.length
        : currentIndex > 0 ? currentIndex - 1 : matches.length - 1;
    highlightSavedAnalysis(matches[nextIndex]);
});
// Clear the highlight when Tab or a click moves focus to a result or another control.
savedAnalysesSearch.addEventListener('blur', () => highlightSavedAnalysis(null));
// Close Saved when keyboard navigation leaves the dropdown.
savedAnalyses.addEventListener('focusout', (event) => {
    if (event.relatedTarget instanceof Node && !savedAnalyses.contains(event.relatedTarget))
        savedAnalyses.open = false;
});
// Navigate slides only when a presentation is visible and no text field or dialog owns input.
document.addEventListener('keydown', (event) => {
    const focusOwner = event.target
        ?.closest('input, textarea, select, [contenteditable="true"], dialog');
    if (currentRoute().tab !== 'presentations' || !findElement('.presentation-stage') ||
        savedAnalyses.open || event.altKey || event.ctrlKey || event.metaKey || event.shiftKey ||
        focusOwner ||
        document.querySelector('dialog[open]') || !requireElement('#ask-panel').hidden)
        return;
    const deck = getSelectedPresentation();
    if (!deck)
        return;
    const index = selectedPresentationIndex(deck);
    const positions = {
        ArrowLeft: index - 1, PageUp: index - 1,
        ArrowRight: index + 1, PageDown: index + 1,
        Home: 0, End: deck.slides.length - 1,
    };
    if (Object.hasOwn(positions, event.key)) {
        event.preventDefault();
        changePresentationSlide(positions[event.key]);
    }
    else if (event.key.toLowerCase() === 'f' || event.key === 'Escape') {
        event.preventDefault();
        const action = event.key === 'Escape' ? 'exit' : 'present';
        runPresentationAction(action).catch(
        // Treat native fullscreen rejections as a visible control error.
        (error) => showError(errorMessage(error)));
    }
});
// Handle keyboard shortcuts for action menus and directory search.
document.addEventListener('keydown', (event) => {
    if (event.key === 'Escape') {
        // Return keyboard focus to the dropdown's trigger when dismissing it.
        document.querySelectorAll('.actions-dropdown[open]').forEach((menu) => {
            menu.open = false;
            findElement('summary', menu)?.focus();
        });
    }
    if (event.key === '/' &&
        !document.querySelector('dialog[open]') &&
        !(event.target instanceof HTMLInputElement || event.target instanceof HTMLTextAreaElement) &&
        findElement('#directory-search')) {
        event.preventDefault();
        requireElement('#directory-search').focus();
    }
});
await initializeApp();
