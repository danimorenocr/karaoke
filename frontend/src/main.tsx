import React from 'react';
import ReactDOM from 'react-dom/client';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import './index.css';
import { Protected } from './components/ui';
import { auth } from './lib/api';
import Home from './pages/Home';
import Landing from './pages/Landing';
import Login from './pages/Login';
import Customer from './pages/Customer';
import Dj from './pages/Dj';
import Tv from './pages/Tv';
import Admin from './pages/Admin';
import SuperAdmin from './pages/SuperAdmin';
import Renovar from './pages/Renovar';
import { Privacy, Terms } from './pages/Legal';

// En app.tonokaraoke.com la raiz abre directo en el login cuando no hay sesion.
// Con sesion muestra el menu normal (Home); en cualquier otro dominio la raiz no cambia.
function HomeGate() {
  if (window.location.hostname.startsWith('app.') && !auth.token()) {
    return <Navigate to="/login" replace />;
  }
  return <Home />;
}

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <BrowserRouter>
      <Routes>
        <Route path="/" element={<HomeGate />} />
        <Route path="/karaoke" element={<Landing />} />
        <Route path="/bares" element={<Landing />} />
        <Route path="/login" element={<Login />} />
        <Route path="/privacidad" element={<Privacy />} />
        <Route path="/terminos" element={<Terms />} />
        <Route path="/m/:token" element={<Customer />} />
        <Route path="/dj" element={<Protected roles={['DJ', 'ADMIN']}><Dj /></Protected>} />
        <Route path="/renovar" element={<Protected roles={['DJ', 'ADMIN']}><Renovar /></Protected>} />
        <Route path="/tv" element={<Protected roles={['DJ', 'ADMIN']}><Tv /></Protected>} />
        <Route path="/admin" element={<Protected roles={['ADMIN']}><Admin /></Protected>} />
        <Route path="/super-admin" element={<Protected roles={['SUPER_ADMIN']}><SuperAdmin /></Protected>} />
        <Route path="*" element={<Home />} />
      </Routes>
    </BrowserRouter>
  </React.StrictMode>,
);
