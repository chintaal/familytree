import React, { lazy, Suspense } from "react";
import ReactDOM from "react-dom/client";
import { createBrowserRouter, RouterProvider, Navigate, useSearchParams } from "react-router-dom";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import "./index.css";
import "./archive.css";
import { StudioShell } from "./components/StudioShell.tsx";
import { ArchiveHome } from "./pages/ArchiveHome.tsx";
import { LegacyTreeRedirect, LegacyPedigreeRedirect } from "./pages/LegacyRedirects.tsx";

const StudioHub = lazy(() =>
  import("./pages/StudioHub.tsx").then((m) => ({ default: m.StudioHub })),
);
function ArchiveIndex() {
  const [params] = useSearchParams();
  const exploring = Array.from(params.keys()).some((key) => key !== "new");
  return exploring ? (
    <Suspense
      fallback={
        <p className="page-loading" role="status">
          Opening tree studio…
        </p>
      }
    >
      <StudioHub />
    </Suspense>
  ) : (
    <ArchiveHome />
  );
}
const qc = new QueryClient({
  defaultOptions: { queries: { staleTime: 30_000, refetchOnWindowFocus: false, retry: 1 } },
});
const router = createBrowserRouter([
  {
    path: "/",
    element: <StudioShell />,
    hydrateFallbackElement: (
      <p className="page-loading" role="status">
        Opening archive…
      </p>
    ),
    children: [
      { index: true, element: <ArchiveIndex /> },
      {
        path: "dashboard",
        lazy: async () => ({ Component: (await import("./pages/Dashboard.tsx")).Dashboard }),
      },
      {
        path: "person/:pid",
        lazy: async () => ({ Component: (await import("./pages/PersonPage.tsx")).PersonPage }),
      },
      { path: "tree/:pid", element: <LegacyTreeRedirect /> },
      { path: "pedigree/:pid", element: <LegacyPedigreeRedirect /> },
      {
        path: "path",
        lazy: async () => ({
          Component: (await import("./pages/PathFinderPage.tsx")).PathFinderPage,
        }),
      },
      {
        path: "cousins/:pid",
        lazy: async () => ({ Component: (await import("./pages/CousinsPage.tsx")).CousinsPage }),
      },
      {
        path: "data",
        lazy: async () => ({ Component: (await import("./pages/DataGridPage.tsx")).DataGridPage }),
      },
      {
        path: "gallery",
        lazy: async () => ({ Component: (await import("./pages/GalleryPage.tsx")).GalleryPage }),
      },
      {
        path: "quality",
        lazy: async () => ({ Component: (await import("./pages/QualityPage.tsx")).QualityPage }),
      },
      {
        path: "heritage",
        lazy: async () => ({ Component: (await import("./pages/HeritagePage.tsx")).HeritagePage }),
      },
      {
        path: "history",
        lazy: async () => ({ Component: (await import("./pages/HistoryPage.tsx")).HistoryPage }),
      },
      {
        path: "merge",
        lazy: async () => ({ Component: (await import("./pages/MergePage.tsx")).MergePage }),
      },
      {
        path: "import-export",
        lazy: async () => ({
          Component: (await import("./pages/ImportExportPage.tsx")).ImportExportPage,
        }),
      },
      { path: "*", element: <Navigate to="/" replace /> },
    ],
  },
]);
ReactDOM.createRoot(document.getElementById("root")!).render(
  <React.StrictMode>
    <QueryClientProvider client={qc}>
      <RouterProvider router={router} />
    </QueryClientProvider>
  </React.StrictMode>,
);
