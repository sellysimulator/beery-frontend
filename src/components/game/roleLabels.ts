/**
 * The chain vocabulary: who each role buys from, sells to, hears its order
 * from and receives from, in the words the sentences on screen want. One copy,
 * imported by the banner, the order form, the recap and the 3D scene: a second
 * copy of "who the Distributor buys from" in three files is a copy that drifts.
 */
import type { Role } from '../../types/game'

/**
 * Who each role buys from, as the sentence "you buy from …" wants it.
 *
 * `null` for the Factory: it buys from nobody — it brews
 * (`beer-game-manual.md` Part 2 *The chain*).
 */
export const UPSTREAM_LABEL: Record<Role, string | null> = {
  RETAILER: 'the Wholesaler',
  WHOLESALER: 'the Distributor',
  DISTRIBUTOR: 'the Factory',
  FACTORY: null,
}

/** Who each role sells to, as the sentence "you sell to …" wants it. */
export const DOWNSTREAM_LABEL: Record<Role, string> = {
  RETAILER: 'the customer',
  WHOLESALER: 'the Retailer',
  DISTRIBUTOR: 'the Wholesaler',
  FACTORY: 'the Distributor',
}

/** Who places the incoming order, for the recap's "{X} ordered" row. */
export const DEMAND_SOURCE_LABEL: Record<Role, string> = {
  RETAILER: 'Customer',
  WHOLESALER: 'Retailer',
  DISTRIBUTOR: 'Wholesaler',
  FACTORY: 'Distributor',
}

/**
 * The recap's arrival row header. It names the player's actual upstream
 * neighbour, and for the Factory the goods are its own output, so the line
 * reads "Finished production".
 */
export const RECEIPT_LABEL: Record<Role, string> = {
  RETAILER: 'Received from Wholesaler',
  WHOLESALER: 'Received from Distributor',
  DISTRIBUTOR: 'Received from Factory',
  FACTORY: 'Finished production',
}
