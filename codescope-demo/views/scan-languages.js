import { escapeHtml } from '../content.js';
// Count every source file and its known physical lines across the project's directories.
export function summarizeScanLanguages(directories) {
    const byLanguage = new Map();
    for (const directory of directories) {
        for (const file of directory.files) {
            const language = file.language || 'Unknown';
            let row = byLanguage.get(language);
            if (!row) {
                row = { language, files: 0, lines: 0, missing: 0 };
                byLanguage.set(language, row);
            }
            row.files++;
            if (file.lines == null)
                row.missing++;
            else
                row.lines += file.lines;
        }
    }
    // Derive the sidebar totals from the same rows shown in the dialog.
    const languages = [...byLanguage.values()].sort(
    // List languages alphabetically in the sidebar and use that order to break ties in the dialog.
    (left, right) => left.language.localeCompare(right.language));
    const totals = { files: 0, lines: 0, missing: 0, languages };
    for (const row of languages) {
        totals.files += row.files;
        totals.lines += row.lines;
        totals.missing += row.missing;
    }
    return totals;
}
// Distinguish a measured zero from a partial or entirely unavailable line count.
function renderScanLanguageRow({ language, files, lines, missing }) {
    const partial = missing > 0 && missing < files;
    return /* HTML */ `
    <tr>
      <th scope="row">${escapeHtml(language)}</th>
      <td>${files.toLocaleString()}</td>
      <td>
        ${missing === files ? 'Unavailable' : lines.toLocaleString()}
        ${partial ? /* HTML */ `
          <small>${missing.toLocaleString()} ${missing === 1 ? 'file' : 'files'} uncounted</small>
        ` : ''}
      </td>
    </tr>
  `;
}
// Rank languages by measured lines, keeping unavailable counts below measured zeroes.
export function renderScanLanguageRows(languages) {
    // Stable sorting preserves alphabetical order for equal line counts.
    const ranked = [...languages].sort((left, right) => {
        const leftLines = left.missing === left.files ? -1 : left.lines;
        const rightLines = right.missing === right.files ? -1 : right.lines;
        return rightLines - leftLines;
    });
    return ranked.map(renderScanLanguageRow).join('');
}
