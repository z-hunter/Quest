// Vite watches glob matches even when only production calls this function.
// Keep file additions and removals from hot-reloading the running editor.
if (import.meta.hot) import.meta.hot.accept();

export function getBundledObjectTextIds(): string[] {
  // Object.keys lets Vite include filenames without importing the JSON payloads.
  return Object.keys(import.meta.glob('/public/text/objects/**/*.json')).map((path) =>
    path.slice('/public/text/objects/'.length, -'.json'.length)
  );
}
