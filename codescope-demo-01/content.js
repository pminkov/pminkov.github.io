const HTML_ENTITIES = {
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
};
// Escape untrusted text before inserting it into HTML.
export function escapeHtml(value = '') {
    // Replace each HTML metacharacter with its entity.
    return String(value).replace(/[&<>"']/g, (character) => HTML_ENTITIES[character]);
}
// Render supported inline code and emphasis while escaping all other text.
export function formatText(value = '') {
    const text = String(value);
    const TOKENS = /`([^`\r\n]+)`|\*\*([^*\r\n]+)\*\*/g;
    let html = '';
    let position = 0;
    for (const match of text.matchAll(TOKENS)) {
        html += escapeHtml(text.slice(position, match.index));
        html +=
            match[1] !== undefined
                ? `<code class="inline-code">${escapeHtml(match[1])}</code>`
                : `<strong>${escapeHtml(match[2])}</strong>`;
        position = match.index + match[0].length;
    }
    return (html + escapeHtml(text.slice(position))).replace(/\n/g, '<br>');
}
