// Controls owned by the native file pickers and modal shell in index.html.
type Field = "#files" | "#folder" | "#json" | "#verify-file";
type Modal = "#folder-choice" | "#player";
export function $(selector: Field): HTMLInputElement;
export function $(selector: Modal): HTMLDialogElement;
export function $(selector: string): HTMLElement;
export function $(selector: string) {
  const node = document.querySelector<HTMLElement>(selector);
  if (!node) throw Error("Missing element " + selector);
  return node;
}
export const button = (id: string) =>
  document.getElementById(id) as HTMLButtonElement;

// Let the named dialog receive initial focus. Focusing the first action can
// make a Close or Delete button look selected before the user has touched it.
export function present(
  dialog: HTMLDialogElement,
  field?: HTMLInputElement | null,
) {
  const target = field ?? dialog;
  target.autofocus = true;
  if (!dialog.open) dialog.showModal();
  // Reused dialogs (for example Now Playing ↔ Queue) do not rerun autofocus.
  if (document.activeElement !== target) target.focus({ preventScroll: true });
}
