// Enable persistent navigation only for the audited public portfolio family.
export function supportsContinuousGravity(pathname: string) {
  const path = pathname.replace(/^\/en(?=\/|$)/, '').replace(/\/+$/, '') || '/';
  return [
    '/',
    '/profile',
    '/projects',
    '/research/bioisosteres',
    '/research/cellulose-cof',
    '/engiflow',
    '/chemexam',
    '/engineering/wood-architecture',
    '/engineering/momo',
  ].includes(path);
}
