import { NumField } from '../components/fields';
import { TIER_LABELS, uid, type Board, type HardwarePrices, type Tier } from '../engine';
import { useStore } from '../store';

export function SettingsPage() {
  const s = useStore();
  const { workshop, boards, backs, prices, settings } = s;

  const setBoard = (id: string, patch: Partial<Board>) => s.setBoards(boards.map((b) => (b.id === id ? { ...b, ...patch } : b)));
  const setHw = (tier: Tier, patch: Partial<HardwarePrices>) => s.setPrices({ ...prices, hardware: { ...prices.hardware, [tier]: { ...prices.hardware[tier], ...patch } } });

  const onLogo = (f: File | undefined) => {
    if (!f) return;
    const r = new FileReader();
    r.onload = () => s.setWorkshop({ ...workshop, logoDataUrl: String(r.result) });
    r.readAsDataURL(f);
  };

  return (
    <main className="page stack" style={{ gap: 18 }}>
      <h1>Mis precios y taller</h1>

      <section className="card pad stack">
        <h2>Tu taller</h2>
        <p className="muted" style={{ margin: 0 }}>Aparece en los presupuestos que le envías al cliente.</p>
        <div className="grid3">
          <label className="field"><span>Nombre del taller</span><input className="input" value={workshop.name} onChange={(e) => s.setWorkshop({ ...workshop, name: e.target.value })} placeholder="Carpintería Martínez" /></label>
          <label className="field"><span>WhatsApp</span><input className="input" value={workshop.phone} onChange={(e) => s.setWorkshop({ ...workshop, phone: e.target.value })} placeholder="300 123 4567" /></label>
          <label className="field"><span>Ciudad</span><input className="input" value={workshop.city ?? ''} onChange={(e) => s.setWorkshop({ ...workshop, city: e.target.value })} placeholder="Medellín" /></label>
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
        <p className="muted small" style={{ margin: 0 }}>Precios de ejemplo: cámbialos por los de tu distribuidor. "Veta" evita que el optimizador gire las piezas. 💧 RH = resistente a la humedad.</p>
        <div style={{ overflowX: 'auto' }}>
          <table className="tbl" style={{ minWidth: 860 }}>
            <thead><tr><th>Color</th><th>Marca</th><th>Nombre</th><th>Espesor</th><th>Hoja (largo × ancho)</th><th>Veta</th><th>RH</th><th>Precio hoja</th><th /></tr></thead>
            <tbody>
              {boards.map((b) => (
                <tr key={b.id}>
                  <td><input type="color" value={b.color} onChange={(e) => setBoard(b.id, { color: e.target.value })} style={{ width: 34, height: 30, border: 0, background: 'none' }} /></td>
                  <td><input className="input" value={b.brand} onChange={(e) => setBoard(b.id, { brand: e.target.value })} /></td>
                  <td><input className="input" value={b.name} onChange={(e) => setBoard(b.id, { name: e.target.value })} /></td>
                  <td style={{ width: 70 }}><NumField value={b.thickness} min={9} max={36} onChange={(v) => setBoard(b.id, { thickness: v as number })} /></td>
                  <td style={{ width: 170 }}><div className="row"><NumField value={b.sheetLength} min={500} max={4000} onChange={(v) => setBoard(b.id, { sheetLength: v as number })} /><NumField value={b.sheetWidth} min={300} max={2500} onChange={(v) => setBoard(b.id, { sheetWidth: v as number })} /></div></td>
                  <td><input type="checkbox" checked={b.grain} onChange={(e) => setBoard(b.id, { grain: e.target.checked, pattern: e.target.checked ? 'madera' : 'liso' })} /></td>
                  <td><input type="checkbox" checked={b.rh} onChange={(e) => setBoard(b.id, { rh: e.target.checked })} /></td>
                  <td style={{ width: 120 }}><NumField value={b.price} max={10000000} onChange={(v) => setBoard(b.id, { price: v as number })} /></td>
                  <td><button className="iconbtn" disabled={boards.length <= 1} onClick={() => s.setBoards(boards.filter((x) => x.id !== b.id))}>✕</button></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <h3>Fondos</h3>
        <div className="grid2">
          {backs.map((b) => (
            <div key={b.id} className="row">
              <input className="input grow" value={b.name} onChange={(e) => s.setBacks(backs.map((x) => (x.id === b.id ? { ...x, name: e.target.value } : x)))} />
              <div style={{ width: 120 }}><NumField value={b.price} max={1000000} onChange={(v) => s.setBacks(backs.map((x) => (x.id === b.id ? { ...x, price: v as number } : x)))} /></div>
            </div>
          ))}
        </div>
      </section>

      <section className="card pad stack">
        <h2>Herrajes y ganancia</h2>
        <div style={{ overflowX: 'auto' }}>
          <table className="tbl" style={{ minWidth: 560 }}>
            <thead><tr><th>Gama</th><th>Bisagra</th><th>Corredera (par)</th><th>Tirador</th><th>Soporte estante</th><th>% extra</th></tr></thead>
            <tbody>
              {(['basico', 'estandar', 'premium'] as Tier[]).map((t) => (
                <tr key={t}>
                  <td><b>{TIER_LABELS[t]}</b></td>
                  <td><NumField value={prices.hardware[t].hinge} max={1000000} onChange={(v) => setHw(t, { hinge: v as number })} /></td>
                  <td><NumField value={prices.hardware[t].slidePair} max={1000000} onChange={(v) => setHw(t, { slidePair: v as number })} /></td>
                  <td><NumField value={prices.hardware[t].handle} max={1000000} onChange={(v) => setHw(t, { handle: v as number })} /></td>
                  <td><NumField value={prices.hardware[t].shelfSupport} max={100000} onChange={(v) => setHw(t, { shelfSupport: v as number })} /></td>
                  <td><NumField value={prices.tierMarkup[t]} max={300} onChange={(v) => s.setPrices({ ...prices, tierMarkup: { ...prices.tierMarkup, [t]: v as number } })} /></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <div className="grid3">
          <NumField label="Cubrecanto por metro" value={prices.edgePerMeter} max={100000} onChange={(v) => s.setPrices({ ...prices, edgePerMeter: v as number })} />
          <NumField label="Extras fijos" suffix="transporte, instalación" value={prices.extras} max={100000000} onChange={(v) => s.setPrices({ ...prices, extras: v as number })} />
        </div>
        <h3>Acabados</h3>
        <div className="grid3">
          <NumField label="Mesón por metro lineal" suffix="0 = no incluido" value={prices.countertopPerMeter ?? 0} max={10000000} onChange={(v) => s.setPrices({ ...prices, countertopPerMeter: v as number })} />
          <NumField label="Puerta de vidrio con marco" suffix="por m²" value={prices.glassDoorPerM2 ?? 0} max={10000000} onChange={(v) => s.setPrices({ ...prices, glassDoorPerM2: v as number })} />
          <NumField label="LED con fuente" suffix="por metro" value={prices.ledPerMeter ?? 0} max={1000000} onChange={(v) => s.setPrices({ ...prices, ledPerMeter: v as number })} />
          <NumField label="Tornillo" suffix="por unidad" value={prices.screw ?? 0} max={10000} onChange={(v) => s.setPrices({ ...prices, screw: v as number })} />
          <NumField label="Pata niveladora" suffix="por unidad" value={prices.leg ?? 0} max={100000} onChange={(v) => s.setPrices({ ...prices, leg: v as number })} />
          <NumField label="Gato hidráulico (pistón)" suffix="por unidad" value={prices.gasPiston ?? 0} max={1000000} onChange={(v) => s.setPrices({ ...prices, gasPiston: v as number })} />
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

      <section className="card pad stack">
        <h2>Corte y condiciones</h2>
        <div className="grid3">
          <NumField label="Grosor del disco" suffix="mm" value={settings.kerf} max={10} onChange={(v) => s.setSettings({ ...settings, kerf: v as number })} />
          <NumField label="Refilado por borde" suffix="mm" value={settings.trim} max={50} onChange={(v) => s.setSettings({ ...settings, trim: v as number })} />
          <NumField label="Luz entre puertas" suffix="mm" value={settings.doorGap} min={1} max={10} onChange={(v) => s.setSettings({ ...settings, doorGap: v as number })} />
          <NumField label="Luz de frentes bajo mesón" suffix="mm" value={settings.counterTopGap ?? 50} min={0} max={150} onChange={(v) => s.setSettings({ ...settings, counterTopGap: v as number })} />
          <NumField label="Cubrecanto extra" suffix="%" value={settings.edgeExtraPercent} max={50} onChange={(v) => s.setSettings({ ...settings, edgeExtraPercent: v as number })} />
          <NumField label="Anticipo" suffix="%" value={settings.depositPercent} max={100} onChange={(v) => s.setSettings({ ...settings, depositPercent: v as number })} />
          <NumField label="Validez del presupuesto" suffix="días" value={settings.validityDays} max={90} onChange={(v) => s.setSettings({ ...settings, validityDays: v as number })} />
          <NumField label="Tiempo de entrega" suffix="días" value={settings.deliveryDays} max={180} onChange={(v) => s.setSettings({ ...settings, deliveryDays: v as number })} />
        </div>
        <div><button className="btn sm danger" onClick={() => { if (confirm('¿Volver a los precios y colores de ejemplo?')) s.resetCatalog(); }}>Restaurar valores de ejemplo</button></div>
      </section>
    </main>
  );
}
