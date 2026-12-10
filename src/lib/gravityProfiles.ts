// Every public screen uses the same scene intensity; keys retain semantic route metadata.
export const gravityProfiles = {
  home: 1,
  portfolio: 1,
  project: 1,
  profile: 1,
  writing: 1,
  article: 1,
  resources: 1,
  resume: 1,
} as const;

export type GravityProfile = keyof typeof gravityProfiles;

export function resolveGravityProfile(pathname: string, bodyClass?: string): GravityProfile | undefined {
  if (!['silicon-embers-document', 'resume-site', 'a4-page'].includes(bodyClass ?? '')) return undefined;
  const path = pathname.replace(/^\/en(?=\/|$)/, '').replace(/\/+$/, '') || '/';
  if (/^\/(?:admin|write|study-manager)(?:\/|$)/.test(path)) return undefined;
  if (bodyClass === 'a4-page' || /^\/resume-(?:onepage|academic|career)(?:\/|$)/.test(path)) return 'resume';
  if (path === '/') return 'home';
  if (path === '/projects') return 'portfolio';
  if (path === '/profile') return 'profile';
  if (/^\/silicon-ashes\/writing\/.+/.test(path)) return 'article';
  if (path === '/silicon-ashes/writing') return 'writing';
  if (/^\/(?:resources|silicon-ashes\/(?:courses|resources|templates))(?:\/|$)/.test(path)) return 'resources';
  return bodyClass === 'resume-site' ? 'project' : 'writing';
}
