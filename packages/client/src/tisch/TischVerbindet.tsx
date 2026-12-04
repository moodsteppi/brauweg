import '../screens/spiel-einstieg.css';
import { Ladekreis } from '../Ladekreis';

export function TischVerbindet({ fehler, erneut, zurueck }: {
  fehler?: string | null;
  erneut: () => void;
  zurueck: () => void;
}) {
  return <main className="spe tisch-verbindet">
    <Ladekreis text={fehler || 'Tisch wird aufgebaut'} />
    <div>
      {fehler && <button className="hb-kn" onClick={erneut}>Neu verbinden</button>}
      <button className="hb-kn" onClick={zurueck}>Zurück</button>
    </div>
  </main>;
}
