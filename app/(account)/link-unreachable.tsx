import { AccountPage } from "./account-page";

export function LinkUnreachable({ onRetry }: { onRetry: () => void }) {
  return (
    <AccountPage
      title="We could not check this link"
      lead="The connection was lost. The link still works, so try again when you are back online."
      focusTitle
    >
      <button type="button" className="hf-btn hf-btn-main hf-btn-form" onClick={onRetry}>
        Try again
      </button>
    </AccountPage>
  );
}
