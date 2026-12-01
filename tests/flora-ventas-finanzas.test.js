'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const ventasSource = fs.readFileSync(path.join(__dirname, '../apps-script/FloraVentasServer.gs'), 'utf8');
const finSource = fs.readFileSync(path.join(__dirname, '../apps-script/FloraFinanzasVentas.gs'), 'utf8');

function entorno({ fallaFinanzasUnaVez = false } = {}) {
  const tablas = {
    PRODUCTOS: [
      ['PRODUCTO_ID','NOMBRE','TIPO','VARIANTE','UNIDAD_VENTA','ACTIVO','OBSERVACIONES','PRECIO','VENTA_ACTIVA'],
      ['FL-001','Jabón de prueba','ELABORADO','','unidad','NO','Receta pendiente',100,'SI'],
      ['FL-002','Aceite de prueba','COMPRADO','','unidad','SI','',75,'SI'],
      ['FL-003','Producto inactivo','COMPRADO','','unidad','SI','',50,'NO'],
    ],
    VENTAS: [['VENTA_ID','FECHA','CANAL','PRODUCTO_ID','CANTIDAD','IMPORTE','REQUEST_ID','OBSERVACIONES','PRECIO_UNITARIO','MEDIO_PAGO','CLIENTE_NOMBRE','DESCUENTO_TIPO','DESCUENTO_IMPORTE','CUENTA']],
    FINANZAS_MOVIMIENTOS: [['MOVIMIENTO_ID','FECHA','TIPO','CATEGORIA','DETALLE','IMPORTE','CUENTA','MEDIO_PAGO','ESTADO','ORIGEN','REFERENCIA_ID','REQUEST_ID','CREADO_EN','REGISTRADO_POR','OBSERVACIONES','MES']],
  };
  let fallaPendiente=fallaFinanzasUnaVez, uid=0, lockTaken=false;
  function hoja(nombre) {
    return {
      getLastRow: () => tablas[nombre].length,
      getDataRange: () => ({getValues: () => tablas[nombre].map(r => r.slice())}),
      getRange(row, col, rows=1, cols=1) {
        return {
          getValues() { return Array.from({length:rows}, (_,ri) => Array.from({length:cols}, (_,ci) => tablas[nombre][row-1+ri]?.[col-1+ci] ?? '')); },
          setValues(values) { values.forEach((line,ri) => { while (tablas[nombre].length < row+ri) tablas[nombre].push([]); tablas[nombre][row-1+ri]=line.slice(); }); },
        };
      },
      appendRow(row) {
        if (nombre==='FINANZAS_MOVIMIENTOS' && fallaPendiente) { fallaPendiente=false; throw new Error('Fallo temporal de Finanzas'); }
        tablas[nombre].push(row.slice());
      },
    };
  }
  const libro = { getSheetByName: nombre => tablas[nombre] ? hoja(nombre) : null };
  const globals = {
    Number, Date, JSON, Math, Error, RegExp, String, Object, Array, isFinite,
    FLORA_productosPrivadosLibro_: () => libro,
    FLORA_finHoja_() { const h=hoja('FINANZAS_MOVIMIENTOS'); if (h.getRange(1,1,1,16).getValues()[0][0]!=='MOVIMIENTO_ID') throw new Error('Finance headers'); return h; },
    FLORA_finFecha_(s) { if (typeof s!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(s)) throw new Error('Fecha inválida'); return s; },
    FLORA_finFechaDisplay_(v) { return Object.prototype.toString.call(v)==='[object Date]' ? v.toISOString().slice(0,10) : String(v||''); },
    FLORA_finTexto_(v) { const s=String(v||'').trim(); if (!s) throw new Error('Detalle inválido'); return /^[=+@\-]/.test(s) ? "'"+s : s; },
    SpreadsheetApp: { flush() {} },
    LockService: { getScriptLock: () => ({tryLock: () => { if (lockTaken) return false; lockTaken=true; return true; }, releaseLock: () => { lockTaken=false;}}) },
    Utilities: { formatDate: (_date,_tz,fmt) => fmt==='yyyy-MM-dd' ? '2026-12-01' : '2026-12-01T12:00:00', getUuid: () => `00000000-0000-4000-8000-${String(++uid).padStart(12,'0')}` },
    Session: { getActiveUser: () => ({getEmail: () => 'flora@example.test'}) },
  };
  vm.createContext(globals);
  vm.runInContext(finSource+'\n'+ventasSource, globals);
  return {api:globals, tablas};
}

const venta = extra => ({
  requestId:'VTA-20261201-00000001',
  items:[{productoId:'FL-001',cantidad:2},{productoId:'FL-002',cantidad:1}],
  canal:'Directa', medioPago:'Efectivo', cuenta:'Efectivo', cliente:'Cliente de prueba',
  descuentoTipo:'PESOS', descuentoValor:25,
  ...extra,
});

test('el catálogo comercial no depende de ACTIVO ni de validación de recetas', () => {
  const {api}=entorno();
  assert.doesNotThrow(()=>api.FLORA_ventasValidarAcceso_());
  const p=api.FLORA_ventasProductos_();
  assert.deepEqual(Array.from(p,x=>x.id),['FL-001','FL-002']);
  assert.equal(p[0].precio,100);
});

test('una venta de varios artículos con descuento crea detalle y un ingreso neto en Finanzas', () => {
  const {api,tablas}=entorno();
  const r=api.FLORA_ventasRegistrar(venta());
  assert.equal(r.registrada,true);
  assert.equal(r.subtotal,275);
  assert.equal(r.descuento,25);
  assert.equal(r.importe,250);
  assert.equal(tablas.VENTAS.length,3);
  assert.equal(tablas.VENTAS.slice(1).reduce((a,x)=>a+x[5],0),250);
  assert.equal(tablas.VENTAS.slice(1).reduce((a,x)=>a+x[12],0),25);
  assert.equal(tablas.FINANZAS_MOVIMIENTOS.length,2);
  const f=tablas.FINANZAS_MOVIMIENTOS[1];
  assert.equal(f[2],'INGRESO');
  assert.equal(f[5],250);
  assert.equal(f[6],'Efectivo');
  assert.equal(f[9],'VENTA_FLORA');
  assert.equal(f[10],r.id);
  assert.equal(f[11],venta().requestId);
});

test('repetir el mismo REQUEST_ID no duplica detalle ni ingreso', () => {
  const {api,tablas}=entorno();
  const o=venta();
  const primera=api.FLORA_ventasRegistrar(o);
  const segunda=api.FLORA_ventasRegistrar(o);
  assert.equal(primera.id,segunda.id);
  assert.equal(segunda.duplicada,true);
  assert.equal(tablas.VENTAS.length,3);
  assert.equal(tablas.FINANZAS_MOVIMIENTOS.length,2);
});

test('si Finanzas falla después de guardar el detalle, el reintento completa el ingreso una sola vez', () => {
  const {api,tablas}=entorno({fallaFinanzasUnaVez:true});
  const o=venta();
  assert.throws(()=>api.FLORA_ventasRegistrar(o),/Fallo temporal/);
  assert.equal(tablas.VENTAS.length,3);
  assert.equal(tablas.FINANZAS_MOVIMIENTOS.length,1);
  tablas.PRODUCTOS.slice(1).forEach(r=>{r[7]='';r[8]='NO';});
  const r=api.FLORA_ventasRegistrar(o);
  assert.equal(r.duplicada,true);
  assert.equal(tablas.VENTAS.length,3);
  assert.equal(tablas.FINANZAS_MOVIMIENTOS.length,2);
});

test('el descuento porcentual se prorratea y suma exactamente al total cobrado', () => {
  const {api,tablas}=entorno();
  const r=api.FLORA_ventasRegistrar(venta({requestId:'VTA-20261201-00000002',descuentoTipo:'PORCENTAJE',descuentoValor:20}));
  assert.equal(r.descuento,55);
  assert.equal(r.importe,220);
  assert.equal(tablas.VENTAS.slice(1).reduce((a,x)=>a+x[5],0),220);
  assert.equal(tablas.VENTAS.slice(1).reduce((a,x)=>a+x[12],0),55);
  assert.equal(tablas.FINANZAS_MOVIMIENTOS[1][5],220);
});

test('descuento mayor al subtotal no escribe en ninguna hoja', () => {
  const {api,tablas}=entorno();
  assert.throws(()=>api.FLORA_ventasRegistrar(venta({descuentoTipo:'PESOS',descuentoValor:276})),/no puede superar/);
  assert.equal(tablas.VENTAS.length,1);
  assert.equal(tablas.FINANZAS_MOVIMIENTOS.length,1);
});

test('venta sin cobro conserva el detalle y no crea un ingreso de cero pesos', () => {
  const {api,tablas}=entorno();
  const r=api.FLORA_ventasRegistrar(venta({requestId:'VTA-20261201-00000003',descuentoTipo:'PORCENTAJE',descuentoValor:100}));
  assert.equal(r.importe,0);
  assert.equal(r.finanzas.sinCobro,true);
  assert.equal(tablas.VENTAS.length,3);
  assert.equal(tablas.FINANZAS_MOVIMIENTOS.length,1);
});

test('reutilizar un identificador para otros artículos o cantidades se rechaza', () => {
  const {api,tablas}=entorno();
  const o=venta(); api.FLORA_ventasRegistrar(o);
  assert.throws(()=>api.FLORA_ventasRegistrar(venta({items:[{productoId:'FL-001',cantidad:1}]})),/no coincide|otros datos/);
  assert.equal(tablas.VENTAS.length,3);
  assert.equal(tablas.FINANZAS_MOVIMIENTOS.length,2);
});
