import { useState } from "react";
import { useMutation } from "@tanstack/react-query";
import { api } from "../lib/api.ts";
import { MutationError } from "./QueryState.tsx";

export function PrivateCopyPanel() {
  const [page, setPage] = useState(0);
  const preview = useMutation({ mutationFn: api.privateCopy, onSuccess: () => setPage(0) });
  const download = useMutation({ mutationFn: api.downloadPrivateCopy });
  const info = preview.data;
  return (
    <section className="card section-stack">
      <h2>Share a deceased family register</h2>
      <p>
        A limited CSV for relatives includes only display names and known birth years of people
        explicitly marked deceased.
      </p>
      <button
        className="btn"
        disabled={preview.isPending || download.isPending}
        onClick={() => {
          download.reset();
          preview.mutate();
        }}
      >
        Preview restricted copy
      </button>
      <MutationError error={preview.error ?? download.error} />
      {info && (
        <>
          <p>
            {info.rows.length} included · {info.excluded} living or unknown-status records excluded.
          </p>
          <details>
            <summary>Omitted from the file</summary>
            <ul>
              {info.omitted.map((item) => (
                <li key={item}>{item}</li>
              ))}
            </ul>
          </details>
          {info.rows.length > 0 && (
            <>
              <table>
                <thead>
                  <tr>
                    <th>Name</th>
                    <th>Birth year</th>
                  </tr>
                </thead>
                <tbody>
                  {info.rows.slice(page * 50, (page + 1) * 50).map((row, i) => (
                    <tr key={i}>
                      <td>{row.name}</td>
                      <td>{row.birthYear}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
              {info.rows.length > 50 && (
                <div>
                  <button className="btn btn-sm" disabled={!page} onClick={() => setPage(page - 1)}>
                    Previous
                  </button>{" "}
                  Page {page + 1} of {Math.ceil(info.rows.length / 50)}{" "}
                  <button
                    className="btn btn-sm"
                    disabled={(page + 1) * 50 >= info.rows.length}
                    onClick={() => setPage(page + 1)}
                  >
                    Next
                  </button>
                </div>
              )}
              <button
                className="btn btn-primary"
                disabled={download.isPending || preview.isPending}
                onClick={() => download.mutate(info.token)}
              >
                Download restricted CSV
              </button>
            </>
          )}
        </>
      )}
      {download.isSuccess && <p role="status">Download prepared: {download.data}</p>}
    </section>
  );
}
