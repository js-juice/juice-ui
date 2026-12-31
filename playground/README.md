# Playground

`juice-playground` combines HTML, styles, JavaScript, a Juice form for controls, and a live preview.

- `../editor/editor.mjs`: `juice-editor`, the code editor component.
- `playground.mjs`: `juice-playground`. It uses one `juice-editor` with tabs for HTML, Styles, and JavaScript. Click a tab to load that code. Edits update the preview.

## Controls form

The controls area is a basic `juice-form`. It emits `controls-update` events on the playground when a control changes. The values are also posted to the preview iframe. The preview shows them in a small readout and fires a `playground:controls` event with `{ values }`.

Set controls with HTML or with a JavaScript builder:

```js
playground.setControls(`
    <input-number name="speed" label="Speed" value="1" min="0" max="5" step="0.1"></input-number>
`);

playground.setControls((form, playground) => {
    const speed = document.createElement("input-range");
    speed.setAttribute("name", "speed");
    speed.setAttribute("min", "0");
    speed.setAttribute("max", "5");
    speed.setAttribute("value", "1");
    form.appendChild(speed);
});
```

Load controls from a file with the **Load controls** button.

## Example

```html
<script type="module" src="/ui/playground/playground.mjs"></script>
<juice-playground src="/docs/assets/animation-examples/stage.html"></juice-playground>
```
