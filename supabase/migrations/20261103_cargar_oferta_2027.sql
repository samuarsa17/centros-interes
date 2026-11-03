-- =====================================================================
-- Carga de la oferta real de Centros de Interés para el año 2027
-- y lista cerrada de grados.
-- NO se ejecuta sola: revisar y aprobar antes de aplicarla.
-- Generado a partir de src/data/ofertaInicial.ts (misma fuente que la interfaz).
-- =====================================================================

begin;

-- 1. Lista cerrada de grados (evita "4", "4°" y "Cuarto" como valores distintos).
--    Los datos de prueba actuales usan '4' y '5', que cumplen la regla.
alter table public.students
  add constraint students_grade_valido check (grade in ('PREJARDIN', 'JARDIN', 'TRANSICION', '1', '2', '3', '4', '5', '6', '7', '8', '9', '10', '11'));
alter table public.offering_grades
  add constraint offering_grades_grade_valido check (grade in ('PREJARDIN', 'JARDIN', 'TRANSICION', '1', '2', '3', '4', '5', '6', '7', '8', '9', '10', '11'));

-- 2. Docentes (solo los que aún no existan con el mismo nombre).
insert into public.teachers (full_name)
select v.nombre from (values
  ('Francy Liliana Duarte García'),
  ('Fabio Vargas Archila'),
  ('María Fernanda Villegas Villar'),
  ('Fernando'),
  ('Ángela Ibeth López Espriella'),
  ('Yolima del Carmen Navarro Carvajalino'),
  ('Mónica Patricia Julio Díaz'),
  ('Claudia Patricia Peña Oviedo'),
  ('Gabriela Poveda Díaz'),
  ('Doris Alba Bermúdez Jaimes'),
  ('Paula Andrea Chaparro Castañeda'),
  ('Yudy Andrea Corzo Orozco'),
  ('Yormary'),
  ('Erica Alexandra Bermúdez Jaimes'),
  ('Karina'),
  ('Luisa'),
  ('Alix Rocío Duarte Suescún'),
  ('Carlos Eduardo Claros Rozos'),
  ('Edwin'),
  ('Rosalba')
) as v(nombre)
where not exists (select 1 from public.teachers t where t.full_name = v.nombre);

-- 3. Centros de Interés (catálogo; un mismo centro puede ofrecerse con varios docentes).
insert into public.interest_centers (name, training_line, interest_axis)
values
  ('Biodiversidad y Medio Ambiente', 'Científicos en Acción', 'Educación Ambiental'),
  ('Danza Folclórica', 'Expresión Franciscana', 'Expresión Corporal'),
  ('Creaciones Literarias', 'Expresión Franciscana', 'Expresión Literaria'),
  ('Matemáticas Recreativas', 'Científicos en Acción', 'Pensamiento Lógico Matemático'),
  ('Telón de los Sueños', 'Expresión Franciscana', 'Expresión Corporal'),
  ('Narrativas', 'Expresión Franciscana', 'Expresión Literaria'),
  ('Robótica', 'Científicos en Acción', 'Ciencia, Tecnología e Innovación'),
  ('Pintura', 'Expresión Franciscana', 'Expresión Artística'),
  ('Microfútbol', 'Expresión Franciscana', 'Expresión Corporal'),
  ('Carrusel de Fantasía', 'Expresión Franciscana', 'Expresión Artística'),
  ('Atelier Infantil', 'Expresión Franciscana', 'Expresión Artística'),
  ('Danzarte', 'Expresión Franciscana', 'Expresión Corporal'),
  ('Un mundo de historias mágicas', 'Expresión Franciscana', 'Expresión Literaria'),
  ('Leo, me divierto y aprendo', 'Expresión Franciscana', 'Expresión Literaria'),
  ('Tiktokiando', 'Científicos en Acción', 'Ciencia, Tecnología e Innovación'),
  ('Asisbot', 'Científicos en Acción', 'Ciencia, Tecnología e Innovación'),
  ('Miradas que transforman', 'Expresión Franciscana', 'Expresión Artística'),
  ('Teatro', 'Expresión Franciscana', 'Expresión Corporal'),
  ('Bilingüismo', 'Expresión Franciscana', 'Expresión Literaria'),
  ('Ambiental', 'Científicos en Acción', 'Educación Ambiental'),
  ('Juegos Mentales', 'Científicos en Acción', 'Pensamiento Lógico Matemático'),
  ('Reparación y Mantenimiento de Equipos', 'Científicos en Acción', 'Ciencia, Tecnología e Innovación'),
  ('Estadística, laboratorio, otros', 'Científicos en Acción', 'Educación Ambiental o Pensamiento Lógico Matemático')
on conflict (name) do nothing;

-- 4. Ofertas del año 2027 con su docente, cupo de 35 y grados autorizados.
--    Las "por definir" quedan SIN docente e INACTIVAS, para que ningún estudiante pueda elegirlas
--    hasta que coordinación las complete (el trigger de preferencias rechaza ofertas inactivas).

with oferta as (
  insert into public.center_offerings (school_year_id, center_id, teacher_id, capacity, is_active)
  select y.id, c.id, (select id from public.teachers where full_name = 'Francy Liliana Duarte García' limit 1), 35, true
  from public.school_years y, public.interest_centers c
  where y.year = 2027 and c.name = 'Biodiversidad y Medio Ambiente'
  returning id
)
insert into public.offering_grades (offering_id, grade)
select oferta.id, g from oferta, unnest(array['2', '3']) as g;

with oferta as (
  insert into public.center_offerings (school_year_id, center_id, teacher_id, capacity, is_active)
  select y.id, c.id, (select id from public.teachers where full_name = 'Fabio Vargas Archila' limit 1), 35, true
  from public.school_years y, public.interest_centers c
  where y.year = 2027 and c.name = 'Danza Folclórica'
  returning id
)
insert into public.offering_grades (offering_id, grade)
select oferta.id, g from oferta, unnest(array['2', '3']) as g;

with oferta as (
  insert into public.center_offerings (school_year_id, center_id, teacher_id, capacity, is_active)
  select y.id, c.id, (select id from public.teachers where full_name = 'María Fernanda Villegas Villar' limit 1), 35, true
  from public.school_years y, public.interest_centers c
  where y.year = 2027 and c.name = 'Creaciones Literarias'
  returning id
)
insert into public.offering_grades (offering_id, grade)
select oferta.id, g from oferta, unnest(array['2', '3']) as g;

with oferta as (
  insert into public.center_offerings (school_year_id, center_id, teacher_id, capacity, is_active)
  select y.id, c.id, (select id from public.teachers where full_name = 'Fernando' limit 1), 35, true
  from public.school_years y, public.interest_centers c
  where y.year = 2027 and c.name = 'Matemáticas Recreativas'
  returning id
)
insert into public.offering_grades (offering_id, grade)
select oferta.id, g from oferta, unnest(array['2', '3']) as g;

with oferta as (
  insert into public.center_offerings (school_year_id, center_id, teacher_id, capacity, is_active)
  select y.id, c.id, (select id from public.teachers where full_name = 'Ángela Ibeth López Espriella' limit 1), 35, true
  from public.school_years y, public.interest_centers c
  where y.year = 2027 and c.name = 'Telón de los Sueños'
  returning id
)
insert into public.offering_grades (offering_id, grade)
select oferta.id, g from oferta, unnest(array['4', '5']) as g;

with oferta as (
  insert into public.center_offerings (school_year_id, center_id, teacher_id, capacity, is_active)
  select y.id, c.id, (select id from public.teachers where full_name = 'Yolima del Carmen Navarro Carvajalino' limit 1), 35, true
  from public.school_years y, public.interest_centers c
  where y.year = 2027 and c.name = 'Narrativas'
  returning id
)
insert into public.offering_grades (offering_id, grade)
select oferta.id, g from oferta, unnest(array['4', '5']) as g;

with oferta as (
  insert into public.center_offerings (school_year_id, center_id, teacher_id, capacity, is_active)
  select y.id, c.id, (select id from public.teachers where full_name = 'Mónica Patricia Julio Díaz' limit 1), 35, true
  from public.school_years y, public.interest_centers c
  where y.year = 2027 and c.name = 'Robótica'
  returning id
)
insert into public.offering_grades (offering_id, grade)
select oferta.id, g from oferta, unnest(array['4', '5']) as g;

with oferta as (
  insert into public.center_offerings (school_year_id, center_id, teacher_id, capacity, is_active)
  select y.id, c.id, (select id from public.teachers where full_name = 'Claudia Patricia Peña Oviedo' limit 1), 35, true
  from public.school_years y, public.interest_centers c
  where y.year = 2027 and c.name = 'Pintura'
  returning id
)
insert into public.offering_grades (offering_id, grade)
select oferta.id, g from oferta, unnest(array['4', '5']) as g;

with oferta as (
  insert into public.center_offerings (school_year_id, center_id, teacher_id, capacity, is_active)
  select y.id, c.id, (select id from public.teachers where full_name = 'Gabriela Poveda Díaz' limit 1), 35, true
  from public.school_years y, public.interest_centers c
  where y.year = 2027 and c.name = 'Microfútbol'
  returning id
)
insert into public.offering_grades (offering_id, grade)
select oferta.id, g from oferta, unnest(array['4', '5']) as g;

with oferta as (
  insert into public.center_offerings (school_year_id, center_id, teacher_id, capacity, is_active)
  select y.id, c.id, (select id from public.teachers where full_name = 'Doris Alba Bermúdez Jaimes' limit 1), 35, true
  from public.school_years y, public.interest_centers c
  where y.year = 2027 and c.name = 'Carrusel de Fantasía'
  returning id
)
insert into public.offering_grades (offering_id, grade)
select oferta.id, g from oferta, unnest(array['PREJARDIN', 'JARDIN', 'TRANSICION']) as g;

with oferta as (
  insert into public.center_offerings (school_year_id, center_id, teacher_id, capacity, is_active)
  select y.id, c.id, (select id from public.teachers where full_name = 'Paula Andrea Chaparro Castañeda' limit 1), 35, true
  from public.school_years y, public.interest_centers c
  where y.year = 2027 and c.name = 'Atelier Infantil'
  returning id
)
insert into public.offering_grades (offering_id, grade)
select oferta.id, g from oferta, unnest(array['PREJARDIN', 'JARDIN', 'TRANSICION']) as g;

with oferta as (
  insert into public.center_offerings (school_year_id, center_id, teacher_id, capacity, is_active)
  select y.id, c.id, (select id from public.teachers where full_name = 'Yudy Andrea Corzo Orozco' limit 1), 35, true
  from public.school_years y, public.interest_centers c
  where y.year = 2027 and c.name = 'Danzarte'
  returning id
)
insert into public.offering_grades (offering_id, grade)
select oferta.id, g from oferta, unnest(array['PREJARDIN', 'JARDIN', 'TRANSICION']) as g;

with oferta as (
  insert into public.center_offerings (school_year_id, center_id, teacher_id, capacity, is_active)
  select y.id, c.id, (select id from public.teachers where full_name = 'Yormary' limit 1), 35, true
  from public.school_years y, public.interest_centers c
  where y.year = 2027 and c.name = 'Un mundo de historias mágicas'
  returning id
)
insert into public.offering_grades (offering_id, grade)
select oferta.id, g from oferta, unnest(array['PREJARDIN', 'JARDIN', 'TRANSICION']) as g;

with oferta as (
  insert into public.center_offerings (school_year_id, center_id, teacher_id, capacity, is_active)
  select y.id, c.id, (select id from public.teachers where full_name = 'Erica Alexandra Bermúdez Jaimes' limit 1), 35, true
  from public.school_years y, public.interest_centers c
  where y.year = 2027 and c.name = 'Leo, me divierto y aprendo'
  returning id
)
insert into public.offering_grades (offering_id, grade)
select oferta.id, g from oferta, unnest(array['1']) as g;

with oferta as (
  insert into public.center_offerings (school_year_id, center_id, teacher_id, capacity, is_active)
  select y.id, c.id, (select id from public.teachers where full_name = 'Karina' limit 1), 35, true
  from public.school_years y, public.interest_centers c
  where y.year = 2027 and c.name = 'Danzarte'
  returning id
)
insert into public.offering_grades (offering_id, grade)
select oferta.id, g from oferta, unnest(array['1']) as g;

with oferta as (
  insert into public.center_offerings (school_year_id, center_id, teacher_id, capacity, is_active)
  select y.id, c.id, (select id from public.teachers where full_name = 'Luisa' limit 1), 35, true
  from public.school_years y, public.interest_centers c
  where y.year = 2027 and c.name = 'Telón de los Sueños'
  returning id
)
insert into public.offering_grades (offering_id, grade)
select oferta.id, g from oferta, unnest(array['1']) as g;

with oferta as (
  insert into public.center_offerings (school_year_id, center_id, teacher_id, capacity, is_active)
  select y.id, c.id, (select id from public.teachers where full_name = 'Alix Rocío Duarte Suescún' limit 1), 35, true
  from public.school_years y, public.interest_centers c
  where y.year = 2027 and c.name = 'Tiktokiando'
  returning id
)
insert into public.offering_grades (offering_id, grade)
select oferta.id, g from oferta, unnest(array['6', '7', '8', '9', '10', '11']) as g;

with oferta as (
  insert into public.center_offerings (school_year_id, center_id, teacher_id, capacity, is_active)
  select y.id, c.id, (select id from public.teachers where full_name = 'Carlos Eduardo Claros Rozos' limit 1), 35, true
  from public.school_years y, public.interest_centers c
  where y.year = 2027 and c.name = 'Asisbot'
  returning id
)
insert into public.offering_grades (offering_id, grade)
select oferta.id, g from oferta, unnest(array['6', '7', '8', '9', '10', '11']) as g;

with oferta as (
  insert into public.center_offerings (school_year_id, center_id, teacher_id, capacity, is_active)
  select y.id, c.id, (select id from public.teachers where full_name = 'Edwin' limit 1), 35, true
  from public.school_years y, public.interest_centers c
  where y.year = 2027 and c.name = 'Microfútbol'
  returning id
)
insert into public.offering_grades (offering_id, grade)
select oferta.id, g from oferta, unnest(array['6', '7', '8', '9', '10', '11']) as g;

with oferta as (
  insert into public.center_offerings (school_year_id, center_id, teacher_id, capacity, is_active)
  select y.id, c.id, (select id from public.teachers where full_name = 'Rosalba' limit 1), 35, true
  from public.school_years y, public.interest_centers c
  where y.year = 2027 and c.name = 'Miradas que transforman'
  returning id
)
insert into public.offering_grades (offering_id, grade)
select oferta.id, g from oferta, unnest(array['6', '7', '8', '9', '10', '11']) as g;

with oferta as (
  insert into public.center_offerings (school_year_id, center_id, teacher_id, capacity, is_active)
  select y.id, c.id, null, 35, false
  from public.school_years y, public.interest_centers c
  where y.year = 2027 and c.name = 'Teatro'
  returning id
)
insert into public.offering_grades (offering_id, grade)
select oferta.id, g from oferta, unnest(array['6', '7', '8']) as g;

with oferta as (
  insert into public.center_offerings (school_year_id, center_id, teacher_id, capacity, is_active)
  select y.id, c.id, null, 35, false
  from public.school_years y, public.interest_centers c
  where y.year = 2027 and c.name = 'Bilingüismo'
  returning id
)
insert into public.offering_grades (offering_id, grade)
select oferta.id, g from oferta, unnest(array['6', '7', '8']) as g;

with oferta as (
  insert into public.center_offerings (school_year_id, center_id, teacher_id, capacity, is_active)
  select y.id, c.id, null, 35, false
  from public.school_years y, public.interest_centers c
  where y.year = 2027 and c.name = 'Ambiental'
  returning id
)
insert into public.offering_grades (offering_id, grade)
select oferta.id, g from oferta, unnest(array['6', '7', '8']) as g;

with oferta as (
  insert into public.center_offerings (school_year_id, center_id, teacher_id, capacity, is_active)
  select y.id, c.id, null, 35, false
  from public.school_years y, public.interest_centers c
  where y.year = 2027 and c.name = 'Juegos Mentales'
  returning id
)
insert into public.offering_grades (offering_id, grade)
select oferta.id, g from oferta, unnest(array['6', '7', '8']) as g;

with oferta as (
  insert into public.center_offerings (school_year_id, center_id, teacher_id, capacity, is_active)
  select y.id, c.id, null, 35, false
  from public.school_years y, public.interest_centers c
  where y.year = 2027 and c.name = 'Reparación y Mantenimiento de Equipos'
  returning id
)
insert into public.offering_grades (offering_id, grade)
select oferta.id, g from oferta, unnest(array['9', '10', '11']) as g;

with oferta as (
  insert into public.center_offerings (school_year_id, center_id, teacher_id, capacity, is_active)
  select y.id, c.id, null, 35, false
  from public.school_years y, public.interest_centers c
  where y.year = 2027 and c.name = 'Estadística, laboratorio, otros'
  returning id
)
insert into public.offering_grades (offering_id, grade)
select oferta.id, g from oferta, unnest(array['9', '10', '11']) as g;

commit;
