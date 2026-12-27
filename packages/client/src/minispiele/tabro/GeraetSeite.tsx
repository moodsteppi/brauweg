import { useEffect } from 'react';

import { geraetFrei } from './geraet-freigabe';
import { TabroGeraet } from './Geraet';

/**
 * `/tabro`: ein Handy für alle, ohne Anmeldung. Hierhin führt auch das
 * Neuladen mitten in der Partie (die Lobby setzt dieselbe Adresse).
 */
export default function TabroGeraetSeite(): React.JSX.Element {
  const zurueck = (): void => location.replace('/');
  useEffect(() => { void geraetFrei().then((frei) => { if (frei === 'nein') zurueck(); }); }, []);
  return <TabroGeraet onZurueck={zurueck} />;
}
