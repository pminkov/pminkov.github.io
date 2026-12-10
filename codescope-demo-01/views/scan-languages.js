import { escapeHtml } from '../content.js';
export const UNKNOWN_SCAN_LANGUAGE = 'Unknown';
// Count every language for the dialog and total the selected languages for the sidebar.
export function summarizeScanLanguages(directories, hiddenLanguages) {
    const byLanguage = new Map();
    for (const directory of directories) {
        for (const file of directory.files) {
            const language = file.language || UNKNOWN_SCAN_LANGUAGE;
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
    const languages = [...byLanguage.values()].sort(
    // List languages alphabetically in the sidebar and use that order to break ties in the dialog.
    (left, right) => left.language.localeCompare(right.language));
    const visibleLanguages = languages.filter(
    // Keep unchecked languages available in the dialog so they can be shown again.
    ({ language }) => !hiddenLanguages?.has(language));
    const totals = { files: 0, lines: 0, missing: 0, languages, visibleLanguages };
    for (const row of visibleLanguages) {
        totals.files += row.files;
        totals.lines += row.lines;
        totals.missing += row.missing;
    }
    return totals;
}
// Label each language checkbox and disclose any missing line counts.
function renderScanLanguageRow({ language, files, lines, missing }, checked) {
    const name = escapeHtml(language);
    const partial = missing > 0 && missing < files;
    return /* HTML */ `
    <tr>
      <th scope="row">
        <label class="scan-language-option">
          <input
            type="checkbox"
            data-scan-language
            value="${name}"${checked ? ' checked' : ''}
          >
          <span>${name}</span>
        </label>
      </th>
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
export function renderScanLanguageRows(languages, hiddenLanguages) {
    // Stable sorting preserves alphabetical order for equal line counts.
    const ranked = [...languages].sort((left, right) => {
        const leftLines = left.missing === left.files ? -1 : left.lines;
        const rightLines = right.missing === right.files ? -1 : right.lines;
        return rightLines - leftLines;
    });
    return ranked.map(
    // Mirror the current selection when opening or refreshing the dialog.
    (row) => renderScanLanguageRow(row, !hiddenLanguages?.has(row.language))).join('');
}
