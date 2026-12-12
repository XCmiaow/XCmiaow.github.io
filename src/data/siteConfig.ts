export const SITE_NAME = 'FLUXIAN-LAB';

export const SITE_URL = 'https://fluxian-lab.github.io';

export const absoluteUrl = (pathname: string) => new URL(pathname, SITE_URL).toString();
