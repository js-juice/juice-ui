import html from "./html.mjs";
import css from "./css.mjs";
import javascript from "./javascript.mjs";
import json from "./json.mjs";

const formats = new Map([
    ["html", html],
    ["css", css],
    ["javascript", javascript],
    ["js", javascript],
    ["json", json]
]);

/**
 * Registers a custom format module so it can be loaded by name.
 * @param {string} name Format name.
 * @param {Object} format Format module object.
 */
export function registerFormat(name, format) {
    if (!name || !format) return;
    formats.set(String(name).toLowerCase(), format);
}

export function getFormat(name) {
    return formats.get(String(name || "").toLowerCase()) || null;
}

export function listFormats() {
    return Array.from(formats.keys());
}

/**
 * Loads a format by name, or imports a format module from a relative path or URL.
 * @param {string|Object} nameOrUrl Format name, module path, URL, or format object.
 * @param {string} [baseUrl] Base URL for module paths.
 * @returns {Promise<Object|null>}
 */
export async function loadFormat(nameOrUrl, baseUrl) {
    if (nameOrUrl && typeof nameOrUrl === "object") return nameOrUrl;
    const key = String(nameOrUrl || "html").trim();
    if (!key) return html;
    const builtin = formats.get(key.toLowerCase());
    if (builtin) return builtin;
    if (!/[./\\:]/.test(key)) {
        return { id: key.toLowerCase(), label: key, language: key.toLowerCase(), options: { tabSize: 4, insertSpaces: true, wordWrap: "on" } };
    }
    const base = baseUrl || import.meta.url;
    const url = new URL(key, base).href;
    const mod = await import(url);
    return mod.default || mod;
}

export { html, css, javascript, json };
