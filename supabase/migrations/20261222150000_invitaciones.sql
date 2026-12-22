create schema boda;
revoke all on schema boda from public, anon, authenticated;
create table boda.config (
 singleton boolean primary key default true check(singleton),
 clave_admin uuid not null default gen_random_uuid(),
 enlaces jsonb not null default '{}'
);
insert into boda.config default values;
create table boda.invitados (
 id uuid primary key default gen_random_uuid(),
 codigo uuid unique not null default gen_random_uuid(),
 nombre text not null check(length(trim(nombre)) between 1 and 90),
 respuesta text check(respuesta in ('Sí, asistiré','No podré asistir')),
 ida text check(ida in ('Sí','No')),
 vuelta text check(vuelta in ('00:00','03:00','Sin autobús')),
 dieta text check(length(dieta)<=300),
 fecha timestamptz,
 check(case when respuesta='Sí, asistiré' then ida is not null and vuelta is not null
 else ida is null and vuelta is null and dieta is null end)
);
create table boda.aportes (
 invitado uuid references boda.invitados on delete cascade,
 tipo text check(tipo in ('music','book')),
 contenido text not null check(length(trim(contenido)) between 1 and 350 and (tipo='book' or length(contenido)<=120)),
 fecha timestamptz not null default now(),
 primary key(invitado,tipo,contenido)
);
alter table boda.config enable row level security;
alter table boda.invitados enable row level security;
alter table boda.aportes enable row level security;
revoke all on all tables in schema boda from public, anon, authenticated;

create function boda.operar(accion text, clave text, datos jsonb) returns jsonb
language plpgsql security definer set search_path='' as $$
declare
 g boda.invitados;
 links jsonb;
 si boolean := datos->>'answer'='Sí, asistiré';
begin
 if clave is null or clave !~* '^[a-f0-9]{8}(-[a-f0-9]{4}){3}-[a-f0-9]{12}$' then
   raise exception 'Acceso inválido' using errcode='42501';
 end if;
 select enlaces into links from boda.config;
 if accion in ('admin','create','links','rotate') then
   if not exists(select from boda.config where clave_admin=clave::uuid) then
     raise exception 'Acceso inválido' using errcode='42501';
   end if;
   if accion='create' then
     insert into boda.invitados(nombre) values(trim(datos->>'name'));
   elsif accion='rotate' then
     update boda.invitados set codigo=gen_random_uuid() where id=(datos->>'id')::uuid;
   elsif accion='links' then
     if jsonb_typeof(datos) is distinct from 'object' or length(datos::text)>8192 then raise exception 'Enlaces inválidos'; end if;
     update boda.config set enlaces=datos where singleton returning enlaces into links;
   end if;
   return jsonb_build_object('links',links,
     'guests',array(select to_jsonb(i) from boda.invitados i order by nombre,id),
     'posts',array(select jsonb_build_array(i.nombre,a.tipo,a.contenido,a.fecha)
        from boda.aportes a join boda.invitados i on i.id=a.invitado order by a.fecha desc));
 end if;
 select * into g from boda.invitados where codigo=clave::uuid for update;
 if not found then raise exception 'Acceso inválido' using errcode='42501'; end if;
 if accion='rsvp' then
   if datos->>'answer' is null then raise exception 'Falta respuesta'; end if;
   update boda.invitados set respuesta=datos->>'answer',fecha=now(),
    ida=case when si then datos->>'outbound' end, vuelta=case when si then datos->>'inbound' end,
    dieta=case when si then nullif(trim(datos->>'diet'),'') end
    where id=g.id returning * into g;
 elsif accion in ('music','book') then
   if (select count(*) from boda.aportes where invitado=g.id and tipo=accion)>=20 then raise exception 'Límite de 20 aportes'; end if;
   insert into boda.aportes(invitado,tipo,contenido) values(g.id,accion,trim(datos->>'value')) on conflict do nothing;
 elsif accion is distinct from 'guest' then raise exception 'Acción inválida';
 end if;
 return jsonb_build_object('guest',to_jsonb(g)-'codigo'-'id','links',links,
   'posts',array(select jsonb_build_array(tipo,contenido) from boda.aportes where invitado=g.id order by fecha desc));
end $$;
revoke all on function boda.operar(text,text,jsonb) from public,anon,authenticated;
grant usage on schema boda to anon;
grant execute on function boda.operar(text,text,jsonb) to anon;
create function public.invitacion(accion text, clave text, datos jsonb) returns jsonb
language sql security invoker set search_path='' as $$
 select boda.operar(accion,clave,datos)
$$;
revoke all on function public.invitacion(text,text,jsonb) from public,anon,authenticated;
grant execute on function public.invitacion(text,text,jsonb) to anon;
notify pgrst,'reload schema';