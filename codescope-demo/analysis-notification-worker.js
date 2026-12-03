"use strict";
/// <reference lib="webworker" />
const worker = globalThis;
// Open the saved result, reusing a window that already has the exact URL.
worker.addEventListener('notificationclick', (event) => {
    const data = event.notification.data;
    event.notification.close();
    if (typeof data?.href === 'string')
        event.waitUntil(openAnalysisNotification(data.href));
});
// Bring an existing result into view or open its route in the browser.
async function openAnalysisNotification(href) {
    const url = new URL(href, worker.location.origin).href;
    const windows = await worker.clients.matchAll({ type: 'window', includeUncontrolled: true });
    const existing = windows.find(
    // Leave other CodeScope tabs and their in-progress edits alone.
    (client) => client.url === url);
    return existing ? existing.focus() : worker.clients.openWindow(url);
}
