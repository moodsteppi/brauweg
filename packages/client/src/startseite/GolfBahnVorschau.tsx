import { Bahnminiatur } from '../minispiele/golf/Bahnauswahl';
import { KARTEN } from '../minispiele/golf/karten';
import { useGolfLobby } from '../minispiele/golf/useBahnwahl';

export default function GolfBahnVorschau({ kurs }: { kurs: string }) {
  const { daten } = useGolfLobby();
  const ersteBahn = daten?.kurse.find(k => k.kennung === kurs)?.bahnen[0];
  const karte = KARTEN.find(k => k.id === ersteBahn);
  return karte ? <span className="sg-golfminiatur"><Bahnminiatur karte={karte} /></span> : null;
}
