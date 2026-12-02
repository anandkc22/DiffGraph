import { BrowserRouter, Route, Routes } from "react-router-dom";
import { AnalyzerPage } from "./pages/AnalyzerPage";
import { EvalsPage } from "./pages/EvalsPage";
import { LandingPage } from "./pages/LandingPage";

export function App() {
  return (
    <BrowserRouter>
      <Routes>
        <Route path="/" element={<LandingPage />} />
        <Route path="/analyzer" element={<AnalyzerPage />} />
        <Route path="/evals" element={<EvalsPage />} />
      </Routes>
    </BrowserRouter>
  );
}

export default App;
