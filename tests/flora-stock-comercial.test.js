'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const vm=require('node:vm');
const source=fs.readFileSync(path.join(__dirname,'../apps-script/FloraStockComercial.gs'),'utf8');
function entorno(){
 const mov=[],ventas=[['V-0','','','FL-001',2]],productos=[['FL-001','Jojoba','ELABORADO'],['FL-S','Consulta','SERVICIO']];
 const h={appendRow:r=>mov.push(r)};
 const ctx=vm.createContext({FLORA_productosPrivadosLibro_:()=>({}),LockService:{getScriptLock:()=>({tryLock:()=>true,releaseLock:()=>{}})},SpreadsheetApp:{flush(){}},Session:{getActiveUser:()=>({getEmail:()=>''})}});
 vm.runInContext(source,ctx);
 ctx.FLORA_comercialHoja_=()=>productos;ctx.FLORA_stockHoja_=()=>h;ctx.FLORA_ventasHoja_=()=>ventas;
 ctx.FLORA_comercialFilas_=sheet=>sheet===h?mov:sheet;
 const saldo=()=>ctx.FLORA_stockCalcular_(mov,ventas).saldos['FL-001']?.saldo;
 const guardar=(extra={})=>ctx.FLORA_stockRegistrar({id:'FL-001',tipo:'INGRESO',cantidad:3,requestId:'STK-1234567890',stockAnterior:null,nota:'',...extra});
 return {ctx,mov,ventas,guardar,saldo};
}
test('primer ingreso se convierte en inicial y no vuelve a descontar ventas anteriores',()=>{
 const e=entorno();e.guardar();assert.equal(e.mov[0][3],'INICIAL');assert.equal(e.mov[0][5],2);assert.equal(e.saldo(),3);
 e.ventas.push(['V-1','','','FL-001',1]);assert.equal(e.saldo(),2);
});
test('reintento del primer ingreso es idempotente y rechaza otra cantidad',()=>{
 const e=entorno();e.guardar();assert.equal(e.guardar().duplicado,true);assert.equal(e.mov.length,1);assert.throws(()=>e.guardar({cantidad:4}),/Solicitud ya usada/);
});
test('carga inicial explícita de cero, ingreso posterior y ajuste conservan el saldo',()=>{
 const e=entorno();e.guardar({tipo:'INICIAL',cantidad:0});assert.equal(e.saldo(),0);
 e.guardar({cantidad:5,stockAnterior:0,requestId:'STK-1234567891'});assert.equal(e.saldo(),5);
 e.guardar({tipo:'AJUSTE',cantidad:2,nota:'Recuento',stockAnterior:5,requestId:'STK-1234567892'});assert.equal(e.saldo(),2);
});
test('pantalla desactualizada no vuelve a cargar el inventario inicial',()=>{
 const e=entorno();e.guardar();assert.throws(()=>e.guardar({requestId:'STK-1234567891'}),/ya fue iniciado/);assert.equal(e.saldo(),3);
});
test('un servicio no puede recibir stock y un ajuste requiere stock inicial',()=>{
 const e=entorno();assert.throws(()=>e.guardar({id:'FL-S'}),/sin stock físico/);assert.throws(()=>e.guardar({tipo:'AJUSTE',nota:'Recuento'}),/Primero cargá/);assert.equal(e.mov.length,0);
});
test('las ventas superiores al stock disponible continúan bloqueadas',()=>{
 const e=entorno();e.guardar();assert.doesNotThrow(()=>e.ctx.FLORA_stockValidarVenta_([{id:'FL-001',nombre:'Jojoba',cantidad:3}],e.ventas));assert.throws(()=>e.ctx.FLORA_stockValidarVenta_([{id:'FL-001',nombre:'Jojoba',cantidad:4}],e.ventas),/Stock insuficiente/);
});
