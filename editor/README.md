# Editor

`juice-editor` is a code editor component. You can use it alone or inside the playground.

## Format files

Format files set the language, editor options, syntax colors, and an optional formatter. Built-in formats live in `formats/`:

- `html.mjs`
- `css.mjs`
- `javascript.mjs`
- `json.mjs`

Set the format with `format="html"` or `language="css"`. You can also load a format module from a path or URL with `format="./my-format.mjs"`, set `editor.format = { ... }`, or call `registerFormat(name, format)` from `formats/index.mjs`.

## Example

```html
<script type="module" src="/ui/editor/editor.mjs"></script>
<juice-editor language="html" value="<div class='card'>Hello</div>"></juice-editor>
```
