/** Die Farben aus dem großen Eimer in der Garage, in der Reihenfolge, in der sie drankommen: `farbe` 1 ist die erste (EIMERFARBEN in eimerplatz.ts). Kräftig, damit man sie auf dem Betonboden und an jeder Figur sieht. */
export const EIMERFARBE = ['#ee4391', '#f6c21f', '#2fb86a', '#3a86ee'] as const;
export const eimerton = (farbe: number): string => EIMERFARBE[farbe - 1] ?? EIMERFARBE[0];
