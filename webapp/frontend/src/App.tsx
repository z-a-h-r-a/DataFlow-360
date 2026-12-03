import { Link, Route, Routes } from "react-router-dom";
import Layout from "./components/Layout";
import { JobsProvider } from "./context/JobsContext";
import { PresentationProvider } from "./context/PresentationContext";
import OverviewPage from "./pages/OverviewPage";
import PipelinePage from "./pages/PipelinePage";
import DataQualityPage from "./pages/DataQualityPage";
import AnalyticsPage from "./pages/AnalyticsPage";
import LineagePage from "./pages/LineagePage";
import DatabasePage from "./pages/DatabasePage";
import DemoPage from "./pages/DemoPage";
import DocumentationPage from "./pages/DocumentationPage";
import { Button, Card } from "./components/ui";

function NotFound() {
  return (
    <Card className="mx-auto mt-10 max-w-md p-8 text-center">
      <p className="text-4xl font-bold text-slate-300">404</p>
      <h1 className="mt-2 text-lg font-semibold text-slate-800">Page not found</h1>
      <p className="mt-1 text-sm text-slate-500">
        The route you requested does not exist in this dashboard.
      </p>
      <Link to="/" className="mt-4 inline-block">
        <Button>Back to overview</Button>
      </Link>
    </Card>
  );
}

export default function App() {
  return (
    <PresentationProvider>
      <JobsProvider>
        <Routes>
          <Route element={<Layout />}>
            <Route index element={<OverviewPage />} />
            <Route path="/pipeline" element={<PipelinePage />} />
            <Route path="/quality" element={<DataQualityPage />} />
            <Route path="/analytics" element={<AnalyticsPage />} />
            <Route path="/lineage" element={<LineagePage />} />
            <Route path="/database" element={<DatabasePage />} />
            <Route path="/demo" element={<DemoPage />} />
            <Route path="/docs" element={<DocumentationPage />} />
            <Route path="*" element={<NotFound />} />
          </Route>
        </Routes>
      </JobsProvider>
    </PresentationProvider>
  );
}
