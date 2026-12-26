// Opening the user guide in the browser, from the help buttons and the menu.
import { Notify } from './lib/toasts';

/** Open the user guide at one of its headings (from lib/help-links). */
export async function OpenHelp(Heading: string): Promise<void> {
  try {
    await window.API.OpenGuide(Heading);
  } catch {
    void Notify('The user guide could not be opened. It is at showtrak.co.uk/docs.', 'error');
  }
}
