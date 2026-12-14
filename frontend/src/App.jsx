import React from 'react';
import { Routes, Route } from 'react-router-dom';
import Navbar from './components/layout/Navbar';
import Footer from './components/layout/Footer';
import ProtectedRoute from './components/routes/ProtectedRoute';
import HomePage from './pages/HomePage';
import CarteleraPage from './pages/CarteleraPage';
import PreventaPage from './pages/PreventaPage';
import PromotionsPage from './pages/PromotionsPage';
import ContactoPage from './pages/ContactoPage';
import LoginPage from './pages/LoginPage';
import ReservationPage from './pages/ReservationPage';
import AsientosPage from './pages/AsientosPage';
import CheckoutPage from './pages/CheckoutPage.jsx';
import PaymentResultPage from './pages/PaymentResultPage.jsx';
import MisBoletosPage from './pages/MisBoletosPage.jsx';
import TaquillaPage from './pages/TaquillaPage.jsx';
import ReportesPage from './pages/ReportesPage.jsx';
import UsuariosRolesPage from './pages/UsuariosRolesPage.jsx';
import OperacionesPage from './pages/OperacionesPage.jsx';
import TicketLookupPage from './pages/TicketLookupPage.jsx';
import DashboardPage from './pages/DashboardPage';
import InformacionPage from './pages/InformacionPage'; 
import DulceriaPage from './pages/DulceriaPage'; 
import CinegoldPlusPage from './pages/CinegoldPlusPage'; 

function App() {
  return (
    <div className="min-h-screen bg-cinemaBg text-white flex flex-col font-sans">
      <Navbar />
      <main className="flex-grow">
        <Routes>
          <Route path="/" element={<HomePage />} />
          <Route path="/cartelera" element={<CarteleraPage />} />
          <Route path="/preventa" element={<PreventaPage />} />
          <Route path="/promociones" element={<PromotionsPage />} />
          <Route path="/contacto" element={<ContactoPage />} />
          <Route path="/login" element={<LoginPage />} />
          <Route path="/funciones/:id" element={<ReservationPage />} />
          <Route path="/asientos" element={<AsientosPage />} />
          <Route path="/boletos/:codigoQR" element={<TicketLookupPage />} />
          <Route element={<ProtectedRoute roles={['Cliente']} />}>
            <Route path="/pago" element={<CheckoutPage />} />
            <Route path="/mis-boletos" element={<MisBoletosPage />} />
            <Route path="/pago/resultado" element={<PaymentResultPage />} />
          </Route>
          <Route element={<ProtectedRoute roles={['Taquillero', 'Administrador']} />}>
            <Route path="/taquilla" element={<TaquillaPage />} />
          </Route>
          <Route element={<ProtectedRoute roles={['Administrador']} />}>
            <Route path="/dashboard/reportes" element={<ReportesPage />} />
            <Route path="/dashboard/usuarios" element={<UsuariosRolesPage />} />
            <Route path="/dashboard/operaciones" element={<OperacionesPage />} />
          </Route>
          <Route element={<ProtectedRoute roles={['Administrador', 'Gestor de proyectos', 'Supervisor', 'Auditor']} />}>
            <Route path="/dashboard" element={<DashboardPage />} />
          </Route>
          <Route path="/informacion" element={<InformacionPage />} />
          <Route path="/DulceriaPage" element={<DulceriaPage />} /> 
           <Route path="/CinegoldPlusPage" element={<CinegoldPlusPage />} /> 
        </Routes>
      </main>
      <Footer />
    </div>
  );
}

export default App;
