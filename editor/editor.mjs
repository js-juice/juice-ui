import Component from "../component.mjs";
import { loadFormat } from "./formats/index.mjs";

// @preview <juice-editor language="html" value="<div>Hello</div>" style="display:block;height:140px"></juice-editor>

const MONACO_BASE = "https://cdn.jsdelivr.net/npm/monaco-editor@0.52.2";
let monacoPromise = null;
let editorStyleReady = false;
const definedThemes = new Set();

function ensureEditorStyle() {
    if (editorStyleReady || typeof document === "undefined") return;
    editorStyleReady = true;
    const style = document.createElement("style");
    style.id = "juice-editor-styles";
    style.textContent = `
        juice-editor { display: block; position: relative; min-height: 120px; border: 1px solid #d7dbe3; border-radius: 8px; overflow: hidden; background: #1e1e1e; }
        juice-editor .je-shell { position: relative; width: 100%; height: 100%; }
        juice-editor .je-textarea { display: block; width: 100%; height: 100%; min-height: 120px; margin: 0; padding: 10px 12px; border: 0; outline: 0; resize: none; box-sizing: border-box; background: #1e1e1e; color: #e6e6e6; font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace; font-size: 13px; line-height: 1.5; tab-size: 4; white-space: pre; overflow: auto; }
        juice-editor .je-monaco { position: absolute; inset: 0; }
    `;
    document.head.appendChild(style);
}

export function loadMonaco() {
    if (monacoPromise) return monacoPromise;
    globalThis.MonacoEnvironment = {
        getWorker(_moduleId, label) {
            const workers = {
                json: "language/json/json.worker.js",
                css: "language/css/css.worker.js",
                html: "language/html/html.worker.js",
                javascript: "language/typescript/ts.worker.js",
                typescript: "language/typescript/ts.worker.js"
            };
            const path = workers[label] || "editor/editor.worker.js";
            return new Worker(`${MONACO_BASE}/esm/vs/${path}`, { type: "module" });
        }
    };
    monacoPromise = import(`${MONACO_BASE}/+esm`).catch(() => null);
    return monacoPromise;
}

function themeName(format) {
    return "juice-" + String(format.id || format.language || "html").replace(/[^a-z0-9_-]/gi, "-").toLowerCase();
}

function applyTheme(monaco, format) {
    if (!format.theme) return "vs-dark";
    const name = themeName(format);
    if (!definedThemes.has(name)) {
        monaco.editor.defineTheme(name, {
            base: format.theme.base || "vs-dark",
            inherit: format.theme.inherit !== false,
            rules: format.theme.rules || [],
            colors: format.theme.colors || {}
        });
        definedThemes.add(name);
    }
    return name;
}

/**
 * Code editor component. Loads a format module that sets the language,
 * editor options, syntax colors, and an optional formatter.
 */
export default class JuiceEditor extends Component.HTMLElement {
    static tag = "juice-editor";
    static config = { shadow: false, renderable: false };

    onFirstConnect() {
        ensureEditorStyle();
        this._value = this._value ?? this.getAttribute("value") ?? "";
        this._formatName = this._formatName || this.getAttribute("format") || this.getAttribute("language") || "html";
        this._language = this._language || this.getAttribute("language") || "html";
        this.innerHTML = `<div class="je-shell"><textarea class="je-textarea" spellcheck="false" aria-label="Code editor"></textarea></div>`;
        this._textarea = this.querySelector(".je-textarea");
        this._textarea.value = this._value;
        this._textarea.addEventListener("input", () => {
            this._value = this._textarea.value;
            this._emitChange();
        });
        this._textarea.addEventListener("keydown", (event) => {
            if (event.key !== "Tab" || event.shiftKey) return;
            event.preventDefault();
            const start = this._textarea.selectionStart;
            const end = this._textarea.selectionEnd;
            const value = this._textarea.value;
            this._textarea.value = value.slice(0, start) + "    " + value.slice(end);
            this._textarea.selectionStart = this._textarea.selectionEnd = start + 4;
            this._value = this._textarea.value;
            this._emitChange();
        });
        this._initPromise = this._init();
    }

    async _init() {
        const format = await this._resolveFormat();
        if (!format || !this.isConnected) return;
        const monaco = await loadMonaco();
        if (!monaco || !this.isConnected) return;
        if (this._format !== format) return;
        const host = document.createElement("div");
        host.className = "je-monaco";
        this.querySelector(".je-shell")?.appendChild(host);
        this._monaco = monaco;
        this._editor = monaco.editor.create(host, {
            value: this.value,
            language: this._language,
            theme: applyTheme(monaco, format),
            automaticLayout: true,
            fontSize: 13,
            lineNumbers: "on",
            lineDecorationsWidth: 8,
            scrollBeyondLastLine: false,
            fixedOverflowWidgets: true,
            padding: { top: 8, bottom: 8 },
            ...(format.options || {})
        });
        this._editor.onDidChangeModelContent(() => {
            this._value = this._editor.getValue();
            if (this._textarea) this._textarea.value = this._value;
            this._emitChange();
        });
        if (this._textarea) this._textarea.style.display = "none";
        this.classList.add("is-monaco");
        this.dispatchEvent(new CustomEvent("editor-ready", { bubbles: true, composed: true, detail: { format: this._formatName } }));
    }

    async _resolveFormat() {
        if (this._format && typeof this._format === "object") return this._format;
        const format = await loadFormat(this._formatName, this.getAttribute("format-base") || undefined);
        this._format = format;
        if (format) {
            if (!this.getAttribute("language") && format.language) this._language = format.language;
            this.setAttribute("data-format", format.id || format.language || "");
        }
        return format;
    }

    _emitChange() {
        this.dispatchEvent(
            new CustomEvent("editor-change", {
                bubbles: true,
                composed: true,
                detail: { value: this.value, language: this._language }
            })
        );
    }

    get value() {
        if (this._editor) return this._editor.getValue();
        if (this._textarea) return this._textarea.value;
        return this._value ?? "";
    }

    set value(value) {
        const next = String(value ?? "");
        this._value = next;
        if (this._editor) this._editor.setValue(next);
        if (this._textarea) this._textarea.value = next;
    }

    get language() {
        return this._language || "html";
    }

    set language(language) {
        const next = String(language || "html");
        this._language = next;
        if (this._editor && this._monaco) {
            this._monaco.editor.setModelLanguage(this._editor.getModel(), next);
        }
    }

    get format() {
        return this._format || null;
    }

    set format(format) {
        this._format = format && typeof format === "object" ? format : null;
        if (typeof format === "string") this._formatName = format;
        if (this._monaco && this._editor) {
            this._applyFormat(this._format);
        }
    }

    async setFormat(formatNameOrUrl) {
        this._formatName = String(formatNameOrUrl || this.getAttribute("language") || "html");
        this._format = null;
        const format = await this._resolveFormat();
        if (!format) return;
        if (format.language) this.language = format.language;
        if (this._monaco && this._editor) this._applyFormat(format);
    }

    _applyFormat(format) {
        if (!format) return;
        if (!this._editor || !this._monaco) return;
        const nextOptions = { ...(format.options || {}) };
        this._editor.updateOptions(nextOptions);
        if (format.language) {
            this._monaco.editor.setModelLanguage(this._editor.getModel(), format.language);
            this._language = format.language;
        }
        this._editor.setTheme(applyTheme(this._monaco, format));
    }

    /**
     * Formats the current code with the format module formatter, or with
     * Monaco's format action when the format module has no formatter.
     */
    async formatCode() {
        if (!this._format) await this._resolveFormat();
        const format = this._format;
        if (!format) return;
        if (typeof format.format === "function") {
            const next = format.format(this.value, format.options || {});
            if (typeof next === "string" && next !== this.value) this.value = next;
            return;
        }
        if (this._editor) {
            const action = this._editor.getAction("editor.action.formatDocument");
            if (action) await action.run();
        }
    }

    disconnectedCallback() {
        if (this._editor) {
            this._editor.dispose();
            this._editor = null;
        }
        super.disconnectedCallback?.();
    }
}

customElements.define(JuiceEditor.tag, JuiceEditor);
