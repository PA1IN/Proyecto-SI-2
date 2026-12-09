import { useState } from 'react';
import { guardarToken } from './api';

const estiloCampo = { width: '100%', padding: '8px', borderRadius: '4px', border: '1px solid #ccc' };
const estiloEtiqueta = { display: 'block', marginBottom: '8px', fontWeight: 600 };

// Login de RRHH: /rrhh va a su backend por el proxy (Vite o nginx), porque su CORS no acepta nuestro origen.
export default function Login({ onLogin }: { onLogin: () => void }) {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [enviando, setEnviando] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setEnviando(true);
    setError(null);
    try {
      const res = await fetch('/rrhh/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ username: email, password }),
      });
      const data = await res.json().catch(() => null);
      if (!res.ok) {
        const msg = Array.isArray(data?.message) ? data.message.join(', ') : data?.message;
        throw new Error(msg || `Error ${res.status} al iniciar sesión`);
      }
      guardarToken(data.accessToken);
      onLogin();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Error de conexión');
    } finally {
      setEnviando(false);
    }
  };

  return (
    <main className="pagina" style={{ maxWidth: '420px' }}>
      <h2>Iniciar sesión</h2>
      <p>Ingresa con tu correo y contraseña de RRHH.</p>
      {error && <p className="error">{error}</p>}
      <form onSubmit={handleSubmit}>
        <div style={{ marginBottom: '16px' }}>
          <label htmlFor="email" style={estiloEtiqueta}>Correo</label>
          <input
            id="email"
            type="email"
            autoComplete="username"
            required
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            style={estiloCampo}
          />
        </div>
        <div style={{ marginBottom: '24px' }}>
          <label htmlFor="password" style={estiloEtiqueta}>Contraseña</label>
          <input
            id="password"
            type="password"
            autoComplete="current-password"
            required
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            style={estiloCampo}
          />
        </div>
        <button className="boton" type="submit" disabled={enviando}>
          {enviando ? 'Ingresando...' : 'Ingresar'}
        </button>
      </form>
    </main>
  );
}
