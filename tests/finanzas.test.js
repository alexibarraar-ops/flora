'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const f=require('../src/finanzas.js');
const base={tipo:'COMPRA',fecha:'2026-12-01',categoria:'Materias primas',detalle:'Aceites de prueba',importe:1200};
test('clasifica compras, gastos e ingresos independientes de ventas',()=>{
  assert.deepEqual(f.tipos,['INGRESO','COMPRA','GASTO']);
  assert.equal(f.validar(base),'');
  assert.equal(f.validar({...base,tipo:'GASTO',categoria:'Transporte'}),'');
  assert.equal(f.validar({...base,tipo:'INGRESO',categoria:'Otro ingreso'}),'');
  assert.equal(f.resumen([{...base,tipo:'INGRESO',categoria:'Otro ingreso',importe:8000},base,{...base,tipo:'GASTO',categoria:'Transporte',importe:1500}]).neto,5300);
});
test('rechaza entradas inconsistentes antes de calcular',()=>{
  assert.match(f.validar({...base,importe:-4}),/importe/);
  assert.match(f.validar({...base,importe:NaN}),/importe/);
  assert.match(f.validar({...base,tipo:'COMPRA',categoria:'Transporte'}),/categoría/);
  assert.match(f.validar({...base,detalle:''}),/detalle/);
  assert.match(f.validar({...base,fecha:'2026-02-30'}),/fecha/);
});
