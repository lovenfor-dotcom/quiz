import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { AdminDashboardPage } from './pages/AdminDashboardPage';
import { AdminLoginPage } from './pages/AdminLoginPage';
import { AdminSessionPage } from './pages/AdminSessionPage';
import { HomePage } from './pages/HomePage';
import { StudentJoinPage } from './pages/StudentJoinPage';
import { StudentSessionPage } from './pages/StudentSessionPage';

export function App() {
  return (
    <BrowserRouter>
      <Routes>
        <Route path="/" element={<HomePage />} />
        <Route path="/join/:sessionId" element={<StudentJoinPage />} />
        <Route path="/play/:sessionId" element={<StudentSessionPage />} />
        <Route path="/admin" element={<AdminLoginPage />} />
        <Route path="/admin/dashboard" element={<AdminDashboardPage />} />
        <Route path="/admin/sessions/:sessionId" element={<AdminSessionPage />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </BrowserRouter>
  );
}
