const SCHEME = /^(https|libsql):\/\//i;
const DNS_LABEL = /^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/;

export function tursoPipelineUrl(input) {
  const value = String(input ?? '').trim();
  const scheme = SCHEME.exec(value);
  if (!scheme) {
    throw new Error('Turso URL must use the libsql:// or https:// scheme.');
  }

  const remainder = value.slice(scheme[0].length);
  const authority = remainder.split(/[/?#]/, 1)[0].toLowerCase();
  if (!authority || authority.includes('@')) {
    throw new Error('Turso URL must contain a hostname without credentials.');
  }

  // Turso database URLs use the default HTTPS port. Ignore URL paths, queries,
  // and fragments just as the previous URL-based implementation did.
  const hostname = authority.endsWith(':443')
    ? authority.slice(0, -4)
    : authority;
  const labels = hostname.split('.');
  if (
    hostname.length > 253 ||
    !hostname.endsWith('.turso.io') ||
    labels.length < 3 ||
    labels.some((label) => !DNS_LABEL.test(label))
  ) {
    throw new Error('Turso URL must point to a valid *.turso.io hostname.');
  }

  return 'https://' + hostname + '/v2/pipeline';
}
