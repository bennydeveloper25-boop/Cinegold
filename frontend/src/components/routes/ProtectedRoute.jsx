import { Navigate, Outlet, useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext.jsx';
import { getOrderDraft } from '../../utils/orderDraft.js';

function hasRequiredRole(user, roles) {
  if (!roles || roles.length === 0) {
    return true;
  }

  return Boolean(user?.roles?.some((role) => roles.includes(role)));
}

export default function ProtectedRoute({ roles = [] }) {
  const { user, loading, signOut } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();

  if (loading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-black text-white">
        Cargando...
      </div>
    );
  }

  if (!user) {
    return <Navigate to="/login" state={{ from: location }} replace />;
  }

  if (!hasRequiredRole(user, roles)) {
    const checkoutNeedsCustomer = location.pathname === '/pago' && roles.includes('Cliente');
    const isStaff = user.roles?.some((role) => ['Administrador', 'Taquillero'].includes(role));

    function switchToCustomerAccount() {
      const from = {
        pathname: location.pathname,
        search: location.search,
        hash: location.hash,
        state: location.state,
      };
      signOut();
      navigate('/login', {
        replace: true,
        state: { from, orderDraft: getOrderDraft() },
      });
    }

    return (
      <section className="flex min-h-[65vh] items-center justify-center bg-black px-5 py-16 text-white">
        <div className="w-full max-w-2xl border border-[#292929] bg-[#0A0A0A] p-8 shadow-[8px_8px_0_#C5A03A] sm:p-10">
          <p className="text-xs font-black uppercase tracking-[0.35em] text-[#C5A03A]">Acceso requerido</p>
          <h1 className="mt-4 text-3xl font-black uppercase tracking-tight">
            {checkoutNeedsCustomer ? 'Necesitas una cuenta Cliente' : 'Tu cuenta no tiene acceso a este módulo'}
          </h1>
          <p className="mt-5 text-sm leading-6 text-gray-300">
            {checkoutNeedsCustomer
              ? `El pago por internet requiere una cuenta Cliente. La sesión actual corresponde a ${user.roles?.join(', ') || 'personal de CineGold'}. No se procesó ningún cobro y tu selección quedó guardada.`
              : `La sesión actual (${user.roles?.join(', ') || 'sin rol asignado'}) no tiene permiso para abrir esta sección.`}
          </p>

          <div className="mt-8 flex flex-wrap gap-3">
            {checkoutNeedsCustomer ? (
              <button onClick={switchToCustomerAccount} className="bg-[#C5A03A] px-6 py-3 text-xs font-black uppercase tracking-widest text-black hover:bg-[#D4AF37]">
                Iniciar con cuenta Cliente
              </button>
            ) : null}
            {checkoutNeedsCustomer && isStaff ? (
              <button onClick={() => navigate('/taquilla')} className="border border-[#C5A03A] px-6 py-3 text-xs font-black uppercase tracking-widest text-[#C5A03A] hover:bg-[#C5A03A] hover:text-black">
                Ir a Taquilla
              </button>
            ) : null}
            <button onClick={() => navigate(checkoutNeedsCustomer ? '/asientos' : '/')} className="border border-[#444] px-6 py-3 text-xs font-black uppercase tracking-widest text-white hover:border-white">
              {checkoutNeedsCustomer ? 'Volver a asientos' : 'Ir al inicio'}
            </button>
          </div>
          {checkoutNeedsCustomer ? <p className="mt-5 text-xs text-gray-500">Al cambiar de cuenta, la selección se conserva y volverás al pago después de iniciar sesión.</p> : null}
        </div>
      </section>
    );
  }

  return <Outlet />;
}
