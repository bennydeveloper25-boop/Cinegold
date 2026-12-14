import React, { useEffect, useState } from 'react';
import { assignStaffRole, createStaff, fetchRoles, fetchUsers, setStaffActive } from '../services/featureService.js';

const inputClass = 'w-full border border-[#333] bg-[#050505] px-4 py-3 text-sm text-white outline-none focus:border-[#C5A03A]';

export default function UsuariosRolesPage() {
  const [users, setUsers] = useState([]);
  const [roles, setRoles] = useState([]);
  const [form, setForm] = useState({ nombreUsuario: '', correo: '', password: '', idRol: '' });
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const load = async () => {
    const [userRows, roleRows] = await Promise.all([fetchUsers(), fetchRoles()]);
    setUsers(userRows);
    setRoles(roleRows);
    setForm((current) => ({ ...current, idRol: current.idRol || String(roleRows.find((role) => role.nombre === 'Taquillero')?.idRol || roleRows[0]?.idRol || '') }));
  };
  useEffect(() => { load().catch((requestError) => setError(requestError.message)); }, []);
  const run = async (action) => {
    setError(''); setMessage('');
    try { await action(); await load(); }
    catch (requestError) { setError(requestError.message); }
  };

  return (
    <main className="min-h-screen bg-[#050505] px-6 py-20 text-white md:px-12">
      <div className="mx-auto max-w-6xl">
        <p className="text-xs font-black uppercase tracking-[0.35em] text-[#C5A03A]">Seguridad</p>
        <h1 className="mt-3 text-5xl font-black uppercase tracking-tighter">Usuarios y roles</h1>
        <p className="mt-4 max-w-3xl text-sm text-gray-400">Crea cuentas de personal, asigna un rol y desactiva el acceso cuando sea necesario. Los permisos se aplican también en la API.</p>
        <form onSubmit={(event) => { event.preventDefault(); run(async () => { await createStaff({ ...form, idRol: Number(form.idRol) }); setForm((current) => ({ ...current, nombreUsuario: '', correo: '', password: '' })); setMessage('Usuario creado.'); }); }} className="mt-10 grid gap-4 border border-[#292929] bg-[#111] p-6 md:grid-cols-4">
          <input aria-label="Nombre de usuario" className={inputClass} placeholder="Nombre de usuario" value={form.nombreUsuario} onChange={(e) => setForm({ ...form, nombreUsuario: e.target.value })} required />
          <input aria-label="Correo" className={inputClass} placeholder="Correo" type="email" value={form.correo} onChange={(e) => setForm({ ...form, correo: e.target.value })} required />
          <input aria-label="Contraseña" className={inputClass} placeholder="Contraseña (10 caracteres mínimo)" type="password" value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })} minLength={10} required />
          <select aria-label="Rol" className={inputClass} value={form.idRol} onChange={(e) => setForm({ ...form, idRol: e.target.value })}>{roles.map((role) => <option key={role.idRol} value={role.idRol}>{role.nombre}</option>)}</select>
          <button className="bg-[#C5A03A] px-5 py-3 text-xs font-black uppercase tracking-widest text-black md:col-span-4 md:justify-self-end">Crear usuario</button>
        </form>
        {message ? <p role="status" className="mt-4 text-sm text-emerald-300">{message}</p> : null}
        {error ? <p role="alert" className="mt-4 text-sm text-red-300">{error}</p> : null}
        <div className="mt-8 overflow-x-auto border border-[#292929]">
          <table className="w-full min-w-[720px] border-collapse text-left text-sm">
            <thead className="bg-[#C5A03A] text-black"><tr><th className="p-4">Usuario</th><th className="p-4">Correo</th><th className="p-4">Rol</th><th className="p-4">Estado</th><th className="p-4">Acciones</th></tr></thead>
            <tbody>{users.map((user) => <tr key={user.idUsuario} className="border-t border-[#292929] bg-[#111]">
              <td className="p-4 font-bold">{user.nombreUsuario}</td><td className="p-4 text-gray-300">{user.correo}</td>
              <td className="p-4"><select aria-label={`Rol de ${user.nombreUsuario}`} className={inputClass} value={roles.find((role) => role.nombre === user.roles)?.idRol || ''} onChange={(e) => run(() => assignStaffRole(user.idUsuario, e.target.value))}>{roles.map((role) => <option key={role.idRol} value={role.idRol}>{role.nombre}</option>)}</select></td>
              <td className="p-4">{user.activo ? 'Activo' : 'Desactivado'}</td>
              <td className="p-4"><button className="border border-[#C5A03A] px-3 py-2 text-xs font-bold uppercase text-[#C5A03A]" onClick={() => run(() => setStaffActive(user.idUsuario, !user.activo))}>{user.activo ? 'Desactivar' : 'Activar'}</button></td>
            </tr>)}</tbody>
          </table>
        </div>
      </div>
    </main>
  );
}
