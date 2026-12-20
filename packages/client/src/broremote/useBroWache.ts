import { useEffect } from 'react';
import { hat, rufe } from '../bruecke';
import { useTischwache } from '../minispiele/partykiste/useTischwache';

/** Ohne Hülle gibt es nichts anzulassen; der Wake-Lock im Hook oben genügt. */
function wach(an: boolean): void {
  if (hat('wachHalten')) rufe('wachHalten', an).catch(() => {});
}

export function useBroWache(aktiv: boolean): void {
  useTischwache({ aktiv, dranSchluessel: null });
  useEffect(() => {
    if (!aktiv) return;
    // WKWebView benötigt die native Brücke, Safari den Wake-Lock im Hook oben.
    wach(true);
    return () => wach(false);
  }, [aktiv]);
}
