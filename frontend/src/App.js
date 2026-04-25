import "@/App.css";
import { BrowserRouter, Routes, Route } from "react-router-dom";
import { Toaster } from "./components/ui/sonner";
import { AuthProvider } from "./context/AuthContext";
import ProtectedRoute from "./components/ProtectedRoute";

import Landing from "./pages/Landing";
import { Login, Signup } from "./pages/Auth";
import Dashboard from "./pages/Dashboard";
import Schemas from "./pages/Schemas";
import SchemaForm from "./pages/SchemaForm";
import Evaluations from "./pages/Evaluations";
import NewEvaluation from "./pages/NewEvaluation";
import EvaluationDetail from "./pages/EvaluationDetail";
import Students from "./pages/Students";
import AuditLogs from "./pages/AuditLogs";
import Templates from "./pages/Templates";
import PublicResult from "./pages/PublicResult";

function App() {
  return (
    <AuthProvider>
      <BrowserRouter>
        <Toaster position="top-right" richColors />
        <Routes>
          <Route path="/" element={<Landing />} />
          <Route path="/login" element={<Login />} />
          <Route path="/signup" element={<Signup />} />
          <Route path="/dashboard" element={<ProtectedRoute><Dashboard /></ProtectedRoute>} />
          <Route path="/schemas" element={<ProtectedRoute><Schemas /></ProtectedRoute>} />
          <Route path="/schemas/new" element={<ProtectedRoute><SchemaForm /></ProtectedRoute>} />
          <Route path="/schemas/:id" element={<ProtectedRoute><SchemaForm /></ProtectedRoute>} />
          <Route path="/evaluations" element={<ProtectedRoute><Evaluations /></ProtectedRoute>} />
          <Route path="/evaluations/new" element={<ProtectedRoute><NewEvaluation /></ProtectedRoute>} />
          <Route path="/evaluations/:id" element={<ProtectedRoute><EvaluationDetail /></ProtectedRoute>} />
          <Route path="/students" element={<ProtectedRoute><Students /></ProtectedRoute>} />
          <Route path="/audit-logs" element={<ProtectedRoute><AuditLogs /></ProtectedRoute>} />
          <Route path="/templates" element={<ProtectedRoute><Templates /></ProtectedRoute>} />
          <Route path="/r/:token" element={<PublicResult />} />
        </Routes>
      </BrowserRouter>
    </AuthProvider>
  );
}

export default App;
