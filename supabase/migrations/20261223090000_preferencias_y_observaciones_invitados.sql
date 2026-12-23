alter table boda.invitados
  add column menu text check (menu in ('Sin preferencia','Vegetariano','Vegano','Otro')),
  add column observaciones text check (length(observaciones)<=300),
  add constraint extras_solo_asistentes check (respuesta is not distinct from 'Sí, asistiré' or (menu is null and observaciones is null));

CREATE OR REPLACE FUNCTION boda.operar(accion text, clave text, datos jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
 g boda.invitados;
 links jsonb;
 si boolean := datos->>'answer'='Sí, asistiré';
begin
 if clave is null or clave !~* '^[a-f0-9]{8}(-[a-f0-9]{4}){3}-[a-f0-9]{12}$' then
   raise exception 'Acceso inválido' using errcode='42501';
 end if;
 if accion='access' then
   accion := case when exists(select from boda.config where clave_admin=clave::uuid) then 'admin' else 'guest' end;
 end if;
 select enlaces into links from boda.config;
 if accion in ('admin','create','batch','links','rotate') then
   if not exists(select from boda.config where clave_admin=clave::uuid) then
     raise exception 'Acceso inválido' using errcode='42501';
   end if;
   if accion='create' then
     insert into boda.invitados(nombre,saludo) values(trim(datos->>'name'),nullif(trim(datos->>'alias'),''));
   elsif accion='batch' then
     if jsonb_typeof(datos) is distinct from 'array' or jsonb_array_length(datos) not between 1 and 300 then
       raise exception 'Listado inválido' using errcode='22023';
     end if;
     insert into boda.invitados(nombre,saludo)
       select trim(x.name),nullif(trim(x.alias),'') from jsonb_to_recordset(datos) as x(name text,alias text);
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
    dieta=case when si then nullif(trim(datos->>'diet'),'') end,
    menu=case when si then case when datos ? 'menu' then nullif(trim(datos->>'menu'),'') else menu end end,
    observaciones=case when si then case when datos ? 'notes' then nullif(trim(datos->>'notes'),'') else observaciones end end
    where id=g.id returning * into g;
 elsif accion in ('music','book') then
   if (select count(*) from boda.aportes where invitado=g.id and tipo=accion)>=20 then raise exception 'Límite de 20 aportes'; end if;
   insert into boda.aportes(invitado,tipo,contenido) values(g.id,accion,trim(datos->>'value')) on conflict do nothing;
 elsif accion is distinct from 'guest' then raise exception 'Acción inválida';
 end if;
 return jsonb_build_object('guest',to_jsonb(g)-'codigo'-'id','links',links,
   'posts',array(select jsonb_build_array(tipo,contenido) from boda.aportes where invitado=g.id order by fecha desc));
end $function$
;
