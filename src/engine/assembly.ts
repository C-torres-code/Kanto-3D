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
  steps.push({ title: 'Arma la caja', detail: `Une los 2 laterales con el piso y ${top}. Usa 4 tornillos de 4×50 mm por unión (pre-perfora con broca de 3 mm para no reventar el canto).` });
  if (n('divisor') || n('estante_fijo')) steps.push({ title: 'Divisores y estantes fijos', detail: `Instala ${n('divisor') ? `${n('divisor')} divisor(es)` : ''}${n('divisor') && n('estante_fijo') ? ' y ' : ''}${n('estante_fijo') ? `${n('estante_fijo')} estante(s) fijo(s)` : ''} con 4 tornillos por lado, siguiendo el frente con medidas.` });
  steps.push(m.back === 'sin'
    ? { title: 'Escuadra', detail: 'Mide las dos diagonales de la caja: deben ser iguales. Este mueble no lleva fondo: asegura la escuadra con los travesaños o con escuadras metálicas.' }
    : { title: 'Escuadra y fondo', detail: 'Mide las dos diagonales de la caja: deben ser iguales. Con la caja en escuadra, clava o grapa el fondo cada 15 cm.' });
  if (m.plinth > 0) steps.push({ title: 'Patas y zócalo', detail: `Instala las patas niveladoras bajo el piso y nivela. El zócalo de ${m.plinth} mm va retirado 5 cm del frente, con clips o tornillos.` });
  if (drawers) steps.push({ title: 'Cajones', detail: `Arma ${drawers} caja(s) de cajón: ancho exterior = hueco − 26 mm (13 mm por corredera). Monta las correderas a la misma altura en el mueble y en la caja, y luego atornilla el frente dejando 3 mm de luz.` });
  if (doors.some((d) => d.group?.type !== 'lift')) {
    const hinges = doors.filter((d) => d.group?.type !== 'lift').reduce((s, d) => s + hingesForDoor(d.size[1]), 0);
    steps.push({ title: 'Puertas', detail: `Perfora las cazoletas de 35 mm a 22 mm del borde y a 100 mm de los extremos de cada puerta (${hinges} bisagras en total). Cuelga las puertas y regula hasta dejar 3 mm de luz pareja.` });
  }
  const lifts = doors.filter((d) => d.group?.type === 'lift').length;
  if (lifts) steps.push({ title: 'Puertas hacia arriba', detail: `Instala los gatos hidráulicos (pistones) según la plantilla del fabricante: el soporte del cuerpo en el lateral y el de la puerta a la misma altura en los dos lados. Revisa que la puerta quede abierta sin bajarse sola (${lifts} puerta(s)).` });
  if (n('corrediza')) steps.push({ title: 'Puertas corredizas', detail: `Atornilla el riel superior y el inferior a lo largo de todo el frente, monta las ruedas en las ${n('corrediza')} hojas, cuelga primero las del riel de atrás y regula la altura hasta que corran parejas y cierren sin luz.` });
  if (parts.some((p) => p.name === 'Frente de cajón interno')) steps.push({ title: 'Cajones internos', detail: 'Monta las correderas de los cajones internos 25 mm más adentro del borde, para que la puerta cierre por delante sin tocarlos.' });
  if (parts.some((p) => p.name.includes('bandeja interna'))) steps.push({ title: 'Bandeja interna', detail: 'Arma la bandeja y monta sus correderas dentro del cajón, en la parte de arriba.' });
  if (n('tapa_ciega')) steps.push({ title: 'Tapa ciega de esquina', detail: 'Atornilla la tapa fija por dentro al lateral y al divisor; queda escondida detrás del mueble de la otra pared.' });
  if (n('relleno')) steps.push({ title: 'Relleno de esquina', detail: 'Fija el relleno al lateral del mueble con escuadras por dentro, al ras de las puertas, para que las puertas y tiradores de la esquina abran sin chocar.' });
  if (n('travesano_frontal')) steps.push({ title: 'Travesaño delantero', detail: 'Atornilla el travesaño delantero arriba entre los laterales, al ras del frente del mueble: tapa la luz que queda sobre las puertas y los cajones y sirve para fijar el mesón.' });
  if (n('travesano_trasero')) steps.push({ title: 'Travesaños traseros', detail: 'Atornilla los travesaños traseros entre los laterales: sirven para colgar o fijar el mueble al muro.' });
  if (n('estante')) steps.push({ title: 'Estantes móviles', detail: `Coloca ${n('estante')} estante(s) sobre sus soportes (4 por estante).` });
  if (n('tubo')) steps.push({ title: 'Tubos de colgar', detail: 'Instala los soportes a 6 cm del techo del espacio y coloca el tubo cortado a la medida interior.' });
  if (m.handle !== 'sin' && (doors.length || drawers)) steps.push({ title: 'Tiradores', detail: 'Marca con plantilla y perfora a 5 mm. Pon los tiradores al final, cuando las puertas ya estén reguladas.' });
  if (m.kind === 'alto') steps.push({ title: 'Instalación', detail: 'Cuelga el mueble con riel o escuadras y chazos adecuados al muro. Verifica nivel antes de apretar.' });
  if (m.extras?.countertop) steps.push({ title: 'Mesón', detail: 'Nivela todos los muebles bajos y únelos entre sí antes de instalar el mesón.' });
  return steps;
}
