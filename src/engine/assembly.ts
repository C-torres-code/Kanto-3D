// Guía de armado paso a paso por mueble, generada desde sus piezas.
import { hingesForDoor } from './geometry';
import type { CabinetModule, Part } from './types';

export interface AssemblyStep { title: string; detail: string }

export function assemblySteps(m: CabinetModule, parts: Part[]): AssemblyStep[] {
  if (m.kind === 'electro') return [];
  const n = (role: Part['role']) => parts.filter((p) => p.role === role).length;
  const doors = parts.filter((p) => p.role === 'puerta');
  const drawers = n('frente_cajon');
  const steps: AssemblyStep[] = [];
  const top = m.kind === 'bajo' ? 'los travesaños' : 'el techo';
  if (m.corner) {
    steps.push({ title: 'Arma el cuerpo en L', detail: 'El piso, el techo y los entrepaños van en una sola pieza en L cada uno: corta el rectángulo completo que dice la lista de cortes y quítale el sobrante de la esquina (o córtale el frente en diagonal o curvo si así va). Atornilla el lateral del extremo y el de la punta de la L al piso y al techo con 4 tornillos de 4×50 mm por unión.' });
  } else steps.push({ title: 'Arma la caja', detail: `Los 2 laterales van parados sobre el piso y debajo de ${top} (piso y ${top} van de lado a lado, por fuera). Atornilla desde abajo del piso y desde arriba de ${top} hacia los laterales, con 4 tornillos de 4×50 mm por unión (pre-perfora con broca de 3 mm para no reventar el canto).` });
  if (parts.some((p) => /Marco a la pared/.test(p.name))) steps.push({ title: 'Empotrado: marcos y listones a la pared', detail: 'Mide el hueco de pared a pared arriba, al medio y abajo, y trabaja con la medida menor (deja unos 5 mm de holgura por lado). Contra la pared no va lateral: atornilla los listones de apoyo a la pared con chazos de 1/4" cada 40 cm, apoya ahí el techo (y el piso del maletero), y fija el marco angosto al frente, a plomo: en él van las bisagras. Si la pared está torcida, cepilla o escribe el marco contra ella.' });
  if (parts.some((p) => /Travesaño del piso/.test(p.name))) steps.push({ title: 'Sin piso: travesaño para los rieles', detail: 'El mueble no lleva piso: laterales, marcos y divisores bajan hasta la base. Atornilla el travesaño del piso al frente, a nivel y de lado a lado (fíjalo al piso de la casa o al zócalo), y sobre él instala el riel de abajo de las corredizas.' });
  if (parts.some((p) => /Listón de carga|Tabla para los rieles/.test(p.name))) steps.push({ title: 'Empotrado: listones de carga y tabla para rieles', detail: 'Del lado de la pared no va lateral. Marca a nivel la altura de cada entrepaño y atornilla el listón de carga a la pared, justo debajo (chazos de 1/4" cada 30 a 40 cm); el entrepaño llega hasta la pared y tiene un destaje al frente para el marco. Donde van cajones, atornilla a la pared la tabla del alto de los cajones, a plomo y paralela al divisor, y ahí instala los rieles.' });
  if (m.trunk?.mode === 'partido') steps.push({ title: 'Maletero partido', detail: 'Los laterales y marcos del cuerpo llegan hasta el techo del cuerpo, que va de lado a lado y queda como piso del maletero. Encima, atornilla los marcos o laterales del maletero (en línea con los de abajo), los divisores y el techo del maletero.' });
  else if (m.trunk?.mode === 'frente') steps.push({ title: 'Maletero de solo frente', detail: 'Sobre el techo del cuerpo (piso del maletero) atornilla los marcos de los lados a la pared, a plomo con los de abajo. Pon el travesaño del frente encima de ellos, de lado a lado, y los travesaños del medio entre el piso del maletero y el travesaño, repartidos a la misma distancia. Si lleva puertas, van en los marcos y travesaños del medio.' });
  else if (m.trunk) steps.push({ title: m.trunk.mode === 'aparte' ? 'Maletero aparte' : m.trunk.mode === 'caja' ? 'Maletero en caja completa' : 'Maletero corrido', detail: m.trunk.mode === 'aparte' || m.trunk.mode === 'caja'
    ? 'Arma el maletero como una caja aparte (piso, laterales o marcos, techo y divisores) y súbelo encima del cuerpo de abajo; únelos con 4 tornillos de 4×30 mm desde adentro del maletero hacia el techo del cuerpo.'
    : 'Los laterales suben hasta el techo del maletero. El techo del cuerpo queda como piso del maletero: va entre los laterales, a la altura marcada. Pon los divisores del maletero en línea con los de abajo para que el piso y el techo no se comben.' });
  if (parts.some((p) => p.cutouts?.length)) steps.push({ title: 'Destajes', detail: 'Antes de armar, corta los destajes marcados en la lista de cortes (en divisores, pisos, techos o entrepaños): por ahí pasan los travesaños o la columna de la pared.' });
  if (n('divisor') || n('estante_fijo')) steps.push({ title: 'Divisores y estantes fijos', detail: `Instala ${n('divisor') ? `${n('divisor')} divisor(es)` : ''}${n('divisor') && n('estante_fijo') ? ' y ' : ''}${n('estante_fijo') ? `${n('estante_fijo')} estante(s) fijo(s)` : ''} con 4 tornillos por lado, siguiendo el frente con medidas.` });
  steps.push(m.back === 'sin'
    ? { title: 'Escuadra', detail: 'Mide las dos diagonales de la caja: deben ser iguales. Este mueble no lleva fondo: asegura la escuadra con los travesaños o con escuadras metálicas.' }
    : parts.some((p) => p.name === 'Fondo en ranura')
      ? { title: 'Ranura y fondo', detail: 'Antes de armar, haz la ranura del fondo en laterales, piso y techo (marcados "con ranura" en la lista). Arma la caja con el fondo metido en las ranuras: así queda en escuadra sola.' }
    : parts.some((p) => p.role === 'fondo' && p.material === 'board')
      ? { title: 'Escuadra y fondo en melamina', detail: 'Mide las dos diagonales de la caja: deben ser iguales. El fondo es de la misma melamina: con la caja en escuadra, atorníllalo por detrás a los laterales, piso y techo cada 20 cm con tornillos de 4×50 mm.' }
      : { title: 'Escuadra y fondo', detail: 'Mide las dos diagonales de la caja: deben ser iguales. Con la caja en escuadra, clava o grapa el fondo cada 15 cm.' });
  if (m.plinth > 0) steps.push({ title: 'Patas y zócalo', detail: `Instala las patas niveladoras bajo el piso y nivela. El zócalo de ${m.plinth} mm va retirado 5 cm del frente, con clips o tornillos.` });
  if (drawers) {
    const ranura = parts.some((p) => /lámina en ranura/.test(p.name));
    const piso = ranura
      ? 'El piso es de 3 mm y va metido en una ranura a 15 mm del borde de abajo de laterales y frente/trasera: haz las ranuras antes de armar. Los cajones de más de 550 mm llevan un refuerzo central debajo del piso, de adelante hacia atrás.'
      : 'El piso es del mismo tablero y va por dentro de los laterales y del frente/trasera, atornillado desde los costados.';
    steps.push({ title: 'Cajones', detail: `Arma ${drawers} caja(s) de cajón: ancho exterior = hueco − 26 mm (13 mm por corredera). ${piso} Monta las correderas a la misma altura en el mueble y en la caja, y luego atornilla el frente dejando 3 mm de luz.` });
  }
  const fold = doors.find((d) => d.group?.type === 'fold');
  if (fold) {
    const nh = hingesForDoor(fold.size[1]);
    const toLong = (m.cornerOpen ?? 'largo') === 'largo';
    steps.push({ title: 'Puertas del esquinero', detail: `Las dos hojas van unidas en la esquina con ${nh} bisagras esquineras y abren juntas hacia ${toLong ? 'el lado largo' : 'el lado de la punta'}. Primero une las dos hojas en el banco con las bisagras esquineras (a 100 mm de los extremos), después cuelga la hoja ${toLong ? 'del lado largo' : 'de la punta'} en su lateral con ${nh} bisagras normales y regula hasta que las dos cierren parejas.` });
  }
  if (doors.some((d) => d.group?.type === 'door' && !fold)) {
    const hinges = doors.filter((d) => d.group?.type === 'door').reduce((s, d) => s + hingesForDoor(d.size[1]), 0);
    steps.push({ title: 'Puertas', detail: `Perfora las cazoletas de 35 mm a 22 mm del borde y a 100 mm de los extremos de cada puerta (${hinges} bisagras en total). Cuelga las puertas y regula hasta dejar 3 mm de luz pareja.` });
  }
  const lifts = doors.filter((d) => d.group?.type === 'lift').length;
  if (lifts) steps.push({ title: 'Puertas hacia arriba', detail: `Instala los gatos hidráulicos (pistones) según la plantilla del fabricante: el soporte del cuerpo en el lateral y el de la puerta a la misma altura en los dos lados. Revisa que la puerta quede abierta sin bajarse sola (${lifts} puerta(s)).` });
  if (n('corrediza')) steps.push({ title: 'Puertas corredizas', detail: `Atornilla el riel superior y el inferior a lo largo de todo el frente, monta las ruedas en las ${n('corrediza')} hojas, cuelga primero las del riel de atrás y regula la altura hasta que corran parejas y cierren sin luz.` });
  if (parts.some((p) => p.name === 'Frente de cajón interno')) steps.push({ title: 'Cajones internos', detail: 'Los cajones internos van colgados desde abajo del estante de arriba hacia abajo. Monta las correderas 25 mm más adentro del borde, para que la puerta cierre por delante sin tocarlos. El frente lleva reborde: es más grande que la caja y tapa las correderas, con 3 mm de luz contra los laterales.' });
  if (parts.some((p) => p.name === 'Frente de cajón interno (dentro del cajón)')) steps.push({ title: 'Cajón dentro del cajón', detail: 'El frente de afuera tapa dos cajones. Monta primero las correderas del cajón de abajo (el principal, más bajo) y encima, en los mismos laterales, las del cajón interno, que llega hasta el tope de arriba. El frente del cajón interno va 2 mm detrás del frente de afuera y sin tirador. Se abre primero el de afuera y luego el interno.' });
  if (n('tapa_ciega')) steps.push({ title: 'Tapa ciega de esquina', detail: 'Atornilla la tapa fija por dentro al lateral y al divisor; queda escondida detrás del mueble de la otra pared.' });
  if (n('relleno')) steps.push({ title: 'Relleno de esquina', detail: 'Fija el relleno al lateral del mueble con escuadras por dentro, al ras de las puertas, para que las puertas y tiradores de la esquina abran sin chocar.' });
  if (n('travesano_frontal')) steps.push({ title: 'Travesaño delantero', detail: 'Atornilla el travesaño delantero arriba entre los laterales, al ras del frente del mueble: tapa la luz que queda sobre las puertas y los cajones y sirve para fijar el mesón.' });
  if (parts.some((p) => /Colgador de chaflán/.test(p.name))) steps.push({ title: 'Colgador de chaflán', detail: 'Corta la tira del colgador por la mitad, a lo largo, con la sierra a 45°. Atornilla una mitad arriba entre los laterales, detrás del fondo, con el chaflán hacia abajo y hacia la pared. La otra mitad va atornillada a la pared, nivelada, con el chaflán hacia arriba: el mueble se cuelga encajando un chaflán en el otro.' });
  if (parts.some((p) => p.role === 'travesano_trasero' && !/Colgador/.test(p.name))) steps.push({ title: 'Travesaños traseros', detail: 'Atornilla los travesaños traseros entre los laterales: sirven para colgar o fijar el mueble al muro.' });
  if (n('estante')) steps.push({ title: 'Estantes móviles', detail: `Coloca ${n('estante')} estante(s) sobre sus soportes (4 por estante).` });
  if (n('tubo')) steps.push({ title: 'Tubos de colgar', detail: 'Instala los soportes a 6 cm del techo del espacio y coloca el tubo cortado a la medida interior.' });
  if (m.handle !== 'sin' && (doors.length || drawers)) steps.push({ title: 'Tiradores', detail: 'Marca con plantilla y perfora a 5 mm. Pon los tiradores al final, cuando las puertas ya estén reguladas.' });
  if (m.kind === 'alto') steps.push({ title: 'Instalación', detail: 'Cuelga el mueble con riel o escuadras y chazos adecuados al muro. Verifica nivel antes de apretar.' });
  if (m.extras?.countertop) steps.push({ title: 'Mesón', detail: 'Nivela todos los muebles bajos y únelos entre sí antes de instalar el mesón.' });
  return steps;
}
