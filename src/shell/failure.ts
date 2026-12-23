/**
 * The game could not start. That is the one thing said in plain words outside the menu, because the alternative is a black page.
 *
 * main.ts imports this file before anything else, so that whatever goes wrong afterwards, in any module, in any worker, ends up here until `started` is called.
 * Nothing is swallowed: the error goes on to the console as it would have.
 */
import { BrokenSave, SAVE_KEY } from './save.ts';

const onError = (e: ErrorEvent): void => tell(e.error ?? e.message);
const onRejection = (e: PromiseRejectionEvent): void => tell(e.reason);
addEventListener('error', onError);
addEventListener('unhandledrejection', onRejection);

/** The first picture has been drawn. From now on errors are for the console alone. */
export function started(): void {
  removeEventListener('error', onError);
  removeEventListener('unhandledrejection', onRejection);
}

function tell(reason: unknown): void {
  // The first thing that went wrong is the reason for the rest.
  if (document.querySelector('#failure')) return;
  const box = document.createElement('div'), line = document.createElement('p');
  box.id = 'failure';
  box.style.cssText = 'position: fixed; inset: 0; overflow: auto; padding: 1em; background: #000; color: #fff; font: 16px sans-serif; text-align: center';
  line.textContent = `The game could not start: ${reason instanceof Error ? reason.message : String(reason)}`;
  box.append(line);
  if (reason instanceof BrokenSave) {
    const button = document.createElement('button');
    button.textContent = 'Delete the saved game and start again';
    button.style.cssText = 'font: inherit; padding: 0.5em 1em';
    button.onclick = () => { localStorage.removeItem(SAVE_KEY); location.reload(); };
    box.append(button);
  }
  document.body.append(box);
}
