


SET statement_timeout = 0;
SET lock_timeout = 0;
SET idle_in_transaction_session_timeout = 0;
SET client_encoding = 'UTF8';
SET standard_conforming_strings = on;
SELECT pg_catalog.set_config('search_path', '', false);
SET check_function_bodies = false;
SET xmloption = content;
SET client_min_messages = warning;
SET row_security = off;


CREATE EXTENSION IF NOT EXISTS "pg_cron" WITH SCHEMA "pg_catalog";






COMMENT ON SCHEMA "public" IS 'standard public schema';



CREATE EXTENSION IF NOT EXISTS "pg_stat_statements" WITH SCHEMA "extensions";






CREATE EXTENSION IF NOT EXISTS "pgcrypto" WITH SCHEMA "extensions";






CREATE EXTENSION IF NOT EXISTS "supabase_vault" WITH SCHEMA "vault";






CREATE EXTENSION IF NOT EXISTS "uuid-ossp" WITH SCHEMA "extensions";






CREATE TYPE "public"."disclosure_category" AS ENUM (
    'city-ordinance',
    'city-resolution',
    'executive-order',
    'bids-awards',
    'financial-aid',
    'full-disclosure',
    'city-ordinance-&-resolution'
);


ALTER TYPE "public"."disclosure_category" OWNER TO "postgres";


CREATE TYPE "public"."sector_id" AS ENUM (
    'social',
    'economic',
    'infrastructure',
    'environment',
    'institutional',
    'legislative'
);


ALTER TYPE "public"."sector_id" OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."archive_csm_year"("p_year" integer) RETURNS integer
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO 'public'
    AS $$
declare
  v_from date := make_date(p_year, 1, 1);
  v_to   date := make_date(p_year, 12, 31);
  v_stats jsonb;
  v_count int := 0;
  r record;
begin
  -- all-offices snapshot (also covers responses with a null office_id)
  if exists (select 1 from csm_response where transaction_date between v_from and v_to)
     and not exists (select 1 from csm_archive where year = p_year and office_id is null) then
    v_stats := csm_response_stats(null, v_from, v_to);
    insert into csm_archive (year, office_id, office_name, stats, total_responses)
    values (p_year, null, 'City Government of San Pablo', v_stats, (v_stats->>'total_responses')::int);
    v_count := v_count + 1;
  end if;

  -- one snapshot per office that has responses that year
  for r in
    select distinct o.id, o.name
    from offices o
    join csm_response c on c.office_id = o.id
    where c.transaction_date between v_from and v_to
  loop
    if not exists (select 1 from csm_archive where year = p_year and office_id = r.id) then
      v_stats := csm_response_stats(r.id, v_from, v_to);
      insert into csm_archive (year, office_id, office_name, stats, total_responses)
      values (p_year, r.id, r.name, v_stats, (v_stats->>'total_responses')::int);
      v_count := v_count + 1;
    end if;
  end loop;

  return v_count;
end;
$$;


ALTER FUNCTION "public"."archive_csm_year"("p_year" integer) OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."audit_summary"("from_date" timestamp with time zone, "to_date" timestamp with time zone) RETURNS json
    LANGUAGE "sql"
    AS $$
  SELECT json_build_object(
    'by_action',      (SELECT json_object_agg(action, count) FROM (SELECT action, COUNT(*) FROM audit_log WHERE created_at BETWEEN from_date AND to_date GROUP BY action) t),
    'by_entity_type', (SELECT json_object_agg(entity_type, count) FROM (SELECT entity_type, COUNT(*) FROM audit_log WHERE created_at BETWEEN from_date AND to_date AND entity_type IS NOT NULL GROUP BY entity_type) t),
    'by_user',        (SELECT json_object_agg(user_id, count) FROM (SELECT user_id, COUNT(*) FROM audit_log WHERE created_at BETWEEN from_date AND to_date AND user_id IS NOT NULL GROUP BY user_id) t)
  )
$$;


ALTER FUNCTION "public"."audit_summary"("from_date" timestamp with time zone, "to_date" timestamp with time zone) OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."csm_apply_comment_analysis"("p_items" "jsonb") RETURNS integer
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO 'public', 'pg_temp'
    AS $$
declare
  item jsonb;
  n integer := 0;
begin
  for item in select * from jsonb_array_elements(p_items) loop
    update public.csm_response
       set comment_sentiment       = item->>'sentiment',
           comment_has_suggestion  = (item->>'has_suggestion')::boolean,
           comment_suggestion_text = nullif(item->>'suggestion_text', ''),
           comment_analyzed_at     = now()
     where id = (item->>'id')::int
       and comment_analyzed_at is null;

    if found then
      insert into public.csm_comment_theme (response_id, theme, sentiment)
      select (item->>'id')::int, t->>'theme', t->>'sentiment'
        from jsonb_array_elements(item->'themes') t
      on conflict do nothing;
      n := n + 1;
    end if;
  end loop;
  return n;
end $$;


ALTER FUNCTION "public"."csm_apply_comment_analysis"("p_items" "jsonb") OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."csm_archive_get"("p_year" integer, "p_office_id" "uuid") RETURNS "jsonb"
    LANGUAGE "sql" STABLE SECURITY DEFINER
    SET "search_path" TO 'public'
    AS $$
  select stats from csm_archive
  where year = p_year and office_id is not distinct from p_office_id;
$$;


ALTER FUNCTION "public"."csm_archive_get"("p_year" integer, "p_office_id" "uuid") OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."csm_archive_years"() RETURNS "jsonb"
    LANGUAGE "sql" STABLE SECURITY DEFINER
    SET "search_path" TO 'public'
    AS $$
  select coalesce(
    jsonb_agg(jsonb_build_object(
      'year', year, 'archived_at', archived_at, 'total_responses', total_responses
    ) order by year desc),
    '[]'::jsonb)
  from csm_archive
  where office_id is null;
$$;


ALTER FUNCTION "public"."csm_archive_years"() OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."csm_client_suggestion_box"("p_office_id" "uuid", "p_date_from" "date", "p_date_to" "date", "p_themes" "text"[], "p_limit" integer DEFAULT 10, "p_cursor_id" integer DEFAULT NULL::integer) RETURNS TABLE("id" integer, "control_no" "text", "service" "text", "office_name" "text", "comments" "text")
    LANGUAGE "sql" STABLE SECURITY DEFINER
    SET "search_path" TO 'public', 'pg_temp'
    AS $$
  select r.id, r.control_no, r.service, r.office_name, r.comments
    from public.csm_response r
   where r.comment_has_suggestion is true
     and exists (select 1 from public.csm_comment_theme t
                  where t.response_id = r.id and t.theme = any(p_themes))
     and (p_office_id is null or r.office_id = p_office_id)
     and (p_date_from is null or r.transaction_date >= p_date_from)
     and (p_date_to   is null or r.transaction_date <= p_date_to)
     and (p_cursor_id is null or r.id < p_cursor_id)
   order by r.id desc
   limit least(greatest(p_limit, 1), 10) + 1;
$$;


ALTER FUNCTION "public"."csm_client_suggestion_box"("p_office_id" "uuid", "p_date_from" "date", "p_date_to" "date", "p_themes" "text"[], "p_limit" integer, "p_cursor_id" integer) OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."csm_client_suggestion_themes"("p_office_id" "uuid", "p_date_from" "date", "p_date_to" "date") RETURNS TABLE("theme" "text")
    LANGUAGE "sql" STABLE SECURITY DEFINER
    SET "search_path" TO 'public', 'pg_temp'
    AS $$
  select distinct t.theme
    from public.csm_response r
    join public.csm_comment_theme t on t.response_id = r.id
   where r.comment_has_suggestion is true
     and (p_office_id is null or r.office_id = p_office_id)
     and (p_date_from is null or r.transaction_date >= p_date_from)
     and (p_date_to   is null or r.transaction_date <= p_date_to);
$$;


ALTER FUNCTION "public"."csm_client_suggestion_themes"("p_office_id" "uuid", "p_date_from" "date", "p_date_to" "date") OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."csm_comment_mentions"("p_office_id" "uuid", "p_date_from" "date", "p_date_to" "date", "p_themes" "text"[], "p_limit" integer DEFAULT 10, "p_cursor_id" integer DEFAULT NULL::integer) RETURNS TABLE("id" integer, "control_no" "text", "service" "text", "office_name" "text", "transaction_date" "date", "comments" "text", "mentions" "jsonb")
    LANGUAGE "sql" STABLE SECURITY DEFINER
    SET "search_path" TO 'public', 'pg_temp'
    AS $$
  select r.id, r.control_no, r.service, r.office_name, r.transaction_date, r.comments,
         jsonb_agg(jsonb_build_object('theme', t.theme, 'sentiment', t.sentiment)
                   order by t.theme) as mentions
    from public.csm_response r
    join public.csm_comment_theme t on t.response_id = r.id
   where t.theme = any(p_themes)
     and (p_office_id is null or r.office_id = p_office_id)
     and (p_date_from is null or r.transaction_date >= p_date_from)
     and (p_date_to   is null or r.transaction_date <= p_date_to)
     and (p_cursor_id is null or r.id < p_cursor_id)
   group by r.id
   order by r.id desc
   limit least(greatest(p_limit, 1), 10) + 1;   -- one extra row tells us if more exist
$$;


ALTER FUNCTION "public"."csm_comment_mentions"("p_office_id" "uuid", "p_date_from" "date", "p_date_to" "date", "p_themes" "text"[], "p_limit" integer, "p_cursor_id" integer) OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."csm_comment_theme_counts"("p_office_id" "uuid", "p_date_from" "date", "p_date_to" "date") RETURNS TABLE("theme" "text", "sentiment" "text", "n" bigint)
    LANGUAGE "sql" STABLE SECURITY DEFINER
    SET "search_path" TO 'public', 'pg_temp'
    AS $$
  select t.theme, t.sentiment, count(*)
    from public.csm_comment_theme t
    join public.csm_response r on r.id = t.response_id
   where (p_office_id is null or r.office_id = p_office_id)
     and (p_date_from is null or r.transaction_date >= p_date_from)
     and (p_date_to   is null or r.transaction_date <= p_date_to)
   group by t.theme, t.sentiment;
$$;


ALTER FUNCTION "public"."csm_comment_theme_counts"("p_office_id" "uuid", "p_date_from" "date", "p_date_to" "date") OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."csm_mark_comment_attempt"("p_ids" integer[]) RETURNS "void"
    LANGUAGE "sql" SECURITY DEFINER
    SET "search_path" TO 'public', 'pg_temp'
    AS $$
  update public.csm_response
     set comment_analysis_attempts = comment_analysis_attempts + 1
   where id = any(p_ids) and comment_analyzed_at is null;
$$;


ALTER FUNCTION "public"."csm_mark_comment_attempt"("p_ids" integer[]) OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."csm_office_ranking"("p_date_from" "date", "p_date_to" "date") RETURNS TABLE("office_id" "uuid", "office_name" "text", "office_no" integer, "total_responses" bigint, "awareness" numeric, "visibility" numeric, "helpfulness" numeric, "sqd0" numeric)
    LANGUAGE "sql" STABLE SECURITY DEFINER
    SET "search_path" TO 'public'
    AS $$
  select
    o.id,
    o.name,
    o.office_no,
    count(r.id),
    -- Awareness: CC1 answers 1-3 over all real CC1 answers (1-4)
    round(100.0 * count(*) filter (where r.cc1 in (1,2,3))
      / nullif(count(*) filter (where r.cc1 in (1,2,3,4)), 0), 2),
    -- Visibility: "Easy to see" (1) over eligible CC2 answers (1-4, N/A = 5 excluded)
    round(100.0 * count(*) filter (where r.cc2 = 1)
      / nullif(count(*) filter (where r.cc2 in (1,2,3,4)), 0), 2),
    -- Helpfulness: "Helped very much" (1) over eligible CC3 answers (1-3, N/A = 4 excluded)
    round(100.0 * count(*) filter (where r.cc3 = 1)
      / nullif(count(*) filter (where r.cc3 in (1,2,3)), 0), 2),
    -- SQD0: (Strongly Agree + Agree) / (answered, N/A excluded)
    round(100.0 * count(*) filter (where r.sqd0 in ('Strongly Agree','Agree'))
      / nullif(count(*) filter (where r.sqd0 in
          ('Strongly Agree','Agree','Neither Agree nor Disagree','Disagree','Strongly Disagree')), 0), 2)
  from offices o
  left join csm_response r
    on r.office_id = o.id
   and r.transaction_date between p_date_from and p_date_to
  group by o.id, o.name, o.office_no
$$;


ALTER FUNCTION "public"."csm_office_ranking"("p_date_from" "date", "p_date_to" "date") OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."csm_response_check_written_date"() RETURNS "trigger"
    LANGUAGE "plpgsql"
    SET "search_path" TO 'public'
    AS $$
begin
  if new.response_type = 'written'
     and new.transaction_date > (now() at time zone 'Asia/Manila')::date then
    raise exception 'Transaction date cannot be in the future'
      using errcode = 'check_violation';
  end if;
  return new;
end;
$$;


ALTER FUNCTION "public"."csm_response_check_written_date"() OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."csm_response_date_range"("p_office_id" "uuid" DEFAULT NULL::"uuid") RETURNS json
    LANGUAGE "sql" STABLE SECURITY DEFINER
    SET "search_path" TO 'public'
    AS $$
  select json_build_object(
    'date_from', to_char(min(transaction_date), 'YYYY-MM-DD'),
    'date_to',   to_char(max(transaction_date), 'YYYY-MM-DD')
  )
  from csm_response
  where (p_office_id is null or office_id = p_office_id);
$$;


ALTER FUNCTION "public"."csm_response_date_range"("p_office_id" "uuid") OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."csm_response_logs"("p_office_id" "uuid" DEFAULT NULL::"uuid", "p_date_from" "date" DEFAULT NULL::"date", "p_date_to" "date" DEFAULT NULL::"date", "p_limit" integer DEFAULT 20, "p_cursor_created_at" timestamp with time zone DEFAULT NULL::timestamp with time zone, "p_cursor_id" integer DEFAULT NULL::integer, "p_recent" boolean DEFAULT false) RETURNS "jsonb"
    LANGUAGE "plpgsql" STABLE SECURITY DEFINER
    SET "search_path" TO 'public'
    AS $$
declare
  v_limit int := least(greatest(coalesce(p_limit, 20), 1), 50);
  v_rows jsonb;
  v_next jsonb := null;
begin
  select coalesce(jsonb_agg(to_jsonb(p) order by p.created_at desc, p.id desc), '[]'::jsonb)
  into v_rows
  from (
    select id, control_no, office_name, service, client_type, client_name, contact_no,
           sex, age, region, cc1, cc2, cc3,
           sqd0, sqd1, sqd2, sqd3, sqd4, sqd5, sqd6, sqd7, sqd8,
           comments, email_address, transaction_date, created_at
    from csm_response
    where (p_office_id is null or office_id = p_office_id)
      and (
        (
          (p_date_from is null or transaction_date >= p_date_from)
          and (p_date_to is null or transaction_date <= p_date_to)
        )
        -- Default view: also list rows encoded within the range (Manila time),
        -- even when their transaction date is in an earlier year.
        or (
          p_recent
          and p_date_from is not null and p_date_to is not null
          and created_at >= (p_date_from::timestamp at time zone 'Asia/Manila')
          and created_at <  ((p_date_to + 1)::timestamp at time zone 'Asia/Manila')
        )
      )
      and (p_cursor_created_at is null
           or (created_at, id) < (p_cursor_created_at, p_cursor_id))
    order by created_at desc, id desc
    limit v_limit + 1
  ) p;

  if jsonb_array_length(v_rows) > v_limit then
    v_rows := v_rows - v_limit;
    v_next := jsonb_build_object(
      'created_at', v_rows -> (v_limit - 1) -> 'created_at',
      'id',         v_rows -> (v_limit - 1) -> 'id'
    );
  end if;

  return jsonb_build_object('rows', v_rows, 'next_cursor', v_next);
end;
$$;


ALTER FUNCTION "public"."csm_response_logs"("p_office_id" "uuid", "p_date_from" "date", "p_date_to" "date", "p_limit" integer, "p_cursor_created_at" timestamp with time zone, "p_cursor_id" integer, "p_recent" boolean) OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."csm_response_set_control_no"() RETURNS "trigger"
    LANGUAGE "plpgsql"
    AS $_$DECLARE
  v_office_no SMALLINT;
  v_date      DATE;
  v_year      SMALLINT;
  v_month     SMALLINT;
  v_prefix    TEXT;
  v_counter   INTEGER;
BEGIN
  IF NEW.office_id IS NOT NULL THEN
    SELECT office_no INTO v_office_no FROM offices WHERE id = NEW.office_id;
  END IF;

  IF v_office_no IS NULL THEN
    NEW.control_no := NULL;
    RETURN NEW;
  END IF;

  -- Follow the transaction date so the control number always matches the
  -- reporting year/month. Fall back to the submission date (Manila time)
  -- only if transaction_date is missing.
  v_date  := COALESCE(NEW.transaction_date::date,
                      (NEW.created_at AT TIME ZONE 'Asia/Manila')::date);
  v_year  := EXTRACT(YEAR  FROM v_date);
  v_month := EXTRACT(MONTH FROM v_date);

  PERFORM pg_advisory_xact_lock(
    hashtext('csm_control:' || v_office_no || ':' || v_year || ':' || v_month)
  );

  v_prefix := to_char(v_date, 'YYYY-MM-') || lpad(v_office_no::text, 2, '0') || '-';

  SELECT coalesce(max(substring(control_no FROM '(\d+)$')::int), 0) + 1
  INTO v_counter
  FROM csm_response
  WHERE control_no LIKE v_prefix || '%'
    AND id IS DISTINCT FROM NEW.id;

NEW.control_no := v_prefix || lpad(v_counter::text, greatest(4, length(v_counter::text)), '0');
  RETURN NEW;
END;$_$;


ALTER FUNCTION "public"."csm_response_set_control_no"() OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."csm_response_stats"("p_office_id" "uuid", "p_date_from" "date", "p_date_to" "date") RETURNS "jsonb"
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO 'public'
    AS $$DECLARE
  result JSONB;
BEGIN
  WITH filtered AS (
    SELECT *,
      CASE
        WHEN client_type IN ('citizen', 'business') THEN 'external'
        WHEN client_type = 'government' THEN 'internal'
        ELSE 'unspecified'
      END AS respondent_group
    FROM csm_response
    WHERE (p_office_id IS NULL OR office_id = p_office_id)
      AND (p_date_from IS NULL OR transaction_date >= p_date_from)
      AND (p_date_to IS NULL OR transaction_date <= p_date_to)
  ),

  totals AS (
    SELECT
      count(*) AS total_responses,
      count(*) FILTER (WHERE cc1 IN (1, 2)) AS cc_aware_count,
      count(DISTINCT office_id) AS offices_reporting,
      count(*) FILTER (WHERE response_type = 'online')  AS online_responses,
      count(*) FILTER (WHERE response_type = 'written') AS written_responses
    FROM filtered
  ),

  overall_sat AS (
    SELECT
      count(*) FILTER (WHERE sqd0 IN ('Strongly Agree', 'Agree')) AS positive,
      count(*) FILTER (WHERE sqd0 <> 'Not Applicable') AS eligible
    FROM filtered
  ),

  age_agg AS (
    SELECT jsonb_agg(
             row_to_json(a)
             ORDER BY CASE a.bucket
               WHEN '19_lower'  THEN 1
               WHEN '20_34'     THEN 2
               WHEN '35_49'     THEN 3
               WHEN '50_64'     THEN 4
               WHEN '65_higher' THEN 5
               ELSE 6
             END
           ) AS rows
    FROM (
      SELECT
        bucket,
        count(*) FILTER (WHERE respondent_group = 'external') AS external,
        count(*) FILTER (WHERE respondent_group = 'internal') AS internal,
        count(*) AS total
      FROM (
        SELECT
          CASE
            WHEN age IS NULL THEN 'unspecified'
            WHEN age <= 19 THEN '19_lower'
            WHEN age BETWEEN 20 AND 34 THEN '20_34'
            WHEN age BETWEEN 35 AND 49 THEN '35_49'
            WHEN age BETWEEN 50 AND 64 THEN '50_64'
            ELSE '65_higher'
          END AS bucket,
          respondent_group
        FROM filtered
      ) x
      GROUP BY bucket
    ) a
  ),

  sex_agg AS (
    SELECT jsonb_agg(
             row_to_json(s)
             ORDER BY CASE s.sex
               WHEN 'male'   THEN 1
               WHEN 'female' THEN 2
               ELSE 3
             END
           ) AS rows
    FROM (
      SELECT
        coalesce(sex, 'unspecified') AS sex,
        count(*) FILTER (WHERE respondent_group = 'external') AS external,
        count(*) FILTER (WHERE respondent_group = 'internal') AS internal,
        count(*) AS total
      FROM filtered
      GROUP BY coalesce(sex, 'unspecified')
    ) s
  ),

  customer_type_agg AS (
    SELECT jsonb_agg(
             row_to_json(c)
             ORDER BY CASE c.client_type
               WHEN 'citizen'    THEN 1
               WHEN 'business'   THEN 2
               WHEN 'government' THEN 3
               ELSE 4
             END
           ) AS rows
    FROM (
      SELECT
        coalesce(client_type, 'unspecified') AS client_type,
        count(*) FILTER (WHERE respondent_group = 'external') AS external,
        count(*) FILTER (WHERE respondent_group = 'internal') AS internal,
        count(*) AS total
      FROM filtered
      GROUP BY coalesce(client_type, 'unspecified')
    ) c
  ),

  cc1_agg AS (
    SELECT jsonb_agg(row_to_json(x) ORDER BY x.code) AS rows FROM (
      SELECT coalesce(cc1::text, 'no_answer') AS code, count(*) AS n
      FROM filtered GROUP BY coalesce(cc1::text, 'no_answer')
    ) x
  ),
  cc2_agg AS (
    SELECT jsonb_agg(row_to_json(x) ORDER BY x.code) AS rows FROM (
      SELECT coalesce(cc2::text, 'no_answer') AS code, count(*) AS n
      FROM filtered GROUP BY coalesce(cc2::text, 'no_answer')
    ) x
  ),
  cc3_agg AS (
    SELECT jsonb_agg(row_to_json(x) ORDER BY x.code) AS rows FROM (
      SELECT coalesce(cc3::text, 'no_answer') AS code, count(*) AS n
      FROM filtered GROUP BY coalesce(cc3::text, 'no_answer')
    ) x
  ),

  sqd_agg AS (
    SELECT jsonb_agg(row_to_json(d) ORDER BY d.dim) AS rows FROM (
      SELECT
        dim,
        count(*) FILTER (WHERE val = 'Strongly Agree')             AS strongly_agree,
        count(*) FILTER (WHERE val = 'Agree')                       AS agree,
        count(*) FILTER (WHERE val = 'Neither Agree nor Disagree')  AS neutral,
        count(*) FILTER (WHERE val = 'Disagree')                    AS disagree,
        count(*) FILTER (WHERE val = 'Strongly Disagree')           AS strongly_disagree,
        count(*) FILTER (WHERE val = 'Not Applicable')              AS not_applicable,
        count(*) AS total,
        CASE WHEN count(*) FILTER (WHERE val <> 'Not Applicable') = 0 THEN NULL
          ELSE round(
            100.0 * count(*) FILTER (WHERE val IN ('Strongly Agree', 'Agree'))
            / count(*) FILTER (WHERE val <> 'Not Applicable'), 2
          )
        END AS overall_rating
      FROM (
        SELECT 'sqd0' AS dim, sqd0 AS val FROM filtered
        UNION ALL SELECT 'sqd1', sqd1 FROM filtered
        UNION ALL SELECT 'sqd2', sqd2 FROM filtered
        UNION ALL SELECT 'sqd3', sqd3 FROM filtered
        UNION ALL SELECT 'sqd4', sqd4 FROM filtered
        UNION ALL SELECT 'sqd5', sqd5 FROM filtered
        UNION ALL SELECT 'sqd6', sqd6 FROM filtered
        UNION ALL SELECT 'sqd7', sqd7 FROM filtered
        UNION ALL SELECT 'sqd8', sqd8 FROM filtered
      ) u
      GROUP BY dim
    ) d
  ),

services_agg AS (
  SELECT jsonb_agg(
           row_to_json(v)
           ORDER BY v.total_responses DESC, v.service
         ) AS rows
  FROM (
    SELECT
      service,
      count(*) AS total_responses,
      count(*) FILTER (WHERE sqd0 <> 'Not Applicable') AS n_eligible,
      coalesce(
        round(
          100.0 * count(*) FILTER (WHERE sqd0 IN ('Strongly Agree', 'Agree'))
          / nullif(count(*) FILTER (WHERE sqd0 <> 'Not Applicable'), 0),
          2
        ),
        0
      ) AS overall_rating
    FROM filtered
    WHERE service IS NOT NULL AND service <> ''
    GROUP BY service
  ) v
),

  sqd1_8_overall_score_agg AS (
    SELECT
      CASE WHEN count(*) FILTER (WHERE val <> 'Not Applicable') = 0 THEN NULL
        ELSE round(
          100.0 * count(*) FILTER (WHERE val IN ('Strongly Agree', 'Agree'))
          / count(*) FILTER (WHERE val <> 'Not Applicable'), 2
        )
      END AS sqd1_8_overall_score
    FROM (
      SELECT sqd1 AS val FROM filtered
      UNION ALL SELECT sqd2 FROM filtered
      UNION ALL SELECT sqd3 FROM filtered
      UNION ALL SELECT sqd4 FROM filtered
      UNION ALL SELECT sqd5 FROM filtered
      UNION ALL SELECT sqd6 FROM filtered
      UNION ALL SELECT sqd7 FROM filtered
      UNION ALL SELECT sqd8 FROM filtered
    ) u
  )

  SELECT jsonb_build_object(
    'total_responses', t.total_responses,
    'offices_reporting', t.offices_reporting,
    'online_responses', t.online_responses,
    'written_responses', t.written_responses,
    'cc_awareness_pct', CASE WHEN t.total_responses = 0 THEN NULL
      ELSE round(100.0 * t.cc_aware_count / t.total_responses, 2) END,
    'overall_satisfaction_pct', CASE WHEN o.eligible = 0 THEN NULL
      ELSE round(100.0 * o.positive / o.eligible, 2) END,
    'age', coalesce(a.rows, '[]'::jsonb),
    'sex', coalesce(s.rows, '[]'::jsonb),
    'customer_type', coalesce(c.rows, '[]'::jsonb),
    'cc1', coalesce(cc1.rows, '[]'::jsonb),
    'cc2', coalesce(cc2.rows, '[]'::jsonb),
    'cc3', coalesce(cc3.rows, '[]'::jsonb),
    'sqd', coalesce(sq.rows, '[]'::jsonb),
    'services', coalesce(sv.rows, '[]'::jsonb),
    'sqd1_8_overall_score', s18.sqd1_8_overall_score
  ) INTO result
  FROM totals t, overall_sat o, age_agg a, sex_agg s, customer_type_agg c,
       cc1_agg cc1, cc2_agg cc2, cc3_agg cc3, sqd_agg sq, services_agg sv,
       sqd1_8_overall_score_agg s18;

  RETURN result;
END;$$;


ALTER FUNCTION "public"."csm_response_stats"("p_office_id" "uuid", "p_date_from" "date", "p_date_to" "date") OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."csm_response_sync_office_name"() RETURNS "trigger"
    LANGUAGE "plpgsql"
    AS $$
BEGIN
    IF NEW.office_id IS NULL THEN
        NEW.office_name := NULL;

    ELSIF TG_OP = 'INSERT'
       OR NEW.office_id IS DISTINCT FROM OLD.office_id THEN

        SELECT name
        INTO NEW.office_name
        FROM offices
        WHERE id = NEW.office_id;
    END IF;

    RETURN NEW;
END;
$$;


ALTER FUNCTION "public"."csm_response_sync_office_name"() OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."csm_response_years"("p_office_id" "uuid" DEFAULT NULL::"uuid") RETURNS "jsonb"
    LANGUAGE "sql" STABLE SECURITY DEFINER
    SET "search_path" TO 'public'
    AS $$
  select coalesce(jsonb_agg(y order by y desc), '[]'::jsonb)
  from (
    select distinct extract(year from transaction_date)::int as y
    from csm_response
    where p_office_id is null or office_id = p_office_id
  ) t;
$$;


ALTER FUNCTION "public"."csm_response_years"("p_office_id" "uuid") OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."get_visit_stats"() RETURNS TABLE("today" integer, "total" bigint)
    LANGUAGE "sql" STABLE SECURITY DEFINER
    SET "search_path" TO 'public'
    AS $$
  select
    coalesce((select v.visits from public.visit_daily v
              where v.day = (now() at time zone 'Asia/Manila')::date), 0),
    coalesce((select sum(v.visits) from public.visit_daily v), 0)::bigint;
$$;


ALTER FUNCTION "public"."get_visit_stats"() OWNER TO "postgres";

SET default_tablespace = '';

SET default_table_access_method = "heap";


CREATE TABLE IF NOT EXISTS "public"."csm_response" (
    "id" integer NOT NULL,
    "control_no" "text",
    "client_type" "text" NOT NULL,
    "transaction_date" "date" NOT NULL,
    "sex" "text",
    "age" smallint,
    "region" "text" NOT NULL,
    "service" "text" NOT NULL,
    "cc1" smallint NOT NULL,
    "cc2" smallint NOT NULL,
    "cc3" smallint NOT NULL,
    "sqd0" "text" NOT NULL,
    "sqd1" "text" NOT NULL,
    "sqd2" "text" NOT NULL,
    "sqd3" "text" NOT NULL,
    "sqd4" "text" NOT NULL,
    "sqd5" "text" NOT NULL,
    "sqd6" "text" NOT NULL,
    "sqd7" "text" NOT NULL,
    "sqd8" "text" NOT NULL,
    "comments" "text",
    "email_address" "text",
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "office_id" "uuid",
    "office_name" "text",
    "response_type" "text" DEFAULT 'online'::"text" NOT NULL,
    "comment_sentiment" "text",
    "comment_has_suggestion" boolean,
    "comment_suggestion_text" "text",
    "comment_analyzed_at" timestamp with time zone,
    "comment_analysis_attempts" smallint DEFAULT 0 NOT NULL,
    "client_name" "text",
    "contact_no" "text",
    CONSTRAINT "csm_response_age_check" CHECK ((("age" > 0) AND ("age" < 130))),
    CONSTRAINT "csm_response_analysis_consistency_check" CHECK ((("comment_analyzed_at" IS NULL) = ("comment_sentiment" IS NULL))),
    CONSTRAINT "csm_response_cc1_check" CHECK ((("cc1" >= 1) AND ("cc1" <= 4))),
    CONSTRAINT "csm_response_cc2_check" CHECK ((("cc2" >= 1) AND ("cc2" <= 5))),
    CONSTRAINT "csm_response_cc3_check" CHECK ((("cc3" >= 1) AND ("cc3" <= 4))),
    CONSTRAINT "csm_response_client_name_check" CHECK ((("client_name" IS NULL) OR (("btrim"("client_name") <> ''::"text") AND ("char_length"("client_name") <= 200)))),
    CONSTRAINT "csm_response_client_type_check" CHECK (("client_type" = ANY (ARRAY['citizen'::"text", 'business'::"text", 'government'::"text"]))),
    CONSTRAINT "csm_response_comment_sentiment_check" CHECK ((("comment_sentiment" IS NULL) OR ("comment_sentiment" = ANY (ARRAY['positive'::"text", 'neutral'::"text", 'negative'::"text", 'mixed'::"text"])))),
    CONSTRAINT "csm_response_contact_no_check" CHECK ((("contact_no" IS NULL) OR (("btrim"("contact_no") <> ''::"text") AND ("char_length"("contact_no") <= 50)))),
    CONSTRAINT "csm_response_email_len_check" CHECK ((("email_address" IS NULL) OR (("btrim"("email_address") <> ''::"text") AND ("char_length"("email_address") <= 254)))),
    CONSTRAINT "csm_response_response_type_check" CHECK (("response_type" = ANY (ARRAY['online'::"text", 'written'::"text"]))),
    CONSTRAINT "csm_response_sex_check" CHECK (("sex" = ANY (ARRAY['male'::"text", 'female'::"text"]))),
    CONSTRAINT "csm_response_sqd0_check" CHECK (("sqd0" = ANY (ARRAY['Strongly Disagree'::"text", 'Disagree'::"text", 'Neither Agree nor Disagree'::"text", 'Agree'::"text", 'Strongly Agree'::"text", 'Not Applicable'::"text"]))),
    CONSTRAINT "csm_response_sqd1_check" CHECK (("sqd1" = ANY (ARRAY['Strongly Disagree'::"text", 'Disagree'::"text", 'Neither Agree nor Disagree'::"text", 'Agree'::"text", 'Strongly Agree'::"text", 'Not Applicable'::"text"]))),
    CONSTRAINT "csm_response_sqd2_check" CHECK (("sqd2" = ANY (ARRAY['Strongly Disagree'::"text", 'Disagree'::"text", 'Neither Agree nor Disagree'::"text", 'Agree'::"text", 'Strongly Agree'::"text", 'Not Applicable'::"text"]))),
    CONSTRAINT "csm_response_sqd3_check" CHECK (("sqd3" = ANY (ARRAY['Strongly Disagree'::"text", 'Disagree'::"text", 'Neither Agree nor Disagree'::"text", 'Agree'::"text", 'Strongly Agree'::"text", 'Not Applicable'::"text"]))),
    CONSTRAINT "csm_response_sqd4_check" CHECK (("sqd4" = ANY (ARRAY['Strongly Disagree'::"text", 'Disagree'::"text", 'Neither Agree nor Disagree'::"text", 'Agree'::"text", 'Strongly Agree'::"text", 'Not Applicable'::"text"]))),
    CONSTRAINT "csm_response_sqd5_check" CHECK (("sqd5" = ANY (ARRAY['Strongly Disagree'::"text", 'Disagree'::"text", 'Neither Agree nor Disagree'::"text", 'Agree'::"text", 'Strongly Agree'::"text", 'Not Applicable'::"text"]))),
    CONSTRAINT "csm_response_sqd6_check" CHECK (("sqd6" = ANY (ARRAY['Strongly Disagree'::"text", 'Disagree'::"text", 'Neither Agree nor Disagree'::"text", 'Agree'::"text", 'Strongly Agree'::"text", 'Not Applicable'::"text"]))),
    CONSTRAINT "csm_response_sqd7_check" CHECK (("sqd7" = ANY (ARRAY['Strongly Disagree'::"text", 'Disagree'::"text", 'Neither Agree nor Disagree'::"text", 'Agree'::"text", 'Strongly Agree'::"text", 'Not Applicable'::"text"]))),
    CONSTRAINT "csm_response_sqd8_check" CHECK (("sqd8" = ANY (ARRAY['Strongly Disagree'::"text", 'Disagree'::"text", 'Neither Agree nor Disagree'::"text", 'Agree'::"text", 'Strongly Agree'::"text", 'Not Applicable'::"text"]))),
    CONSTRAINT "csm_response_suggestion_text_check" CHECK ((("comment_suggestion_text" IS NULL) OR ("comment_has_suggestion" IS TRUE))),
    CONSTRAINT "csm_response_written_rules_check" CHECK ((("response_type" = 'online'::"text") OR ("office_id" IS NOT NULL)))
);


ALTER TABLE "public"."csm_response" OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."insert_csm_response"("p_office_id" "uuid", "p_client_type" "text", "p_transaction_date" "date", "p_sex" "text", "p_age" smallint, "p_region" "text", "p_service" "text", "p_cc1" smallint, "p_cc2" smallint, "p_cc3" smallint, "p_sqd0" "text", "p_sqd1" "text", "p_sqd2" "text", "p_sqd3" "text", "p_sqd4" "text", "p_sqd5" "text", "p_sqd6" "text", "p_sqd7" "text", "p_sqd8" "text", "p_comments" "text", "p_email_address" "text", "p_client_name" "text" DEFAULT NULL::"text", "p_contact_no" "text" DEFAULT NULL::"text") RETURNS "public"."csm_response"
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO 'public'
    AS $$
declare
  v_row csm_response;
begin
  perform 1 from offices where id = p_office_id;
  if not found then
    raise exception 'office_not_found' using errcode = 'P0002';
  end if;

  -- control_no is assigned by trg_csm_response_set_control_no (BEFORE INSERT).
  insert into csm_response (
    office_id, client_type, transaction_date, sex, age, region, service,
    cc1, cc2, cc3, sqd0, sqd1, sqd2, sqd3, sqd4, sqd5, sqd6, sqd7, sqd8,
    comments, email_address, client_name, contact_no
  )
  values (
    p_office_id, p_client_type, p_transaction_date, p_sex, p_age, p_region, p_service,
    p_cc1, p_cc2, p_cc3, p_sqd0, p_sqd1, p_sqd2, p_sqd3, p_sqd4, p_sqd5, p_sqd6, p_sqd7, p_sqd8,
    p_comments, p_email_address, p_client_name, p_contact_no
  )
  returning * into v_row;

  return v_row;
end;
$$;


ALTER FUNCTION "public"."insert_csm_response"("p_office_id" "uuid", "p_client_type" "text", "p_transaction_date" "date", "p_sex" "text", "p_age" smallint, "p_region" "text", "p_service" "text", "p_cc1" smallint, "p_cc2" smallint, "p_cc3" smallint, "p_sqd0" "text", "p_sqd1" "text", "p_sqd2" "text", "p_sqd3" "text", "p_sqd4" "text", "p_sqd5" "text", "p_sqd6" "text", "p_sqd7" "text", "p_sqd8" "text", "p_comments" "text", "p_email_address" "text", "p_client_name" "text", "p_contact_no" "text") OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."offices_cascade_name_to_csm_response"() RETURNS "trigger"
    LANGUAGE "plpgsql"
    AS $$
BEGIN
    IF NEW.name IS DISTINCT FROM OLD.name THEN
        UPDATE csm_response
        SET office_name = NEW.name
        WHERE office_id = NEW.id;
    END IF;

    RETURN NEW;
END;
$$;


ALTER FUNCTION "public"."offices_cascade_name_to_csm_response"() OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."offices_set_slug"() RETURNS "trigger"
    LANGUAGE "plpgsql"
    AS $$
DECLARE
    candidate TEXT;
    suffix INT := 0;
BEGIN
    IF NEW.slug IS NOT NULL
       AND NEW.slug <> ''
       AND (TG_OP = 'INSERT' OR NEW.slug <> OLD.slug) THEN
        RETURN NEW;
    END IF;

    candidate := slugify(NEW.name);

    WHILE EXISTS (
        SELECT 1
        FROM offices
        WHERE slug = candidate ||
            CASE WHEN suffix = 0 THEN '' ELSE '-' || suffix END
        AND id IS DISTINCT FROM NEW.id
    ) LOOP
        suffix := suffix + 1;
    END LOOP;

    NEW.slug := candidate ||
        CASE WHEN suffix = 0 THEN '' ELSE '-' || suffix END;

    RETURN NEW;
END;
$$;


ALTER FUNCTION "public"."offices_set_slug"() OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."record_visit"() RETURNS TABLE("today" integer, "total" bigint)
    LANGUAGE "sql" SECURITY DEFINER
    SET "search_path" TO 'public'
    AS $$
  with up as (
    insert into public.visit_daily (day, visits)
    values ((now() at time zone 'Asia/Manila')::date, 1)
    on conflict (day) do update set visits = public.visit_daily.visits + 1
    returning visits
  )
  select
    up.visits,
    up.visits + coalesce(
      (select sum(v.visits) from public.visit_daily v
       where v.day < (now() at time zone 'Asia/Manila')::date),
      0
    )::bigint
  from up;
$$;


ALTER FUNCTION "public"."record_visit"() OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."set_tourism_updated_at"() RETURNS "trigger"
    LANGUAGE "plpgsql"
    AS $$
begin
  new.updated_at = now();
  return new;
end;
$$;


ALTER FUNCTION "public"."set_tourism_updated_at"() OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."set_updated_at"() RETURNS "trigger"
    LANGUAGE "plpgsql"
    AS $$
begin
  new.updated_at = now();
  return new;
end;
$$;


ALTER FUNCTION "public"."set_updated_at"() OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."slugify"("input" "text") RETURNS "text"
    LANGUAGE "sql" IMMUTABLE
    AS $$
    SELECT trim(
        both '-' FROM regexp_replace(
            lower(regexp_replace(input, '''', '', 'g')),
            '[^a-z0-9]+',
            '-',
            'g'
        )
    );
$$;


ALTER FUNCTION "public"."slugify"("input" "text") OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."update_updated_at_column"() RETURNS "trigger"
    LANGUAGE "plpgsql"
    AS $$
BEGIN
  IF TG_TABLE_NAME IN ('ba_account', 'ba_session', 'ba_totp', 'ba_user') THEN
    NEW."updatedAt" = now();
  ELSE
    NEW.updated_at = now();
  END IF;
  RETURN NEW;
END;
$$;


ALTER FUNCTION "public"."update_updated_at_column"() OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."about_us" (
    "photo_id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "file_path" "text" NOT NULL,
    "caption" "text",
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "updated_at" timestamp with time zone DEFAULT "now"() NOT NULL
);


ALTER TABLE "public"."about_us" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."articles" (
    "article_id" integer NOT NULL,
    "title" character varying(255) NOT NULL,
    "slug" character varying(255) NOT NULL,
    "excerpt" "text",
    "body" "text",
    "featured_media_id" integer,
    "category_id" integer,
    "status" character varying(20) DEFAULT 'draft'::character varying,
    "published_at" timestamp without time zone,
    "created_at" timestamp without time zone DEFAULT "now"(),
    "updated_at" timestamp without time zone DEFAULT "now"(),
    "author" character varying(255),
    CONSTRAINT "articles_status_check" CHECK ((("status")::"text" = ANY (ARRAY[('draft'::character varying)::"text", ('review'::character varying)::"text", ('published'::character varying)::"text", ('archived'::character varying)::"text"])))
);


ALTER TABLE "public"."articles" OWNER TO "postgres";


CREATE SEQUENCE IF NOT EXISTS "public"."articles_article_id_seq"
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


ALTER SEQUENCE "public"."articles_article_id_seq" OWNER TO "postgres";


ALTER SEQUENCE "public"."articles_article_id_seq" OWNED BY "public"."articles"."article_id";



CREATE TABLE IF NOT EXISTS "public"."audit_log" (
    "log_id" integer NOT NULL,
    "user_id" integer,
    "action" character varying(50) NOT NULL,
    "entity_type" character varying(50),
    "entity_id" integer,
    "changes" "jsonb",
    "ip_address" character varying(45),
    "created_at" timestamp with time zone DEFAULT "now"(),
    "user_agent" "text"
);


ALTER TABLE "public"."audit_log" OWNER TO "postgres";


CREATE SEQUENCE IF NOT EXISTS "public"."audit_logs_log_id_seq"
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


ALTER SEQUENCE "public"."audit_logs_log_id_seq" OWNER TO "postgres";


ALTER SEQUENCE "public"."audit_logs_log_id_seq" OWNED BY "public"."audit_log"."log_id";



CREATE TABLE IF NOT EXISTS "public"."ba_account" (
    "id" "text" NOT NULL,
    "accountId" "text" NOT NULL,
    "providerId" "text" NOT NULL,
    "userId" "text" NOT NULL,
    "accessToken" "text",
    "refreshToken" "text",
    "idToken" "text",
    "accessTokenExpiresAt" timestamp without time zone,
    "refreshTokenExpiresAt" timestamp without time zone,
    "scope" "text",
    "password" "text",
    "createdAt" timestamp without time zone DEFAULT "now"() NOT NULL,
    "updatedAt" timestamp without time zone DEFAULT "now"() NOT NULL
);


ALTER TABLE "public"."ba_account" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."ba_rate_limit" (
    "id" "text" NOT NULL,
    "key" "text" NOT NULL,
    "count" integer DEFAULT 0 NOT NULL,
    "last_request" timestamp without time zone DEFAULT "now"() NOT NULL
);


ALTER TABLE "public"."ba_rate_limit" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."ba_session" (
    "id" "text" NOT NULL,
    "expiresAt" timestamp without time zone NOT NULL,
    "token" "text" NOT NULL,
    "ipAddress" "text",
    "userAgent" "text",
    "userId" "text" NOT NULL,
    "createdAt" timestamp without time zone DEFAULT "now"() NOT NULL,
    "updatedAt" timestamp without time zone DEFAULT "now"() NOT NULL
);


ALTER TABLE "public"."ba_session" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."ba_totp" (
    "id" "text" NOT NULL,
    "userId" "text" NOT NULL,
    "secret" "text" NOT NULL,
    "enabled" boolean DEFAULT false NOT NULL,
    "createdAt" timestamp without time zone DEFAULT "now"() NOT NULL,
    "updatedAt" timestamp without time zone DEFAULT "now"() NOT NULL,
    "backupCodes" "text",
    "verified" boolean DEFAULT false NOT NULL,
    "twoFactorEnabled" boolean DEFAULT false NOT NULL
);


ALTER TABLE "public"."ba_totp" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."ba_user" (
    "id" "text" NOT NULL,
    "name" "text" NOT NULL,
    "email" "text" NOT NULL,
    "emailVerified" boolean DEFAULT false NOT NULL,
    "image" "text",
    "createdAt" timestamp without time zone DEFAULT "now"() NOT NULL,
    "updatedAt" timestamp without time zone DEFAULT "now"() NOT NULL,
    "username" "text",
    "role" "text" DEFAULT 'uploader'::"text" NOT NULL,
    "permissions" "text"[] DEFAULT '{}'::"text"[] NOT NULL,
    "isActive" boolean DEFAULT true NOT NULL,
    "twoFactorEnabled" boolean DEFAULT false NOT NULL,
    "office" "text"
);


ALTER TABLE "public"."ba_user" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."ba_verification" (
    "id" "text" NOT NULL,
    "identifier" "text" NOT NULL,
    "value" "text" NOT NULL,
    "expiresAt" timestamp without time zone NOT NULL,
    "createdAt" timestamp without time zone DEFAULT "now"() NOT NULL,
    "updatedAt" timestamp without time zone DEFAULT "now"() NOT NULL
);


ALTER TABLE "public"."ba_verification" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."banners" (
    "banner_id" integer NOT NULL,
    "title" character varying(255),
    "file_path" character varying(500),
    "is_active" boolean DEFAULT true,
    "created_at" timestamp without time zone DEFAULT "now"(),
    "updated_at" timestamp without time zone DEFAULT "now"(),
    "description" "text",
    "image_media_id" integer,
    "link_url" character varying(255),
    "order_index" integer DEFAULT 0,
    "active" boolean DEFAULT true
);


ALTER TABLE "public"."banners" OWNER TO "postgres";


CREATE SEQUENCE IF NOT EXISTS "public"."banners_banner_id_seq"
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


ALTER SEQUENCE "public"."banners_banner_id_seq" OWNER TO "postgres";


ALTER SEQUENCE "public"."banners_banner_id_seq" OWNED BY "public"."banners"."banner_id";



CREATE TABLE IF NOT EXISTS "public"."categories" (
    "category_id" integer NOT NULL,
    "name" character varying(100) NOT NULL,
    "slug" character varying(100) NOT NULL,
    "description" "text",
    "parent_category_id" integer,
    "created_at" timestamp without time zone DEFAULT "now"(),
    "updated_at" timestamp without time zone DEFAULT "now"()
);


ALTER TABLE "public"."categories" OWNER TO "postgres";


CREATE SEQUENCE IF NOT EXISTS "public"."categories_category_id_seq"
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


ALTER SEQUENCE "public"."categories_category_id_seq" OWNER TO "postgres";


ALTER SEQUENCE "public"."categories_category_id_seq" OWNED BY "public"."categories"."category_id";



CREATE TABLE IF NOT EXISTS "public"."conversations" (
    "id" bigint NOT NULL,
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "full_name" "text" NOT NULL,
    "email" "text",
    "phone" "text",
    "subject" "text" NOT NULL,
    "message" "text" NOT NULL,
    "source_node" "text",
    "status" "text" DEFAULT 'open'::"text" NOT NULL,
    "ip_address" "inet",
    "closed_at" timestamp with time zone,
    "assigned_to" integer,
    "visitor_token" "text",
    "after_hours_ack_at" timestamp with time zone,
    CONSTRAINT "conversations_status_check" CHECK (("status" = ANY (ARRAY['open'::"text", 'assigned'::"text", 'closed'::"text"])))
);


ALTER TABLE "public"."conversations" OWNER TO "postgres";


ALTER TABLE "public"."conversations" ALTER COLUMN "id" ADD GENERATED ALWAYS AS IDENTITY (
    SEQUENCE NAME "public"."chat_id_seq"
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1
);



CREATE TABLE IF NOT EXISTS "public"."chat_messages" (
    "id" bigint NOT NULL,
    "conversation_id" bigint NOT NULL,
    "sender_type" "text" NOT NULL,
    "content" "text" NOT NULL,
    "is_read" boolean DEFAULT false NOT NULL,
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "sender_id" integer,
    "attachment_url" "text",
    "attachment_type" "text",
    "attachment_size" integer,
    "after_hours" boolean DEFAULT false NOT NULL,
    CONSTRAINT "chat_messages_attachment_size_check" CHECK ((("attachment_size" IS NULL) OR ("attachment_size" <= 10485760))),
    CONSTRAINT "chat_messages_attachment_type_check" CHECK ((("attachment_type" IS NULL) OR ("attachment_type" = ANY (ARRAY['image/jpeg'::"text", 'image/png'::"text", 'image/webp'::"text", 'application/pdf'::"text"])))),
    CONSTRAINT "chat_messages_sender_type_check" CHECK (("sender_type" = ANY (ARRAY['visitor'::"text", 'agent'::"text"])))
);

ALTER TABLE ONLY "public"."chat_messages" REPLICA IDENTITY FULL;


ALTER TABLE "public"."chat_messages" OWNER TO "postgres";


CREATE SEQUENCE IF NOT EXISTS "public"."chat_messages_id_seq"
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


ALTER SEQUENCE "public"."chat_messages_id_seq" OWNER TO "postgres";


ALTER SEQUENCE "public"."chat_messages_id_seq" OWNED BY "public"."chat_messages"."id";



CREATE TABLE IF NOT EXISTS "public"."csm_archive" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "year" integer NOT NULL,
    "office_id" "uuid",
    "office_name" "text" NOT NULL,
    "stats" "jsonb" NOT NULL,
    "total_responses" integer NOT NULL,
    "archived_at" timestamp with time zone DEFAULT "now"() NOT NULL
);


ALTER TABLE "public"."csm_archive" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."csm_comment_theme" (
    "response_id" integer NOT NULL,
    "theme" "text" NOT NULL,
    "sentiment" "text" NOT NULL,
    CONSTRAINT "csm_comment_theme_sentiment_check" CHECK (("sentiment" = ANY (ARRAY['positive'::"text", 'neutral'::"text", 'negative'::"text"]))),
    CONSTRAINT "csm_comment_theme_theme_check" CHECK (("theme" = ANY (ARRAY['waiting_time'::"text", 'requirements_mismatch'::"text", 'complicated_process'::"text", 'hard_to_find_info'::"text", 'fees_costs'::"text", 'fairness_security'::"text", 'staff_courtesy'::"text", 'staff_slow'::"text", 'request_denied_or_unmet'::"text", 'physical_facilities'::"text", 'online_system'::"text", 'other'::"text"])))
);


ALTER TABLE "public"."csm_comment_theme" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."csm_insights_attempts" (
    "id" bigint NOT NULL,
    "user_id" "text" NOT NULL,
    "scope_key" "text" NOT NULL,
    "date_from" "date" NOT NULL,
    "date_to" "date" NOT NULL,
    "source" "text",
    "gemini_calls" smallint DEFAULT 0 NOT NULL,
    "error_summary" "text",
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL
);


ALTER TABLE "public"."csm_insights_attempts" OWNER TO "postgres";


ALTER TABLE "public"."csm_insights_attempts" ALTER COLUMN "id" ADD GENERATED ALWAYS AS IDENTITY (
    SEQUENCE NAME "public"."csm_insights_attempts_id_seq"
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1
);



CREATE TABLE IF NOT EXISTS "public"."csm_insights_cache" (
    "scope_key" "text" NOT NULL,
    "date_from" "date" NOT NULL,
    "date_to" "date" NOT NULL,
    "result" "jsonb" NOT NULL,
    "total_responses" integer NOT NULL,
    "generated_by" "text" NOT NULL,
    "generated_at" timestamp with time zone DEFAULT "now"() NOT NULL
);


ALTER TABLE "public"."csm_insights_cache" OWNER TO "postgres";


CREATE SEQUENCE IF NOT EXISTS "public"."csm_response_id_seq"
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


ALTER SEQUENCE "public"."csm_response_id_seq" OWNER TO "postgres";


ALTER SEQUENCE "public"."csm_response_id_seq" OWNED BY "public"."csm_response"."id";



CREATE TABLE IF NOT EXISTS "public"."transparency" (
    "document_id" integer NOT NULL,
    "category" "public"."disclosure_category" NOT NULL,
    "title" character varying(500) NOT NULL,
    "date_passed" "date",
    "document_path" "text",
    "status" character varying(10) DEFAULT 'active'::character varying NOT NULL,
    "uploaded_by" integer,
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "updated_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "is_archived" boolean DEFAULT false NOT NULL,
    "archived_at" timestamp with time zone,
    CONSTRAINT "disclosure_documents_status_check" CHECK ((("status")::"text" = ANY (ARRAY[('active'::character varying)::"text", ('repealed'::character varying)::"text"])))
);


ALTER TABLE "public"."transparency" OWNER TO "postgres";


CREATE SEQUENCE IF NOT EXISTS "public"."disclosure_documents_document_id_seq"
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


ALTER SEQUENCE "public"."disclosure_documents_document_id_seq" OWNER TO "postgres";


ALTER SEQUENCE "public"."disclosure_documents_document_id_seq" OWNED BY "public"."transparency"."document_id";



CREATE TABLE IF NOT EXISTS "public"."epacd_rate_limit" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "ip_address" "text" NOT NULL,
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL
);


ALTER TABLE "public"."epacd_rate_limit" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."events" (
    "event_id" integer NOT NULL,
    "title" character varying(255) NOT NULL,
    "description" "text",
    "start_date" timestamp without time zone,
    "end_date" timestamp without time zone,
    "location" character varying(255),
    "created_at" timestamp without time zone DEFAULT "now"(),
    "updated_at" timestamp without time zone DEFAULT "now"()
);


ALTER TABLE "public"."events" OWNER TO "postgres";


CREATE SEQUENCE IF NOT EXISTS "public"."events_event_id_seq"
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


ALTER SEQUENCE "public"."events_event_id_seq" OWNER TO "postgres";


ALTER SEQUENCE "public"."events_event_id_seq" OWNED BY "public"."events"."event_id";



CREATE TABLE IF NOT EXISTS "public"."faqs" (
    "faq_id" integer NOT NULL,
    "question" "text" NOT NULL,
    "answer" "text" NOT NULL,
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "updated_at" timestamp with time zone DEFAULT "now"() NOT NULL
);


ALTER TABLE "public"."faqs" OWNER TO "postgres";


CREATE SEQUENCE IF NOT EXISTS "public"."faqs_faq_id_seq"
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


ALTER SEQUENCE "public"."faqs_faq_id_seq" OWNER TO "postgres";


ALTER SEQUENCE "public"."faqs_faq_id_seq" OWNED BY "public"."faqs"."faq_id";



CREATE TABLE IF NOT EXISTS "public"."forms" (
    "id" bigint NOT NULL,
    "title" "text" NOT NULL,
    "date_issued" "date",
    "file_url" "text",
    "status" "text" DEFAULT 'active'::"text",
    "created_at" timestamp with time zone DEFAULT "now"(),
    "updated_at" timestamp with time zone DEFAULT "now"(),
    "category" "text",
    "is_archived" boolean DEFAULT false NOT NULL,
    "archived_at" timestamp with time zone,
    CONSTRAINT "forms_status_check" CHECK (("status" = ANY (ARRAY['active'::"text", 'repealed'::"text"])))
);


ALTER TABLE "public"."forms" OWNER TO "postgres";


CREATE SEQUENCE IF NOT EXISTS "public"."forms_id_seq"
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


ALTER SEQUENCE "public"."forms_id_seq" OWNER TO "postgres";


ALTER SEQUENCE "public"."forms_id_seq" OWNED BY "public"."forms"."id";



CREATE TABLE IF NOT EXISTS "public"."map" (
    "id" "text" NOT NULL,
    "name" "text" NOT NULL,
    "lat" double precision,
    "lng" double precision,
    "address" "text",
    "contact" "text",
    "hours" "text",
    "image" "text",
    "sort_order" integer DEFAULT 0,
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "updated_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "offices" "text"[] DEFAULT '{}'::"text"[] NOT NULL,
    "description" "text",
    "directions" "text"
);


ALTER TABLE "public"."map" OWNER TO "postgres";


COMMENT ON TABLE "public"."map" IS 'City office locations shown on the public Explore map.';



COMMENT ON COLUMN "public"."map"."offices" IS 'IDs of other map rows located inside this destination (e.g. offices inside a building). Those rows are hidden as separate markers and shown instead in a dropdown on this destination''s sidebar.';



CREATE TABLE IF NOT EXISTS "public"."media" (
    "media_id" integer NOT NULL,
    "file_path" character varying(500) NOT NULL,
    "media_type" character varying(20),
    "caption" "text",
    "uploaded_by" integer,
    "related_article_id" integer,
    "related_event_id" integer,
    "related_banner_id" integer,
    "order_index" integer DEFAULT 0,
    "created_at" timestamp without time zone DEFAULT "now"(),
    "updated_at" timestamp without time zone DEFAULT "now"(),
    CONSTRAINT "media_media_type_check" CHECK ((("media_type")::"text" = ANY (ARRAY[('image'::character varying)::"text", ('video'::character varying)::"text", ('audio'::character varying)::"text"])))
);


ALTER TABLE "public"."media" OWNER TO "postgres";


CREATE SEQUENCE IF NOT EXISTS "public"."media_media_id_seq"
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


ALTER SEQUENCE "public"."media_media_id_seq" OWNER TO "postgres";


ALTER SEQUENCE "public"."media_media_id_seq" OWNED BY "public"."media"."media_id";



CREATE TABLE IF NOT EXISTS "public"."offices" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "sector" "public"."sector_id" NOT NULL,
    "name" "text" NOT NULL,
    "head" "text" DEFAULT 'N/A'::"text" NOT NULL,
    "contact_info" "jsonb" DEFAULT '{}'::"jsonb" NOT NULL,
    "address" "text" DEFAULT 'N/A'::"text" NOT NULL,
    "sort_order" integer DEFAULT 0 NOT NULL,
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "updated_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "slug" "text" NOT NULL,
    "services" "text"[] DEFAULT '{}'::"text"[],
    "office_no" integer
);


ALTER TABLE "public"."offices" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."publications" (
    "publication_id" integer NOT NULL,
    "filename" character varying(255) NOT NULL,
    "file_path" character varying(500) NOT NULL,
    "uploaded_by" integer,
    "created_at" timestamp without time zone DEFAULT "now"(),
    "updated_at" timestamp without time zone DEFAULT "now"(),
    "is_archived" boolean DEFAULT false NOT NULL,
    "archived_at" timestamp with time zone
);


ALTER TABLE "public"."publications" OWNER TO "postgres";


CREATE SEQUENCE IF NOT EXISTS "public"."publications_publication_id_seq"
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


ALTER SEQUENCE "public"."publications_publication_id_seq" OWNER TO "postgres";


ALTER SEQUENCE "public"."publications_publication_id_seq" OWNED BY "public"."publications"."publication_id";



CREATE TABLE IF NOT EXISTS "public"."service_standard" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "description" "text" NOT NULL,
    "order_index" integer NOT NULL,
    "file_path" "text",
    "timestamp" timestamp with time zone DEFAULT "now"() NOT NULL
);


ALTER TABLE "public"."service_standard" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."services" (
    "service_id" integer NOT NULL,
    "name" character varying(255) NOT NULL,
    "slug" character varying(255) NOT NULL,
    "description" "text",
    "requirements" "text",
    "fees" "text",
    "processing_time" character varying(100),
    "online_application_url" character varying(255),
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "updated_at" timestamp with time zone DEFAULT "now"() NOT NULL
);


ALTER TABLE "public"."services" OWNER TO "postgres";


CREATE SEQUENCE IF NOT EXISTS "public"."services_service_id_seq"
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


ALTER SEQUENCE "public"."services_service_id_seq" OWNER TO "postgres";


ALTER SEQUENCE "public"."services_service_id_seq" OWNED BY "public"."services"."service_id";



CREATE TABLE IF NOT EXISTS "public"."tourism" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "name" "text" NOT NULL,
    "tagline" "text" NOT NULL,
    "date" "text",
    "href" "text" NOT NULL,
    "image" "text",
    "category" "text" DEFAULT 'festival'::"text" NOT NULL,
    "sort_order" integer DEFAULT 0 NOT NULL,
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "updated_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    CONSTRAINT "tourism_category_check" CHECK (("category" = ANY (ARRAY['festival'::"text", 'program'::"text"])))
);


ALTER TABLE "public"."tourism" OWNER TO "postgres";


COMMENT ON TABLE "public"."tourism" IS 'City highlight cards shown in the Tourism section (festivals, programs, portals).';



COMMENT ON COLUMN "public"."tourism"."image" IS 'Filename only, e.g. "coco-festival.png" — stored in the "media" storage bucket under tourism/.';



COMMENT ON COLUMN "public"."tourism"."category" IS 'Drives the card''s icon + gradient preset in the frontend: festival | program.';



CREATE TABLE IF NOT EXISTS "public"."user_accounts" (
    "user_id" integer NOT NULL,
    "username" character varying(100) NOT NULL,
    "password_hash" character varying(255) NOT NULL,
    "role" character varying(50) DEFAULT 'uploader'::character varying NOT NULL,
    "is_active" boolean DEFAULT true,
    "last_login" timestamp without time zone,
    "created_at" timestamp without time zone DEFAULT "now"() NOT NULL,
    "updated_at" timestamp without time zone DEFAULT "now"() NOT NULL,
    "permissions" "text"[] DEFAULT '{}'::"text"[] NOT NULL,
    "ba_user_id" "text",
    "office" "text",
    CONSTRAINT "valid_permissions" CHECK (("permissions" <@ ARRAY['dashboard'::"text", 'banners'::"text", 'news'::"text", 'transparency'::"text", 'downloadable-forms'::"text", 'publications'::"text", 'chatbot'::"text", 'csm'::"text", 'categories'::"text", 'activity-logs'::"text", 'user-management'::"text"]))
);


ALTER TABLE "public"."user_accounts" OWNER TO "postgres";


CREATE SEQUENCE IF NOT EXISTS "public"."user_accounts_user_id_seq"
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


ALTER SEQUENCE "public"."user_accounts_user_id_seq" OWNER TO "postgres";


ALTER SEQUENCE "public"."user_accounts_user_id_seq" OWNED BY "public"."user_accounts"."user_id";



CREATE TABLE IF NOT EXISTS "public"."visit_daily" (
    "day" "date" NOT NULL,
    "visits" integer DEFAULT 0 NOT NULL,
    CONSTRAINT "visit_daily_visits_check" CHECK (("visits" >= 0))
);


ALTER TABLE "public"."visit_daily" OWNER TO "postgres";


ALTER TABLE ONLY "public"."articles" ALTER COLUMN "article_id" SET DEFAULT "nextval"('"public"."articles_article_id_seq"'::"regclass");



ALTER TABLE ONLY "public"."audit_log" ALTER COLUMN "log_id" SET DEFAULT "nextval"('"public"."audit_logs_log_id_seq"'::"regclass");



ALTER TABLE ONLY "public"."banners" ALTER COLUMN "banner_id" SET DEFAULT "nextval"('"public"."banners_banner_id_seq"'::"regclass");



ALTER TABLE ONLY "public"."categories" ALTER COLUMN "category_id" SET DEFAULT "nextval"('"public"."categories_category_id_seq"'::"regclass");



ALTER TABLE ONLY "public"."chat_messages" ALTER COLUMN "id" SET DEFAULT "nextval"('"public"."chat_messages_id_seq"'::"regclass");



ALTER TABLE ONLY "public"."csm_response" ALTER COLUMN "id" SET DEFAULT "nextval"('"public"."csm_response_id_seq"'::"regclass");



ALTER TABLE ONLY "public"."events" ALTER COLUMN "event_id" SET DEFAULT "nextval"('"public"."events_event_id_seq"'::"regclass");



ALTER TABLE ONLY "public"."faqs" ALTER COLUMN "faq_id" SET DEFAULT "nextval"('"public"."faqs_faq_id_seq"'::"regclass");



ALTER TABLE ONLY "public"."forms" ALTER COLUMN "id" SET DEFAULT "nextval"('"public"."forms_id_seq"'::"regclass");



ALTER TABLE ONLY "public"."media" ALTER COLUMN "media_id" SET DEFAULT "nextval"('"public"."media_media_id_seq"'::"regclass");



ALTER TABLE ONLY "public"."publications" ALTER COLUMN "publication_id" SET DEFAULT "nextval"('"public"."publications_publication_id_seq"'::"regclass");



ALTER TABLE ONLY "public"."services" ALTER COLUMN "service_id" SET DEFAULT "nextval"('"public"."services_service_id_seq"'::"regclass");



ALTER TABLE ONLY "public"."transparency" ALTER COLUMN "document_id" SET DEFAULT "nextval"('"public"."disclosure_documents_document_id_seq"'::"regclass");



ALTER TABLE ONLY "public"."user_accounts" ALTER COLUMN "user_id" SET DEFAULT "nextval"('"public"."user_accounts_user_id_seq"'::"regclass");



ALTER TABLE ONLY "public"."about_us"
    ADD CONSTRAINT "about_us_pkey" PRIMARY KEY ("photo_id");



ALTER TABLE ONLY "public"."articles"
    ADD CONSTRAINT "articles_pkey" PRIMARY KEY ("article_id");



ALTER TABLE ONLY "public"."articles"
    ADD CONSTRAINT "articles_slug_key" UNIQUE ("slug");



ALTER TABLE ONLY "public"."audit_log"
    ADD CONSTRAINT "audit_logs_pkey" PRIMARY KEY ("log_id");



ALTER TABLE ONLY "public"."ba_account"
    ADD CONSTRAINT "ba_account_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."ba_rate_limit"
    ADD CONSTRAINT "ba_rate_limit_key_key" UNIQUE ("key");



ALTER TABLE ONLY "public"."ba_rate_limit"
    ADD CONSTRAINT "ba_rate_limit_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."ba_session"
    ADD CONSTRAINT "ba_session_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."ba_session"
    ADD CONSTRAINT "ba_session_token_key" UNIQUE ("token");



ALTER TABLE ONLY "public"."ba_totp"
    ADD CONSTRAINT "ba_totp_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."ba_totp"
    ADD CONSTRAINT "ba_totp_user_id_key" UNIQUE ("userId");



ALTER TABLE ONLY "public"."ba_user"
    ADD CONSTRAINT "ba_user_email_key" UNIQUE ("email");



ALTER TABLE ONLY "public"."ba_user"
    ADD CONSTRAINT "ba_user_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."ba_user"
    ADD CONSTRAINT "ba_user_username_key" UNIQUE ("username");



ALTER TABLE ONLY "public"."ba_verification"
    ADD CONSTRAINT "ba_verification_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."banners"
    ADD CONSTRAINT "banners_pkey" PRIMARY KEY ("banner_id");



ALTER TABLE ONLY "public"."categories"
    ADD CONSTRAINT "categories_pkey" PRIMARY KEY ("category_id");



ALTER TABLE ONLY "public"."categories"
    ADD CONSTRAINT "categories_slug_key" UNIQUE ("slug");



ALTER TABLE ONLY "public"."chat_messages"
    ADD CONSTRAINT "chat_messages_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."conversations"
    ADD CONSTRAINT "chat_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."csm_archive"
    ADD CONSTRAINT "csm_archive_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."csm_comment_theme"
    ADD CONSTRAINT "csm_comment_theme_pkey" PRIMARY KEY ("response_id", "theme");



ALTER TABLE ONLY "public"."csm_insights_attempts"
    ADD CONSTRAINT "csm_insights_attempts_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."csm_insights_cache"
    ADD CONSTRAINT "csm_insights_cache_pkey" PRIMARY KEY ("scope_key", "date_from", "date_to");



ALTER TABLE ONLY "public"."csm_response"
    ADD CONSTRAINT "csm_response_control_no_key" UNIQUE ("control_no");



ALTER TABLE ONLY "public"."csm_response"
    ADD CONSTRAINT "csm_response_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."transparency"
    ADD CONSTRAINT "disclosure_documents_pkey" PRIMARY KEY ("document_id");



ALTER TABLE ONLY "public"."epacd_rate_limit"
    ADD CONSTRAINT "epacd_rate_limit_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."events"
    ADD CONSTRAINT "events_pkey" PRIMARY KEY ("event_id");



ALTER TABLE ONLY "public"."faqs"
    ADD CONSTRAINT "faqs_pkey" PRIMARY KEY ("faq_id");



ALTER TABLE ONLY "public"."forms"
    ADD CONSTRAINT "forms_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."map"
    ADD CONSTRAINT "map_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."media"
    ADD CONSTRAINT "media_pkey" PRIMARY KEY ("media_id");



ALTER TABLE ONLY "public"."offices"
    ADD CONSTRAINT "offices_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."offices"
    ADD CONSTRAINT "offices_slug_unique" UNIQUE ("slug");



ALTER TABLE ONLY "public"."publications"
    ADD CONSTRAINT "publications_pkey" PRIMARY KEY ("publication_id");



ALTER TABLE ONLY "public"."service_standard"
    ADD CONSTRAINT "service_standard_order_index_unique" UNIQUE ("order_index");



ALTER TABLE ONLY "public"."service_standard"
    ADD CONSTRAINT "service_standard_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."services"
    ADD CONSTRAINT "services_pkey" PRIMARY KEY ("service_id");



ALTER TABLE ONLY "public"."services"
    ADD CONSTRAINT "services_slug_key" UNIQUE ("slug");



ALTER TABLE ONLY "public"."tourism"
    ADD CONSTRAINT "tourism_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."user_accounts"
    ADD CONSTRAINT "user_accounts_ba_user_id_key" UNIQUE ("ba_user_id");



ALTER TABLE ONLY "public"."user_accounts"
    ADD CONSTRAINT "user_accounts_pkey" PRIMARY KEY ("user_id");



ALTER TABLE ONLY "public"."user_accounts"
    ADD CONSTRAINT "user_accounts_username_key" UNIQUE ("username");



ALTER TABLE ONLY "public"."visit_daily"
    ADD CONSTRAINT "visit_daily_pkey" PRIMARY KEY ("day");



CREATE INDEX "chat_created_at_idx" ON "public"."conversations" USING "btree" ("created_at" DESC);



CREATE INDEX "chat_email_idx" ON "public"."conversations" USING "btree" ("email");



CREATE INDEX "chat_status_idx" ON "public"."conversations" USING "btree" ("status");



CREATE UNIQUE INDEX "csm_archive_year_office_uq" ON "public"."csm_archive" USING "btree" ("year", COALESCE("office_id", '00000000-0000-0000-0000-000000000000'::"uuid"));



CREATE INDEX "csm_insights_attempts_user_time" ON "public"."csm_insights_attempts" USING "btree" ("user_id", "created_at" DESC);



CREATE INDEX "epacd_rate_limit_ip_created_idx" ON "public"."epacd_rate_limit" USING "btree" ("ip_address", "created_at");



CREATE INDEX "idx_articles_category" ON "public"."articles" USING "btree" ("category_id");



CREATE INDEX "idx_articles_published" ON "public"."articles" USING "btree" ("published_at");



CREATE INDEX "idx_articles_slug" ON "public"."articles" USING "btree" ("slug");



CREATE INDEX "idx_articles_status" ON "public"."articles" USING "btree" ("status");



CREATE INDEX "idx_audit_created" ON "public"."audit_log" USING "btree" ("created_at");



CREATE INDEX "idx_audit_entity" ON "public"."audit_log" USING "btree" ("entity_type", "entity_id");



CREATE INDEX "idx_audit_user" ON "public"."audit_log" USING "btree" ("user_id");



CREATE INDEX "idx_ba_account_user_id" ON "public"."ba_account" USING "btree" ("userId");



CREATE INDEX "idx_ba_rate_limit_key" ON "public"."ba_rate_limit" USING "btree" ("key");



CREATE INDEX "idx_ba_session_token" ON "public"."ba_session" USING "btree" ("token");



CREATE INDEX "idx_ba_session_user_id" ON "public"."ba_session" USING "btree" ("userId");



CREATE INDEX "idx_ba_totp_user_id" ON "public"."ba_totp" USING "btree" ("userId");



CREATE INDEX "idx_ba_user_username" ON "public"."ba_user" USING "btree" ("username");



CREATE INDEX "idx_categories_parent" ON "public"."categories" USING "btree" ("parent_category_id");



CREATE INDEX "idx_categories_slug" ON "public"."categories" USING "btree" ("slug");



CREATE INDEX "idx_chat_messages_conv_sender_created" ON "public"."chat_messages" USING "btree" ("conversation_id", "sender_type", "created_at" DESC);



CREATE INDEX "idx_chat_messages_conversation_id" ON "public"."chat_messages" USING "btree" ("conversation_id");



CREATE INDEX "idx_chat_messages_created_at" ON "public"."chat_messages" USING "btree" ("created_at");



CREATE INDEX "idx_chat_messages_has_attachment" ON "public"."chat_messages" USING "btree" ("conversation_id") WHERE ("attachment_url" IS NOT NULL);



CREATE INDEX "idx_conversations_ip_created" ON "public"."conversations" USING "btree" ("ip_address", "created_at");



CREATE INDEX "idx_conversations_visitor_token" ON "public"."conversations" USING "btree" ("visitor_token");



CREATE INDEX "idx_csm_comment_theme_theme" ON "public"."csm_comment_theme" USING "btree" ("theme", "sentiment");



CREATE INDEX "idx_csm_response_created_at" ON "public"."csm_response" USING "btree" ("created_at" DESC);



CREATE INDEX "idx_csm_response_office_id" ON "public"."csm_response" USING "btree" ("office_id");



CREATE INDEX "idx_csm_response_office_type_date" ON "public"."csm_response" USING "btree" ("office_id", "response_type", "transaction_date");



CREATE INDEX "idx_csm_response_unanalyzed" ON "public"."csm_response" USING "btree" ("id") WHERE (("comments" IS NOT NULL) AND ("btrim"("comments") <> ''::"text") AND ("comment_analyzed_at" IS NULL) AND ("comment_analysis_attempts" < 2));



CREATE INDEX "idx_disclosure_category_date_status" ON "public"."transparency" USING "btree" ("category", "status", "date_passed" DESC);



CREATE INDEX "idx_disclosure_date_passed" ON "public"."transparency" USING "btree" ("date_passed");



CREATE INDEX "idx_forms_archived_category_date" ON "public"."forms" USING "btree" ("category", "is_archived", "date_issued" DESC);



CREATE INDEX "idx_forms_is_archived" ON "public"."forms" USING "btree" ("is_archived");



CREATE INDEX "idx_map_offices" ON "public"."map" USING "gin" ("offices");



CREATE INDEX "idx_media_article" ON "public"."media" USING "btree" ("related_article_id");



CREATE INDEX "idx_media_uploaded" ON "public"."media" USING "btree" ("uploaded_by");



CREATE INDEX "idx_offices_office_no" ON "public"."offices" USING "btree" ("office_no");



CREATE INDEX "idx_offices_slug" ON "public"."offices" USING "btree" ("slug");



CREATE INDEX "idx_publications_archived_created" ON "public"."publications" USING "btree" ("is_archived", "created_at" DESC);



CREATE INDEX "idx_publications_created_at" ON "public"."publications" USING "btree" ("created_at");



CREATE INDEX "idx_publications_is_archived" ON "public"."publications" USING "btree" ("is_archived");



CREATE INDEX "idx_publications_title" ON "public"."publications" USING "btree" ("filename");



CREATE INDEX "idx_service_standard_order_index" ON "public"."service_standard" USING "btree" ("order_index");



CREATE INDEX "idx_services_slug" ON "public"."services" USING "btree" ("slug");



CREATE INDEX "idx_transparency_archived_category_date" ON "public"."transparency" USING "btree" ("category", "is_archived", "date_passed" DESC);



CREATE INDEX "idx_transparency_is_archived" ON "public"."transparency" USING "btree" ("is_archived");



CREATE INDEX "idx_user_accounts_ba_user_id" ON "public"."user_accounts" USING "btree" ("ba_user_id");



CREATE INDEX "idx_user_accounts_office" ON "public"."user_accounts" USING "btree" ("office");



CREATE INDEX "idx_users_role" ON "public"."user_accounts" USING "btree" ("role");



CREATE INDEX "idx_users_username" ON "public"."user_accounts" USING "btree" ("username");



CREATE INDEX "offices_sector_idx" ON "public"."offices" USING "btree" ("sector", "sort_order");



CREATE OR REPLACE TRIGGER "about_us_updated_at" BEFORE UPDATE ON "public"."about_us" FOR EACH ROW EXECUTE FUNCTION "public"."set_updated_at"();



CREATE OR REPLACE TRIGGER "map_set_updated_at" BEFORE UPDATE ON "public"."map" FOR EACH ROW EXECUTE FUNCTION "public"."set_updated_at"();



CREATE OR REPLACE TRIGGER "trg_csm_response_check_written_date" BEFORE INSERT OR UPDATE OF "transaction_date", "response_type" ON "public"."csm_response" FOR EACH ROW EXECUTE FUNCTION "public"."csm_response_check_written_date"();



CREATE OR REPLACE TRIGGER "trg_csm_response_set_control_no" BEFORE INSERT OR UPDATE OF "office_id" ON "public"."csm_response" FOR EACH ROW EXECUTE FUNCTION "public"."csm_response_set_control_no"();



CREATE OR REPLACE TRIGGER "trg_csm_response_sync_office_name" BEFORE INSERT OR UPDATE OF "office_id" ON "public"."csm_response" FOR EACH ROW EXECUTE FUNCTION "public"."csm_response_sync_office_name"();



CREATE OR REPLACE TRIGGER "trg_faqs_updated_at" BEFORE UPDATE ON "public"."faqs" FOR EACH ROW EXECUTE FUNCTION "public"."set_updated_at"();



CREATE OR REPLACE TRIGGER "trg_offices_cascade_name_to_csm_response" AFTER UPDATE OF "name" ON "public"."offices" FOR EACH ROW EXECUTE FUNCTION "public"."offices_cascade_name_to_csm_response"();



CREATE OR REPLACE TRIGGER "trg_offices_set_slug" BEFORE INSERT OR UPDATE OF "name" ON "public"."offices" FOR EACH ROW EXECUTE FUNCTION "public"."offices_set_slug"();



CREATE OR REPLACE TRIGGER "trg_services_updated_at" BEFORE UPDATE ON "public"."services" FOR EACH ROW EXECUTE FUNCTION "public"."set_updated_at"();



CREATE OR REPLACE TRIGGER "trg_tourism_updated_at" BEFORE UPDATE ON "public"."tourism" FOR EACH ROW EXECUTE FUNCTION "public"."set_tourism_updated_at"();



CREATE OR REPLACE TRIGGER "update_ba_account_updated_at" BEFORE UPDATE ON "public"."ba_account" FOR EACH ROW EXECUTE FUNCTION "public"."update_updated_at_column"();



CREATE OR REPLACE TRIGGER "update_ba_session_updated_at" BEFORE UPDATE ON "public"."ba_session" FOR EACH ROW EXECUTE FUNCTION "public"."update_updated_at_column"();



CREATE OR REPLACE TRIGGER "update_ba_totp_updated_at" BEFORE UPDATE ON "public"."ba_totp" FOR EACH ROW EXECUTE FUNCTION "public"."update_updated_at_column"();



CREATE OR REPLACE TRIGGER "update_ba_user_updated_at" BEFORE UPDATE ON "public"."ba_user" FOR EACH ROW EXECUTE FUNCTION "public"."update_updated_at_column"();



CREATE OR REPLACE TRIGGER "update_user_accounts_updated_at" BEFORE UPDATE ON "public"."user_accounts" FOR EACH ROW EXECUTE FUNCTION "public"."update_updated_at_column"();



ALTER TABLE ONLY "public"."articles"
    ADD CONSTRAINT "articles_category_id_fkey" FOREIGN KEY ("category_id") REFERENCES "public"."categories"("category_id") ON DELETE SET NULL;



ALTER TABLE ONLY "public"."articles"
    ADD CONSTRAINT "articles_featured_media_id_fkey" FOREIGN KEY ("featured_media_id") REFERENCES "public"."media"("media_id") ON DELETE SET NULL;



ALTER TABLE ONLY "public"."audit_log"
    ADD CONSTRAINT "audit_logs_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "public"."user_accounts"("user_id") ON DELETE SET NULL;



ALTER TABLE ONLY "public"."ba_account"
    ADD CONSTRAINT "ba_account_user_id_fkey" FOREIGN KEY ("userId") REFERENCES "public"."ba_user"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."ba_session"
    ADD CONSTRAINT "ba_session_user_id_fkey" FOREIGN KEY ("userId") REFERENCES "public"."ba_user"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."ba_totp"
    ADD CONSTRAINT "ba_totp_user_id_fkey" FOREIGN KEY ("userId") REFERENCES "public"."ba_user"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."ba_user"
    ADD CONSTRAINT "ba_user_office_fkey" FOREIGN KEY ("office") REFERENCES "public"."offices"("slug") ON UPDATE CASCADE ON DELETE RESTRICT;



ALTER TABLE ONLY "public"."banners"
    ADD CONSTRAINT "banners_image_media_id_fkey" FOREIGN KEY ("image_media_id") REFERENCES "public"."media"("media_id") ON DELETE SET NULL;



ALTER TABLE ONLY "public"."categories"
    ADD CONSTRAINT "categories_parent_category_id_fkey" FOREIGN KEY ("parent_category_id") REFERENCES "public"."categories"("category_id") ON DELETE SET NULL;



ALTER TABLE ONLY "public"."chat_messages"
    ADD CONSTRAINT "chat_messages_conversation_id_fkey" FOREIGN KEY ("conversation_id") REFERENCES "public"."conversations"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."chat_messages"
    ADD CONSTRAINT "chat_messages_sender_id_fkey" FOREIGN KEY ("sender_id") REFERENCES "public"."user_accounts"("user_id") ON DELETE SET NULL;



ALTER TABLE ONLY "public"."conversations"
    ADD CONSTRAINT "conversations_assigned_to_fkey" FOREIGN KEY ("assigned_to") REFERENCES "public"."user_accounts"("user_id") ON DELETE SET NULL;



ALTER TABLE ONLY "public"."csm_comment_theme"
    ADD CONSTRAINT "csm_comment_theme_response_id_fkey" FOREIGN KEY ("response_id") REFERENCES "public"."csm_response"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."csm_response"
    ADD CONSTRAINT "csm_response_office_id_fkey" FOREIGN KEY ("office_id") REFERENCES "public"."offices"("id");



ALTER TABLE ONLY "public"."transparency"
    ADD CONSTRAINT "disclosure_documents_uploaded_by_fkey" FOREIGN KEY ("uploaded_by") REFERENCES "public"."user_accounts"("user_id") ON DELETE SET NULL;



ALTER TABLE ONLY "public"."media"
    ADD CONSTRAINT "media_related_banner_id_fkey" FOREIGN KEY ("related_banner_id") REFERENCES "public"."banners"("banner_id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."media"
    ADD CONSTRAINT "media_related_event_id_fkey" FOREIGN KEY ("related_event_id") REFERENCES "public"."events"("event_id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."media"
    ADD CONSTRAINT "media_uploaded_by_fkey" FOREIGN KEY ("uploaded_by") REFERENCES "public"."user_accounts"("user_id") ON DELETE SET NULL;



ALTER TABLE ONLY "public"."publications"
    ADD CONSTRAINT "publications_uploaded_by_fkey" FOREIGN KEY ("uploaded_by") REFERENCES "public"."user_accounts"("user_id") ON DELETE SET NULL;



ALTER TABLE ONLY "public"."user_accounts"
    ADD CONSTRAINT "user_accounts_office_fkey" FOREIGN KEY ("office") REFERENCES "public"."offices"("slug") ON UPDATE CASCADE ON DELETE RESTRICT;



CREATE POLICY "Admins and publishers can manage offices" ON "public"."offices" USING (("auth"."role"() = 'authenticated'::"text")) WITH CHECK (("auth"."role"() = 'authenticated'::"text"));



CREATE POLICY "Allow all on articles" ON "public"."articles" USING (true) WITH CHECK (true);



CREATE POLICY "Allow all on audit_log" ON "public"."audit_log" USING (true) WITH CHECK (true);



CREATE POLICY "Allow all on banners" ON "public"."banners" USING (true) WITH CHECK (true);



CREATE POLICY "Allow all on categories" ON "public"."categories" USING (true) WITH CHECK (true);



CREATE POLICY "Allow all on events" ON "public"."events" USING (true) WITH CHECK (true);



CREATE POLICY "Allow all on media" ON "public"."media" USING (true) WITH CHECK (true);



CREATE POLICY "Allow all on publications" ON "public"."publications" USING (true) WITH CHECK (true);



CREATE POLICY "Allow anon read audit_log" ON "public"."audit_log" FOR SELECT TO "anon" USING (true);



CREATE POLICY "Allow anonymous insert" ON "public"."conversations" FOR INSERT TO "anon" WITH CHECK (true);



CREATE POLICY "Allow authenticated read/write" ON "public"."conversations" TO "authenticated" USING (true);



CREATE POLICY "Allow public read access for active forms" ON "public"."forms" FOR SELECT TO "anon" USING (("status" = 'active'::"text"));



CREATE POLICY "Allow read access" ON "public"."conversations" FOR SELECT USING (true);



CREATE POLICY "Authenticated users can manage about_us" ON "public"."about_us" USING (("auth"."role"() = 'authenticated'::"text"));



CREATE POLICY "Public can read about_us" ON "public"."about_us" FOR SELECT USING (true);



CREATE POLICY "Public can read active disclosure documents" ON "public"."transparency" FOR SELECT TO "anon" USING ((("status")::"text" = 'active'::"text"));



CREATE POLICY "Public can read articles" ON "public"."articles" FOR SELECT USING (true);



CREATE POLICY "Public can read banners" ON "public"."banners" FOR SELECT USING (true);



CREATE POLICY "Public can read categories" ON "public"."categories" FOR SELECT USING (true);



CREATE POLICY "Public can read events" ON "public"."events" FOR SELECT USING (true);



CREATE POLICY "Public can read media" ON "public"."media" FOR SELECT USING (true);



CREATE POLICY "Public can read offices" ON "public"."offices" FOR SELECT USING (true);



CREATE POLICY "Public can read publications" ON "public"."publications" FOR SELECT USING (true);



CREATE POLICY "Public read access" ON "public"."tourism" FOR SELECT TO "authenticated", "anon" USING (true);



CREATE POLICY "Public read access on service_standard" ON "public"."service_standard" FOR SELECT USING (true);



CREATE POLICY "Service role full access to audit_log" ON "public"."audit_log" TO "service_role" USING (true) WITH CHECK (true);



CREATE POLICY "Service role has full access" ON "public"."transparency" TO "service_role" USING (true) WITH CHECK (true);



ALTER TABLE "public"."about_us" ENABLE ROW LEVEL SECURITY;


CREATE POLICY "anon can insert visitor messages" ON "public"."chat_messages" FOR INSERT TO "anon" WITH CHECK (("sender_type" = 'visitor'::"text"));



CREATE POLICY "anon can read messages by conversation" ON "public"."chat_messages" FOR SELECT TO "anon" USING (true);



ALTER TABLE "public"."articles" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."audit_log" ENABLE ROW LEVEL SECURITY;


CREATE POLICY "authenticated users can manage faqs" ON "public"."faqs" TO "authenticated" USING (true) WITH CHECK (true);



CREATE POLICY "authenticated users can manage services" ON "public"."services" TO "authenticated" USING (true) WITH CHECK (true);



ALTER TABLE "public"."ba_account" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."ba_rate_limit" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."ba_session" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."ba_totp" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."ba_user" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."ba_verification" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."banners" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."categories" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."chat_messages" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."conversations" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."csm_archive" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."csm_comment_theme" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."csm_insights_attempts" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."csm_insights_cache" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."csm_response" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."epacd_rate_limit" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."events" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."faqs" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."forms" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."map" ENABLE ROW LEVEL SECURITY;


CREATE POLICY "map_public_read" ON "public"."map" FOR SELECT USING (true);



ALTER TABLE "public"."media" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."offices" ENABLE ROW LEVEL SECURITY;


CREATE POLICY "public can read faqs" ON "public"."faqs" FOR SELECT USING (true);



CREATE POLICY "public can read services" ON "public"."services" FOR SELECT USING (true);



ALTER TABLE "public"."publications" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."service_standard" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."services" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."tourism" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."transparency" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."user_accounts" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."visit_daily" ENABLE ROW LEVEL SECURITY;




ALTER PUBLICATION "supabase_realtime" OWNER TO "postgres";






ALTER PUBLICATION "supabase_realtime" ADD TABLE ONLY "public"."chat_messages";



ALTER PUBLICATION "supabase_realtime" ADD TABLE ONLY "public"."conversations";






GRANT USAGE ON SCHEMA "public" TO "postgres";
GRANT USAGE ON SCHEMA "public" TO "anon";
GRANT USAGE ON SCHEMA "public" TO "authenticated";
GRANT USAGE ON SCHEMA "public" TO "service_role";











































































































































































REVOKE ALL ON FUNCTION "public"."archive_csm_year"("p_year" integer) FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."archive_csm_year"("p_year" integer) TO "service_role";



GRANT ALL ON FUNCTION "public"."audit_summary"("from_date" timestamp with time zone, "to_date" timestamp with time zone) TO "anon";
GRANT ALL ON FUNCTION "public"."audit_summary"("from_date" timestamp with time zone, "to_date" timestamp with time zone) TO "authenticated";
GRANT ALL ON FUNCTION "public"."audit_summary"("from_date" timestamp with time zone, "to_date" timestamp with time zone) TO "service_role";



REVOKE ALL ON FUNCTION "public"."csm_apply_comment_analysis"("p_items" "jsonb") FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."csm_apply_comment_analysis"("p_items" "jsonb") TO "service_role";



REVOKE ALL ON FUNCTION "public"."csm_archive_get"("p_year" integer, "p_office_id" "uuid") FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."csm_archive_get"("p_year" integer, "p_office_id" "uuid") TO "service_role";



REVOKE ALL ON FUNCTION "public"."csm_archive_years"() FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."csm_archive_years"() TO "service_role";



REVOKE ALL ON FUNCTION "public"."csm_client_suggestion_box"("p_office_id" "uuid", "p_date_from" "date", "p_date_to" "date", "p_themes" "text"[], "p_limit" integer, "p_cursor_id" integer) FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."csm_client_suggestion_box"("p_office_id" "uuid", "p_date_from" "date", "p_date_to" "date", "p_themes" "text"[], "p_limit" integer, "p_cursor_id" integer) TO "service_role";



REVOKE ALL ON FUNCTION "public"."csm_client_suggestion_themes"("p_office_id" "uuid", "p_date_from" "date", "p_date_to" "date") FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."csm_client_suggestion_themes"("p_office_id" "uuid", "p_date_from" "date", "p_date_to" "date") TO "service_role";



REVOKE ALL ON FUNCTION "public"."csm_comment_mentions"("p_office_id" "uuid", "p_date_from" "date", "p_date_to" "date", "p_themes" "text"[], "p_limit" integer, "p_cursor_id" integer) FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."csm_comment_mentions"("p_office_id" "uuid", "p_date_from" "date", "p_date_to" "date", "p_themes" "text"[], "p_limit" integer, "p_cursor_id" integer) TO "service_role";



REVOKE ALL ON FUNCTION "public"."csm_comment_theme_counts"("p_office_id" "uuid", "p_date_from" "date", "p_date_to" "date") FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."csm_comment_theme_counts"("p_office_id" "uuid", "p_date_from" "date", "p_date_to" "date") TO "service_role";



REVOKE ALL ON FUNCTION "public"."csm_mark_comment_attempt"("p_ids" integer[]) FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."csm_mark_comment_attempt"("p_ids" integer[]) TO "service_role";



REVOKE ALL ON FUNCTION "public"."csm_office_ranking"("p_date_from" "date", "p_date_to" "date") FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."csm_office_ranking"("p_date_from" "date", "p_date_to" "date") TO "service_role";



GRANT ALL ON FUNCTION "public"."csm_response_check_written_date"() TO "anon";
GRANT ALL ON FUNCTION "public"."csm_response_check_written_date"() TO "authenticated";
GRANT ALL ON FUNCTION "public"."csm_response_check_written_date"() TO "service_role";



REVOKE ALL ON FUNCTION "public"."csm_response_date_range"("p_office_id" "uuid") FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."csm_response_date_range"("p_office_id" "uuid") TO "service_role";



REVOKE ALL ON FUNCTION "public"."csm_response_logs"("p_office_id" "uuid", "p_date_from" "date", "p_date_to" "date", "p_limit" integer, "p_cursor_created_at" timestamp with time zone, "p_cursor_id" integer, "p_recent" boolean) FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."csm_response_logs"("p_office_id" "uuid", "p_date_from" "date", "p_date_to" "date", "p_limit" integer, "p_cursor_created_at" timestamp with time zone, "p_cursor_id" integer, "p_recent" boolean) TO "service_role";



GRANT ALL ON FUNCTION "public"."csm_response_set_control_no"() TO "anon";
GRANT ALL ON FUNCTION "public"."csm_response_set_control_no"() TO "authenticated";
GRANT ALL ON FUNCTION "public"."csm_response_set_control_no"() TO "service_role";



REVOKE ALL ON FUNCTION "public"."csm_response_stats"("p_office_id" "uuid", "p_date_from" "date", "p_date_to" "date") FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."csm_response_stats"("p_office_id" "uuid", "p_date_from" "date", "p_date_to" "date") TO "service_role";



GRANT ALL ON FUNCTION "public"."csm_response_sync_office_name"() TO "anon";
GRANT ALL ON FUNCTION "public"."csm_response_sync_office_name"() TO "authenticated";
GRANT ALL ON FUNCTION "public"."csm_response_sync_office_name"() TO "service_role";



REVOKE ALL ON FUNCTION "public"."csm_response_years"("p_office_id" "uuid") FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."csm_response_years"("p_office_id" "uuid") TO "service_role";



REVOKE ALL ON FUNCTION "public"."get_visit_stats"() FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."get_visit_stats"() TO "service_role";



GRANT ALL ON TABLE "public"."csm_response" TO "anon";
GRANT ALL ON TABLE "public"."csm_response" TO "authenticated";
GRANT ALL ON TABLE "public"."csm_response" TO "service_role";



REVOKE ALL ON FUNCTION "public"."insert_csm_response"("p_office_id" "uuid", "p_client_type" "text", "p_transaction_date" "date", "p_sex" "text", "p_age" smallint, "p_region" "text", "p_service" "text", "p_cc1" smallint, "p_cc2" smallint, "p_cc3" smallint, "p_sqd0" "text", "p_sqd1" "text", "p_sqd2" "text", "p_sqd3" "text", "p_sqd4" "text", "p_sqd5" "text", "p_sqd6" "text", "p_sqd7" "text", "p_sqd8" "text", "p_comments" "text", "p_email_address" "text", "p_client_name" "text", "p_contact_no" "text") FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."insert_csm_response"("p_office_id" "uuid", "p_client_type" "text", "p_transaction_date" "date", "p_sex" "text", "p_age" smallint, "p_region" "text", "p_service" "text", "p_cc1" smallint, "p_cc2" smallint, "p_cc3" smallint, "p_sqd0" "text", "p_sqd1" "text", "p_sqd2" "text", "p_sqd3" "text", "p_sqd4" "text", "p_sqd5" "text", "p_sqd6" "text", "p_sqd7" "text", "p_sqd8" "text", "p_comments" "text", "p_email_address" "text", "p_client_name" "text", "p_contact_no" "text") TO "service_role";



GRANT ALL ON FUNCTION "public"."offices_cascade_name_to_csm_response"() TO "anon";
GRANT ALL ON FUNCTION "public"."offices_cascade_name_to_csm_response"() TO "authenticated";
GRANT ALL ON FUNCTION "public"."offices_cascade_name_to_csm_response"() TO "service_role";



GRANT ALL ON FUNCTION "public"."offices_set_slug"() TO "anon";
GRANT ALL ON FUNCTION "public"."offices_set_slug"() TO "authenticated";
GRANT ALL ON FUNCTION "public"."offices_set_slug"() TO "service_role";



REVOKE ALL ON FUNCTION "public"."record_visit"() FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."record_visit"() TO "service_role";



GRANT ALL ON FUNCTION "public"."set_tourism_updated_at"() TO "anon";
GRANT ALL ON FUNCTION "public"."set_tourism_updated_at"() TO "authenticated";
GRANT ALL ON FUNCTION "public"."set_tourism_updated_at"() TO "service_role";



GRANT ALL ON FUNCTION "public"."set_updated_at"() TO "anon";
GRANT ALL ON FUNCTION "public"."set_updated_at"() TO "authenticated";
GRANT ALL ON FUNCTION "public"."set_updated_at"() TO "service_role";



GRANT ALL ON FUNCTION "public"."slugify"("input" "text") TO "anon";
GRANT ALL ON FUNCTION "public"."slugify"("input" "text") TO "authenticated";
GRANT ALL ON FUNCTION "public"."slugify"("input" "text") TO "service_role";



GRANT ALL ON FUNCTION "public"."update_updated_at_column"() TO "anon";
GRANT ALL ON FUNCTION "public"."update_updated_at_column"() TO "authenticated";
GRANT ALL ON FUNCTION "public"."update_updated_at_column"() TO "service_role";
























GRANT ALL ON TABLE "public"."about_us" TO "anon";
GRANT ALL ON TABLE "public"."about_us" TO "authenticated";
GRANT ALL ON TABLE "public"."about_us" TO "service_role";



GRANT ALL ON TABLE "public"."articles" TO "anon";
GRANT ALL ON TABLE "public"."articles" TO "authenticated";
GRANT ALL ON TABLE "public"."articles" TO "service_role";



GRANT ALL ON SEQUENCE "public"."articles_article_id_seq" TO "anon";
GRANT ALL ON SEQUENCE "public"."articles_article_id_seq" TO "authenticated";
GRANT ALL ON SEQUENCE "public"."articles_article_id_seq" TO "service_role";



GRANT ALL ON TABLE "public"."audit_log" TO "anon";
GRANT ALL ON TABLE "public"."audit_log" TO "authenticated";
GRANT ALL ON TABLE "public"."audit_log" TO "service_role";



GRANT ALL ON SEQUENCE "public"."audit_logs_log_id_seq" TO "anon";
GRANT ALL ON SEQUENCE "public"."audit_logs_log_id_seq" TO "authenticated";
GRANT ALL ON SEQUENCE "public"."audit_logs_log_id_seq" TO "service_role";



GRANT ALL ON TABLE "public"."ba_account" TO "anon";
GRANT ALL ON TABLE "public"."ba_account" TO "authenticated";
GRANT ALL ON TABLE "public"."ba_account" TO "service_role";



GRANT ALL ON TABLE "public"."ba_rate_limit" TO "anon";
GRANT ALL ON TABLE "public"."ba_rate_limit" TO "authenticated";
GRANT ALL ON TABLE "public"."ba_rate_limit" TO "service_role";



GRANT ALL ON TABLE "public"."ba_session" TO "anon";
GRANT ALL ON TABLE "public"."ba_session" TO "authenticated";
GRANT ALL ON TABLE "public"."ba_session" TO "service_role";



GRANT ALL ON TABLE "public"."ba_totp" TO "anon";
GRANT ALL ON TABLE "public"."ba_totp" TO "authenticated";
GRANT ALL ON TABLE "public"."ba_totp" TO "service_role";



GRANT ALL ON TABLE "public"."ba_user" TO "anon";
GRANT ALL ON TABLE "public"."ba_user" TO "authenticated";
GRANT ALL ON TABLE "public"."ba_user" TO "service_role";



GRANT ALL ON TABLE "public"."ba_verification" TO "anon";
GRANT ALL ON TABLE "public"."ba_verification" TO "authenticated";
GRANT ALL ON TABLE "public"."ba_verification" TO "service_role";



GRANT ALL ON TABLE "public"."banners" TO "anon";
GRANT ALL ON TABLE "public"."banners" TO "authenticated";
GRANT ALL ON TABLE "public"."banners" TO "service_role";



GRANT ALL ON SEQUENCE "public"."banners_banner_id_seq" TO "anon";
GRANT ALL ON SEQUENCE "public"."banners_banner_id_seq" TO "authenticated";
GRANT ALL ON SEQUENCE "public"."banners_banner_id_seq" TO "service_role";



GRANT ALL ON TABLE "public"."categories" TO "anon";
GRANT ALL ON TABLE "public"."categories" TO "authenticated";
GRANT ALL ON TABLE "public"."categories" TO "service_role";



GRANT ALL ON SEQUENCE "public"."categories_category_id_seq" TO "anon";
GRANT ALL ON SEQUENCE "public"."categories_category_id_seq" TO "authenticated";
GRANT ALL ON SEQUENCE "public"."categories_category_id_seq" TO "service_role";



GRANT ALL ON TABLE "public"."conversations" TO "anon";
GRANT ALL ON TABLE "public"."conversations" TO "authenticated";
GRANT ALL ON TABLE "public"."conversations" TO "service_role";



GRANT ALL ON SEQUENCE "public"."chat_id_seq" TO "anon";
GRANT ALL ON SEQUENCE "public"."chat_id_seq" TO "authenticated";
GRANT ALL ON SEQUENCE "public"."chat_id_seq" TO "service_role";



GRANT ALL ON TABLE "public"."chat_messages" TO "anon";
GRANT ALL ON TABLE "public"."chat_messages" TO "authenticated";
GRANT ALL ON TABLE "public"."chat_messages" TO "service_role";



GRANT ALL ON SEQUENCE "public"."chat_messages_id_seq" TO "anon";
GRANT ALL ON SEQUENCE "public"."chat_messages_id_seq" TO "authenticated";
GRANT ALL ON SEQUENCE "public"."chat_messages_id_seq" TO "service_role";



GRANT ALL ON TABLE "public"."csm_archive" TO "service_role";



GRANT ALL ON TABLE "public"."csm_comment_theme" TO "service_role";



GRANT ALL ON TABLE "public"."csm_insights_attempts" TO "service_role";



GRANT ALL ON SEQUENCE "public"."csm_insights_attempts_id_seq" TO "anon";
GRANT ALL ON SEQUENCE "public"."csm_insights_attempts_id_seq" TO "authenticated";
GRANT ALL ON SEQUENCE "public"."csm_insights_attempts_id_seq" TO "service_role";



GRANT ALL ON TABLE "public"."csm_insights_cache" TO "service_role";



GRANT ALL ON SEQUENCE "public"."csm_response_id_seq" TO "anon";
GRANT ALL ON SEQUENCE "public"."csm_response_id_seq" TO "authenticated";
GRANT ALL ON SEQUENCE "public"."csm_response_id_seq" TO "service_role";



GRANT ALL ON TABLE "public"."transparency" TO "anon";
GRANT ALL ON TABLE "public"."transparency" TO "authenticated";
GRANT ALL ON TABLE "public"."transparency" TO "service_role";



GRANT ALL ON SEQUENCE "public"."disclosure_documents_document_id_seq" TO "anon";
GRANT ALL ON SEQUENCE "public"."disclosure_documents_document_id_seq" TO "authenticated";
GRANT ALL ON SEQUENCE "public"."disclosure_documents_document_id_seq" TO "service_role";



GRANT ALL ON TABLE "public"."epacd_rate_limit" TO "anon";
GRANT ALL ON TABLE "public"."epacd_rate_limit" TO "authenticated";
GRANT ALL ON TABLE "public"."epacd_rate_limit" TO "service_role";



GRANT ALL ON TABLE "public"."events" TO "anon";
GRANT ALL ON TABLE "public"."events" TO "authenticated";
GRANT ALL ON TABLE "public"."events" TO "service_role";



GRANT ALL ON SEQUENCE "public"."events_event_id_seq" TO "anon";
GRANT ALL ON SEQUENCE "public"."events_event_id_seq" TO "authenticated";
GRANT ALL ON SEQUENCE "public"."events_event_id_seq" TO "service_role";



GRANT ALL ON TABLE "public"."faqs" TO "anon";
GRANT ALL ON TABLE "public"."faqs" TO "authenticated";
GRANT ALL ON TABLE "public"."faqs" TO "service_role";



GRANT ALL ON SEQUENCE "public"."faqs_faq_id_seq" TO "anon";
GRANT ALL ON SEQUENCE "public"."faqs_faq_id_seq" TO "authenticated";
GRANT ALL ON SEQUENCE "public"."faqs_faq_id_seq" TO "service_role";



GRANT ALL ON TABLE "public"."forms" TO "anon";
GRANT ALL ON TABLE "public"."forms" TO "authenticated";
GRANT ALL ON TABLE "public"."forms" TO "service_role";



GRANT ALL ON SEQUENCE "public"."forms_id_seq" TO "anon";
GRANT ALL ON SEQUENCE "public"."forms_id_seq" TO "authenticated";
GRANT ALL ON SEQUENCE "public"."forms_id_seq" TO "service_role";



GRANT ALL ON TABLE "public"."map" TO "anon";
GRANT ALL ON TABLE "public"."map" TO "authenticated";
GRANT ALL ON TABLE "public"."map" TO "service_role";



GRANT ALL ON TABLE "public"."media" TO "anon";
GRANT ALL ON TABLE "public"."media" TO "authenticated";
GRANT ALL ON TABLE "public"."media" TO "service_role";



GRANT ALL ON SEQUENCE "public"."media_media_id_seq" TO "anon";
GRANT ALL ON SEQUENCE "public"."media_media_id_seq" TO "authenticated";
GRANT ALL ON SEQUENCE "public"."media_media_id_seq" TO "service_role";



GRANT ALL ON TABLE "public"."offices" TO "anon";
GRANT ALL ON TABLE "public"."offices" TO "authenticated";
GRANT ALL ON TABLE "public"."offices" TO "service_role";



GRANT ALL ON TABLE "public"."publications" TO "anon";
GRANT ALL ON TABLE "public"."publications" TO "authenticated";
GRANT ALL ON TABLE "public"."publications" TO "service_role";



GRANT ALL ON SEQUENCE "public"."publications_publication_id_seq" TO "anon";
GRANT ALL ON SEQUENCE "public"."publications_publication_id_seq" TO "authenticated";
GRANT ALL ON SEQUENCE "public"."publications_publication_id_seq" TO "service_role";



GRANT ALL ON TABLE "public"."service_standard" TO "anon";
GRANT ALL ON TABLE "public"."service_standard" TO "authenticated";
GRANT ALL ON TABLE "public"."service_standard" TO "service_role";



GRANT ALL ON TABLE "public"."services" TO "anon";
GRANT ALL ON TABLE "public"."services" TO "authenticated";
GRANT ALL ON TABLE "public"."services" TO "service_role";



GRANT ALL ON SEQUENCE "public"."services_service_id_seq" TO "anon";
GRANT ALL ON SEQUENCE "public"."services_service_id_seq" TO "authenticated";
GRANT ALL ON SEQUENCE "public"."services_service_id_seq" TO "service_role";



GRANT ALL ON TABLE "public"."tourism" TO "anon";
GRANT ALL ON TABLE "public"."tourism" TO "authenticated";
GRANT ALL ON TABLE "public"."tourism" TO "service_role";



GRANT ALL ON TABLE "public"."user_accounts" TO "anon";
GRANT ALL ON TABLE "public"."user_accounts" TO "authenticated";
GRANT ALL ON TABLE "public"."user_accounts" TO "service_role";



GRANT ALL ON SEQUENCE "public"."user_accounts_user_id_seq" TO "anon";
GRANT ALL ON SEQUENCE "public"."user_accounts_user_id_seq" TO "authenticated";
GRANT ALL ON SEQUENCE "public"."user_accounts_user_id_seq" TO "service_role";



GRANT ALL ON TABLE "public"."visit_daily" TO "service_role";









ALTER DEFAULT PRIVILEGES FOR ROLE "postgres" IN SCHEMA "public" GRANT ALL ON SEQUENCES TO "postgres";
ALTER DEFAULT PRIVILEGES FOR ROLE "postgres" IN SCHEMA "public" GRANT ALL ON SEQUENCES TO "anon";
ALTER DEFAULT PRIVILEGES FOR ROLE "postgres" IN SCHEMA "public" GRANT ALL ON SEQUENCES TO "authenticated";
ALTER DEFAULT PRIVILEGES FOR ROLE "postgres" IN SCHEMA "public" GRANT ALL ON SEQUENCES TO "service_role";






ALTER DEFAULT PRIVILEGES FOR ROLE "postgres" IN SCHEMA "public" GRANT ALL ON FUNCTIONS TO "postgres";
ALTER DEFAULT PRIVILEGES FOR ROLE "postgres" IN SCHEMA "public" GRANT ALL ON FUNCTIONS TO "anon";
ALTER DEFAULT PRIVILEGES FOR ROLE "postgres" IN SCHEMA "public" GRANT ALL ON FUNCTIONS TO "authenticated";
ALTER DEFAULT PRIVILEGES FOR ROLE "postgres" IN SCHEMA "public" GRANT ALL ON FUNCTIONS TO "service_role";






ALTER DEFAULT PRIVILEGES FOR ROLE "postgres" IN SCHEMA "public" GRANT ALL ON TABLES TO "postgres";
ALTER DEFAULT PRIVILEGES FOR ROLE "postgres" IN SCHEMA "public" GRANT ALL ON TABLES TO "anon";
ALTER DEFAULT PRIVILEGES FOR ROLE "postgres" IN SCHEMA "public" GRANT ALL ON TABLES TO "authenticated";
ALTER DEFAULT PRIVILEGES FOR ROLE "postgres" IN SCHEMA "public" GRANT ALL ON TABLES TO "service_role";































