// The UNSAM profile: who you are at the university. Same lists as validProfile in firestore.rules (unsam.test.ts checks).
// ponytail: schools and institutes as of 2026; "Otra" covers any we missed until the list is updated.

export const ROLES = {
  estudiante: 'Estudiante', docente: 'Docente', nodocente: 'Nodocente', investigador: 'Investigador/a', egresado: 'Egresado/a',
} as const;

export const SCHOOLS = {
  ECyT: 'Escuela de Ciencia y Tecnología',
  EH: 'Escuela de Humanidades',
  EPyG: 'Escuela de Política y Gobierno',
  EEyN: 'Escuela de Economía y Negocios',
  IDAES: 'Escuela IDAES',
  EAyP: 'Escuela de Arte y Patrimonio',
  EHyS: 'Escuela de Hábitat y Sostenibilidad',
  EByN: 'Escuela de Bio y Nanotecnologías',
  ICRyM: 'Instituto de Ciencias de la Rehabilitación y el Movimiento',
  '3iA': 'Instituto de Investigación e Ingeniería Ambiental',
  Sabato: 'Instituto Sabato',
  Beninson: 'Instituto Dan Beninson',
  Otra: 'Otra',
} as const;

export type UnsamRole = keyof typeof ROLES;
export type School = keyof typeof SCHOOLS;
export interface Profile { role: UnsamRole; school: School; career: string; year: number; via: string }

/** A Google account of the university: the staff domain or the students' one. */
export const isUnsamEmail = (email: string | null | undefined) => /^[^@]+@(estudiantes\.)?unsam\.edu\.ar$/i.test(email ?? '');

/** The ranking tag: the school's short name, nothing for "Otra". */
export const schoolTag = (school: School | undefined) => (school && school !== 'Otra' ? school : undefined);
