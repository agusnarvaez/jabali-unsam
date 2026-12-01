// The UNSAM profile: who you are at the university. Same lists as validProfile in firestore.rules (unsam.test.ts checks).
// Schools and careers from the official offer, https://www.unsam.edu.ar/oferta/carreras/ (December 2026): undergraduate
// and pre-degree programmes plus the CCC ones. Graduate students pick "Posgrado"; anyone else "Otra".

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
  ICRyM: 'Instituto de Rehabilitación y Movimiento',
  ICI: 'Instituto de Calidad Industrial',
  Sabato: 'Instituto Sabato',
  Beninson: 'Instituto Dan Beninson',
  OESPU: 'Observatorio de Educación Superior (OESPU)',
  Otra: 'Otra',
} as const;

export type UnsamRole = keyof typeof ROLES;
export type School = keyof typeof SCHOOLS;

/** Careers of each school, id -> short label (it shows in the ranking). Every school also offers ANY_SCHOOL. */
export const CAREERS: Record<School, Record<string, string>> = {
  ECyT: {
    'tec-imagenes': 'Tec. Diagnóstico por Imágenes', 'tec-programacion': 'Tec. Programación Informática',
    'tec-redes': 'Tec. Redes Informáticas', 'ing-electronica': 'Ing. Electrónica', 'ing-ambiental': 'Ing. Ambiental',
    'ing-biomedica': 'Ing. Biomédica', 'ing-energia': 'Ing. en Energía', 'ing-telecomunicaciones': 'Ing. Telecomunicaciones',
    'ing-industrial': 'Ing. Industrial', 'ing-transporte': 'Ing. en Transporte', 'ing-espaciales': 'Ing. Sistemas Espaciales',
    'lic-fisica-medica': 'Lic. Física Médica', 'lic-biotecnologia': 'Lic. Biotecnología', 'lic-datos': 'Lic. Ciencia de Datos',
    'lic-software': 'Lic. Desarrollo de Software', 'lic-imagenes': 'Lic. Diagnóstico por Imágenes',
  },
  EH: {
    'tec-acompanamiento': 'Tec. Acompañamiento Terapéutico', 'lic-psicopedagogia': 'Lic. Psicopedagogía',
    'lic-filosofia': 'Lic. Filosofía', 'lic-educacion': 'Lic. Educación', 'lic-historia': 'Lic. Historia',
    'lic-comunicacion': 'Lic. Estudios de la Comunicación', 'lic-letras': 'Lic. Letras',
    'prof-educacion': 'Prof. Ciencias de la Educación', 'prof-letras': 'Prof. Letras', 'prof-historia': 'Prof. Historia',
    'lic-ens-ciencias': 'Lic. Enseñanza de las Ciencias', 'lic-ens-sociales': 'Lic. Enseñanza de las Cs. Sociales',
    'lic-ens-lengua': 'Lic. Enseñanza de Lengua y Literatura', 'lic-audiovisual': 'Lic. Comunicación Audiovisual',
    'lic-ingles': 'Lic. Lengua Inglesa', 'lic-artes': 'Lic. Artes', 'lic-ed-inicial': 'Lic. Educación Inicial',
    'lic-ed-especial': 'Lic. Educación Especial', 'prof-universitario': 'Prof. Universitario',
  },
  EPyG: {
    'lic-adm-publica': 'Lic. Administración Pública', 'lic-ciencia-politica': 'Lic. Ciencia Política',
    'lic-rrii': 'Lic. Relaciones Internacionales', 'prof-ciencia-politica': 'Prof. Ciencia Política',
  },
  EEyN: {
    martillero: 'Martillero y Corredor', 'tec-turismo': 'Tec. Guía de Turismo', contador: 'Contador Público',
    'lic-turismo': 'Lic. Turismo', 'lic-administracion': 'Lic. Administración de Empresas', 'lic-economia': 'Lic. Economía',
    'lic-economia-conocimiento': 'Lic. Economía del Conocimiento',
  },
  IDAES: { 'lic-sociologia': 'Lic. Sociología', 'lic-antropologia': 'Lic. Antropología' },
  EAyP: {
    'tec-animacion': 'Tec. Animación 3D y VFX', 'lic-artes-escenicas': 'Lic. Artes Escénicas',
    'lic-cine': 'Lic. Cine Documental', 'lic-fotografia': 'Lic. Fotografía', 'lic-musica': 'Lic. Música Argentina',
    'lic-conservacion': 'Lic. Conservación y Restauración', 'lic-practicas': 'Lic. Prácticas Artísticas',
  },
  EHyS: {
    arquitectura: 'Arquitectura', 'ing-ambiental': 'Ing. Ambiental', 'ing-transporte': 'Ing. en Transporte',
    'lic-ferroviaria': 'Lic. Gestión Ferroviaria',
  },
  EByN: { 'tec-laboratorio': 'Tec. Laboratorio', 'ing-agrobiotecnologia': 'Ing. Agrobiotecnología', 'lic-biotecnologia': 'Lic. Biotecnología' },
  ICRyM: {
    'lic-ortesis': 'Lic. Ortesis y Prótesis', 'lic-terapia-ocupacional': 'Lic. Terapia Ocupacional',
    'lic-enfermeria': 'Lic. Enfermería', 'lic-educacion-fisica': 'Lic. Educación Física',
    'lic-kinesiologia': 'Lic. Kinesiología y Fisiatría', 'lic-rehabilitacion-visual': 'Lic. Rehabilitación Visual',
  },
  ICI: { 'ing-industrial': 'Ing. Industrial', 'ing-alimentos': 'Ing. en Alimentos' },
  Sabato: { 'ing-materiales': 'Ing. en Materiales' },
  Beninson: { 'tec-nuclear': 'Tec. Aplicaciones Nucleares', 'ing-nuclear': 'Ing. Nuclear' },
  OESPU: { 'tec-gestion-universitaria': 'Tec. Gestión Universitaria' },
  Otra: {},
};
export const ANY_SCHOOL = { posgrado: 'Posgrado', otra: 'Otra' } as const;

/** The careers to choose from in a school, its own first. */
export const careersOf = (school: School): Record<string, string> => ({ ...CAREERS[school], ...ANY_SCHOOL });
/** The career's label, or undefined when it is not one of the school's (old free-text profiles). */
export const careerLabel = (school: School | undefined, career: string | undefined) =>
  school && career ? careersOf(school)[career] : undefined;

export interface Profile { role: UnsamRole; school: School; career: string; year: number; via: string }

/** A Google account of the university: the staff domain or the students' one. */
export const isUnsamEmail = (email: string | null | undefined) => /^[^@]+@(estudiantes\.)?unsam\.edu\.ar$/i.test(email ?? '');

/** What a score carries to the ranking: the school's short name and the career id (nothing for "Otra"). */
export function rankingTags(profile: Pick<Profile, 'school' | 'career'> | undefined) {
  if (!profile || profile.school === 'Otra') return {};
  return { tag: profile.school, career: profile.career };
}
