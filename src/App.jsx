import { BrowserRouter, Routes, Route } from 'react-router-dom'
import HomePage from './pages/HomePage'
import Login from './pages/Login'
import DoctorDashboard from './pages/DoctorDashboard'
import OperatorDashboard from './pages/OperatorDashboard'
import AdminDashboard from './pages/AdminDashboard'

function App() {
  return (
    <BrowserRouter>
      <Routes>
        <Route path="/"         element={<HomePage />} />
        <Route path="/login"    element={<Login />} />
        <Route path="/doctor"   element={<DoctorDashboard />} />
        <Route path="/operator" element={<OperatorDashboard />} />
        <Route path="/admin"    element={<AdminDashboard />} />
      </Routes>
    </BrowserRouter>
  )
}

export default App
