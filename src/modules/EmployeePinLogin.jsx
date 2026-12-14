import { useState } from 'react';

export default function EmployeePinLogin({ employee, url, client, busy, run }) {
  const [pin, setPin] = useState('');

  function submit(event) {
    event.preventDefault();
    if (!employee || busy || !client) return;
    const enteredPin = pin;
    setPin('');
    run(async () => {
      let response;
      try {
        response = await fetch(`${url}/functions/v1/employee-pin-login`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          cache: 'no-store',
          body: JSON.stringify({ ...employee, pin: enteredPin }),
        });
      } catch {
        throw new Error('No pudimos conectar con el servicio de PIN.');
      }
      if (response.status === 401) throw new Error('PIN inválido, vencido o bloqueado.');
      if (response.status === 429) throw new Error('Demasiados intentos. Intenta más tarde.');
      if (!response.ok) throw new Error('El ingreso con PIN no está disponible.');
      const { access_token, refresh_token } = await response.json();
      return client.auth.setSession({ access_token, refresh_token });
    });
  }

  if (!employee) return <p>Abre el enlace personal que te compartió el dueño para ingresar con tu PIN.</p>;

  return (
    <form onSubmit={submit}>
      <label>PIN de seis dígitos
        <input required type="password" inputMode="numeric" autoComplete="current-password"
          pattern="[0-9]{6}" maxLength={6} value={pin}
          onChange={event => setPin(event.target.value.replace(/[^0-9]/g, ''))} />
      </label>
      <button disabled={busy || !client}>Ingresar con PIN</button>
    </form>
  );
}
