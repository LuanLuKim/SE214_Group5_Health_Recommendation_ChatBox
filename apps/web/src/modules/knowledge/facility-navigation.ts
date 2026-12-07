export function facilityIdFromHash(hash: string) {
  const params = new URLSearchParams(hash.split('?')[1] ?? '');
  return params.get('tab') === 'facilities' ? (params.get('facility') ?? undefined) : undefined;
}

export function facilityHref(id: string) {
  return `#knowledge?${new URLSearchParams({ tab: 'facilities', facility: id })}`;
}
