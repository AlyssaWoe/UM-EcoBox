/**
 * Campus starting points for walking estimates, separate from KK residence/hub data.
 * Existing academic centres come from the original project's campus.ts geography.
 * Landmarks were checked against OpenStreetMap/Nominatim on 2026-12-02.
 * Coordinates represent campus building/area centres, rather than exact entrances.
 */
export const STARTING_POINTS = [
  { code: 'ARTS_SOCIAL', name: 'Faculty of Arts and Social Sciences', lat: 3.12109, lng: 101.65185 },
  { code: 'BUILT_ENVIRONMENT', name: 'Faculty of Built Environment', lat: 3.11633, lng: 101.6552 },
  { code: 'BUSINESS_ECONOMICS', name: 'Faculty of Business and Economics', lat: 3.1186, lng: 101.65275 },
  { code: 'COMPUTER_SCIENCE', name: 'Faculty of Computer Science and Information Technology', lat: 3.12765, lng: 101.65025 },
  { code: 'CREATIVE_ARTS', name: 'Faculty of Creative Arts', lat: 3.12106, lng: 101.65695 },
  { code: 'DENTISTRY', name: 'Faculty of Dentistry', lat: 3.11123, lng: 101.65319 },
  { code: 'EDUCATION', name: 'Faculty of Education', lat: 3.12014, lng: 101.65239 },
  { code: 'ENGINEERING', name: 'Faculty of Engineering', lat: 3.11747, lng: 101.6551 },
  { code: 'LANGUAGES', name: 'Faculty of Languages and Linguistics', lat: 3.12243, lng: 101.65092 },
  { code: 'LAW', name: 'Faculty of Law', lat: 3.11799, lng: 101.66122 },
  { code: 'MEDICINE', name: 'Faculty of Medicine', lat: 3.11519, lng: 101.65286 },
  { code: 'PHARMACY', name: 'Faculty of Pharmacy', lat: 3.11529, lng: 101.65187 },
  { code: 'SCIENCE', name: 'Faculty of Science', lat: 3.12411, lng: 101.65381 },
  { code: 'SPORTS_EXERCISE', name: 'Faculty of Sport and Exercise Sciences', lat: 3.13004, lng: 101.6597 },
  { code: 'UM_CENTRAL', name: 'Universiti Malaya Central (UM Central)', lat: 3.1210851, lng: 101.6536281 },
  { code: 'KPS', name: 'Kompleks Perdanasiswa (KPS)', lat: 3.120421, lng: 101.6557278 },
  { code: 'UM_LIBRARY', name: 'Universiti Malaya Main Library (UM Library)', lat: 3.12035725, lng: 101.6540619 },
  { code: 'DTC', name: 'Dewan Tunku Canselor (DTC)', lat: 3.1214914, lng: 101.6565469 },
  { code: 'IAS', name: 'Institute for Advanced Studies (IAS)', lat: 3.1245685, lng: 101.6594017 },
  { code: 'UM_ARENA', name: 'Universiti Malaya Arena Stadium (UM Arena)', lat: 3.130927, lng: 101.6588888 },
  { code: 'ISLAMIC_STUDIES', name: 'Akademi Pengajian Islam (APIUM)', lat: 3.13289, lng: 101.65741 },
  { code: 'MALAY_STUDY', name: 'Akademi Pengajian Melayu (APM)', lat: 3.12609, lng: 101.6516 },
] as const;
