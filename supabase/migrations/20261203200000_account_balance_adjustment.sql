-- Conferência de saldo de conta: a pessoa digita quanto tem de verdade e o
-- sistema lança um "ajuste de saldo" pela diferença (com data, quem fez e motivo).
-- Substitui a edição do saldo inicial, que mudava o saldo sem deixar lançamento
-- (em 29/11/2026 isso inflou o caixa em R$ 1.490,70).

-- 1) Nova origem de lançamento: ajuste de saldo
ALTER TABLE public.financial_transactions DROP CONSTRAINT IF EXISTS financial_transactions_source_check;
ALTER TABLE public.financial_transactions ADD CONSTRAINT financial_transactions_source_check
  CHECK (source = ANY (ARRAY['manual','sale','purchase','bella_pay','sale_return','sale_cancellation','credit_payment','balance_adjustment']));

-- Ajustes já feitos à mão passam a ter essa origem
UPDATE public.financial_transactions
   SET source = 'balance_adjustment'
 WHERE source = 'manual' AND description ILIKE 'Ajuste de saldo%';

-- 2) Função de conferência
CREATE OR REPLACE FUNCTION public.adjust_account_balance(_account_id uuid, _actual numeric, _note text DEFAULT NULL)
RETURNS numeric
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path TO 'public'
AS $fn$
DECLARE
  v_acc public.financial_accounts;
  v_target numeric := round(_actual, 2);
  v_diff numeric;
  v_cat uuid;
  v_today date := timezone('America/Sao_Paulo', now())::date;
BEGIN
  IF _actual IS NULL OR abs(_actual) > 100000000 THEN
    RAISE EXCEPTION 'Informe quanto tem na conta.';
  END IF;
  SELECT * INTO v_acc FROM public.financial_accounts WHERE id = _account_id FOR UPDATE;
  IF v_acc.id IS NULL THEN RAISE EXCEPTION 'Conta não encontrada.'; END IF;
  IF auth.uid() IS NULL OR NOT public.user_has_company_access(v_acc.company_id) THEN
    RAISE EXCEPTION 'Acesso negado a esta empresa' USING ERRCODE = '42501';
  END IF;

  v_diff := v_target - coalesce(v_acc.current_balance, 0);
  IF abs(v_diff) < 0.005 THEN RETURN 0; END IF;

  SELECT id INTO v_cat FROM public.financial_categories
   WHERE company_id = v_acc.company_id AND name = 'Ajuste de saldo (não é gasto)' LIMIT 1;
  IF v_cat IS NULL THEN
    INSERT INTO public.financial_categories (company_id, name, kind, color, status)
    VALUES (v_acc.company_id, 'Ajuste de saldo (não é gasto)', 'expense', '#94a3b8', 'active')
    RETURNING id INTO v_cat;
  END IF;

  INSERT INTO public.financial_transactions (
    company_id, account_id, category_id, type, amount, description, notes,
    status, paid_at, due_date, payment_method, source
  ) VALUES (
    v_acc.company_id, v_acc.id, v_cat,
    CASE WHEN v_diff > 0 THEN 'income' ELSE 'expense' END,
    abs(v_diff),
    format('Ajuste de saldo — conferência (contado: R$ %s)', replace(to_char(v_target, 'FM999999990.00'), '.', ',')),
    concat_ws(' · ',
      format('Saldo no sistema R$ %s, contado R$ %s',
        replace(to_char(coalesce(v_acc.current_balance, 0), 'FM999999990.00'), '.', ','),
        replace(to_char(v_target, 'FM999999990.00'), '.', ',')),
      nullif(trim(coalesce(_note, '')), '')),
    'paid', now(), v_today, 'other', 'balance_adjustment'
  );

  UPDATE public.financial_accounts SET current_balance = v_target, updated_at = now() WHERE id = v_acc.id;
  RETURN v_diff;
END;
$fn$;
REVOKE ALL ON FUNCTION public.adjust_account_balance(uuid, numeric, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.adjust_account_balance(uuid, numeric, text) TO authenticated, service_role;

-- 3) "Recebido hoje" não conta ajuste de saldo como dinheiro recebido
CREATE OR REPLACE FUNCTION public.dashboard_revenue_between(p_company_id uuid, p_start date, p_end date)
 RETURNS TABLE(gross_revenue numeric, net_received numeric, sales_count bigint)
 LANGUAGE plpgsql
 STABLE
 SET search_path TO 'public'
AS $function$
DECLARE
  v_tz constant text := 'America/Sao_Paulo';
  v_start_ts timestamptz;
  v_end_ts timestamptz;
BEGIN
  IF p_company_id IS NULL THEN
    RAISE EXCEPTION 'p_company_id é obrigatório';
  END IF;
  IF NOT public.user_has_company_access(p_company_id) THEN
    RAISE EXCEPTION 'Acesso negado a esta empresa' USING ERRCODE = '42501';
  END IF;

  v_start_ts := p_start::timestamp AT TIME ZONE v_tz;
  v_end_ts := (p_end + 1)::timestamp AT TIME ZONE v_tz;

  RETURN QUERY
  WITH revenue AS (
    SELECT COALESCE(SUM(s.grand_total), 0)::numeric AS gross, COUNT(*) AS cnt
      FROM sales s
     WHERE s.company_id = p_company_id
       AND (
         s.status IN ('paid', 'partially_paid')
         OR (s.status = 'pending' AND EXISTS (
               SELECT 1 FROM credit_accounts a
                WHERE a.sale_id = s.id AND a.status <> 'cancelled'))
       )
       AND s.deleted_at IS NULL
       AND s.is_test = false
       AND s.created_at >= v_start_ts
       AND s.created_at < v_end_ts
  ),
  received AS (
    SELECT COALESCE(SUM(t.amount), 0)::numeric AS total
      FROM financial_transactions t
      LEFT JOIN financial_categories c ON c.id = t.category_id
     WHERE t.company_id = p_company_id
       AND t.type = 'income'
       AND t.status = 'paid'
       AND t.paid_at >= v_start_ts
       AND t.paid_at < v_end_ts
       AND t.source <> 'balance_adjustment'
       AND (c.name IS NULL OR c.name <> 'Aporte de Sócio')
       AND NOT EXISTS (
         SELECT 1 FROM sales ts
          WHERE t.source = 'sale'
            AND ts.id = t.reference_id
            AND ts.is_test
       )
  )
  SELECT r.gross, rc.total, r.cnt FROM revenue r, received rc;
END;
$function$;
