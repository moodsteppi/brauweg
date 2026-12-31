/** Was zwischen zwei ** steht, wird fett: So bleibt der Satz im Wörterbuch ganz, und jede Sprache setzt ihre Betonung selbst. */
export function mitFett(satz: string): React.ReactNode[] {
  return satz.split('**').map((teil, i) => (i % 2 ? <b key={i}>{teil}</b> : teil));
}
