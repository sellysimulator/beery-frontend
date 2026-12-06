/* The HUD's fixed copy lives beside the HUD that renders it. `PROMPT_COPY` is
   the keyboard vocabulary this overlay teaches and `TOUCH_PROMPT_COPY` the
   touch one, and both live in this file on purpose: a second copy of
   "Esc to close" in a legend and in a test fixture is a copy that drifts. */
import { PANEL_TITLE } from './panelTitle'
import type { InteractTargetId } from './sceneModel'

/**
 * The fixed copy of the overlay — the controls the player has, in the words the
 * prompts use.
 *
 * The per-state desk prompt is **not** here: it is a pure function of
 * the props in `sceneModel.ts`, and the HUD only renders the string the model
 * already produced. What lives here is the vocabulary that never varies with
 * game state, which is exactly the part a legend and a test both need to name.
 */
export const PROMPT_COPY: Record<'move' | 'look' | 'interact' | 'close', string> = {
  move: 'W A S D or the arrow keys — walk',
  look: 'Drag with the mouse — look around',
  interact: 'E at the desk, the ledger wall or the team board — open it',
  close: 'Esc — close the panel you just opened',
}

/**
 * The same four lines for a finger. Shown instead of `PROMPT_COPY`
 * on a coarse pointer, because "W A S D" on a phone is a legend for a keyboard
 * that is not there. Short on purpose: on a 375 px screen the legend shares
 * its row with the 2D/3D toggle and wraps into whatever is left.
 */
export const TOUCH_PROMPT_COPY: Record<'move' | 'look' | 'interact' | 'close', string> = {
  move: 'Pad — walk and turn',
  look: 'Drag — look around',
  interact: 'Open — at a station',
  close: 'Close — shut a panel',
}

/** The label of the tappable interact button: the action, then the station by
 *  the panel's own title, so the button and the panel it opens agree. */
export function interactLabel(id: InteractTargetId): string {
  return `Open · ${PANEL_TITLE[id]}`
}
