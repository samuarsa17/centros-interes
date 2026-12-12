-- Datos de la OFERTA del colegio (año 2027, centros, docentes líderes, ofertas y grados), sin estudiantes ni cuentas.
-- Extraído el 11 dic 2026 de la copia de seguridad hecha con pg_dump después de la limpieza de datos de prueba.
-- Cargar DESPUÉS de esquema_2026-12-11.sql. Ver supabase/esquema/LEEME.md.
SET client_encoding = 'UTF8';
SET session_replication_role = replica; -- sin disparar triggers al cargar

COPY public.school_years (id, year, is_active, enrollment_opens_at, enrollment_closes_at) FROM stdin;
1	2027	t	\N	\N
\.

COPY public.interest_centers (id, name, training_line, interest_axis, description, is_active) FROM stdin;
15	Biodiversidad y Medio Ambiente	Científicos en Acción	Educación Ambiental	\N	t
16	Danza Folclórica	Expresión Franciscana	Expresión Corporal	\N	t
17	Creaciones Literarias	Expresión Franciscana	Expresión Literaria	\N	t
18	Matemáticas Recreativas	Científicos en Acción	Pensamiento Lógico Matemático	\N	t
19	Telón de los Sueños	Expresión Franciscana	Expresión Corporal	\N	t
20	Narrativas	Expresión Franciscana	Expresión Literaria	\N	t
21	Robótica	Científicos en Acción	Ciencia, Tecnología e Innovación	\N	t
22	Pintura	Expresión Franciscana	Expresión Artística	\N	t
23	Microfútbol	Expresión Franciscana	Expresión Corporal	\N	t
24	Carrusel de Fantasía	Expresión Franciscana	Expresión Artística	\N	t
25	Atelier Infantil	Expresión Franciscana	Expresión Artística	\N	t
26	Danzarte	Expresión Franciscana	Expresión Corporal	\N	t
27	Un mundo de historias mágicas	Expresión Franciscana	Expresión Literaria	\N	t
28	Leo, me divierto y aprendo	Expresión Franciscana	Expresión Literaria	\N	t
29	Tiktokiando	Científicos en Acción	Ciencia, Tecnología e Innovación	\N	t
30	Asisbot	Científicos en Acción	Ciencia, Tecnología e Innovación	\N	t
31	Miradas que transforman	Expresión Franciscana	Expresión Artística	\N	t
32	Teatro	Expresión Franciscana	Expresión Corporal	\N	t
33	Bilingüismo	Expresión Franciscana	Expresión Literaria	\N	t
34	Ambiental	Científicos en Acción	Educación Ambiental	\N	t
35	Juegos Mentales	Científicos en Acción	Pensamiento Lógico Matemático	\N	t
36	Reparación y Mantenimiento de Equipos	Científicos en Acción	Ciencia, Tecnología e Innovación	\N	t
37	Estadística, laboratorio, otros	Científicos en Acción	Educación Ambiental o Pensamiento Lógico Matemático	\N	t
\.

COPY public.teachers (id, full_name, email, is_active, auth_user_id) FROM stdin;
9	Karina	\N	t	\N
10	Rosalba	\N	t	\N
11	Fernando	\N	t	\N
12	María Fernanda Villegas Villar	\N	t	\N
13	Carlos Eduardo Claros Rozos	\N	t	\N
14	Yormary	\N	t	\N
15	Edwin	\N	t	\N
16	Doris Alba Bermúdez Jaimes	\N	t	\N
17	Ángela Ibeth López Espriella	\N	t	\N
18	Paula Andrea Chaparro Castañeda	\N	t	\N
19	Francy Liliana Duarte García	\N	t	\N
20	Luisa	\N	t	\N
21	Fabio Vargas Archila	\N	t	\N
22	Alix Rocío Duarte Suescún	\N	t	\N
23	Gabriela Poveda Díaz	\N	t	\N
24	Erica Alexandra Bermúdez Jaimes	\N	t	\N
25	Yolima del Carmen Navarro Carvajalino	\N	t	\N
26	Mónica Patricia Julio Díaz	\N	t	\N
27	Claudia Patricia Peña Oviedo	\N	t	\N
28	Yudy Andrea Corzo Orozco	\N	t	\N
\.

COPY public.center_offerings (id, school_year_id, center_id, teacher_id, capacity, is_active) FROM stdin;
13	1	15	19	35	t
14	1	16	21	35	t
15	1	17	12	35	t
16	1	18	11	35	t
17	1	19	17	35	t
18	1	20	25	35	t
19	1	21	26	35	t
21	1	23	23	35	t
22	1	24	16	35	t
23	1	25	18	35	t
24	1	26	28	35	t
25	1	27	14	35	t
26	1	28	24	35	t
27	1	26	9	35	t
28	1	19	20	35	t
29	1	29	22	35	t
30	1	30	13	35	t
32	1	31	10	35	t
35	1	34	\N	35	f
36	1	35	\N	35	f
34	1	33	\N	35	f
20	1	22	27	35	t
31	1	23	15	35	t
33	1	32	\N	35	f
38	1	37	\N	35	f
37	1	36	\N	35	f
\.

COPY public.offering_grades (id, offering_id, grade) FROM stdin;
25	13	2
26	13	3
27	14	2
28	14	3
29	15	2
30	15	3
31	16	2
32	16	3
33	17	4
34	17	5
35	18	4
36	18	5
37	19	4
38	19	5
39	20	4
40	20	5
41	21	4
42	21	5
43	22	PREJARDIN
44	22	JARDIN
45	22	TRANSICION
46	23	PREJARDIN
47	23	JARDIN
48	23	TRANSICION
49	24	PREJARDIN
50	24	JARDIN
51	24	TRANSICION
52	25	PREJARDIN
53	25	JARDIN
54	25	TRANSICION
55	26	1
56	27	1
57	28	1
58	29	6
59	29	7
60	29	8
61	29	9
62	29	10
63	29	11
64	30	6
65	30	7
66	30	8
67	30	9
68	30	10
69	30	11
70	31	6
71	31	7
72	31	8
73	31	9
74	31	10
75	31	11
76	32	6
77	32	7
78	32	8
79	32	9
80	32	10
81	32	11
82	33	6
83	33	7
84	33	8
85	34	6
86	34	7
87	34	8
88	35	6
89	35	7
90	35	8
91	36	6
92	36	7
93	36	8
94	37	9
95	37	10
96	37	11
97	38	9
98	38	10
99	38	11
\.

SELECT pg_catalog.setval('public.school_years_id_seq', 5, true);

SELECT pg_catalog.setval('public.interest_centers_id_seq', 38, true);

SELECT pg_catalog.setval('public.teachers_id_seq', 32, true);

SELECT pg_catalog.setval('public.center_offerings_id_seq', 41, true);

SELECT pg_catalog.setval('public.offering_grades_id_seq', 103, true);

SET session_replication_role = origin;
