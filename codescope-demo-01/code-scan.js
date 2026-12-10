import { summarizeScanLanguages, UNKNOWN_SCAN_LANGUAGE } from './views/scan-languages.js';
// Join local scan results to the indexed tree, keeping every folder and file navigable.
export function buildScanDirectoryView(project, selection, hiddenLanguages) {
    const directories = project.codeScan?.directories || [];
    const scannedFiles = new Map();
    for (const directory of directories) {
        for (const file of directory.files)
            scannedFiles.set(file.path, file);
    }
    let selected;
    // Count scanned files up the hierarchy while keeping direct file inventories separate.
    function visitDirectory({ path, name, children }) {
        const node = {
            path, name, type: 'directory', children: [], files: [], hasHiddenFiles: false,
            fileCount: 0, lines: 0, missing: 0,
        };
        for (const entry of children) {
            if (entry.type === 'directory') {
                const child = visitDirectory(entry);
                node.children.push(child);
                node.fileCount += child.fileCount;
                node.lines += child.lines;
                node.missing += child.missing;
            }
            else {
                const scan = scannedFiles.get(entry.path);
                if (scan) {
                    if (hiddenLanguages?.has(scan.language || UNKNOWN_SCAN_LANGUAGE)) {
                        node.hasHiddenFiles = true;
                        continue;
                    }
                    node.fileCount++;
                    if (scan.lines == null)
                        node.missing++;
                    else
                        node.lines += scan.lines;
                }
                node.files.push(scan || entry);
            }
        }
        if (path === selection)
            selected = node;
        return node;
    }
    const root = visitDirectory(project.tree);
    return {
        root,
        selected: selected || root,
        totals: summarizeScanLanguages(directories, hiddenLanguages),
    };
}
