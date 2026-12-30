# Playground

Browser components for editing example code and previewing it.

- `../editor/editor.mjs`: `juice-editor`, a separate editor component. It loads format files from `../editor/formats/`.
- `playground.mjs`: `juice-playground`, an HTML, styles, and controls editor with a live preview. It uses `juice-editor` for each code area.

## Example

```html
<script type="module" src="/ui/playground/playground.mjs"></script>
<juice-playground src="/docs/assets/animation-examples/stage.html"></juice-playground>
```
