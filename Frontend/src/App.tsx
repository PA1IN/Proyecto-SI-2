import { useEffect, useState } from 'react';
import { BrowserRouter, Routes, Route, NavLink, Link, Navigate } from 'react-router-dom';
import {
  capturarTokenDeUrl,
  cerrarSesion,
  fetchSesion,
  leerToken,
  URL_PORTAL_RRHH,
} from './api';
import { RolProvider } from './context/RolContext';
import { useRol } from './context/useRol';
import { ToastProvider } from './context/ToastContext';
import Panel from './paginas/Panel';
import Catalogo from './paginas/Catalogo';
import FichaProducto from './paginas/FichaProducto';
import Movimientos from './paginas/Movimientos';
import Bodegas from './paginas/Bodegas';
import Devoluciones from './paginas/Devoluciones';
import type { Rol, Sesion } from './tipos';




const NOMBRE_ROL: Record<Rol, string> = {
  JEFE_BODEGA: 'Jefe de bodega',
  OPERADOR_BODEGA: 'Operador de bodega',
  CONSULTA_BODEGA: 'Consulta',
  ADMINISTRADOR: 'Administrador',
};

function Cabecera() {
  const { rol, idEmpleado, puedeIngresar } = useRol();

  return (
    <header className="lesgo-header">
      <div className="header-studs" aria-hidden="true" />

      <Link to="/panel" className="lesgo-logo-btn" aria-label="Ir al panel de Inventario">
        <span className="lesgo-logo-text">LesGo</span>
        <span className="lesgo-logo-badge">INVENTARIO</span>
      </Link>

      <nav aria-label="Navegación principal">
        <ul className="lesgo-nav-links">
          <li>
            <NavLink
              to="/panel"
              className={({ isActive }) => (isActive ? 'nav-link-btn active' : 'nav-link-btn')}
            >
              Panel
            </NavLink>
          </li>
          <li>
            <NavLink
              to="/productos"
              className={({ isActive }) => (isActive ? 'nav-link-btn active' : 'nav-link-btn')}
            >
              Catálogo
            </NavLink>
          </li>
          <li>
            <NavLink
              to="/movimientos"
              className={({ isActive }) => (isActive ? 'nav-link-btn active' : 'nav-link-btn')}
            >
              Movimientos
            </NavLink>
          </li>
          <li>
            <NavLink
              to="/bodegas"
              className={({ isActive }) => (isActive ? 'nav-link-btn active' : 'nav-link-btn')}
            >
              Bodegas
            </NavLink>
          </li>
          {puedeIngresar && (
            <li>
              <NavLink
                to="/devoluciones"
                className={({ isActive }) => (isActive ? 'nav-link-btn active' : 'nav-link-btn')}
              >
                Devoluciones
              </NavLink>
            </li>
          )}
        </ul>
      </nav>

      <div className="lesgo-header-actions">
        <span className="rol-selector">
          <span className="rol-selector-etiqueta">Empleado #{idEmpleado}</span>
          <strong>{NOMBRE_ROL[rol]}</strong>
        </span>

        {puedeIngresar && (
          <Link to="/movimientos?accion=ingreso" className="header-action-btn">
            <span aria-hidden="true">+</span>
            Ingreso de stock
          </Link>
        )}

        <button type="button" className="header-action-btn" onClick={cerrarSesion}>
          Cerrar sesión
        </button>
      </div>
    </header>
  );
}

export default function App() {
  const [token] = useState<string | null>(() => capturarTokenDeUrl() ?? leerToken());
  const [sesion, setSesion] = useState<Sesion | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!token) return;
    fetchSesion()
      .then(setSesion)
      .catch((err) => setError(err instanceof Error ? err.message : 'No se pudo validar la sesión'));
  }, [token]);

  if (!token) {
    return (
      <main className="pagina" style={{ maxWidth: '460px' }}>
        <h2>Sesión requerida</h2>
        <p>
          El acceso al módulo de Inventario se realiza desde el portal de Recursos Humanos.
          Inicia sesión allí y selecciona <strong>Inventario</strong>.
        </p>
        <a href={URL_PORTAL_RRHH} className="boton">
          Ir al portal de RRHH
        </a>
      </main>
    );
  }

  if (error) {
    return (
      <main className="pagina" style={{ maxWidth: '460px' }}>
        <h2>No se pudo iniciar sesión</h2>
        <p className="error" role="alert">{error}</p>
        <a href={URL_PORTAL_RRHH} className="boton">
          Volver al portal de RRHH
        </a>
      </main>
    );
  }

  if (!sesion) return <p className="pagina" role="status">Validando sesión…</p>;

  return (
    <RolProvider sesion={sesion}>
      <ToastProvider>
        <BrowserRouter>
          <div className="app-wrapper">
            <Cabecera />
            <div className="main-content">
              <Routes>
                <Route path="/" element={<Navigate to="/panel" replace />} />
                <Route path="/panel" element={<Panel />} />
                <Route path="/productos" element={<Catalogo />} />
                <Route path="/productos/:id" element={<FichaProducto />} />
                <Route path="/movimientos" element={<Movimientos />} />
                <Route path="/bodegas" element={<Bodegas />} />
                <Route path="/devoluciones" element={<Devoluciones />} />
                <Route path="*" element={<Navigate to="/panel" replace />} />
              </Routes>
            </div>
          </div>
        </BrowserRouter>
      </ToastProvider>
    </RolProvider>
  );
}
