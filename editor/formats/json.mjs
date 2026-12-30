export default {
    id: "json",
    label: "JSON",
    language: "json",
    extensions: [".json"],
    options: {
        tabSize: 2,
        insertSpaces: true,
        wordWrap: "on",
        autoIndent: "full"
    },
    theme: {
        base: "vs-dark",
        inherit: true,
        rules: [
            { token: "string.key.json", foreground: "9cdcfe" },
            { token: "string.value.json", foreground: "ce9178" },
            { token: "number", foreground: "b5cea8" },
            { token: "keyword", foreground: "569cd6" },
            { token: "delimiter", foreground: "d4d4d4" }
        ],
        colors: {
            "editor.background": "#1e1e1e",
            "editor.foreground": "#d4d4d4"
        }
    }
};
