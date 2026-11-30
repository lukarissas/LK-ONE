import { useState } from 'react';

const identifierPattern = /^([a-f0-9-]{36}):([a-f0-9-]{36})$/i;

export default function EmployeePinLogin({ url, client, busy, run }) {
  const [identifier, setIdentifier] = useState('');
  const [pin, setPin] = useState('');

  function submit(event) {
    event.preventDefault();
    const match = identifier.trim().match(identifierPattern);
    if (!match) {
      run(() => ({ error: new Error('Copia el identificador completo que te entregó el dueño.') }));
      return;
    }

    const [, organization_id, user_id] = match;
    const enteredPin = pin;
    setPin('');
    run(async () => {
      let response;
      try {
        response = await fetch(`${url}/functions/v1/employee-pin-login`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          cache: 'no-store',
          body: JSON.stringify({ organization_id, user_id, pin: enteredPin }),
        });
      } catch {
        throw new Error('No pudimos conectar con el servicio de PIN.');
      }
      if (response.status === 401) throw new Error('Identificador o PIN inválido, vencido o bloqueado.');
      if (response.status === 429) throw new Error('Demasiados intentos. Intenta más tarde.');
      if (!response.ok) throw new Error('El ingreso con PIN no está disponible.');
      const { access_token, refresh_token } = await response.json();
      return client.auth.setSession({ access_token, refresh_token });
    });
  }

  return (
    <form onSubmit={submit}>
      <label>Identificador de empleado
        <input required autoComplete="username" spellCheck={false} maxLength={73}
          value={identifier} onChange={event => setIdentifier(event.target.value)} />
      </label>
      <label>PIN de seis dígitos
        <input required type="password" inputMode="numeric" autoComplete="current-password"
          pattern="[0-9]{6}" maxLength={6} value={pin}
          onChange={event => setPin(event.target.value.replace(/[^0-9]/g, ''))} />
      </label>
      <button disabled={busy || !client}>Ingresar con PIN</button>
    </form>
  );
}
