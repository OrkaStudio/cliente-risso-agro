-- Un campo con varias partidas del catastro (Grancar, 07/12). Las partidas que se
-- tocan, o que tienen un camino en el medio, forman un solo borde (`contorno`, como
-- siempre). Las que quedan separadas siguen siendo el mismo campo: sus bordes van
-- en `otras_partes`. Los potreros pueden estar en cualquier parte y se numeran igual.
--
-- Aditiva: los campos de antes quedan con `otras_partes` vacío y `partidas` null, y
-- lo que sólo lee `contorno` sigue andando (ve la parte principal).

alter table public.campo
  add column if not exists otras_partes jsonb not null default '[]'::jsonb,
  add column if not exists partidas jsonb;

alter table public.campo
  add constraint campo_otras_partes_es_lista check (jsonb_typeof(otras_partes) = 'array'),
  add constraint campo_partidas_es_lista check (partidas is null or jsonb_typeof(partidas) = 'array');

comment on column public.campo.otras_partes is
  'Bordes de las partes del campo separadas de la principal (contorno): [[[lat,lng],…],…]. Vacío si es de una sola parte.';
comment on column public.campo.partidas is
  'Partidas del catastro que forman el campo, como en la boleta: [{"partida":"058-000146","ha":70.1}]. Null si el borde no salió del catastro.';
