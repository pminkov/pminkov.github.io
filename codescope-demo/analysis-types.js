// Keep the creation choices, saved tabs, and overflow menu in the same type order.
export const ANALYSIS_TYPES = {
    areas: {
        label: 'Areas', icon: 'areas', collection: 'areaAnalyses',
        description: 'Map the parts of a feature or service and find the code responsible for each.',
        title: 'New area map',
        field: 'scope',
        placeholder: 'The whole application, or a specific subsystem…',
        submit: 'Map areas',
    },
    presentations: {
        label: 'Presentation', icon: 'presentation', collection: 'presentations',
        description: 'Explain a topic from the codebase in slides with diagrams and speaker notes.',
        title: 'New presentation',
        field: 'topic',
        promptLabel: 'Presentation topic',
        placeholder: 'Explain how this project processes a request, from start to finish.',
        submit: 'Create presentation',
    },
    nouns: {
        label: 'Nouns', icon: 'nouns', collection: 'nounAnalyses',
        description: 'Identify domain concepts, what they mean in the code, and how they relate.',
        title: 'New noun analysis',
        field: 'scope',
        placeholder: '',
        submit: 'Analyze nouns',
    },
    sequences: {
        label: 'Sequences', icon: 'sequences', collection: 'sequences',
        description: 'Diagram the order of calls, replies, and handoffs in an interaction.',
        title: 'New sequence diagram',
        field: 'question',
        promptLabel: 'Interaction to diagram',
        placeholder: 'What happens when an analysis starts?',
        submit: 'Generate sequence',
    },
    architecture: {
        label: 'Architecture', icon: 'architecture', collection: 'architectures',
        description: 'Map the components of a system or subsystem and the dependencies between them.',
        title: 'New architecture diagram',
        field: 'question',
        promptLabel: 'Architecture question',
        placeholder: 'How does authentication fit together?',
        submit: 'Generate diagram',
    },
    endpoints: {
        label: 'Endpoints', icon: 'endpoints', collection: 'endpointAnalyses',
        shortAction: 'Discover', savedName: 'endpoint analysis',
        description: 'Find REST routes by server, with each route’s handler, request, and response.',
        title: 'Discover endpoints',
        rerunTitle: 'Rediscover endpoints',
    },
    flows: {
        label: 'Code flows', icon: 'flow', collection: 'flows',
        description: 'Trace an action from its entry point through function calls and branches.',
        title: 'New code flow',
        field: 'feature',
        promptLabel: 'Action or process to trace',
        placeholder: 'What happens when a user signs in?',
        submit: 'Trace flow',
    },
    directories: {
        label: 'Directories', icon: 'folder',
        shortAction: 'Run', savedName: 'directory analysis',
        description: 'Explain what each folder contains and which files to read first.',
        title: 'Run directory analysis',
        rerunTitle: 'Rerun directory analysis',
    },
};
export const DEFAULT_PROJECT_TAB = 'code-scan';
export const RENAMABLE_DIAGRAM_KINDS = new Set(['architecture', 'sequences']);
export const MAX_DIAGRAM_TITLE_LENGTH = 120;
export const PROJECT_TABS = [
    'new-analysis', DEFAULT_PROJECT_TAB, ...Object.keys(ANALYSIS_TYPES), 'all',
];
// Narrow dynamic route or form values to configured analysis kinds.
export function isAnalysisKind(kind) {
    return kind !== undefined && Object.hasOwn(ANALYSIS_TYPES, kind);
}
// Recognize the stable tab names accepted by browser routes.
export function isProjectTab(tab) {
    return PROJECT_TABS.some(
    // Route tokens may come from unvalidated URL segments.
    (entry) => entry === tab);
}
// Include the two permanent views and count only saved results for every other tab.
export function getProjectTabCounts(project) {
    const counts = { [DEFAULT_PROJECT_TAB]: 0, 'new-analysis': 0 };
    let total = 0;
    for (const kind of Object.keys(ANALYSIS_TYPES)) {
        const type = ANALYSIS_TYPES[kind];
        const saved = type.collection ? project[type.collection]?.length
            : Number(project.hasDirectoryAnalysis);
        if (!saved)
            continue;
        // Endpoints and directories each represent one project-wide inventory.
        const count = type.rerunTitle ? 1 : saved;
        counts[kind] = count;
        total += count;
    }
    if (total)
        counts.all = total;
    return counts;
}
