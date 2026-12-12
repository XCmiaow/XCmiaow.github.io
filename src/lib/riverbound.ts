import data from '../data/riverbound.json';
import { validateRiverbound } from './riverbound-schema.mjs';

export const riverbound = validateRiverbound(data)
  .slice()
  .sort((a, b) => b.date.localeCompare(a.date));
export const riverboundPath = (slug?: string) => (slug ? '/riverbound/' + slug + '/' : '/riverbound/');
