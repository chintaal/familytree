export function QueryError({ error, retry }: { error: Error | null; retry?: () => void }) {
  return (
    <div className="notice notice-error" role="alert">
      <strong>Could not load this view.</strong>
      <p>{error?.message ?? "Check that the server is running."}</p>
      {retry && (
        <button className="btn btn-sm" onClick={retry}>
          Try again
        </button>
      )}
    </div>
  );
}
export function MutationError({ error }: { error: Error | null }) {
  return error ? (
    <p className="notice notice-error" role="alert">
      {error.message}
    </p>
  ) : null;
}
