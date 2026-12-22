/** Where keyboard focus goes when the control that had it is gone. */
export function focusPageTitle() {
  document.querySelector<HTMLElement>("h1")?.focus();
}
