import Component from "../component.mjs";
import JuiceEditor from "../editor/editor.mjs";
import "../../forms/components/juice-form.mjs";
import "../../forms/components/input-text.mjs";
import "../../forms/components/input-number.mjs";
import "../../forms/components/input-select.mjs";
import "../../forms/components/input-checkbox.mjs";
import "../../forms/components/input-radio.mjs";
import "../../forms/components/input-textarea.mjs";
import "../../forms/components/input-range.mjs";
import "../../forms/components/input-fieldset.mjs";
import "../../forms/components/input-button.mjs";
import "../../forms/components/input-color.mjs";

const DEFAULT_PREVIEW_HEIGHT = 560;

const EDITOR_TABS = {
    html: { format: "html", language: "html" },
    css: { format: "css", language: "css" },
    js: { format: "javascript", language: "javascript" }
};

const BASE_PAGE_CSS = `html, body {
    margin: 0;
    padding: 0;
    width: 100%;
    height: 100%;
    overflow: hidden;
    background: transparent;
    font-family: "Helvetica Neue", Helvetica, Arial, sans-serif;
}
*, *::before, *::after { box-sizing: border-box; }
body {
    display: flex;
    flex-direction: column;
}
body > animation-stage,
body > .viewport,
body > .example-stage {
    flex: 1 1 auto;
    min-height: 0;
    height: auto !important;
}
body > animation-stage {
    height: auto !important;
}`;

const GENERIC_SELECTOR_PATTERNS = [
    /^(html|body)$/i,
    /^\*\s*,\s*\*::before\s*,\s*\*::after$/i,
    /^body\s*>/i,
    /\.example-controls\b/i,
    /^\.example-stage$/i
];

function isGenericSelector(selector) {
    const cleaned = String(selector || "")
        .replace(/\/\*[\s\S]*?\*\//g, "")
        .split(",")
        .map((part) => part.trim())
        .filter(Boolean);
    if (!cleaned.length) return false;
    return cleaned.every((part) => GENERIC_SELECTOR_PATTERNS.some((pattern) => pattern.test(part)));
}

/**
 * Removes page-level styles that the playground adds itself.
 * @param {string} css CSS source.
 * @returns {string}
 */
export function stripGenericCss(css) {
    const source = String(css || "");
    let output = "";
    let index = 0;
    let boundary = 0;
    while (index < source.length) {
        const ch = source[index];
        if (ch === "/" && source[index + 1] === "*") {
            const end = source.indexOf("*/", index + 2);
            index = end === -1 ? source.length : end + 2;
            continue;
        }
        if (ch === '"' || ch === "'") {
            const quote = ch;
            index++;
            while (index < source.length) {
                if (source[index] === "\\") index += 2;
                else if (source[index] === quote) {
                    index++;
                    break;
                } else index++;
            }
            continue;
        }
        if (ch === "{") {
            const selector = source.slice(boundary, index).trim();
            let depth = 1;
            let cursor = index + 1;
            while (cursor < source.length && depth > 0) {
                const current = source[cursor];
                if (current === "/" && source[cursor + 1] === "*") {
                    const end = source.indexOf("*/", cursor + 2);
                    cursor = end === -1 ? source.length : end + 2;
                    continue;
                }
                if (current === '"' || current === "'") {
                    const quote = current;
                    cursor++;
                    while (cursor < source.length) {
                        if (source[cursor] === "\\") cursor += 2;
                        else if (source[cursor] === quote) {
                            cursor++;
                            break;
                        } else cursor++;
                    }
                    continue;
                }
                if (current === "{") depth++;
                else if (current === "}") depth--;
                cursor++;
            }
            const block = source.slice(boundary, cursor);
            const isAtRule = selector.startsWith("@");
            if (isAtRule || !isGenericSelector(selector)) output += block;
            index = cursor;
            boundary = cursor;
            continue;
        }
        index++;
    }
    if (boundary < source.length) output += source.slice(boundary);
    return output.trim();
}

function escapeAttr(value) {
    return String(value ?? "")
        .replace(/&/g, "&amp;")
        .replace(/"/g, "&quot;")
        .replace(/</g, "&lt;")
        .replace(/>/g, "&gt;");
}

function normalizeBase(url) {
    const value = String(url || "");
    return value.endsWith("/") ? value : value + "/";
}

function escapeHtml(value) {
    return escapeAttr(value);
}

function hasExplicitControls(source) {
    if (typeof source === "function") return true;
    if (source && typeof source === "object") return Boolean(source.setup || source.html);
    const html = String(source || "").trim();
    if (!html) return false;
    return /<(juice-form|form|input-[a-z0-9-]+)\b/i.test(html);
}

function inferAttributeType(name, value) {
    const text = String(value ?? "");
    if (text === "" || /^(true|false)$/i.test(text)) return "boolean";
    if (/^-?(?:\d+\.?\d*|\.\d+)$/.test(text)) return "number";
    if (/^#(?:[0-9a-f]{3}|[0-9a-f]{4}|[0-9a-f]{6}|[0-9a-f]{8})$/i.test(text)) return "color";
    return "text";
}

function componentKeyFor(tag, element, index) {
    const id = element.getAttribute("id");
    return id ? `${tag}#${id}` : `${tag}[${index}]`;
}

/**
 * Reads custom component attributes from example HTML.
 * @param {string} html Example markup.
 * @returns {Array<Object>}
 */
export function collectComponentAttributes(html) {
    const template = document.createElement("template");
    template.innerHTML = String(html ?? "");
    const definitions = [];
    const totals = {};
    for (const element of Array.from(template.content.querySelectorAll("*"))) {
        const tag = element.tagName.toLowerCase();
        if (!tag.includes("-")) continue;
        if (/^(input-|juice-|timeline-|particle-controls)/.test(tag)) continue;
        totals[tag] = (totals[tag] || 0) + 1;
        const index = totals[tag] - 1;
        const component = componentKeyFor(tag, element, index);
        const target = { id: element.getAttribute("id") || "", tag, index };
        for (const attribute of Array.from(element.attributes)) {
            const attr = attribute.name;
            if (["id", "class", "style", "slot", "part"].includes(attr) || attr.startsWith("data-") || attr.startsWith("on")) continue;
            const value = attribute.value;
            const type = inferAttributeType(attr, value);
            const key = `${component}.${attr}`;
            definitions.push({
                key,
                label: attr,
                componentLabel: component,
                attr,
                type,
                value: type === "boolean" ? value.toLowerCase() !== "false" : value,
                empty: value === "",
                target
            });
        }
    }
    return definitions;
}

function buildDefaultControlsHtml(definitions) {
    if (!definitions.length) return "";
    const multiple = new Set(definitions.map((item) => item.target.id || item.target.tag)).size > 1;
    return definitions
        .map((def) => {
            const label = multiple ? `${def.componentLabel}: ${def.label}` : def.label;
            const common = `name="${escapeHtml(def.key)}" label="${escapeHtml(label)}"`;
            if (def.type === "boolean") {
                return `<input-checkbox ${common}${def.value ? " checked" : ""}></input-checkbox>`;
            }
            if (def.type === "number") {
                const step = String(def.value).includes(".") ? "any" : "1";
                return `<input-number ${common} value="${escapeHtml(def.value)}" step="${step}"></input-number>`;
            }
            if (def.type === "color") {
                return `<input-color ${common} value="${escapeHtml(def.value)}"></input-color>`;
            }
            return `<input-text ${common} value="${escapeHtml(def.value)}"></input-text>`;
        })
        .join("\n");
}

/**
 * Splits a combined example file into markup, styles, controls, and scripts.
 * @param {string} source Example HTML source.
 * @returns {{html:string, css:string, controls:string, js:string, scripts:string, viewport:boolean}}
 */
export function splitPlaygroundSource(source) {
    const styles = [];
    const scripts = [];
    const jsBlocks = [];
    let rest = String(source ?? "");
    rest = rest.replace(/<style\b[^>]*>([\s\S]*?)<\/style>/gi, (_match, css) => {
        const value = String(css || "").trim();
        if (value) styles.push(value);
        return "";
    });
    rest = rest.replace(/<script\b([^>]*)>([\s\S]*?)<\/script>/gi, (match, attrs, code) => {
        const value = String(code || "").trim();
        if (/\bsrc\s*=/i.test(attrs || "")) scripts.push(match);
        else if (value) jsBlocks.push(value);
        return "";
    });
    const template = document.createElement("template");
    template.innerHTML = rest;
    let viewport = false;
    const viewportEl = Array.from(template.content.children).find((child) => child.classList.contains("viewport"));
    if (viewportEl) {
        viewport = true;
        viewportEl.replaceWith(...Array.from(viewportEl.childNodes));
    }
    let controls = "";
    const controlsEl = template.content.querySelector(
        ".example-controls, .controls, [data-playground-controls], timeline-controls, particle-controls"
    );
    if (controlsEl) {
        controls = controlsEl.matches(".example-controls") ? controlsEl.innerHTML.trim() : controlsEl.outerHTML.trim();
        controlsEl.remove();
    }
    return {
        html: template.innerHTML.trim(),
        css: stripGenericCss(styles.join("\n\n")).trim(),
        controls,
        js: jsBlocks.join("\n\n").trim(),
        scripts: scripts.join("\n").trim(),
        viewport
    };
}

/**
 * Builds the preview document that combines the playground parts.
 * The preview listens for control updates from the playground.
 * @param {{html:string, css:string, controls?:string, js?:string, scripts?:string}} state Playground source parts.
 * @param {string} baseHref Base URL for relative assets and imports.
 * @param {string} juiceRoot Juice root URL.
 * @returns {string}
 */
export function buildPlaygroundDocument(state, baseHref, juiceRoot) {
    const root = normalizeBase(juiceRoot);
    const base = baseHref || new URL(".", location.href).href;
    const juiceHref = new URL("juice.js", root).href;
    const html = state.viewport ? `<div class="viewport">\n${state.html || ""}\n</div>` : state.html || "";
    return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<base href="${escapeAttr(base)}">
<style>
${BASE_PAGE_CSS}
${state.css || ""}
.playground-controls-readout { position: fixed; right: 10px; bottom: 10px; z-index: 2147483647; max-width: 260px; margin: 0; padding: 6px 8px; border-radius: 6px; background: rgba(15, 23, 42, 0.84); color: #f8fafc; font: 11px/1.45 ui-monospace, SFMono-Regular, Menlo, Consolas, monospace; white-space: pre-wrap; pointer-events: none; }
.playground-controls-readout[hidden] { display: none; }
</style>
<script type="module">
import juice from "${escapeAttr(juiceHref)}";
window.juice = juice;
window.juiceRoot = "${escapeAttr(root)}";
</script>
</head>
<body>
<script>
(function () {
    window.addEventListener("error", function (event) {
        var message = event && event.message ? event.message : "";
        if (!message && event && event.target) {
            var target = event.target;
            message = "Failed to load " + (target.src || target.href || target.tagName || "resource");
        }
        if (!message) return;
        parent.postMessage({
            type: "playground:error",
            error: message,
            source: event.filename || "",
            line: event.lineno || 0,
            column: event.colno || 0
        }, "*");
    }, true);
    window.addEventListener("unhandledrejection", function (event) {
        var reason = event && event.reason;
        var message = reason && reason.message ? reason.message : String(reason || "Unhandled promise rejection");
        parent.postMessage({ type: "playground:error", error: message, source: "", line: 0, column: 0 }, "*");
    });
    var readout = document.createElement("pre");
    readout.className = "playground-controls-readout";
    readout.hidden = true;
    document.body.appendChild(readout);
    window.addEventListener("message", function (event) {
        var data = event.data;
        if (!data || data.type !== "playground:controls") return;
        var values = data.values || {};
        var updates = Array.isArray(data.updates) ? data.updates : [];
        for (var i = 0; i < updates.length; i++) {
            var update = updates[i] || {};
            var target = update.target || {};
            var element = null;
            if (target.id) element = document.getElementById(target.id);
            if (!element && target.tag) {
                element = document.querySelectorAll(target.tag)[Number(target.index) || 0] || null;
            }
            if (!element || !update.attribute) continue;
            if (update.type === "boolean") {
                var enabled = update.value === true || update.value === "true";
                if (enabled) element.setAttribute(update.attribute, update.empty ? "" : "true");
                else element.removeAttribute(update.attribute);
            } else {
                element.setAttribute(update.attribute, update.value == null ? "" : String(update.value));
            }
        }
        var entries = Object.keys(values).map(function (key) {
            var value = values[key];
            if (value && typeof value === "object") {
                try { value = JSON.stringify(value); } catch (error) { value = String(value); }
            }
            return key + ": " + value;
        });
        readout.hidden = entries.length === 0;
        readout.textContent = entries.join("\\n");
        window.dispatchEvent(new CustomEvent("playground:controls", { detail: { values: values, updates: updates } }));
    });
})();
</script>
${html}
${state.scripts || ""}
${state.js ? `<script type="module">\n${state.js}\n</script>` : ""}
</body>
</html>`;
}

function controlKey(element) {
    return element.getAttribute("name") || element.id || "";
}

function isButtonLike(element) {
    const tag = element.tagName.toLowerCase();
    if (tag === "button" || tag.endsWith("-button")) return true;
    return tag === "input" && /^(button|submit|reset)$/i.test(element.type || "");
}

function readControlValue(element) {
    const tag = element.tagName.toLowerCase();
    if (tag === "input-checkbox") return Boolean(element.checked);
    if (tag === "input" && /^(checkbox|radio)$/i.test(element.type || "")) return element.checked;
    if (typeof element.value !== "undefined") {
        const value = element.value;
        if (value && typeof value === "object" && "value" in value) return value.value;
        return value;
    }
    return element.getAttribute("value") ?? "";
}

/**
 * Reads the current values from a controls form.
 * @param {HTMLElement} form Controls form element.
 * @returns {Object}
 */
export function readFormValues(form) {
    const values = {};
    if (!form) return values;
    for (const element of form.querySelectorAll("input, select, textarea, [id], [name]")) {
        if (element.closest("juice-editor")) continue;
        const tag = element.tagName.toLowerCase();
        const isField =
            tag === "input" ||
            tag === "select" ||
            tag === "textarea" ||
            tag.startsWith("input-") ||
            tag.startsWith("juice-");
        if (!isField || tag === "juice-form" || isButtonLike(element)) continue;
        const key = controlKey(element);
        if (!key) continue;
        values[key] = readControlValue(element);
    }
    return values;
}

export default class JuicePlayground extends Component.HTMLElement {
    static tag = "juice-playground";
    static config = { shadow: false, renderable: false };

    _examples = [];
    _source = { html: "", css: "", controls: "", js: "", scripts: "", viewport: false };
    _original = { html: "", css: "", controls: "", js: "", scripts: "", viewport: false };
    _code = { html: "", css: "", js: "" };
    _activeTab = "html";
    _controlValues = {};
    _controlDefs = [];
    _controlUpdates = [];
    _usingDefaultControls = false;
    _defaultControlsHtml = "";
    _baseHref = "";
    _previewTimer = 0;
    _currentUrl = "";

    onFirstConnect() {
        this._juiceRoot = this.getAttribute("juice-root") || window.juiceRoot || new URL("../../", import.meta.url).href;
        this._previewHeight = this.getAttribute("height") || String(DEFAULT_PREVIEW_HEIGHT);
        this.innerHTML = `
<style>
    juice-playground { display: block; }
    juice-playground .jp-shell { display: flex; flex-direction: column; gap: 12px; }
    juice-playground .jp-toolbar { display: flex; flex-wrap: wrap; align-items: center; gap: 10px; padding: 10px 12px; background: #fff4ee; border: 1px solid #ecd9cf; border-radius: 10px; }
    juice-playground .jp-example { display: flex; align-items: center; gap: 8px; font-size: 0.85rem; font-weight: 600; color: #1f1f22; }
    juice-playground .jp-select { min-width: 190px; padding: 6px 8px; border: 1px solid #d7b8a8; border-radius: 6px; background: #fff; color: #1f1f22; font: inherit; }
    juice-playground .jp-actions { display: flex; flex-wrap: wrap; align-items: center; gap: 8px; margin-left: auto; }
    juice-playground .jp-button { padding: 6px 12px; border: 1px solid #d7b8a8; border-radius: 6px; background: #fff; color: #1f1f22; font: inherit; font-size: 0.85rem; cursor: pointer; }
    juice-playground .jp-button:hover { background: #ffe9dd; }
    juice-playground .jp-button--primary { background: #f05a28; border-color: #f05a28; color: #fff; }
    juice-playground .jp-button--primary:hover { background: #d94b1d; }
    juice-playground .jp-status { flex: 1 0 100%; min-height: 1.2em; font-size: 0.8rem; color: #6b4a3c; }
    juice-playground .jp-body { display: grid; grid-template-columns: minmax(0, 1.05fr) minmax(0, 1fr); gap: 14px; align-items: start; }
    juice-playground .jp-editors { display: flex; flex-direction: column; gap: 12px; min-width: 0; }
    juice-playground .jp-panel { display: flex; flex-direction: column; border: 1px solid #ecd9cf; border-radius: 10px; background: #fff; overflow: hidden; }
    juice-playground .jp-panel-head { display: flex; flex-wrap: wrap; align-items: center; gap: 8px; padding: 8px 12px; background: #fff4ee; border-bottom: 1px solid #ecd9cf; }
    juice-playground .jp-panel-head h3 { margin: 0; font-size: 0.9rem; color: #1f1f22; }
    juice-playground .jp-panel-head span { font-size: 0.78rem; color: #6b6b73; }
    juice-playground .jp-tabs { display: flex; flex-wrap: wrap; gap: 4px; }
    juice-playground .jp-tab { padding: 5px 12px; border: 1px solid transparent; border-radius: 6px; background: transparent; color: #6b4a3c; font: inherit; font-size: 0.85rem; font-weight: 600; cursor: pointer; }
    juice-playground .jp-tab:hover { background: #ffe9dd; }
    juice-playground .jp-tab.is-active { background: #fff; border-color: #d7b8a8; color: #1f1f22; }
    juice-playground .jp-panel-head .jp-tab-hint { font-size: 0.78rem; color: #6b6b73; }
    juice-playground .jp-format { margin-left: auto; padding: 4px 10px; border: 1px solid #d7b8a8; border-radius: 6px; background: #fff; color: #1f1f22; font: inherit; font-size: 0.78rem; cursor: pointer; }
    juice-playground .jp-format:hover { background: #ffe9dd; }
    juice-playground .jp-panel-body { padding: 10px; min-width: 0; }
    juice-playground juice-editor { height: 320px; }
    juice-playground .jp-controls-host { min-height: 70px; }
    juice-playground .jp-controls-form { display: block; }
    juice-playground .jp-controls-empty { margin: 0; font-size: 0.82rem; color: #6b6b73; }
    juice-playground .jp-preview-frame { display: block; width: 100%; height: ${escapeAttr(
        String(this._previewHeight).match(/^\d+$/) ? this._previewHeight + "px" : this._previewHeight
    )}; min-height: 360px; border: 0; background: #fff; }
    juice-playground .jp-preview-errors { border-top: 1px solid #f5c2be; background: #fdecea; color: #7f1d1d; }
    juice-playground .jp-preview-errors[hidden] { display: none; }
    juice-playground .jp-preview-errors-head { padding: 8px 12px 4px; font-size: 0.82rem; font-weight: 700; }
    juice-playground .jp-preview-errors-list { margin: 0; padding: 0 12px 10px 28px; max-height: 180px; overflow: auto; font: 11px/1.45 ui-monospace, SFMono-Regular, Menlo, Consolas, monospace; }
    juice-playground .jp-preview-errors-list li { margin: 0 0 4px; word-break: break-word; }
    @media (max-width: 980px) { juice-playground .jp-body { grid-template-columns: 1fr; } }
</style>
<div class="jp-shell">
    <div class="jp-toolbar">
        <label class="jp-example">Example
            <select class="jp-select" aria-label="Example"></select>
        </label>
        <div class="jp-actions">
            <button type="button" class="jp-button jp-button--primary jp-run">Run</button>
            <button type="button" class="jp-button jp-reset">Reset</button>
            <button type="button" class="jp-button jp-load-controls">Load controls</button>
            <input type="file" class="jp-controls-file" accept=".html,.htm,.txt" hidden>
        </div>
        <span class="jp-status" role="status"></span>
    </div>
    <div class="jp-body">
        <div class="jp-editors">
            <section class="jp-panel">
                <div class="jp-panel-head">
                    <div class="jp-tabs" role="tablist" aria-label="Editor code">
                        <button type="button" class="jp-tab is-active" role="tab" aria-selected="true" data-tab="html">HTML</button>
                        <button type="button" class="jp-tab" role="tab" aria-selected="false" data-tab="css">Styles</button>
                        <button type="button" class="jp-tab" role="tab" aria-selected="false" data-tab="js">JavaScript</button>
                    </div>
                    <span class="jp-tab-hint">Edit the code for the preview</span>
                    <button type="button" class="jp-format">Format</button>
                </div>
                <div class="jp-panel-body"><juice-editor data-editor="html" language="html"></juice-editor></div>
            </section>
            <section class="jp-panel">
                <div class="jp-panel-head"><h3>Controls</h3><span>Juice form controls. Changes are sent to the preview.</span></div>
                <div class="jp-panel-body">
                    <div class="jp-controls-host"></div>
                </div>
            </section>
        </div>
        <section class="jp-panel">
            <div class="jp-panel-head"><h3>Preview</h3><span>Updates when the editors change</span></div>
            <iframe class="jp-preview-frame" title="Playground preview"></iframe>
            <div class="jp-preview-errors" hidden>
                <div class="jp-preview-errors-head">Preview errors</div>
                <ul class="jp-preview-errors-list"></ul>
            </div>
        </section>
    </div>
</div>`;
        this._select = this.querySelector(".jp-select");
        this._status = this.querySelector(".jp-status");
        this._frame = this.querySelector(".jp-preview-frame");
        this._errorsEl = this.querySelector(".jp-preview-errors");
        this._errorsList = this.querySelector(".jp-preview-errors-list");
        this._previewErrorKeys = new Set();
        this._onPreviewMessage = (event) => {
            if (!this._frame || event.source !== this._frame.contentWindow) return;
            const data = event.data;
            if (data && data.type === "playground:error") this._addPreviewError(data);
        };
        window.addEventListener("message", this._onPreviewMessage);
        this._controlsHost = this.querySelector(".jp-controls-host");
        this._editor = this.querySelector("juice-editor");
        this._code = { html: this._source.html || "", css: this._source.css || "", js: this._source.js || "" };
        this._editor.value = this._code[this._activeTab];
        for (const tab of this.querySelectorAll(".jp-tab")) {
            tab.addEventListener("click", () => this._selectTab(tab.dataset.tab));
        }
        this.setControls(this._source.controls);

        this.addEventListener("editor-change", (event) => {
            if (event.target !== this._editor) return;
            this._code[this._activeTab] = this._editor.value;
            this._schedulePreview();
        });
        this.querySelector(".jp-run").addEventListener("click", () => this.updatePreview());
        this.querySelector(".jp-reset").addEventListener("click", () => this.reset());
        const fileInput = this.querySelector(".jp-controls-file");
        this.querySelector(".jp-load-controls").addEventListener("click", () => fileInput.click());
        fileInput.addEventListener("change", async () => {
            const file = fileInput.files && fileInput.files[0];
            fileInput.value = "";
            if (!file) return;
            try {
                const text = await file.text();
                this.setControls(text, { explicit: true });
                this._setStatus(`Loaded controls from ${file.name}.`);
                this._emitControls();
            } catch (error) {
                this._setStatus("Could not load the controls file.", true);
            }
        });
        for (const button of this.querySelectorAll(".jp-format")) {
            button.addEventListener("click", async () => {
                if (!this._editor) return;
                await this._editor.formatCode();
                this._code[this._activeTab] = this._editor.value;
                this._schedulePreview();
            });
        }
        this._select.addEventListener("change", () => {
            const example = this._examples.find((item) => item.url === this._select.value || item.id === this._select.value);
            if (example) this.loadExample(example);
        });
        this.setExamples(this._examples);
        const src = this.getAttribute("src");
        if (src) this.loadExampleUrl(src);
        this._frame.addEventListener("load", () => {
            this._postControls();
            this._setStatus("Preview updated.");
        });
    }

    /**
     * Sets the controls form. Accepts HTML markup, a builder function, or an
     * object with `html` and/or `setup` fields. A builder receives (form, playground).
     * @param {string|Function|{html?:string, setup?:Function}} source Controls source.
     */
    setControls(source, options = {}) {
        if (!this._controlsHost) return;
        this._source.controls = source ?? "";
        this._controlsHost.innerHTML = "";
        const form = document.createElement("juice-form");
        form.className = "jp-controls-form";
        this._controlsHost.appendChild(form);
        this._controlsForm = form;
        this._emptyNote = null;
        const explicit = options.explicit === true || hasExplicitControls(source);
        this._usingDefaultControls = !explicit;
        if (explicit) {
            const html = typeof source === "string" ? source : source?.html || "";
            const setup = typeof source === "function" ? source : source?.setup;
            if (html) form.innerHTML = html;
            if (typeof setup === "function") setup(form, this);
            this._controlDefs = [];
            if (!html && typeof setup !== "function") this._showEmptyControls("This example has no controls.");
        } else {
            this._renderDefaultControls();
        }
        if (!this._controlsBound) {
            this._controlsBound = true;
            const handler = (event) => {
                const target = event.target instanceof Element ? event.target : null;
                if (target && target.closest("juice-editor")) return;
                this._emitControls(event, target);
            };
            this._controlsHost.addEventListener("input", handler, true);
            this._controlsHost.addEventListener("change", handler, true);
            this._controlsHost.addEventListener("click", handler, true);
            this._controlsHost.addEventListener("input-button-click", handler, true);
        }
        this._controlValues = readFormValues(form);
        this._controlUpdates = this._buildControlUpdates();
    }

    _selectTab(name) {
        if (!EDITOR_TABS[name] || !this._editor) return;
        this._code[this._activeTab] = this._editor.value;
        this._activeTab = name;
        const tab = EDITOR_TABS[name];
        for (const button of this.querySelectorAll(".jp-tab")) {
            const active = button.dataset.tab === name;
            button.classList.toggle("is-active", active);
            button.setAttribute("aria-selected", active ? "true" : "false");
        }
        this._editor.setFormat(tab.format);
        this._editor.language = tab.language;
        this._editor.setAttribute("language", tab.language);
        this._editor.value = this._code[name] || "";
    }

    _loadCode(code) {
        this._code = { html: code.html || "", css: code.css || "", js: code.js || "" };
        if (this._editor) this._editor.value = this._code[this._activeTab] || "";
    }

    _showEmptyControls(message) {
        if (!this._controlsHost) return;
        this._emptyNote?.remove();
        const empty = document.createElement("p");
        empty.className = "jp-controls-empty";
        empty.textContent = message;
        this._controlsHost.appendChild(empty);
        this._emptyNote = empty;
    }

    _renderDefaultControls() {
        const form = this._controlsForm;
        if (!form) return;
        const html = this._code ? this._code.html || "" : this._source.html || "";
        this._defaultControlsHtml = html;
        this._controlDefs = collectComponentAttributes(html);
        form.innerHTML = buildDefaultControlsHtml(this._controlDefs);
        if (!this._controlDefs.length) this._showEmptyControls("This example has no component attributes for controls.");
        else this._emptyNote?.remove();
    }

    _buildControlUpdates() {
        if (!this._controlDefs.length) return [];
        return this._controlDefs.map((def) => ({
            key: def.key,
            target: def.target,
            attribute: def.attr,
            type: def.type,
            empty: def.empty,
            value: this._controlValues[def.key]
        }));
    }

    _emitControls(event = null, target = null) {
        const form = this._controlsForm;
        if (!form) return;
        this._controlValues = readFormValues(form);
        this._controlUpdates = this._buildControlUpdates();
        const detail = {
            values: { ...this._controlValues },
            updates: this._controlUpdates.map((item) => ({ ...item })),
            name: target ? controlKey(target) : "",
            value: target && !isButtonLike(target) ? readControlValue(target) : undefined,
            eventType: event ? event.type : "sync"
        };
        this.dispatchEvent(new CustomEvent("controls-update", { bubbles: true, composed: true, detail }));
        this._postControls();
    }

    _postControls() {
        if (!this._frame || !this._frame.contentWindow) return;
        this._frame.contentWindow.postMessage(
            {
                type: "playground:controls",
                values: { ...this._controlValues },
                updates: this._controlUpdates.map((item) => ({ ...item }))
            },
            "*"
        );
    }

    setExamples(examples = []) {
        this._examples = Array.isArray(examples) ? examples : [];
        if (!this._select) return;
        this._select.innerHTML = this._examples
            .map((item, index) => {
                const value = escapeAttr(item.url || item.id || String(index));
                const label = escapeAttr(item.title || item.id || item.file || value);
                return `<option value="${value}">${label}</option>`;
            })
            .join("");
        if (this._currentUrl) this._select.value = this._currentUrl;
    }

    async loadExample(example) {
        const url = typeof example === "string" ? example : example?.url;
        if (!url) return;
        await this.loadExampleUrl(url);
        if (this._select) this._select.value = this._currentUrl;
        if (example && example.title) this._setStatus(`Loaded ${example.title}.`);
    }

    async loadExampleUrl(url) {
        try {
            this._setStatus("Loading example...");
            const response = await fetch(url);
            if (!response.ok) throw new Error(`HTTP ${response.status}`);
            const source = await response.text();
            const parts = splitPlaygroundSource(source);
            this._source = parts;
            this._original = { ...parts };
            this._baseHref = this.getAttribute("base") || new URL(".", new URL(url, document.baseURI)).href;
            this._currentUrl = url;
            this._loadCode(parts);
            this.setControls(parts.controls);
            this._controlValues = readFormValues(this._controlsForm);
            this._controlUpdates = this._buildControlUpdates();
            this.updatePreview();
        } catch (error) {
            this._setStatus("Could not load example: " + (error && error.message ? error.message : String(error)), true);
        }
    }

    reset() {
        if (!this._original) return;
        this._source = { ...this._original };
        this._loadCode(this._source);
        this.setControls(this._source.controls);
        this._controlValues = readFormValues(this._controlsForm);
        this._controlUpdates = this._buildControlUpdates();
        this._setStatus("Reset to the example source.");
        this.updatePreview();
    }

    _schedulePreview() {
        clearTimeout(this._previewTimer);
        this._setStatus("Updating preview...");
        this._previewTimer = setTimeout(() => this.updatePreview(), 250);
    }

    updatePreview() {
        if (!this._frame) return;
        clearTimeout(this._previewTimer);
        if (this._editor) this._code[this._activeTab] = this._editor.value;
        const html = this._code.html || "";
        if (this._usingDefaultControls && this._defaultControlsHtml !== html) {
            this._renderDefaultControls();
            this._controlValues = readFormValues(this._controlsForm);
            this._controlUpdates = this._buildControlUpdates();
        }
        this._source = {
            html,
            css: this._code.css || "",
            controls: "",
            js: this._code.js || "",
            scripts: this._original.scripts || "",
            viewport: !!this._original.viewport
        };
        this._clearPreviewErrors();
        this._frame.srcdoc = buildPlaygroundDocument(this._source, this._baseHref, this._juiceRoot);
    }

    _clearPreviewErrors() {
        this._previewErrorKeys = new Set();
        if (this._errorsList) this._errorsList.innerHTML = "";
        if (this._errorsEl) this._errorsEl.hidden = true;
    }

    _addPreviewError(data) {
        if (!this._errorsEl || !this._errorsList) return;
        const message = String(data.error || "Preview error");
        const source = String(data.source || "");
        const line = Number(data.line) || 0;
        const column = Number(data.column) || 0;
        const location = source ? `${source.replace(/^.*\//, "")}${line ? `:${line}${column ? `:${column}` : ""}` : ""}` : "";
        const text = location ? `${message} (${location})` : message;
        if (this._previewErrorKeys.has(text)) return;
        this._previewErrorKeys.add(text);
        const item = document.createElement("li");
        item.textContent = text;
        this._errorsList.appendChild(item);
        while (this._errorsList.children.length > 20) this._errorsList.removeChild(this._errorsList.firstElementChild);
        this._errorsEl.hidden = false;
    }

    disconnectedCallback() {
        if (this._onPreviewMessage) window.removeEventListener("message", this._onPreviewMessage);
        super.disconnectedCallback?.();
    }

    _setStatus(message, error = false) {
        if (!this._status) return;
        this._status.textContent = message;
        this._status.style.color = error ? "#a1201a" : "#6b4a3c";
    }
}

customElements.define(JuicePlayground.tag, JuicePlayground);
