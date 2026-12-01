/**
 * Recetas retiradas de la biblioteca (revisión «comida española de diario»).
 *
 * No se proponen en el menú, ni salen en Recetas ni en las búsquedas, pero SIGUEN EXISTIENDO
 * para que los menús ya planificados y el historial que las usan se vean igual (catalog.getRecipe).
 * Motivos: cocina exótica que no se come de forma habitual en España (curris, wok, teriyaki,
 * poke, tacos, burritos, ramen…), comida rápida al estilo estadounidense, combinaciones sin
 * sentido (ensaladas tropicales con surimi o palmito, tofu con queso tetilla, revuelto con
 * manzana…), bocadillos o wraps como comida o cena principal y duplicados de otras recetas.
 */
export const RETIRED_IDS = new Set<string>([
  // cocina asiática / india / mexicana / americana poco habitual en casa
  'wrap-pollo', 'arroz-tres-delicias', 'arroz-pollo-curry', 'fideos-gambas-pad-thai', 'pavo-curry-basmati', 'cerdo-agridulce-pina',
  'tacos-ternera-guacamole', 'chili-con-carne', 'salmon-teriyaki', 'poke-salmon', 'curry-garbanzos', 'wok-tofu-brocoli',
  'tempeh-verduras-quinoa', 'tacos-pescado-lombarda', 'pollo-tikka', 'quesadilla-pollo-champinones', 'ternera-brocoli-sesamo',
  'pollo-curry-coliflor', 'pita-falafel', 'pizza-tortilla-jamon', 'burrito-alubias', 'salteado-tofu-anacardos', 'biryani-pollo',
  'arroz-curry-rojo-gambas', 'bibimbap-ternera', 'burrito-bowl-pollo', 'ramen-miso-pollo', 'dal-lentejas-calabaza', 'chili-sin-carne',
  'falafel-bowl', 'alubias-rojas-arroz-criollo', 'hummus-bowl-pollo', 'pollo-tandoori-horno', 'pollo-limon-chino', 'pollo-teriyaki-bowl',
  'stroganoff-ternera', 'pastel-carne-coliflor', 'cochinita-tacos', 'cerdo-salteado-pak-choi', 'fish-chips-horno', 'curry-merluza-coco',
  'sushi-bowl-atun', 'gambas-cajun-arroz', 'mejillones-curry-coco', 'tofu-teriyaki-arroz', 'buddha-bowl-garbanzos', 'seitan-pimientos-arroz',
  'tempeh-burger', 'shawarma-wrap-pollo', 'tortilla-harina-garbanzo', 'sopa-miso-tofu', 'crema-coliflor-curry', 'harira-ligera',
  'lubina-asiatica-vapor', 'tacos-salmon-mango', 'atun-tataki-ensalada', 'pollo-satay-brochetas', 'pavo-curry-verde-calabacin',
  'ternera-fajitas-lechuga', 'tofu-pimientos-agridulce', 'wok-verduras-gambas-fideos', 'quesadilla-espinacas-champinones',
  'chili-alubias-rojas-ternera-95', 'frijoles-negros-arroz-platano', 'costillas-barbacoa-horno', 'alitas-horno-patatas-ketchup',
  'arroz-integral-pollo-verduras-bowl', 'ensalada-papaya-gambas-lima', 'mijo-verduras-huevo', 'wrap-pollo-cheddar-fajita',
  'costillas-cerdo-barbacoa-maiz', 'alitas-pollo-horno-ensalada', 'ternera-picada-95-chili-boniato', 'caballa-lata-arroz-integral',
  'alubias-rojas-arroz-aguacate', 'alubias-negras-burrito-bowl', 'mijo-pollo-curry', 'hamburguesa-vegetal-arroz-curry',
  'solomillo-ternera-verduras-wok', 'muslo-pollo-curry-coliflor', 'mijo-crema-verduras-tofu',
  // combinaciones sin sentido para una comida o cena normal
  'ensalada-pollo-mango', 'surimi-ensalada-aguacate-maiz', 'surimi-ensalada-arroz', 'palmito-ensalada-langostinos',
  'ensalada-berros-pomelo-gambas', 'ensalada-pomelo-pollo-aguacate', 'cottage-ensalada-pollo-frutas', 'tofu-tetilla-pimientos',
  'revuelto-patata-manzana', 'pavo-naranja-cuscus', 'pizza-coliflor-base',
  // bocadillos, wraps y sándwiches como plato principal
  'sandwich-pollo-pesto-tomate', 'wrap-salmon-aguacate', 'hamburguesa-pavo-wrap', 'pollo-fiambre-wrap-cena', 'emmental-croque-ensalada',
  // hamburguesas repetidas (se conservan las de la colección de hamburguesas)
  'hamburguesa-pollo-boniato', 'hamburguesa-pollo-calabacin', 'hamburguesa-cerdo-manzana', 'hamburguesa-cordero-berenjena',
  'hamburguesa-wagyu-ensalada', 'burger-ternera-champinon', 'hamburguesa-cheddar-bacon', 'hamburguesa-bisonte-ensalada-quinoa',
]);
