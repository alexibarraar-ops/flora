/** Saldos de apertura: no son ingresos. Una apertura por cuenta. */
var FLORA_SALDO_FECHA='2026-12-01';
var FLORA_SALDO_NOMBRES=['Efectivo','Mercado Pago','Banco'];
function FLORA_saldoHoja_(){
 var h=FLORA_finLibro_().getSheetByName('FINANZAS_CUENTAS');
 if(!h)throw new Error('Falta FINANZAS_CUENTAS');
 var esperado=['CUENTA_ID','NOMBRE','TIPO','ACTIVA','SALDO_INICIAL','FECHA_SALDO_INICIAL'];
 if(esperado.some(function(x,i){return h.getRange(1,1,1,6).getValues()[0][i]!==x;}))throw new Error('Encabezados de cuentas incompatibles');
 return h;
}
function FLORA_saldoFilas_(h,n){return h.getLastRow()>1?h.getRange(2,1,h.getLastRow()-1,n).getValues():[];}
function FLORA_saldoCalcular_(cuentas,movs,hasta){
 var fecha=FLORA_SALDO_FECHA, resultado=FLORA_SALDO_NOMBRES.map(function(nombre){
 var filas=cuentas.filter(function(r){return r[1]===nombre&&String(r[3]).toUpperCase()==='SI'&&FLORA_finFechaDisplay_(r[5])===fecha;});
 if(filas.length>1)throw new Error('Apertura duplicada: '+nombre);
 var inicial=filas.length&&filas[0][4]!==''&&Number.isFinite(Number(filas[0][4]))?Number(filas[0][4]):null;
 return {nombre:nombre,inicial:inicial,variacion:0,saldo:null};
 });
 var otros=0,ambiguos=0;
 movs.forEach(function(r){
 var f=FLORA_finFechaDisplay_(r[1]);if(!r[0]||r[8]!=='CONFIRMADO'||f<fecha||f>hasta)return;
 var signo=r[2]==='INGRESO'?1:['COMPRA','GASTO','RETIRO'].indexOf(r[2])>=0?-1:0;
 var monto=Number(r[5]);if(!signo||!Number.isFinite(monto))return;
 var c=resultado.find(function(x){return x.nombre===r[6];});
 if(c)c.variacion+=signo*monto;else otros+=signo*monto;
 if(r[6]==='Banco'&&r[7]==='Transferencia'&&f<FLORA_SALDO_FECHA_CORTE)ambiguos++;
 });
 var listo=hasta>=fecha&&resultado.every(function(c){return c.inicial!==null;});
 resultado.forEach(function(c){if(hasta>=fecha&&c.inicial!==null)c.saldo=Math.round((c.inicial+c.variacion)*100)/100;});
 return {fecha:fecha,hasta:hasta,listo:listo,cuentas:resultado,otros:otros,ambiguos:ambiguos,total:listo?Math.round((resultado.reduce(function(a,c){return a+c.saldo;},0)+otros)*100)/100:null};
}
var FLORA_SALDO_FECHA_CORTE='2026-12-03';
function FLORA_saldoConsultar(hasta){
 FLORA_finFecha_(hasta);
 return FLORA_saldoCalcular_(FLORA_saldoFilas_(FLORA_saldoHoja_(),6),FLORA_saldoFilas_(FLORA_finHoja_(),16),hasta);
}
function FLORA_saldoGuardar(m){
 if(!m||m.confirmado!==true||!Array.isArray(m.importes)||m.importes.length!==3)throw new Error('Confirmá los tres saldos');
 var importes=m.importes.map(function(v){if(v===null||v===''||!Number.isFinite(Number(v))||Math.abs(Number(v))>999999999||Math.abs(Number(v)*100-Math.round(Number(v)*100))>0.00001)throw new Error('Importe inválido');return Number(v);});
 var lock=LockService.getScriptLock();if(!lock.tryLock(30000))throw new Error('Sistema ocupado');
 try{
 var h=FLORA_saldoHoja_(),rows=FLORA_saldoFilas_(h,6),ids=['FL-CJA','FL-MP','FL-BAN'];
 var nuevas=FLORA_SALDO_NOMBRES.map(function(n,i){return [ids[i],n,i===0?'EFECTIVO':i===1?'BILLETERA':'BANCO','SI',importes[i],FLORA_SALDO_FECHA];});
 if(rows.length){
 if(rows.length!==3||rows.some(function(r,i){return r[0]!==ids[i]||r[1]!==FLORA_SALDO_NOMBRES[i];}))throw new Error('Hay cuentas existentes que requieren revisión; no se modificaron');
 if(rows.every(function(r,i){return Number(r[4])===importes[i]&&FLORA_finFechaDisplay_(r[5])===FLORA_SALDO_FECHA;}))return {guardado:true};
 if(m.corregir!==true)throw new Error('La apertura ya existe. Usá corregir saldo inicial.');
 }
 h.getRange(2,1,3,6).setValues(nuevas);SpreadsheetApp.flush();
 var v=h.getRange(2,1,3,6).getValues();if(v.some(function(r,i){return r[0]!==ids[i]||Number(r[4])!==importes[i]||FLORA_finFechaDisplay_(r[5])!==FLORA_SALDO_FECHA;}))throw new Error('No se verificó la apertura');
 return {guardado:true};
 }finally{lock.releaseLock();}
}
