-- Execução única pedida pela administração: todos os moradores passam de novo pelo primeiro uso
-- (escolha da vaga e tutorial). Contas, senhas, vínculos com apartamentos e histórico não mudam.
-- Apartamentos com liberação aberta ficam como estão, para não atingir quem já reservou.
-- O vínculo desfeito fica na auditoria.
DO $$
DECLARE kept uuid[]; n_spots int; n_apts int; n_tours int;
BEGIN
  SELECT coalesce(array_agg(DISTINCT s.id), '{}') INTO kept FROM spots s
   WHERE EXISTS (SELECT 1 FROM releases r JOIN spots o ON o.id = r.spot_id
                  WHERE r.status = 'active' AND r.ends_at > now() AND (o.id = s.id OR o.apartment_id = s.apartment_id));

  INSERT INTO audit_logs (condominium_id, action, resource, resource_id, meta)
  SELECT condominium_id, 'reiniciar_primeiro_acesso', 'vaga', id::text, jsonb_build_object('vaga', identifier, 'apartamento', apartment_id, 'responsavel', responsible_user_id)
    FROM spots WHERE kind = 'resident' AND (apartment_id IS NOT NULL OR responsible_user_id IS NOT NULL) AND NOT id = ANY(kept);

  UPDATE spots SET apartment_id = NULL, responsible_user_id = NULL
   WHERE kind = 'resident' AND (apartment_id IS NOT NULL OR responsible_user_id IS NOT NULL) AND NOT id = ANY(kept);
  GET DIAGNOSTICS n_spots = ROW_COUNT;

  UPDATE apartments a SET spot_chosen_at = NULL, spot_chosen_count = NULL
   WHERE spot_chosen_at IS NOT NULL AND NOT EXISTS (SELECT 1 FROM spots s WHERE s.apartment_id = a.id AND s.id = ANY(kept));
  GET DIAGNOSTICS n_apts = ROW_COUNT;

  DELETE FROM onboarding;
  GET DIAGNOSTICS n_tours = ROW_COUNT;
  RAISE NOTICE 'vagas: primeiro acesso reiniciado: % vaga(s) desvinculada(s), % escolha(s) reaberta(s), % tutorial(is), % vaga(s) mantida(s) por liberação aberta',
    n_spots, n_apts, n_tours, (SELECT count(*) FROM spots WHERE id = ANY(kept));
END $$;
