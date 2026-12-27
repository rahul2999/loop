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
