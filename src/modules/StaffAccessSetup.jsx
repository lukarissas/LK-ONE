import { useState } from 'react';

export function generateEmployeePin() {
  const random = new Uint32Array(1);
  do {
    crypto.getRandomValues(random);
  } while (random[0] >= 4294000000);
  return String(random[0] % 1000000).padStart(6, '0');
}

export default function StaffAccessSetup({ employees, busy, createAccess, openEmployees }) {
  const [employee, setEmployee] = useState('');
  const [role, setRole] = useState('professional');
  const [pin, setPin] = useState('');
  const available = employees.filter(profile => !profile.user_id);

  async function submit(pinToSave) {
    if (busy || !employee || !/^[0-9]{6}$/.test(pinToSave)) return;
    if (await createAccess({ employee, role, pin: pinToSave })) {
      setEmployee('');
      setPin('');
    }
  }

  return (
    <form onSubmit={event => { event.preventDefault(); submit(pin); }}>
      <h3>Crear acceso de empleado</h3>
      <label>Perfil del empleado
        <select required value={employee} disabled={busy} onChange={event => setEmployee(event.target.value)}>
          <option value="">Seleccionar perfil</option>
          {available.map(profile => <option key={profile.id} value={profile.id}>{profile.name}</option>)}
        </select>
      </label>
      <button type="button" disabled={busy} onClick={openEmployees}>Ir a perfiles de empleados</button>
      <label>Rol de acceso
        <select value={role} disabled={busy} onChange={event => setRole(event.target.value)}>
          <option value="professional">Profesional</option>
          <option value="reception">Recepción</option>
        </select>
      </label>
      <button type="button" disabled={busy || !employee} onClick={() => submit(generateEmployeePin())}>
        Generar PIN aleatorio y crear acceso
      </button>
      <label>Elegir PIN de seis dígitos
        <input type="password" inputMode="numeric" autoComplete="new-password" maxLength={6}
          value={pin} disabled={busy} onChange={event => setPin(event.target.value.replace(/[^0-9]/g, ''))} />
      </label>
      <button disabled={busy || !employee || !/^[0-9]{6}$/.test(pin)}>Crear acceso con este PIN</button>
    </form>
  );
}
