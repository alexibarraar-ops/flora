/** Saldos de apertura: no son ingresos. Una apertura por cuenta. */
var FLORA_SALDO_FECHA='2026-12-01';
var FLORA_SALDO_NOMBRES=['Efectivo','Mercado Pago'];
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
 var otros=0,ambiguos=0,ajustes=0;
 movs.forEach(function(r){
 var f=FLORA_finFechaDisplay_(r[1]);if(!r[0]||r[8]!=='CONFIRMADO'||f<fecha||f>hasta)return;
 var signo=['INGRESO','AJUSTE_POS','TRASPASO_ENTRADA'].indexOf(r[2])>=0?1:['COMPRA','GASTO','RETIRO','AJUSTE_NEG','TRASPASO_SALIDA'].indexOf(r[2])>=0?-1:0;
 var monto=Number(r[5]);if(!signo||!Number.isFinite(monto))return;
 var c=resultado.find(function(x){return x.nombre===r[6];});
 if(c)c.variacion+=signo*monto;else otros+=signo*monto;if(/^AJUSTE_/.test(r[2]))ajustes+=signo*monto;
 if(!c)ambiguos++;
 });
 var listo=hasta>=fecha&&resultado.every(function(c){return c.inicial!==null;});
 resultado.forEach(function(c){if(hasta>=fecha&&c.inicial!==null)c.saldo=Math.round((c.inicial+c.variacion)*100)/100;});
 return {fecha:fecha,hasta:hasta,listo:listo,cuentas:resultado,otros:otros,ambiguos:ambiguos,ajustes:ajustes,total:listo?Math.round((resultado.reduce(function(a,c){return a+c.saldo;},0))*100)/100:null};
}
var FLORA_SALDO_FECHA_CORTE='2026-12-03';
function FLORA_saldoConsultar(hasta){
 FLORA_finFecha_(hasta);
 return FLORA_saldoCalcular_(FLORA_saldoFilas_(FLORA_saldoHoja_(),6),FLORA_saldoFilas_(FLORA_finHoja_(),16),hasta);
}
function FLORA_saldoGuardar(m){
 if(!m||m.confirmado!==true||!Array.isArray(m.importes)||m.importes.length!==2)throw new Error('Confirmá los dos saldos');
 var importes=m.importes.map(function(v){if(v===null||v===''||!Number.isFinite(Number(v))||Math.abs(Number(v))>999999999||Math.abs(Number(v)*100-Math.round(Number(v)*100))>0.00001)throw new Error('Importe inválido');return Number(v);});
 var lock=LockService.getScriptLock();if(!lock.tryLock(30000))throw new Error('Sistema ocupado');
 try{
 var h=FLORA_saldoHoja_(),rows=FLORA_saldoFilas_(h,6),ids=['FL-CJA','FL-MP'];
 var nuevas=FLORA_SALDO_NOMBRES.map(function(n,i){return [ids[i],n,i===0?'EFECTIVO':i===1?'BILLETERA':'BANCO','SI',importes[i],FLORA_SALDO_FECHA];});
 if(rows.length){
 if(rows.length<2||rows.length>3||rows.slice(0,2).some(function(r,i){return r[0]!==ids[i]||r[1]!==FLORA_SALDO_NOMBRES[i];})||(rows.length===3&&rows[2][0]!=='FL-BAN'))throw new Error('Hay cuentas existentes que requieren revisión; no se modificaron');
 if(rows.slice(0,2).every(function(r,i){return Number(r[4])===importes[i]&&FLORA_finFechaDisplay_(r[5])===FLORA_SALDO_FECHA;}))return {guardado:true};
 if(m.corregir!==true)throw new Error('La apertura ya existe. Usá corregir saldo inicial.');
 }
 h.getRange(2,1,2,6).setValues(nuevas);SpreadsheetApp.flush();
 var v=h.getRange(2,1,2,6).getValues();if(v.some(function(r,i){return r[0]!==ids[i]||Number(r[4])!==importes[i]||FLORA_finFechaDisplay_(r[5])!==FLORA_SALDO_FECHA;}))throw new Error('No se verificó la apertura');
 return {guardado:true};
 }finally{lock.releaseLock();}
}

/** Ajustes y traspasos: se conservan en el libro, fuera de ingresos y gastos. */
function FLORA_cajaRegistrar(m){
  FLORA_finLibro_();
  if(!m||m.confirmado!==true||!/^CAJ-[a-zA-Z0-9_-]{12,90}$/.test(String(m.requestId||'')))throw new Error('Confirmá la operación');
  var cuenta=String(m.cuenta||''),tipo=String(m.tipo||''),importe=Number(m.importe),motivo=FLORA_finTexto_(m.motivo,'Motivo',120),fecha=FLORA_finFecha_(m.fecha);
  if(FLORA_SALDO_NOMBRES.indexOf(cuenta)<0||['AJUSTE_POS','AJUSTE_NEG','TRASPASO'].indexOf(tipo)<0||!Number.isFinite(importe)||importe<=0||importe>999999999||Math.abs(importe*100-Math.round(importe*100))>0.00001||fecha<FLORA_SALDO_FECHA||fecha>Utilities.formatDate(new Date(),'America/Argentina/Buenos_Aires','yyyy-MM-dd'))throw new Error('Revisá los datos');
  var lock=LockService.getScriptLock();if(!lock.tryLock(30000))throw new Error('Sistema ocupado');
  try{
    var h=FLORA_finHoja_(),rs=FLORA_saldoFilas_(h,16),req=String(m.requestId),destino=cuenta==='Efectivo'?'Mercado Pago':'Efectivo';
    var specs=tipo==='TRASPASO'?[['TRASPASO_SALIDA',cuenta],['TRASPASO_ENTRADA',destino]]:[[tipo,cuenta]];
    var prev=rs.filter(function(r){return String(r[11])===req;});
    if(prev.length){if(prev.length!==specs.length||specs.some(function(s){return prev.filter(function(r){return r[2]===s[0]&&r[6]===s[1]&&Number(r[5])===importe&&String(r[4])===motivo&&FLORA_finFechaDisplay_(r[1])===fecha&&r[8]==='CONFIRMADO'&&r[9]==='CAJA';}).length!==1;}))throw new Error('Solicitud anterior inconsistente; revisar historial');return {guardado:true};}
    var saldo=FLORA_saldoCalcular_(FLORA_saldoFilas_(FLORA_saldoHoja_(),6),rs,fecha);if(!saldo.listo)throw new Error('Cargá primero los saldos iniciales');
    var marca=Utilities.formatDate(new Date(),'America/Argentina/Buenos_Aires',"yyyy-MM-dd'T'HH:mm:ss"),email=Session.getActiveUser().getEmail(),filas=specs.map(function(s){return ['FLF-'+Utilities.getUuid(),fecha,s[0],tipo==='TRASPASO'?'Movimiento entre cuentas':'Ajuste de saldo',motivo,importe,s[1],s[1]==='Efectivo'?'Efectivo':'Transferencia','CONFIRMADO','CAJA',req,req,marca,email,'',fecha.slice(0,7)];});
    var pos=h.getLastRow()+1;h.getRange(pos,1,filas.length,16).setValues(filas);SpreadsheetApp.flush();var guardadas=h.getRange(pos,1,filas.length,16).getValues();if(guardadas.some(function(r,i){return r[0]!==filas[i][0]||r[11]!==req||Number(r[5])!==importe;}))throw new Error('No se verificó el registro; reintentá la misma solicitud');
    return {guardado:true};
  }finally{lock.releaseLock();}
}
