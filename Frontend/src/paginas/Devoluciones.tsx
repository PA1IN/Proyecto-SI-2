import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { fetchBodegas, fetchDevolucion, registrarDevolucion } from '../api';
import { useRol } from '../context/useRol';
import { useToast } from '../context/useToast';
import type { Bodega, ConsultaDevolucion } from '../tipos';

// Recepción en bodega de una devolución registrada en Postventa (GET /devoluciones/:id y POST /movimientos/devolucion).
export default function Devoluciones() {
  const { puedeIngresar } = useRol();
  const mostrarToast = useToast();

  const [bodegas, setBodegas] = useState<Bodega[]>([]);
  const [idBuscado, setIdBuscado] = useState('');
  const [consulta, setConsulta] = useState<ConsultaDevolucion | null>(null);
  const [buscando, setBuscando] = useState(false);
  const [guardando, setGuardando] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [idBodega, setIdBodega] = useState('');
  const [apto, setApto] = useState(true);

  useEffect(() => {
    fetchBodegas()
      .then((bods) => {
        setBodegas(bods);
        if (bods.length > 0) setIdBodega(String(bods[0].id_bodega));
      })
      .catch((err) => setError(err instanceof Error ? err.message : 'No se pudieron cargar las bodegas'));
  }, []);

  const consultar = async (id: number) => {
    setBuscando(true);
    setError(null);
    try {
      setConsulta(await fetchDevolucion(id));
    } catch (err) {
      setConsulta(null);
      setError(err instanceof Error ? err.message : 'No se pudo consultar la devolución');
    } finally {
      setBuscando(false);
    }
  };

  const buscar = (evento: React.FormEvent) => {
    evento.preventDefault();
    const id = Number(idBuscado);
    if (!Number.isInteger(id) || id <= 0) {
      setError('Ingresa un ID de devolución válido.');
      return;
    }
    void consultar(id);
  };

  const recibir = async (evento: React.FormEvent) => {
    evento.preventDefault();
    if (!consulta) return;
    setGuardando(true);
    setError(null);
    try {
      const resultado = await registrarDevolucion({
        id_devolucion: consulta.id_devolucion,
        id_bodega: Number(idBodega),
        apto,
      });
      mostrarToast(
        resultado.ajuste
          ? `Devolución recibida y dada de baja (movimientos #${resultado.devolucion.id_movimiento} y #${resultado.ajuste.id_movimiento}).`
          : `Devolución recibida: vuelve a disponible (movimiento #${resultado.devolucion.id_movimiento}).`,
      );
      await consultar(consulta.id_devolucion);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo registrar la devolución');
    } finally {
      setGuardando(false);
    }
  };

  if (!puedeIngresar) {
    return (
      <main className="pagina">
        <div className="lock">
          <strong>Devoluciones restringidas.</strong>
          <p>Solo el Jefe y el Operador de bodega reciben devoluciones.</p>
        </div>
      </main>
    );
  }

  const recibible =
    consulta !== null && !consulta.recibida && consulta.producto !== null && (consulta.cantidad ?? 0) > 0;

  return (
    <main className="pagina">
      <div className="barra">
        <div className="barra-titulo">
          <span className="page-eyebrow">Integración · Postventa</span>
          <h2>Recibir devolución</h2>
          <p className="resumen">
            Busca la devolución registrada en Postventa y recíbela en una bodega. Si no está apta, se da de baja con un
            ajuste.
          </p>
        </div>
      </div>

      <section className="seccion">
        <form className="form-card" onSubmit={buscar}>
          <div className="campo">
            <label className="campo-label" htmlFor="dev-id">ID de devolución (Postventa)</label>
            <input
              id="dev-id"
              className="campo-input"
              type="number"
              min={1}
              value={idBuscado}
              onChange={(e) => setIdBuscado(e.target.value)}
              required
            />
          </div>
          <button type="submit" className="boton" disabled={buscando}>
            {buscando ? 'Buscando…' : 'Buscar'}
          </button>
        </form>
      </section>

      {error && <p className="error" role="alert">{error}</p>}

      {consulta && (
        <section className="seccion">
          <div className="seccion-cabecera">
            <div>
              <h3>Devolución #{consulta.id_devolucion}</h3>
              <p className="mini">
                Pedido #{consulta.id_pedido} · Estado del reclamo en Postventa: {consulta.estado}
              </p>
            </div>
            {consulta.recibida ? (
              <span className="tag tag--estado-completado">Recibida</span>
            ) : (
              <span className="tag tag--estado-pendiente">Por recibir</span>
            )}
          </div>

          <p>
            {consulta.producto
              ? `${consulta.producto.sku ?? ''} · ${consulta.producto.nombre_set ?? `Producto ${consulta.producto.id_producto}`}`
              : 'Sin producto asociado en Postventa'}
            {consulta.cantidad != null && ` · ${consulta.cantidad} unidad(es)`}
          </p>

          {consulta.recibida && consulta.id_movimiento != null && (
            <p className="exito" role="status">
              Ya se recibió en bodega:{' '}
              <Link className="enlace-tabla" to={`/movimientos?mov=${consulta.id_movimiento}`}>
                ver movimiento #{consulta.id_movimiento}
              </Link>
            </p>
          )}

          {!consulta.recibida && !recibible && (
            <p className="error">Postventa no informa un producto o una cantidad válida: no se puede recibir.</p>
          )}

          {recibible && (
            <form className="form-card" onSubmit={recibir}>
              <div className="campo">
                <label className="campo-label" htmlFor="dev-bodega">Bodega que recibe</label>
                <select
                  id="dev-bodega"
                  className="campo-input"
                  value={idBodega}
                  onChange={(e) => setIdBodega(e.target.value)}
                  required
                >
                  {bodegas.map((bodega) => (
                    <option key={bodega.id_bodega} value={bodega.id_bodega}>
                      {bodega.nombre_bodega}
                    </option>
                  ))}
                </select>
              </div>

              <fieldset className="form-fieldset">
                <legend className="form-legend">Estado del producto</legend>
                <label>
                  <input type="radio" name="apto" checked={apto} onChange={() => setApto(true)} /> Apto: vuelve a
                  disponible
                </label>
                <label>
                  <input type="radio" name="apto" checked={!apto} onChange={() => setApto(false)} /> No apto: llegó
                  dañado, se da de baja con un ajuste
                </label>
              </fieldset>

              <button type="submit" className="boton" disabled={guardando || !idBodega}>
                {guardando ? 'Registrando…' : 'Recibir devolución'}
              </button>
            </form>
          )}
        </section>
      )}
    </main>
  );
}
