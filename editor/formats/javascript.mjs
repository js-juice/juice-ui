export default {
    id: "javascript",
    label: "JavaScript",
    language: "javascript",
    extensions: [".js", ".mjs", ".cjs"],
    options: {
        tabSize: 4,
        insertSpaces: true,
        wordWrap: "on",
        autoClosingBrackets: "always",
        autoIndent: "full"
    },
    theme: {
        base: "vs-dark",
        inherit: true,
        rules: [
            { token: "keyword", foreground: "569cd6" },
            { token: "keyword.control", foreground: "c586c0" },
            { token: "string", foreground: "ce9178" },
            { token: "number", foreground: "b5cea8" },
            { token: "comment", foreground: "6a9955" },
            { token: "identifier", foreground: "d4d4d4" },
            { token: "type.identifier", foreground: "4ec9b0" },
            { token: "delimiter", foreground: "d4d4d4" }
        ],
        colors: {
            "editor.background": "#1e1e1e",
            "editor.foreground": "#d4d4d4"
        }
    }
};
