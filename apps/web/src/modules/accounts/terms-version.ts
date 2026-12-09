export function resolveTermsVersion(configuredVersion: string | undefined) {
  const version = configuredVersion?.trim();
  return version || 'v1';
}
