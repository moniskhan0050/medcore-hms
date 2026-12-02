export const qk = {
  me: ['me'] as const,
  list: (resource: string, params?: object) => [resource, 'list', params ?? {}] as const,
  one: (resource: string, id: string) => [resource, 'one', id] as const,
};
