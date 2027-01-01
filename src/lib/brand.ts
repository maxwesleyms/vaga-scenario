/** O que aparece no topo no lugar do logo do sistema. */
export type Brand = { name: string; src: string };
export const LOGO_MAX_BYTES = 300 * 1024;

/** A versão faz parte do endereço: trocar a imagem muda o endereço e o cache antigo deixa de ser usado. */
export const brandOf = (c: { id: string; name: string; logoVersion: string | null } | null | undefined): Brand | null =>
  c?.logoVersion ? { name: c.name, src: `/logo/${c.id}/${c.logoVersion}` } : null;
