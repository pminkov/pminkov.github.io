// Find an element that can be absent from the current view.
export function findElement(selector, root = document) {
    return root.querySelector(selector);
}
// Access markup required by the page or by the currently rendered view.
export function requireElement(selector, root = document) {
    const element = findElement(selector, root);
    if (!element)
        throw new Error(`Missing page element: ${selector}`);
    return element;
}
// Read rejection text without assuming every thrown value is an Error.
export function errorMessage(error) {
    return error instanceof Error ? error.message : String(error);
}
