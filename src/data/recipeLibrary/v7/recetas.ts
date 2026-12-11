import { titled, type TRow } from '../build';

// Recetas nuevas (v7, revisión de Cocina): platos de diario de la cocina española que faltaban,
// con nombres claros que dicen qué es el plato. Cantidades por ración.
// [id, título, descripción, cocina, franjas, min, dificultad, raciones, etiquetas, ingredientes por ración, pasos, principal?]

const comidas: TRow[] = [
  ['v7-merluza-a-la-vasca', 'Merluza a la vasca', 'Merluza en salsa verde con almejas, guisantes, espárragos y patata', 'es', 'com', 30, 'm', 4, 'tradicional',
    'merluza 160, almejas 50, guisantes 40, esparragos 40, patata 150, ajo 4, perejil 3, aceite 10, harina 4',
    ['Cuece la patata en rodajas en agua con sal 12 minutos.', 'Dora el ajo en el aceite, añade la harina y un poco de caldo y remueve hasta que espese.', 'Añade la merluza, las almejas, los guisantes y los espárragos y cuece 6 minutos moviendo la cazuela.', 'Sirve sobre la patata con perejil picado.'], 'pescado_blanco'],
  ['v7-arroz-a-la-cubana', 'Arroz a la cubana', 'Arroz blanco con tomate frito casero, huevo a la plancha y plátano', 'es', 'com', 25, 'f', 2, 'tradicional',
    'arroz 75, tomate_frito 80, huevo 55, platano 80, aceite 8, ajo 2',
    ['Cuece el arroz con un diente de ajo 18 minutos y escúrrelo.', 'Calienta el tomate frito.', 'Haz el huevo a la plancha con poco aceite y dora el plátano en rodajas.', 'Sirve el arroz con el tomate, el huevo y el plátano.'], 'cereal'],
  ['v7-patatas-a-lo-pobre-con-huevo', 'Patatas a lo pobre con huevo', 'Patatas pochadas con cebolla y pimiento verde, con huevo a la plancha y ensalada', 'es', 'com,cen', 30, 'f', 2, 'tradicional',
    'patata 200, cebolla 50, pimiento_verde 50, huevo 55, aceite 12, lechuga 60, tomate 80',
    ['Corta la patata en láminas finas y pócha a fuego suave con la cebolla y el pimiento y el aceite, tapada, 20 minutos.', 'Haz el huevo a la plancha.', 'Sirve con la ensalada de lechuga y tomate.'], 'huevo'],
  ['v7-judias-verdes-con-jamon', 'Judías verdes con jamón y patata', 'Judías verdes rehogadas con ajo, jamón serrano y patata cocida', 'es', 'com,cen', 25, 'f', 4, 'tradicional',
    'judias_verdes 220, patata 150, jamon_serrano 25, ajo 4, aceite 10, pimenton 1',
    ['Cuece las judías y la patata troceada en agua con sal 15 minutos.', 'Dora el ajo laminado y el jamón en taquitos con el aceite y un poco de pimentón.', 'Saltea las judías y la patata escurridas en la sartén 2 minutos.'], 'verdura'],
  ['v7-lomo-al-horno-con-patatas', 'Lomo de cerdo al horno con patatas y cebolla', 'Cinta de lomo asada con patatas panaderas y cebolla', 'es', 'com', 55, 'm', 4, 'horno tradicional',
    'lomo_cerdo 140, patata 180, cebolla 60, ajo 3, aceite 10, tomillo 1',
    ['Corta las patatas y la cebolla en rodajas finas y hornéalas con el aceite a 200 °C 20 minutos.', 'Coloca el lomo salpimentado con ajo y tomillo encima y hornea 25 minutos más.', 'Deja reposar 5 minutos antes de cortar.'], 'cerdo'],
  ['v7-pollo-en-salsa-con-arroz', 'Pollo guisado en salsa con arroz', 'Contramuslos de pollo guisados con cebolla, zanahoria, tomate y laurel, con arroz', 'es', 'com', 45, 'f', 4, 'batch tradicional',
    'pollo_contramuslo 150, cebolla 60, zanahoria 50, tomate_triturado 60, arroz 50, aceite 8, ajo 3, laurel 0.5',
    ['Dora el pollo salpimentado con el aceite y resérvalo.', 'Pocha la cebolla, el ajo y la zanahoria; añade el tomate y el laurel.', 'Vuelve a poner el pollo, cubre con agua y guisa 30 minutos.', 'Sirve con el arroz cocido.'], 'pollo'],
  ['v7-ensalada-tomate-ventresca', 'Ensalada de tomate con bonito y cebolleta', 'Tomate de temporada con bonito en conserva, cebolleta, aceitunas y pan', 'es', 'com,cen', 10, 'f', 1, 'sin_coccion rapida',
    'tomate 250, bonito_lata 60, cebolleta 25, aceitunas 15, aceite 10, pan 40',
    ['Corta el tomate en gajos y la cebolleta en juliana.', 'Añade el bonito escurrido y las aceitunas.', 'Aliña con el aceite y sal y acompaña con el pan.'], 'atun'],
  ['v7-boquerones-en-vinagre-ensalada', 'Boquerones en vinagre con ensalada de patata', 'Boquerones marinados en vinagre con ajo y perejil y ensalada templada de patata', 'es', 'com,cen', 20, 'f', 2, 'tradicional',
    'boquerones 120, vinagre 15, ajo 3, perejil 3, aceite 10, patata 180, cebolleta 20',
    ['Congela los boquerones limpios 5 días antes (por el anisakis) y descongélalos.', 'Cúbrelos con el vinagre y sal 4 horas; escúrrelos y aliña con ajo, perejil y aceite.', 'Sirve con la patata cocida en rodajas y la cebolleta.'], 'pescado_azul'],
  ['v7-mejillones-al-vapor-arroz', 'Mejillones al vapor con arroz y verduras', 'Mejillones al vapor con limón y arroz salteado con pimiento y calabacín', 'es', 'com', 25, 'f', 2, 'rapida',
    'mejillones 250, limon 20, laurel 0.5, arroz 60, pimiento 50, calabacin 80, aceite 8',
    ['Cuece el arroz 18 minutos.', 'Abre los mejillones al vapor con laurel y un chorro de limón, 4 minutos.', 'Saltea el pimiento y el calabacín con el aceite e incorpora el arroz.'], 'marisco'],
  ['v7-calamares-plancha-patata', 'Calamares a la plancha con patata y ensalada', 'Calamar a la plancha con ajo y perejil, patata cocida y ensalada verde', 'es', 'com,cen', 20, 'f', 2, 'rapida',
    'calamar 180, ajo 3, perejil 3, aceite 10, patata 150, lechuga 60, tomate 60',
    ['Cuece la patata en rodajas 12 minutos.', 'Haz el calamar a la plancha muy caliente 2 minutos por lado.', 'Riégalo con aceite, ajo y perejil y sirve con la patata y la ensalada.'], 'marisco'],
  ['v7-lomo-plancha-pimientos-patata', 'Lomo de cerdo con pimientos verdes y patata', 'Filetes de lomo a la plancha con pimientos verdes salteados y patata asada', 'es', 'com', 35, 'f', 2, '',
    'lomo_cerdo 140, pimiento_verde 90, patata 170, aceite 10',
    ['Asa la patata en gajos con la mitad del aceite a 200 °C 25 minutos.', 'Saltea los pimientos con el resto del aceite y sal gruesa.', 'Haz la carne a la plancha 3 minutos por lado.'], 'cerdo'],
  ['v7-merluza-al-horno-con-patatas', 'Merluza al horno con patatas', 'Lomos de merluza al horno sobre patata, cebolla y tomate', 'es', 'com', 40, 'f', 4, 'horno',
    'merluza 170, patata 180, cebolla 50, tomate 80, aceite 10, ajo 3, perejil 3',
    ['Hornea la patata, la cebolla y el tomate en rodajas con el aceite a 200 °C 25 minutos.', 'Pon la merluza encima con ajo y perejil y hornea 10 minutos más.'], 'pescado_blanco'],
  ['v7-garbanzos-con-chorizo-ligeros', 'Garbanzos guisados con verduras y chorizo', 'Guiso de garbanzos con pimiento, zanahoria, patata y un poco de chorizo', 'es', 'com', 40, 'f', 4, 'cuchara batch tradicional',
    'garbanzos 180, chorizo 20, pimiento 40, zanahoria 40, patata 80, cebolla 30, aceite 6',
    ['Sofríe la cebolla y el pimiento con el aceite; añade el chorizo en rodajas.', 'Incorpora la zanahoria, la patata y agua y cuece 15 minutos.', 'Añade los garbanzos y cuece 10 minutos más.'], 'legumbre'],
  ['v7-pasta-con-pollo-y-verduras', 'Pasta con pollo y verduras', 'Macarrones con pollo salteado, calabacín, pimiento y tomate', 'es', 'com', 25, 'f', 2, 'rapida',
    'pasta 80, pollo 110, calabacin 80, pimiento 50, tomate_triturado 80, aceite 8, ajo 2',
    ['Cuece la pasta según el envase.', 'Saltea el pollo en dados con el aceite y el ajo; añade el calabacín y el pimiento.', 'Incorpora el tomate y cuece 5 minutos; mezcla con la pasta.'], 'pollo'],
];

const cenas: TRow[] = [
  ['v7-tortilla-de-espinacas-y-gambas', 'Tortilla de espinacas y gambas', 'Tortilla francesa de espinacas y gambas con tomate aliñado', 'es', 'cen', 15, 'f', 1, 'rapida',
    'huevo 110, espinacas 60, gambas 50, ajo 2, aceite 6, tomate 120, pan 30',
    ['Saltea el ajo, las gambas y las espinacas con la mitad del aceite.', 'Añade los huevos batidos y cuaja la tortilla.', 'Sirve con el tomate aliñado y el pan.'], 'huevo'],
  ['v7-pescadilla-plancha-verduras', 'Pescadilla a la plancha con verduras', 'Pescadilla a la plancha con calabacín, berenjena y pimiento asados', 'es', 'cen', 25, 'f', 2, 'ligera',
    'pescadilla 170, calabacin 100, berenjena 80, pimiento 60, aceite 10, limon 15, pan 30',
    ['Asa las verduras en rodajas a la plancha con la mitad del aceite.', 'Haz la pescadilla a la plancha 3 minutos por lado.', 'Riega con limón y sirve con el pan.'], 'pescado_blanco'],
  ['v7-revuelto-de-ajetes-y-champinones', 'Revuelto de champiñones, ajetes y jamón', 'Huevos revueltos con champiñones, ajetes y jamón, con pan', 'es', 'cen', 15, 'f', 1, 'rapida tradicional',
    'huevo 110, champinones 120, cebolleta 30, jamon_serrano 15, aceite 6, pan 40',
    ['Saltea la cebolleta y los champiñones laminados con el aceite.', 'Añade el jamón y los huevos batidos y remueve a fuego suave.', 'Sirve con el pan.'], 'huevo'],
  ['v7-sopa-de-verduras-con-fideos', 'Sopa de verduras con fideos y pollo', 'Sopa de caldo de pollo con verduras picadas, fideos finos y pollo desmigado', 'es', 'cen', 30, 'f', 4, 'cuchara ligera',
    'caldo_pollo 350, zanahoria 40, puerro 40, apio 20, pasta 25, pollo 60, aceite 4',
    ['Rehoga la verdura picada con el aceite.', 'Añade el caldo y cuece 15 minutos.', 'Incorpora los fideos y el pollo cocido desmigado y cuece 5 minutos.'], 'pollo'],
  ['v7-salmon-plancha-esparragos', 'Salmón a la plancha con espárragos y patata', 'Salmón a la plancha con espárragos trigueros y patata cocida', 'es', 'cen', 20, 'f', 1, 'rapida',
    'salmon 130, esparragos 120, patata 100, aceite 6, limon 10',
    ['Cuece la patata 12 minutos.', 'Haz los espárragos a la plancha con la mitad del aceite.', 'Haz el salmón a la plancha 3 minutos por lado y riégalo con limón.'], 'pescado_azul'],
  ['v7-ensalada-templada-garbanzos-bacalao', 'Ensalada templada de garbanzos y bacalao', 'Garbanzos con bacalao desalado, pimiento asado, cebolleta y aceitunas', 'es', 'cen,com', 15, 'f', 2, 'rapida',
    'garbanzos 140, bacalao_desalado 80, piquillos 50, cebolleta 20, aceitunas 10, aceite 10, vinagre 4',
    ['Saltea el bacalao desmigado 2 minutos.', 'Mezcla con los garbanzos templados, los pimientos en tiras y la cebolleta.', 'Aliña con el aceite, el vinagre y las aceitunas.'], 'legumbre'],
  ['v7-pollo-plancha-pisto', 'Pechuga de pollo con pisto', 'Pechuga de pollo a la plancha con pisto de calabacín, pimiento y tomate', 'es', 'cen', 30, 'f', 2, 'batch',
    'pollo 140, calabacin 120, pimiento 60, cebolla 40, tomate_triturado 80, aceite 10',
    ['Pocha la cebolla y el pimiento con el aceite, añade el calabacín y luego el tomate; cuece 15 minutos.', 'Haz la pechuga a la plancha.', 'Sírvela con el pisto.'], 'pollo'],
  ['v7-coliflor-con-bechamel-ligera', 'Coliflor gratinada con jamón', 'Coliflor cocida gratinada con bechamel ligera, jamón cocido y queso', 'es', 'cen', 35, 'f', 4, 'horno',
    'coliflor 250, bechamel 60, jamon_cocido 30, queso_rallado 15',
    ['Cuece la coliflor en ramilletes 8 minutos y escúrrela bien.', 'Ponla en una fuente con el jamón, cubre con la bechamel y el queso.', 'Gratina a 220 °C 10 minutos.'], 'verdura'],
];

const desayunos: TRow[] = [
  ['v7-tostada-aceite-tomate-queso', 'Tostada con tomate y queso fresco', 'Tostada de pan con tomate rallado, aceite y queso fresco, con café con leche', 'es', 'des', 5, 'f', 1, 'rapida',
    'pan 60, tomate 50, aceite 5, queso_fresco 50, leche 200, cafe 50',
    ['Tuesta el pan y ralla el tomate encima.', 'Añade el aceite y el queso fresco en lonchas.', 'Acompaña con el café con leche.'], 'lacteo'],
  ['v7-yogur-avena-manzana', 'Yogur con avena, manzana y canela', 'Yogur natural con copos de avena, manzana troceada, canela y nueces', 'es', 'des,mer', 5, 'f', 1, 'rapida sin_coccion',
    'yogur 200, avena 30, manzana 120, canela 1, nueces 10',
    ['Pon el yogur en un bol.', 'Añade la avena, la manzana troceada y la canela.', 'Termina con las nueces.'], 'lacteo'],
  ['v7-bocadillo-tortilla-patata', 'Bocadillo de tortilla de patata', 'Pan con tortilla de patata y tomate, con zumo de naranja', 'es', 'des', 5, 'f', 1, 'tradicional',
    'pan 70, huevo 55, patata 70, aceite 6, tomate 40, naranja 150',
    ['Usa una porción de tortilla de patata hecha (o cuájala con la patata pochada y el huevo).', 'Abre el pan, frota el tomate y pon la tortilla.', 'Acompaña con la naranja.'], 'huevo'],
  ['v7-tostada-aguacate-tomate-huevo', 'Tostada de aguacate, tomate y huevo', 'Tostada integral con aguacate, tomate y huevo a la plancha', 'es', 'des', 10, 'f', 1, 'rapida',
    'pan_integral 60, aguacate 50, tomate 60, huevo 55, aceite 3',
    ['Tuesta el pan y unta el aguacate.', 'Añade el tomate en rodajas.', 'Pon encima el huevo a la plancha.'], 'huevo'],
  ['v7-leche-con-cereales-y-fruta', 'Leche con copos de avena y fruta', 'Leche con copos de avena, plátano y fresas', 'es', 'des', 3, 'f', 1, 'rapida sin_coccion',
    'leche 220, avena 40, platano 80, fresas 80',
    ['Pon la avena en un bol con la leche.', 'Añade la fruta troceada.'], 'cereal'],
];

const meriendas: TRow[] = [
  ['v7-bocadillito-queso-tomate', 'Bocadillito de queso y tomate', 'Panecillo con queso tierno, tomate y aceite', 'es', 'mer,mm', 5, 'f', 1, 'rapida',
    'pan 40, queso_tierno 25, tomate 40, aceite 3',
    ['Abre el pan y frota el tomate.', 'Añade el aceite y el queso en lonchas.'], 'lacteo'],
  ['v7-fruta-con-yogur-y-nueces', 'Fruta de temporada con yogur', 'Una pieza de fruta troceada con yogur natural y nueces', 'es', 'mer,mm', 5, 'f', 1, 'rapida sin_coccion',
    'yogur 125, pera 120, nueces 10',
    ['Trocea la fruta.', 'Sírvela con el yogur y las nueces.'], 'fruta'],
  ['v7-tostada-aceite-jamon', 'Media tostada con jamón', 'Media tostada con tomate, aceite y jamón serrano', 'es', 'mer,mm', 5, 'f', 1, 'rapida tradicional',
    'pan 35, tomate 30, aceite 4, jamon_serrano 15',
    ['Tuesta el pan y ralla el tomate.', 'Añade el aceite y el jamón.'], 'cereal'],
  ['v7-batido-platano-leche', 'Batido de plátano y leche', 'Batido de leche con plátano y canela', 'es', 'mer,mm', 3, 'f', 1, 'rapida sin_coccion',
    'leche 200, platano 100, canela 1',
    ['Tritura la leche con el plátano y la canela.'], 'lacteo'],
];

const postres: TRow[] = [
  ['v7-naranja-con-canela', 'Naranja con canela', 'Naranja en rodajas con canela y un hilo de miel', 'es', 'mer', 3, 'f', 1, 'rapida sin_coccion dulce',
    'naranja 180, canela 1, miel 4',
    ['Pela la naranja y córtala en rodajas.', 'Espolvorea la canela y añade la miel.'], 'fruta'],
  ['v7-arroz-con-leche-ligero', 'Arroz con leche ligero', 'Arroz con leche semidesnatada, canela y piel de limón, con poco azúcar', 'es', 'mer', 40, 'f', 4, 'dulce tradicional',
    'arroz 20, leche 150, azucar 6, canela 1, limon 3',
    ['Cuece el arroz en la leche con la canela y la piel de limón a fuego suave 35 minutos, removiendo.', 'Añade el azúcar al final.', 'Sirve frío con canela.'], 'lacteo'],
];

export const COMIDAS_V7 = titled('comida', comidas);
export const CENAS_V7 = titled('cena', cenas);
export const DESAYUNOS_V7 = titled('desayuno', desayunos);
export const MERIENDAS_V7 = titled('merienda', meriendas);
export const POSTRES_V7 = titled('postre', postres);
