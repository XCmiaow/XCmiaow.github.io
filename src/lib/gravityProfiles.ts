// One source of truth for the relative intensity of the public site's gravity scene.
export const gravityProfiles = {
  home: 1,
  portfolio: 0.85,
  project: 0.65,
  profile: 0.75,
  writing: 0.6,
  article: 0.35,
  resources: 0.45,
  resume: 0.25,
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
