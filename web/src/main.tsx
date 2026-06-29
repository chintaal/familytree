import React from "react";
import ReactDOM from "react-dom/client";
import { createBrowserRouter, RouterProvider, Navigate } from "react-router-dom";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import "./index.css";
import { StudioShell } from "./components/StudioShell.tsx";
import { StudioHub } from "./pages/StudioHub.tsx";
import { Dashboard } from "./pages/Dashboard.tsx";
import { PersonPage } from "./pages/PersonPage.tsx";
import { TreePage } from "./pages/TreePage.tsx";
import { PedigreePage } from "./pages/PedigreePage.tsx";
import { PathFinderPage } from "./pages/PathFinderPage.tsx";
import { CousinsPage } from "./pages/CousinsPage.tsx";
import { DataGridPage } from "./pages/DataGridPage.tsx";
import { QualityPage } from "./pages/QualityPage.tsx";
import { ImportExportPage } from "./pages/ImportExportPage.tsx";

const qc = new QueryClient({
  defaultOptions: { queries: { staleTime: 30_000, refetchOnWindowFocus: false } },
});

const router = createBrowserRouter([
  {
    path: "/",
    element: <StudioShell />,
    children: [
      { index: true, element: <StudioHub /> },
      { path: "dashboard", element: <Dashboard /> },
      { path: "person/:pid", element: <PersonPage /> },
      { path: "tree/:pid", element: <TreePage /> },
      { path: "pedigree/:pid", element: <PedigreePage /> },
      { path: "path", element: <PathFinderPage /> },
      { path: "cousins/:pid", element: <CousinsPage /> },
      { path: "data", element: <DataGridPage /> },
      { path: "quality", element: <QualityPage /> },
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
