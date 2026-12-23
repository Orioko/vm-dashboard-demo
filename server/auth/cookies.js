const COOKIE_NAME = 'vm_dashboard_session';

export function readSessionCookie(header = '') {
  for (const part of header.split(';')) {
    const [name, value] = part.trim().split('=');
    if (name === COOKIE_NAME) return value;
  }
  return null;
}

export function sessionCookie(token, { maxAgeSeconds, secure }) {
  const attributes = ['Path=/', 'HttpOnly', 'SameSite=Strict', `Max-Age=${maxAgeSeconds}`];
  if (secure) attributes.push('Secure');
  return [`${COOKIE_NAME}=${token}`, ...attributes].join('; ');
}
