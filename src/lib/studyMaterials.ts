import index from '../data/study-index.json';

export type StudyMaterial = {
  id: string;
  subject: string;
  title: string;
  href: string;
  format: string;
  size: string;
};

export function getStudyMaterials(): StudyMaterial[] {
  return index;
}
