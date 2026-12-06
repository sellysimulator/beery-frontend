import type { Board3DPanelId } from './Board3DPanels'

/**
 * Each panel's heading. Exported because the HUD's Open button names the panel
 * it opens by this same title — one copy, so the button and the
 * heading it opens onto cannot disagree.
 */
export const PANEL_TITLE: Record<Board3DPanelId, string> = {
  'order-desk': 'The order desk',
  'ledger-wall': 'The ledger wall',
  'team-board': 'The team board',
}
