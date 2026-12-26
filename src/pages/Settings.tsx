import { NumField } from '../components/fields';
import { HARDWARE_TIERS, MACHINE_LABELS, MACHINES, TIER_LABELS, halfDims, machineParams, uid, type Board, type HalfSheet, type CutMachine, type HardwarePrices, type HardwareTier, type MachineParams } from '../engine';
import { useStore } from '../store';

export function SettingsPage() {
  const s = useStore();
  const { workshop, boards, backs, prices, settings } = s;

  const setBoard = (id: string, patch: Partial<Board>) => s.setBoards(boards.map((b) => (b.id === id ? { ...b, ...patch } : b)));
  const setHw = (tier: HardwareTier, patch: Partial<HardwarePrices>) => s.setPrices({ ...prices, hardware: { ...prices.hardware, [tier]: { ...prices.hardware[tier], ...patch } } });

  const onLogo = (f: File | undefined) => {
    if (!f) return;
    const r = new FileReader();
    r.onload = () => s.setWorkshop({ ...workshop, logoDataUrl: String(r.result) });
    r.readAsDataURL(f);
  };

  return (
    <main className="gpage">
      <div className="ghead">
        <div>
          <div className="kicker">Mis precios y taller</div>
          <h1>Configuraciones</h1>
        </div>
        <div className="row" style={{ gap: 8 }} role="group" aria-label="Tema de la app">
          <span className="muted small">Tema</span>
          <button className={`fchip ${s.theme === 'dark' ? 'on' : ''}`} style={{ height: 36 }} onClick={() => s.setTheme('dark')}>Oscuro</button>
          <button className={`fchip ${s.theme === 'light' ? 'on' : ''}`} style={{ height: 36 }} onClick={() => s.setTheme('light')}>Claro</button>
        </div>
      </div>

      <section className="card pad stack">
        <h2>Tu taller</h2>
        <p className="muted" style={{ margin: 0 }}>Aparece en los presupuestos que le envías al cliente. Los datos que dejes vacíos no salen en la cotización ni en el enlace del cliente.</p>
        <div className="grid3">
          <label className="field"><span>Nombre del taller</span><input className="input" value={workshop.name} onChange={(e) => s.setWorkshop({ ...workshop, name: e.target.value })} placeholder="Carpintería Martínez" /></label>
          <label className="field"><span>WhatsApp</span><input className="input" value={workshop.phone} onChange={(e) => s.setWorkshop({ ...workshop, phone: e.target.value })} placeholder="300 123 4567" /></label>
          <label className="field"><span>Ciudad</span><input className="input" value={workshop.city ?? ''} onChange={(e) => s.setWorkshop({ ...workshop, city: e.target.value })} placeholder="Medellín" /></label>
          <label className="field"><span>Dirección</span><input className="input" value={workshop.address ?? ''} onChange={(e) => s.setWorkshop({ ...workshop, address: e.target.value })} placeholder="Cra. 50 # 30-20, barrio Belén" /></label>
          <label className="field"><span>NIT (si lo tienes)</span><input className="input" value={workshop.nit ?? ''} onChange={(e) => s.setWorkshop({ ...workshop, nit: e.target.value })} placeholder="900.123.456-7" /></label>
          <label className="field"><span>Régimen</span>
            <select className="input" value={workshop.taxRegime ?? ''} onChange={(e) => s.setWorkshop({ ...workshop, taxRegime: e.target.value as typeof workshop.taxRegime })}>
              <option value="">No mostrar</option>
              <option value="iva">Responsable de IVA</option>
              <option value="no_iva">No responsable de IVA</option>
            </select>
          </label>
          <label className="field"><span>Correo</span><input className="input" type="email" value={workshop.email ?? ''} onChange={(e) => s.setWorkshop({ ...workshop, email: e.target.value })} placeholder="taller@correo.com" /></label>
          <label className="field"><span>Responsable</span><input className="input" value={workshop.contactName ?? ''} onChange={(e) => s.setWorkshop({ ...workshop, contactName: e.target.value })} placeholder="Nombre de quien atiende" /></label>
          <label className="field"><span>Página web</span><input className="input" value={workshop.website ?? ''} onChange={(e) => s.setWorkshop({ ...workshop, website: e.target.value })} placeholder="www.mitaller.com" /></label>
          <label className="field"><span>Redes sociales</span><input className="input" value={workshop.social ?? ''} onChange={(e) => s.setWorkshop({ ...workshop, social: e.target.value })} placeholder="@mitaller en Instagram y Facebook" /></label>
        </div>
        <div className="grid2">
          <label className="field"><span>Cuenta para pagos</span><textarea className="input" rows={2} value={workshop.payment ?? ''} onChange={(e) => s.setWorkshop({ ...workshop, payment: e.target.value })} placeholder="Nequi 300 123 4567 · Bancolombia ahorros 123-456789-00 a nombre de…" /></label>
          <label className="field"><span>Garantía</span><textarea className="input" rows={2} value={workshop.warranty ?? ''} onChange={(e) => s.setWorkshop({ ...workshop, warranty: e.target.value })} placeholder="1 año en herrajes y fabricación. No cubre humedad ni mal uso." /></label>
        </div>
        <div className="row">
          {workshop.logoDataUrl && <img src={workshop.logoDataUrl} alt="Logo" style={{ height: 44, borderRadius: 8 }} />}
          <label className="btn sm">Subir logo<input type="file" accept="image/*" hidden onChange={(e) => onLogo(e.target.files?.[0])} /></label>
          {workshop.logoDataUrl && <button className="btn sm ghost" onClick={() => s.setWorkshop({ ...workshop, logoDataUrl: undefined })}>Quitar</button>}
        </div>
      </section>

      <section className="card pad stack">
        <div className="row"><h2 className="grow">Melaminas</h2>
          <button className="btn sm" onClick={() => s.setBoards([...boards, { id: uid('b'), brand: 'Otra', name: 'Nuevo color', color: '#cccccc', pattern: 'liso', thickness: 18, sheetLength: 2440, sheetWidth: 1830, grain: false, rh: false, price: 250000 }])}>＋ Agregar color</button>
        </div>
        <p className="muted small" style={{ margin: 0 }}>Media hoja: si tu distribuidor la vende, márcala y escoge cómo la corta. Si las piezas de la última hoja caben en media hoja, el plano y el presupuesto la cuentan como media (su precio, si lo dejas en auto, es la mitad). Precios de ejemplo: cámbialos por los de tu distribuidor. "Veta" evita que el optimizador gire las piezas; "Sentido de la veta" dice si corre a lo largo o a lo ancho de la hoja, y el largo de cada pieza se corta en ese sentido. 💧 RH = resistente a la humedad.</p>
        <div style={{ overflowX: 'auto' }}>
          <table className="tbl" style={{ minWidth: 980 }}>
            <thead><tr><th>Color</th><th>Marca</th><th>Nombre</th><th>Espesor</th><th>Hoja (largo × ancho)</th><th>Veta</th><th>Sentido de la veta</th><th>RH</th><th>Precio hoja</th><th>Media hoja</th><th /></tr></thead>
            <tbody>
              {boards.map((b) => (
                <tr key={b.id}>
                  <td><input type="color" value={b.color} onChange={(e) => setBoard(b.id, { color: e.target.value })} style={{ width: 34, height: 30, border: 0, background: 'none' }} /></td>
                  <td><input className="input" value={b.brand} onChange={(e) => setBoard(b.id, { brand: e.target.value })} /></td>
                  <td><input className="input" value={b.name} onChange={(e) => setBoard(b.id, { name: e.target.value })} /></td>
                  <td style={{ width: 70 }}><NumField value={b.thickness} min={9} max={36} onChange={(v) => setBoard(b.id, { thickness: v as number })} /></td>
                  <td style={{ width: 170 }}><div className="row"><NumField value={b.sheetLength} min={500} max={4000} onChange={(v) => setBoard(b.id, { sheetLength: v as number })} /><NumField value={b.sheetWidth} min={300} max={2500} onChange={(v) => setBoard(b.id, { sheetWidth: v as number })} /></div></td>
                  <td><input type="checkbox" checked={b.grain} onChange={(e) => setBoard(b.id, { grain: e.target.checked, pattern: e.target.checked ? 'madera' : 'liso' })} /></td>
                  <td style={{ width: 130 }}>{b.grain ? (
                    <select className="input" value={b.grainDir ?? 'largo'} onChange={(e) => setBoard(b.id, { grainDir: e.target.value as Board['grainDir'] })}>
                      <option value="largo">A lo largo</option><option value="ancho">A lo ancho</option>
                    </select>
                  ) : <span className="muted small">—</span>}</td>
                  <td><input type="checkbox" checked={b.rh} onChange={(e) => setBoard(b.id, { rh: e.target.checked })} /></td>
                  <td style={{ width: 120 }}><NumField value={b.price} max={10000000} onChange={(v) => setBoard(b.id, { price: v as number })} /></td>
                  <td style={{ minWidth: 220 }}><HalfSheetField mat={b} onChange={(half) => setBoard(b.id, { half })} /></td>
                  <td><button className="iconbtn" disabled={boards.length <= 1} onClick={() => s.setBoards(boards.filter((x) => x.id !== b.id))}>✕</button></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <h3>Fondos</h3>
        <p className="muted small" style={{ margin: 0 }}>En cada mueble (y en el generador) también puedes elegir el fondo de la misma melamina del cuerpo, con su mismo espesor (por ejemplo 18 mm): sus piezas salen de las mismas hojas.</p>
        <div className="grid2">
          {backs.map((b) => (
            <div key={b.id} className="row">
              <input className="input grow" value={b.name} onChange={(e) => s.setBacks(backs.map((x) => (x.id === b.id ? { ...x, name: e.target.value } : x)))} />
              <div style={{ width: 120 }}><NumField value={b.price} max={1000000} onChange={(v) => s.setBacks(backs.map((x) => (x.id === b.id ? { ...x, price: v as number } : x)))} /></div>
              <div style={{ minWidth: 220 }}><HalfSheetField mat={b} onChange={(half) => s.setBacks(backs.map((x) => (x.id === b.id ? { ...x, half } : x)))} /></div>
            </div>
          ))}
        </div>
      </section>

      <section className="card pad stack">
        <h2>Herrajes y ganancia</h2>
        <div style={{ overflowX: 'auto' }}>
          <table className="tbl" style={{ minWidth: 900 }}>
            <thead><tr><th>Gama</th><th>Bisagra</th><th>Bisagra esquinera</th><th>Corredera (par)</th><th>Tirador</th><th>Gato hidráulico</th><th>Pata niveladora</th><th>% extra</th></tr></thead>
            <tbody>
              {HARDWARE_TIERS.map((t) => (
                <tr key={t}>
                  <td><b>{TIER_LABELS[t]}</b></td>
                  <td><NumField value={prices.hardware[t].hinge} max={1000000} onChange={(v) => setHw(t, { hinge: v as number })} /></td>
                  <td><NumField value={prices.hardware[t].cornerHinge} max={1000000} onChange={(v) => setHw(t, { cornerHinge: v as number })} /></td>
                  <td><NumField value={prices.hardware[t].slidePair} max={1000000} onChange={(v) => setHw(t, { slidePair: v as number })} /></td>
                  <td><NumField value={prices.hardware[t].handle} max={1000000} onChange={(v) => setHw(t, { handle: v as number })} /></td>
                  <td><NumField value={prices.hardware[t].gasPiston} max={1000000} onChange={(v) => setHw(t, { gasPiston: v as number })} /></td>
                  <td><NumField value={prices.hardware[t].leg} max={100000} onChange={(v) => setHw(t, { leg: v as number })} /></td>
                  <td><NumField value={prices.tierMarkup[t]} max={300} onChange={(v) => s.setPrices({ ...prices, tierMarkup: { ...prices.tierMarkup, [t]: v as number } })} /></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className="muted small" style={{ margin: 0 }}>Bisagra esquinera: une las dos puertas del esquinero en L. Gato hidráulico: para puertas que abren hacia arriba. Así recomiendas herrajes básicos, estándar o premium.</p>
        <div className="grid3">
          <NumField label="Cubrecanto flexible 1 mm por metro" value={prices.edgePerMeter} max={100000} onChange={(v) => s.setPrices({ ...prices, edgePerMeter: v as number })} />
          <NumField label="Cubrecanto rígido 3 mm por metro" value={prices.edgeRigidPerMeter ?? 3500} max={100000} onChange={(v) => s.setPrices({ ...prices, edgeRigidPerMeter: v as number })} />
          <NumField label="Extras fijos" suffix="transporte, instalación" value={prices.extras} max={100000000} onChange={(v) => s.setPrices({ ...prices, extras: v as number })} />
        </div>
        <h3>Acabados</h3>
        <div className="grid3">
          <NumField label="Mesón por metro lineal" suffix="0 = no incluido" value={prices.countertopPerMeter ?? 0} max={10000000} onChange={(v) => s.setPrices({ ...prices, countertopPerMeter: v as number })} />
          <NumField label="Puerta de vidrio con marco" suffix="por m²" value={prices.glassDoorPerM2 ?? 0} max={10000000} onChange={(v) => s.setPrices({ ...prices, glassDoorPerM2: v as number })} />
          <NumField label="LED con fuente" suffix="por metro" value={prices.ledPerMeter ?? 0} max={1000000} onChange={(v) => s.setPrices({ ...prices, ledPerMeter: v as number })} />
          <NumField label="Tornillo" suffix="por unidad" value={prices.screw ?? 0} max={10000} onChange={(v) => s.setPrices({ ...prices, screw: v as number })} />
          <NumField label="Soporte de estante" suffix="por unidad" value={prices.shelfSupport ?? 0} max={100000} onChange={(v) => s.setPrices({ ...prices, shelfSupport: v as number })} />
          <NumField label="Kit puerta corrediza" suffix="por hoja" value={prices.slidingKitPerDoor ?? 0} max={2000000} onChange={(v) => s.setPrices({ ...prices, slidingKitPerDoor: v as number })} />
          <NumField label="Riel de corrediza" suffix="por metro" value={prices.slidingRailPerMeter ?? 0} max={1000000} onChange={(v) => s.setPrices({ ...prices, slidingRailPerMeter: v as number })} />
        </div>
        <h3>Mano de obra</h3>
        <p className="muted small" style={{ margin: 0 }}>En cada proyecto eliges cómo cobrarla: % sobre materiales, por metro lineal o un valor fijo que escribes ahí mismo.</p>
        <div className="grid3">
          <NumField label="% sobre materiales" suffix="%" value={prices.laborPercent} max={1000} onChange={(v) => s.setPrices({ ...prices, laborPercent: v as number })} />
          <NumField label="Valor por metro lineal" suffix="de mueble" value={prices.laborPerMeter ?? 0} max={100000000} onChange={(v) => s.setPrices({ ...prices, laborPerMeter: v as number })} />
        </div>
      </section>

      <MachineSettings />

      <section className="card pad stack">
        <h2>Corte y condiciones</h2>
        <div className="grid3">
          <NumField label="Luz entre puertas" suffix="mm" value={settings.doorGap} min={1} max={10} onChange={(v) => s.setSettings({ ...settings, doorGap: v as number })} />
          <NumField label="Puerta bajo el travesaño delantero" suffix="mm desde su borde de arriba" value={settings.counterTopGap ?? 50} min={0} max={150} onChange={(v) => s.setSettings({ ...settings, counterTopGap: v as number })} />
          <NumField label="Cubrecanto extra" suffix="%" value={settings.edgeExtraPercent} max={50} onChange={(v) => s.setSettings({ ...settings, edgeExtraPercent: v as number })} />
          <NumField label="Grosor del cubrecanto flexible" suffix="mm" value={settings.edgeThickFlexible ?? 1} min={0} max={5} onChange={(v) => s.setSettings({ ...settings, edgeThickFlexible: v as number })} />
          <NumField label="Grosor del cubrecanto rígido" suffix="mm" value={settings.edgeThickRigid ?? 3} min={0} max={5} onChange={(v) => s.setSettings({ ...settings, edgeThickRigid: v as number })} />
          <NumField label="Anticipo" suffix="%" value={settings.depositPercent} max={100} onChange={(v) => s.setSettings({ ...settings, depositPercent: v as number })} />
          <NumField label="Validez del presupuesto" suffix="días" value={settings.validityDays} max={90} onChange={(v) => s.setSettings({ ...settings, validityDays: v as number })} />
          <NumField label="Tiempo de entrega" suffix="días" value={settings.deliveryDays} max={180} onChange={(v) => s.setSettings({ ...settings, deliveryDays: v as number })} />
        </div>
        <label className="check" title="La medida de corte de cada pieza es la medida terminada menos el grosor del cubrecanto en cada lado que lo lleva">
          <input type="checkbox" checked={settings.edgeDeduct !== false} onChange={(e) => s.setSettings({ ...settings, edgeDeduct: e.target.checked ? undefined : false })} />
          Descontar el grosor del cubrecanto de las medidas de corte
        </label>
        <label className="field"><span>Piso de los cajones</span>
          <select className="input" value={settings.drawerBottom ?? 'dentro'} onChange={(e) => s.setSettings({ ...settings, drawerBottom: e.target.value as 'dentro' | 'ranura' })}>
            <option value="dentro">Del mismo tablero, por dentro de laterales y frente/trasera</option>
            <option value="ranura">Lámina de 3 mm en ranura a 15 mm del borde (con refuerzo central en cajones de más de 550 mm)</option>
          </select>
        </label>
        {settings.drawerBottom === 'ranura' && (
          <div className="grid3">
            <NumField label="Ancho del refuerzo central" suffix="mm" value={settings.drawerRibWidth ?? 40} min={15} max={200} onChange={(v) => s.setSettings({ ...settings, drawerRibWidth: v as number })} />
          </div>
        )}
        <div><button className="btn sm danger" onClick={() => { if (confirm('¿Volver a los precios y colores de ejemplo?')) s.resetCatalog(); }}>Restaurar valores de ejemplo</button></div>
      </section>
    </main>
  );
}

const MACHINE_HELP: Record<CutMachine, string> = {
  escuadradora: 'Corta en guillotina: primero tiras de lado a lado y luego cada tira en piezas. El plano trae los cortes numerados en orden.',
  vertical: 'La hoja va parada y el disco corta de lado a lado (guillotina). El plano trae los cortes numerados en orden.',
  cnc: 'La fresa recorta cualquier forma: las piezas en L, en diagonal o curvas salen con su forma y en su sobrante caben otras piezas. La fresa es también la separación entre piezas.',
  centro: 'El distribuidor corta en su seccionadora (guillotina). Exporta la lista desde el despiece y revisa las piezas más pequeñas que su medida mínima.',
};

function MachineSettings() {
  const s = useStore();
  const settings = s.settings;
  const machine = settings.machine ?? 'escuadradora';
  const mp = machineParams(settings, machine);
  const setMp = (patch: Partial<MachineParams>) => {
    // la escuadradora guarda el disco y el refilado en los campos de siempre
    if (machine === 'escuadradora' && (patch.kerf !== undefined || patch.trim !== undefined)) {
      s.setSettings({ ...settings, ...(patch.kerf !== undefined ? { kerf: patch.kerf } : {}), ...(patch.trim !== undefined ? { trim: patch.trim } : {}) });
      return;
    }
    s.setSettings({ ...settings, machines: { ...settings.machines, [machine]: { ...settings.machines?.[machine], ...patch } } });
  };
  const saw = machine !== 'cnc';
  return (
    <section className="card pad stack">
      <h2>Máquina de corte</h2>
      <div className="row wrap" style={{ gap: 8 }} role="radiogroup" aria-label="Máquina de corte">
        {MACHINES.map((m) => (
          <button key={m} role="radio" aria-checked={machine === m} className={`fchip ${machine === m ? 'on' : ''}`} style={{ height: 36 }} onClick={() => s.setSettings({ ...settings, machine: m })}>{MACHINE_LABELS[m]}</button>
        ))}
      </div>
      <p className="small muted" style={{ margin: 0 }}>{MACHINE_HELP[machine]}</p>
      <div className="grid3">
        {saw ? (
          <NumField label="Grosor del disco" suffix="mm" value={mp.kerf} max={10} onChange={(v) => setMp({ kerf: v as number })} />
        ) : (
          <NumField label="Diámetro de la fresa" suffix="mm (separación entre piezas)" value={mp.kerf} min={2} max={20} onChange={(v) => setMp({ kerf: v as number })} />
        )}
        <NumField label={saw ? 'Refilado por borde' : 'Margen del borde de la hoja'} suffix="mm" value={mp.trim} max={50} onChange={(v) => setMp({ trim: v as number })} />
        {saw && (
          <label className="field" title="2 etapas: tiras y luego piezas. 3 etapas: además se apilan piezas del mismo ancho en una columna y se separan con otro corte (aprovecha más la hoja)">
            <span>Etapas de corte</span>
            <select className="input" value={mp.stages} onChange={(e) => setMp({ stages: Number(e.target.value) as 2 | 3 })}>
              <option value={2}>2 etapas (tiras y piezas)</option>
              <option value={3}>3 etapas (aprovecha más)</option>
            </select>
          </label>
        )}
        {machine === 'centro' && (<>
          <NumField label="Medida mínima: largo" suffix="mm" value={mp.minLength} max={2000} onChange={(v) => setMp({ minLength: v as number })} />
          <NumField label="Medida mínima: ancho" suffix="mm" value={mp.minWidth} max={1000} onChange={(v) => setMp({ minWidth: v as number })} />
        </>)}
      </div>
    </section>
  );
}

/** media hoja: se vende o no, cómo la corta el distribuidor y su precio */
function HalfSheetField({ mat, onChange }: { mat: { sheetLength: number; sheetWidth: number; price: number; half?: HalfSheet }; onChange: (half: HalfSheet | undefined) => void }) {
  const h = mat.half;
  const [al, aw] = halfDims(mat, 'ancho');
  const [ll, lw] = halfDims(mat, 'largo');
  return (
    <div className="stack" style={{ gap: 4 }}>
      <label className="check small"><input type="checkbox" checked={!!h} onChange={(e) => onChange(e.target.checked ? { cut: 'ancho' } : undefined)} /> Se vende media hoja</label>
      {h && (<>
        <select className="input" value={h.cut} onChange={(e) => onChange({ ...h, cut: e.target.value as HalfSheet['cut'] })}>
          <option value="ancho">Cortada a lo ancho ({al} × {aw})</option>
          <option value="largo">Cortada a lo largo ({ll} × {lw})</option>
        </select>
        <NumField value={h.price ?? 'auto'} allowAuto max={10000000} suffix={`auto: ${Math.round(mat.price / 2)}`} onChange={(v) => onChange({ ...h, price: v === 'auto' ? undefined : (v as number) })} />
      </>)}
    </div>
  );
}
