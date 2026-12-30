const VOID_TAGS = new Set(["area", "base", "br", "col", "embed", "hr", "img", "input", "link", "meta", "param", "source", "track", "wbr"]);

function classifyTag(raw) {
    const match = /^<\/?\s*([a-zA-Z][\w:-]*)/.exec(raw);
    return match ? match[1].toLowerCase() : "";
}

/**
 * Indents HTML lines. It keeps text and attribute content unchanged.
 * @param {string} source HTML source.
 * @param {{indentSize?:number, tabSize?:number}} [options] Format options.
 * @returns {string}
 */
export function formatHtml(source, options = {}) {
    const size = Number(options.indentSize ?? options.tabSize ?? 2) || 2;
    const unit = " ".repeat(size);
    let depth = 0;
    const lines = [];
    for (const raw of String(source ?? "").replace(/\r\n/g, "\n").split("\n")) {
        const line = raw.trim();
        if (!line) continue;
        const leadingClose = /^<\//.test(line);
        if (leadingClose) depth = Math.max(0, depth - 1);
        lines.push(unit.repeat(depth) + line);
        const tags = line.match(/<\/?[a-zA-Z][^>]*>/g) || [];
        let opens = 0;
        let closes = 0;
        for (const tag of tags) {
            if (/^<\//.test(tag)) closes++;
            else if (!/\/>$/.test(tag) && !VOID_TAGS.has(classifyTag(tag))) opens++;
        }
        if (leadingClose) closes = Math.max(0, closes - 1);
        depth = Math.max(0, depth + opens - closes);
    }
    return lines.join("\n");
}

export default {
    id: "html",
    label: "HTML",
    language: "html",
    extensions: [".html", ".htm"],
    options: {
        tabSize: 2,
        insertSpaces: true,
        wordWrap: "on",
        autoClosingBrackets: "always",
        autoClosingQuotes: "always",
        autoIndent: "full"
    },
    theme: {
        base: "vs-dark",
        inherit: true,
        rules: [
            { token: "tag", foreground: "569cd6" },
            { token: "metatag", foreground: "569cd6" },
            { token: "attribute.name", foreground: "9cdcfe" },
            { token: "attribute.value", foreground: "ce9178" },
            { token: "delimiter.html", foreground: "808080" },
            { token: "comment", foreground: "6a9955" },
            { token: "text", foreground: "d4d4d4" }
        ],
        colors: {
            "editor.background": "#1e1e1e",
            "editor.foreground": "#d4d4d4"
        }
    },
    format: formatHtml
};
