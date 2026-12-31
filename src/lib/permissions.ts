/** Catálogo de permissões (recurso.ação). O servidor só reconhece o que está aqui. */
export const RESOURCES = {
  admin: { label: "Painel administrativo", actions: { acessar: "Acessar" } },
  condominios: { label: "Condomínios", actions: { ver: "Ver", criar: "Criar", editar: "Editar" } },
  usuarios: {
    label: "Usuários",
    actions: { ver: "Ver", editar: "Editar", convidar: "Convidar", autorizar: "Autorizar", suspender: "Ativar/Desativar" },
  },
  perfis: { label: "Perfis e permissões", actions: { ver: "Ver", editar: "Editar" } },
  blocos: { label: "Blocos", actions: { ver: "Ver", editar: "Criar/Editar" } },
  apartamentos: { label: "Apartamentos", actions: { ver: "Ver", editar: "Criar/Editar" } },
  vagas: { label: "Vagas", actions: { ver: "Ver", editar: "Criar/Editar" } },
  liberacoes: { label: "Liberações", actions: { criar: "Criar das próprias vagas" } },
  reservas: { label: "Reservas", actions: { criar: "Reservar", ver: "Ver do condomínio", cancelar: "Cancelar" } },
  avaliacoes: { label: "Avaliações", actions: { ver: "Ver", moderar: "Moderar" } },
  relatorios: { label: "Relatórios", actions: { ver: "Ver" } },
  configuracoes: { label: "Configurações", actions: { ver: "Ver", editar: "Editar" } },
  auditoria: { label: "Auditoria", actions: { ver: "Ver" } },
  lgpd: { label: "Solicitações LGPD", actions: { atender: "Atender" } },
} as const;

type R = typeof RESOURCES;
export type Permission = { [K in keyof R]: `${K}.${Extract<keyof R[K]["actions"], string>}` }[keyof R];

export const ALL_PERMISSIONS = Object.entries(RESOURCES).flatMap(([r, d]) =>
  Object.keys(d.actions).map((a) => `${r}.${a}`),
) as Permission[];

export const isPermission = (v: string): v is Permission => (ALL_PERMISSIONS as string[]).includes(v);

/** Só fazem sentido em escopo global; ignoradas quando o papel é atribuído a um condomínio. */
export const GLOBAL_ONLY: Permission[] = ["condominios.criar", "perfis.ver", "perfis.editar", "lgpd.atender"];

export const SYSTEM_ROLES: { key: string; name: string; description: string; permissions: Permission[] }[] = [
  {
    key: "superadmin", name: "Superadministrador",
    description: "Gerencia todos os condomínios, perfis e configurações globais.", permissions: ALL_PERMISSIONS,
  },
  {
    key: "admin_condominio", name: "Administrador do condomínio",
    description: "Gerencia moradores, estrutura, vagas e regras do próprio condomínio.",
    permissions: ALL_PERMISSIONS.filter((p) => !GLOBAL_ONLY.includes(p) && !p.startsWith("liberacoes.") && p !== "reservas.criar"),
  },
  {
    key: "morador", name: "Morador",
    description: "Libera as próprias vagas e utiliza vagas de outros moradores.",
    permissions: ["liberacoes.criar", "reservas.criar"],
  },
  {
    key: "visitante", name: "Visitante",
    description: "Acessa somente o convite ou a reserva cujo link recebeu. Não possui conta.", permissions: [],
  },
];
