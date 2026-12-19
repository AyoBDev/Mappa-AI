import { BrowserRouter, Link, Route, Routes } from "react-router-dom";
import { DataSourceProvider } from "@/lib/DataSourceProvider";
import Command from "@/pages/Command";
import { commandChildRoutes } from "@/pages/command/commandRoutes";
import Demo from "@/pages/Demo";
import Design from "@/pages/Design";
import Landing from "@/pages/Landing";
import ObservationDetail from "@/pages/ObservationDetail";
import Pair from "@/pages/Pair";
import Capture from "@/pages/Capture";

function NotFound() {
  return (
    <main className="flex min-h-dvh flex-col items-start gap-4 bg-mist p-edge">
      <h1 className="type-greeting">Page not found</h1>
      <Link to="/" className="type-body font-bold underline">
        Go to the start page
      </Link>
    </main>
  );
}

export function AppRoutes() {
  return (
    <Routes>
      <Route path="/" element={<Landing />} />
      <Route path="/command" element={<Command />}>
        {commandChildRoutes}
      </Route>
      <Route path="/observations/:id" element={<ObservationDetail />} />
      <Route path="/demo" element={<Demo />} />
      <Route path="/design" element={<Design />} />
      <Route path="/pair" element={<Pair />} />
      <Route path="/capture/:token" element={<Capture />} />
      <Route path="*" element={<NotFound />} />
    </Routes>
  );
}

export default function App() {
  return (
    <BrowserRouter>
      <DataSourceProvider>
        <AppRoutes />
      </DataSourceProvider>
    </BrowserRouter>
  );
}
