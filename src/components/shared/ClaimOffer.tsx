import type { ReactElement } from 'react'

export interface ClaimOfferProps {
  heading: string
  body: string
  /** The button's words while idle; it reads "Signing in…" while `busy`. */
  buttonLabel: string
  busy: boolean
  /** The failed claim in words, or empty. */
  error: string
  onClaim: () => void
}

/**
 * The offer to claim guest games with Google: heading, why, the button and its
 * error. One drawing for the results page's `GuestClaimPrompt` and the
 * profile's `ProfileClaimPrompt`, which differ in who is eligible and in their
 * words, not in how the offer looks. Each keeps its own claim flow.
 */
export function ClaimOffer({
  heading,
  body,
  buttonLabel,
  busy,
  error,
  onClaim,
}: ClaimOfferProps): ReactElement {
  return (
    <>
      <h2 className="text-lg font-semibold">{heading}</h2>
      <p className="text-sm text-ink-muted">{body}</p>
      <div>
        <button
          type="button"
          disabled={busy}
          onClick={onClaim}
          className="rounded-md bg-brand px-4 py-2 font-semibold text-ink-inverse transition hover:bg-brand-strong disabled:bg-surface-sunken disabled:text-ink-subtle"
        >
          {busy ? 'Signing in…' : buttonLabel}
        </button>
      </div>
      {error ? (
        <p role="alert" className="text-sm text-danger">
          {error}
        </p>
      ) : null}
    </>
  )
}

export default ClaimOffer
