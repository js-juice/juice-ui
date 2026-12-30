import Component from "../component.mjs";
import JuiceEditor from "../editor/editor.mjs";

const DEFAULT_PREVIEW_HEIGHT = 560;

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

/**
 * Splits a combined example file into markup, styles, controls, and scripts.
 * @param {string} source Example HTML source.
 * @returns {{html:string, css:string, controls:string, scripts:string}}
 */
export function splitPlaygroundSource(source) {
    const styles = [];
    const scripts = [];
    let rest = String(source ?? "");
    rest = rest.replace(/<style\b[^>]*>([\s\S]*?)<\/style>/gi, (_match, css) => {
        const value = String(css || "").trim();
        if (value) styles.push(value);
        return "";
    });
    rest = rest.replace(/<script\b([^>]*)>([\s\S]*?)<\/script>/gi, (match) => {
        scripts.push(match);
        return "";
    });
    const template = document.createElement("template");
    template.innerHTML = rest;
    let controls = "";
    const controlsEl = template.content.querySelector(
        ".example-controls, .controls, [data-playground-controls], timeline-controls, particle-controls"
    );
    if (controlsEl) {
        controls = controlsEl.outerHTML.trim();
        controlsEl.remove();
    }
    return {
        html: template.innerHTML.trim(),
        css: styles.join("\n\n").trim(),
        controls,
        scripts: scripts.join("\n").trim()
    };
}

/**
 * Builds the preview document that combines the playground parts.
 * @param {{html:string, css:string, controls:string, scripts:string}} state Playground source parts.
 * @param {string} baseHref Base URL for relative assets and imports.
 * @param {string} juiceRoot Juice root URL.
 * @returns {string}
 */
export function buildPlaygroundDocument(state, baseHref, juiceRoot) {
    const root = normalizeBase(juiceRoot);
    const base = baseHref || new URL(".", location.href).href;
    const juiceHref = new URL("juice.js", root).href;
    return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<base href="${escapeAttr(base)}">
<style>
html, body { margin: 0; padding: 0; box-sizing: border-box; }
${state.css || ""}
</style>
<script type="module">
import juice from "${escapeAttr(juiceHref)}";
window.juice = juice;
window.juiceRoot = "${escapeAttr(root)}";
</script>
</head>
<body>
${state.html || ""}
${state.controls || ""}
${state.scripts || ""}
</body>
</html>`;
}

export default class JuicePlayground extends Component.HTMLElement {
    static tag = "juice-playground";
    static config = { shadow: false, renderable: false };

    _examples = [];
    _source = { html: "", css: "", controls: "", scripts: "" };
    _original = { html: "", css: "", controls: "", scripts: "" };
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
    juice-playground .jp-format { margin-left: auto; padding: 4px 10px; border: 1px solid #d7b8a8; border-radius: 6px; background: #fff; color: #1f1f22; font: inherit; font-size: 0.78rem; cursor: pointer; }
    juice-playground .jp-format:hover { background: #ffe9dd; }
    juice-playground .jp-panel-body { padding: 10px; min-width: 0; }
    juice-playground juice-editor { height: 220px; }
    juice-playground juice-editor[data-editor="css"] { height: 200px; }
    juice-playground juice-editor[data-editor="controls"] { height: 150px; }
    juice-playground .jp-preview-frame { display: block; width: 100%; height: ${escapeAttr(String(this._previewHeight).match(/^\d+$/) ? this._previewHeight + "px" : this._previewHeight)}; min-height: 360px; border: 0; background: #fff; }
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
                <div class="jp-panel-head"><h3>HTML</h3><span>Markup for the preview</span><button type="button" class="jp-format" data-format-editor="html">Format</button></div>
                <div class="jp-panel-body"><juice-editor data-editor="html" language="html"></juice-editor></div>
            </section>
            <section class="jp-panel">
                <div class="jp-panel-head"><h3>Styles</h3><span>CSS for the preview</span><button type="button" class="jp-format" data-format-editor="css">Format</button></div>
                <div class="jp-panel-body"><juice-editor data-editor="css" language="css"></juice-editor></div>
            </section>
            <section class="jp-panel">
                <div class="jp-panel-head"><h3>Controls</h3><span>Load a controls HTML file or edit controls markup</span></div>
                <div class="jp-panel-body"><juice-editor data-editor="controls" language="html"></juice-editor></div>
            </section>
        </div>
        <section class="jp-panel">
            <div class="jp-panel-head"><h3>Preview</h3><span>Updates when the editors change</span></div>
            <iframe class="jp-preview-frame" title="Playground preview"></iframe>
        </section>
    </div>
</div>`;
        this._select = this.querySelector(".jp-select");
        this._status = this.querySelector(".jp-status");
        this._frame = this.querySelector(".jp-preview-frame");
        this._editors = {
            html: this.querySelector('juice-editor[data-editor="html"]'),
            css: this.querySelector('juice-editor[data-editor="css"]'),
            controls: this.querySelector('juice-editor[data-editor="controls"]')
        };
        this._editors.html.value = this._source.html;
        this._editors.css.value = this._source.css;
        this._editors.controls.value = this._source.controls;

        this.addEventListener("editor-change", () => this._schedulePreview());
        this.querySelector(".jp-run").addEventListener("click", () => this.updatePreview());
        this.querySelector(".jp-reset").addEventListener("click", () => this.reset());
        const fileInput = this.querySelector(".jp-controls-file");
        this.querySelector(".jp-load-controls").addEventListener("click", () => fileInput.click());
        for (const button of this.querySelectorAll(".jp-format")) {
            button.addEventListener("click", async () => {
                const editor = this._editors[button.dataset.formatEditor];
                if (!editor) return;
                await editor.formatCode();
                this._schedulePreview();
            });
        }
        fileInput.addEventListener("change", async () => {
            const file = fileInput.files && fileInput.files[0];
            fileInput.value = "";
            if (!file) return;
            try {
                const text = await file.text();
                this._editors.controls.value = text;
                this._source.controls = text;
                this._setStatus(`Loaded controls from ${file.name}.`);
                this.updatePreview();
            } catch (error) {
                this._setStatus("Could not load the controls file.", true);
            }
        });
        this._select.addEventListener("change", () => {
            const example = this._examples.find((item) => item.url === this._select.value || item.id === this._select.value);
            if (example) this.loadExample(example);
        });
        this.setExamples(this._examples);
        const src = this.getAttribute("src");
        if (src) this.loadExampleUrl(src);
        this._frame.addEventListener("load", () => this._setStatus("Preview updated."));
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
            if (this._editors) {
                this._editors.html.value = parts.html;
                this._editors.css.value = parts.css;
                this._editors.controls.value = parts.controls;
            }
            this.updatePreview();
        } catch (error) {
            this._setStatus("Could not load example: " + (error && error.message ? error.message : String(error)), true);
        }
    }

    reset() {
        if (!this._original) return;
        this._source = { ...this._original };
        this._editors.html.value = this._source.html;
        this._editors.css.value = this._source.css;
        this._editors.controls.value = this._source.controls;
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
        this._source = {
            html: this._editors.html.value,
            css: this._editors.css.value,
            controls: this._editors.controls.value,
            scripts: this._original.scripts || ""
        };
        this._frame.srcdoc = buildPlaygroundDocument(this._source, this._baseHref, this._juiceRoot);
    }

    _setStatus(message, error = false) {
        if (!this._status) return;
        this._status.textContent = message;
        this._status.style.color = error ? "#a1201a" : "#6b4a3c";
    }
}

customElements.define(JuicePlayground.tag, JuicePlayground);
