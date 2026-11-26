import React from "react";
import ReactDOM from "react-dom/client";
import { createBrowserRouter, RouterProvider, Navigate } from "react-router-dom";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import "./index.css";
import { StudioShell } from "./components/StudioShell.tsx";
import { StudioHub } from "./pages/StudioHub.tsx";
import { Dashboard } from "./pages/Dashboard.tsx";
import { PersonPage } from "./pages/PersonPage.tsx";
import { PathFinderPage } from "./pages/PathFinderPage.tsx";
import { CousinsPage } from "./pages/CousinsPage.tsx";
import { DataGridPage } from "./pages/DataGridPage.tsx";
import { QualityPage } from "./pages/QualityPage.tsx";
import { HeritagePage } from "./pages/HeritagePage.tsx";
import { HistoryPage } from "./pages/HistoryPage.tsx";
import { MergePage } from "./pages/MergePage.tsx";
import { ImportExportPage } from "./pages/ImportExportPage.tsx";
import { LegacyTreeRedirect, LegacyPedigreeRedirect } from "./pages/LegacyRedirects.tsx";

const qc = new QueryClient({
  defaultOptions: { queries: { staleTime: 30_000, refetchOnWindowFocus: false, retry: 1 } },
});

const router = createBrowserRouter([
  {
    path: "/",
    element: <StudioShell />,
    children: [
      { index: true, element: <StudioHub /> },
      { path: "dashboard", element: <Dashboard /> },
      { path: "person/:pid", element: <PersonPage /> },
      { path: "tree/:pid", element: <LegacyTreeRedirect /> },
      { path: "pedigree/:pid", element: <LegacyPedigreeRedirect /> },
      { path: "path", element: <PathFinderPage /> },
      { path: "cousins/:pid", element: <CousinsPage /> },
      { path: "data", element: <DataGridPage /> },
      { path: "quality", element: <QualityPage /> },
      { path: "heritage", element: <HeritagePage /> },
      { path: "history", element: <HistoryPage /> },
      { path: "merge", element: <MergePage /> },
      { path: "import-export", element: <ImportExportPage /> },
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
