// Faculty buildings of UM and UL, geocoded from the GURS address register.
// Same points as COLLEGES in ml/poland.py. A geocoded search comes later.
export type City = 'Maribor' | 'Ljubljana';
export type Destination = { label: string; latitude: number; longitude: number };

/** The city a destination from the list below is in. */
export function destinationCity({ label }: Destination): City | null {
  const cities = Object.keys(DESTINATIONS) as City[];
  return cities.find((city) => DESTINATIONS[city].some((p) => p.label === label)) ?? null;
}

export const DESTINATIONS: Record<City, Destination[]> = {
  Maribor: [
    { label: 'FERI, Koroška cesta 46', latitude: 46.562063, longitude: 15.623446 },
    { label: 'FS, FGPA, FKKT, Smetanova ulica 17', latitude: 46.561018, longitude: 15.633451 },
    { label: 'EPF, Razlagova ulica 14', latitude: 46.562346, longitude: 15.653332 },
    { label: 'FF, PEF, FNM, Koroška cesta 160', latitude: 46.563625, longitude: 15.624103 },
    { label: 'PF, Mladinska ulica 9', latitude: 46.562785, longitude: 15.644167 },
    { label: 'MF, Taborska ulica 8', latitude: 46.554897, longitude: 15.646904 },
  ],
  Ljubljana: [
    { label: 'FRI, FKKT, Večna pot 113', latitude: 46.050381, longitude: 14.468477 },
    { label: 'BF, Jamnikarjeva ulica 101', latitude: 46.049365, longitude: 14.474586 },
    { label: 'FDV, Kardeljeva ploščad 5', latitude: 46.074227, longitude: 14.513664 },
    { label: 'EF, Kardeljeva ploščad 17', latitude: 46.073933, longitude: 14.516819 },
    { label: 'FF, Aškerčeva cesta 2', latitude: 46.047557, longitude: 14.496609 },
    { label: 'FMF, Jadranska ulica 19', latitude: 46.042559, longitude: 14.489535 },
    { label: 'MF, Vrazov trg 2', latitude: 46.050916, longitude: 14.518159 },
  ],
};
