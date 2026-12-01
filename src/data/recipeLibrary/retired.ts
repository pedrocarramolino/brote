import type { MealSlot } from '../../types';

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
  // --- segunda revisión: todas las franjas ---
  // desayunos que no son de aquí o son raros a esa hora
  'tofu-revuelto', 'revuelto-tofu-curcuma-tostada', 'burrito-desayuno', 'quesadilla-jamon-queso', 'huevos-rancheros', 'arepa-pollo-aguacate',
  'arepa-queso-huevo', 'shakshuka', 'huevos-turcos-yogur', 'tostada-japonesa-tamago', 'congee-pollo-jengibre', 'porridge-salado-huevo-espinacas',
  'huevos-benedictinos-ligeros', 'bagel-salmon-queso', 'crepes-trigo-sarraceno-jamon-huevo', 'gofres-salados-espinacas', 'revuelto-huevo-bacon-espinacas',
  'huevos-plancha-bacon-tomate', 'tostada-cheddar-huevo-bacon', 'crepe-ricotta-espinacas', 'crepes-jamon-champinones', 'bol-quinoa-leche-canela',
  'porridge-quinoa-manzana', 'gachas-mijo-bebida-arroz', 'chia-pudding-frambuesa-cacao', 'pudin-chia-mango', 'bol-salado-requeson',
  'tostadas-maiz-requeson-mango', 'bol-yogur-desnatado-papaya-lima', 'batido-verde-kefir', 'overnight-tiramisu', 'tosta-cottage-aguacate-huevo-codorniz',
  'huevos-codorniz-tostada-aguacate', 'tortitas-arce-arandanos', 'tortitas-boniato-canela', 'gofres-avena-kiwi', 'tosta-queso-untar-salmon-pepino',
  'tostada-salmon-queso-crema-alcaparras', 'yogur-griego-entero-papaya-coco', 'smoothie-bowl-bebida-coco-mango', 'porridge-leche-entera-coco-fresco', 'yogur-soja-pina',
  // almuerzos (media mañana), meriendas y picoteo raros
  'edamame-sesamo', 'edamame-lima-sal', 'edamame-wasabi', 'palitos-surimi-pepino', 'nachos-guacamole', 'nachos-cheddar-horno', 'quesadilla-dulce-platano-canela',
  'wrap-dulce-fresa-crema-cacahuete', 'sandwich-cacahuete-manzana', 'tostada-tahini-platano-sesamo', 'papaya-lima-coco', 'papaya-lima-almendras', 'kefir-coco-fresco',
  'macadamia-orejones', 'macadamias-orejones', 'chips-kale', 'pipas-calabaza-tostadas', 'garbanzos-crujientes-curry', 'palomitas-pipas-calabaza-curry',
  'palitos-pepino-tajin', 'chips-col-bruselas-parmesano', 'rabanitos-queso-batido', 'berros-cottage-tortita', 'palitos-zanahoria-crema-cacahuete',
  'pavo-rollitos-pepinillo', 'bolitas-coco-anacardo', 'datiles-rellenos-cacahuete', 'pipas-calabaza-pomelo', 'bebida-coco-pina', 'batido-bebida-coco-pina',
  'smoothie-verde-pera', 'batido-verde-bebida-almendra', 'pita-surimi-yogur', 'surimi-palitos-mayo-light', 'tortitas-maiz-queso-crema-salmon', 'huevo-mandarina',
  'hummus-remolacha', 'palitos-pan-hummus-remolacha', 'sandwich-cheddar-manzana', 'guacamole-crudites', 'smoothie-papaya-kefir', 'zamburinas-plancha-limon',
  'bocadillito-salchichon', 'crackers-semillas', 'wrap-pollo-fiambre-guacamole',
  // comidas: cocina asiática o mexicana, bowls, gourmet raro y duplicados
  'arroz-tofu', 'ternera-arroz', 'fajitas-pollo', 'pollo-power-bowl', 'coles-bruselas-pollo-arroz', 'vieiras-pure-coliflor', 'gruyere-quiche-espinacas',
  'burger-bisonte-aguacate', 'burger-atun-sesamo', 'burger-quinoa-alubias', 'pasta-cuatro-quesos-ligera', 'risotto-provolone-setas', 'risotto-setas-queso-tierno',
  'lasana-bechamel-espinacas-ricotta', 'gnocchi-tomate-mozzarella-horno', 'atun-aceite-pasta-fria', 'pasta-huevo-boloñesa-ligera', 'pollo-fiambre-ensalada-pasta',
  'portobello-relleno-quinoa-feta', 'quinoa-feta-garbanzos-bowl',
  // cenas
  'bowl-tofu', 'ensalada-quinoa-pollo-aguacate', 'seitan-ajillo', 'gnocchi-tofu-pesto-vegano', 'plato-hummus-crudites', 'garbanzos-secos-hummus-plato',
  'solomillo-pavo-mostaza-miel', 'wrap-pavo-hummus', 'sopa-tomate-albahaca-mozzarella',
  // postres
  'mousse-tofu-chocolate', 'pudin-chia-cacao', 'brownie-alubias-cacao', 'arroz-con-leche-bebida-coco', 'papaya-yogur-coco-lima',
]);

/**
 * Franjas corregidas: bocadillos contundentes y tostas de pescado no son un desayuno habitual en
 * España, pero sí un almuerzo de media mañana (y algunos, una cena informal).
 */
export const SLOT_OVERRIDE: Record<string, MealSlot[]> = {
  'bocadillo-lomo-pimientos': ['mediamanana'], 'bocadillo-atun-piquillos': ['mediamanana'], 'bocadillo-calamares-ligero': ['mediamanana'],
  'bocadillo-tortilla-chorizo-pimiento': ['mediamanana'], 'bocadillo-lacon-pimenton': ['mediamanana'], 'tosta-sardinas-tomate': ['mediamanana'],
  'tosta-tomate-anchoa-boquerones': ['mediamanana'], 'pan-tomate-sardinas-lata': ['mediamanana'], 'tostada-anchoas-tomate-aceite': ['mediamanana'],
  'tostada-bonito-piquillos-des': ['mediamanana'], 'tostada-lacon-pimenton-huevo': ['mediamanana'],
};
