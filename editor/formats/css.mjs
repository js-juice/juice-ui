/**
 * Formats CSS by adding line breaks after blocks and declarations.
 * Strings and comments are kept intact.
 * @param {string} source CSS source.
 * @param {{indentSize?:number, tabSize?:number}} [options] Format options.
 * @returns {string}
 */
export function formatCss(source, options = {}) {
    const size = Number(options.indentSize ?? options.tabSize ?? 2) || 2;
    const unit = " ".repeat(size);
    const text = String(source ?? "").replace(/\r\n/g, "\n");
    const lines = [];
    let depth = 0;
    let token = "";
    let quote = "";
    let i = 0;

    const trimToken = () => token.replace(/\s+/g, " ").trim();

    const pushDeclaration = () => {
        const value = trimToken();
        token = "";
        if (value) lines.push(unit.repeat(depth) + value + ";");
    };

    while (i < text.length) {
        const ch = text[i];
        const next = text[i + 1];
        if (quote) {
            token += ch;
            if (ch === "\\") {
                token += next ?? "";
                i += 2;
                continue;
            }
            if (ch === quote) quote = "";
            i++;
            continue;
        }
        if (ch === "/" && next === "*") {
            const end = text.indexOf("*/", i + 2);
            const stop = end === -1 ? text.length : end + 2;
            const comment = text.slice(i, stop);
            const pending = trimToken();
            if (pending) {
                token = "";
                lines.push(unit.repeat(depth) + pending);
            }
            for (const line of comment.split("\n")) lines.push(unit.repeat(depth) + line.trim());
            i = stop;
            continue;
        }
        if (ch === '"' || ch === "'") {
            quote = ch;
            token += ch;
            i++;
            continue;
        }
        if (ch === "{") {
            const selector = trimToken().replace(/\s*\{$/, "");
            token = "";
            if (depth === 0 && lines.length && selector && !lines[lines.length - 1].endsWith("{")) {
                lines.push("");
            }
            lines.push(unit.repeat(depth) + selector + (selector ? " {" : "{"));
            depth++;
            i++;
            continue;
        }
        if (ch === "}") {
            const pending = trimToken().replace(/;$/, "");
            if (pending) lines.push(unit.repeat(depth) + pending + ";");
            token = "";
            depth = Math.max(0, depth - 1);
            lines.push(unit.repeat(depth) + "}");
            i++;
            while (i < text.length && /\s/.test(text[i])) i++;
            if (depth === 0 && i < text.length && text[i] !== "}") lines.push("");
            continue;
        }
        if (ch === ";") {
            pushDeclaration();
            i++;
            continue;
        }
        token += ch;
        i++;
    }
    const pending = trimToken();
    if (pending) lines.push(unit.repeat(depth) + pending);
    return lines.join("\n");
}

export default {
    id: "css",
    label: "CSS",
    language: "css",
    extensions: [".css"],
    options: {
        tabSize: 2,
        insertSpaces: true,
        wordWrap: "on",
        autoClosingBrackets: "always",
        autoIndent: "full"
    },
    theme: {
        base: "vs-dark",
        inherit: true,
        rules: [
            { token: "tag.css", foreground: "d7ba7d" },
            { token: "selector.css", foreground: "d7ba7d" },
            { token: "attribute.name.css", foreground: "9cdcfe" },
            { token: "attribute.value.css", foreground: "ce9178" },
            { token: "string.css", foreground: "ce9178" },
            { token: "number.css", foreground: "b5cea8" },
            { token: "comment.css", foreground: "6a9955" },
            { token: "comment", foreground: "6a9955" },
            { token: "keyword.css", foreground: "569cd6" }
        ],
        colors: {
            "editor.background": "#1e1e1e",
            "editor.foreground": "#d4d4d4"
        }
    },
    format: formatCss
};
