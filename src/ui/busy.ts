/** Shows a button as working (its icon spins, see .busy in style.css) while `action` runs. */
export async function busy<T>(button: EventTarget | null | undefined, action: () => Promise<T>) {
  const b = button instanceof HTMLButtonElement ? button : null;
  b?.classList.add('busy');
  b?.setAttribute('aria-busy', 'true');
  try {
    return await action();
  } finally {
    b?.classList.remove('busy');
    b?.removeAttribute('aria-busy');
  }
}
