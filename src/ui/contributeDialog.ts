const dialog = document.querySelector<HTMLDialogElement>('#contribute')!;

/** SUMÁ CÓDIGO O ARTE: the repo is public, so no login and no access request; just where to start (index.html). */
export async function openContribute() {
  if (!dialog.open) dialog.showModal();
}
