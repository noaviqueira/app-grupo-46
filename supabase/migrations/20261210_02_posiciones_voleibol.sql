-- La app es solo para jugadores de voleibol: la posición debe ser de vóley
update deportista set posicion = 'receptor' where dni = '12345678A';
update deportista set posicion = 'líbero' where dni = '87654321B';
update deportista set posicion = null where posicion not in ('colocador','opuesto','central','receptor','líbero');
alter table deportista add constraint deportista_posicion_voley
  check (posicion in ('colocador','opuesto','central','receptor','líbero'));
