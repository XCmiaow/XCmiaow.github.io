import index from '../data/study-index.json';

export type StudyMaterial = {
  id: string;
  subject: string;
  folder: string;
  title: string;
  href: string;
  format: string;
  size: string;
};

export function getStudyMaterials(): StudyMaterial[] {
  return index.map((item) => ({
    ...item,
    folder: decodeURIComponent(item.href).slice('/study-materials/'.length).split('/').slice(0, -1).join('/'),
  }));
}
