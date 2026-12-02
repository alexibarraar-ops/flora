/** Flora OS · Finanzas privadas. Solo usuarios con acceso a FLORA_OS_DB. */
var FLORA_FIN_HEADERS = ['MOVIMIENTO_ID','FECHA','TIPO','CATEGORIA','DETALLE','IMPORTE','CUENTA','MEDIO_PAGO','ESTADO','ORIGEN','REFERENCIA_ID','REQUEST_ID','CREADO_EN','REGISTRADO_POR','OBSERVACIONES','MES'];
function FLORA_finLibro_() { return FLORA_productosPrivadosLibro_(); }
function FLORA_finHoja_() {
  var hoja = FLORA_finLibro_().getSheetByName('FINANZAS_MOVIMIENTOS');
  if (!hoja) throw new Error('Falta FINANZAS_MOVIMIENTOS');
  var headers = hoja.getRange(1,1,1,16).getValues()[0];
  if (FLORA_FIN_HEADERS.some(function(h,i){return headers[i]!==h;})) throw new Error('Columnas financieras incompatibles');
  return hoja;
}
function FLORA_finFecha_(s) {
  if (typeof s!=='string' || !/^\d{4}-\d{2}-\d{2}$/.test(s)) throw new Error('Fecha inválida');
  var d = new Date(s+'T12:00:00Z');
  if (isNaN(d.getTime()) || d.toISOString().slice(0,10)!==s) throw new Error('Fecha inválida');
  return s;
}
function FLORA_finTexto_(v, campo, max) {
  if (typeof v!=='string' || !v.trim() || v.trim().length>max) throw new Error(campo+' obligatorio o demasiado largo');
  var s=v.trim();
  if (/^[=+@\-]/.test(s)) s="'"+s;
  return s;
}
function FLORA_finLista_(tipo) {
  var opciones={
    INGRESO:['Otro ingreso','Aporte al negocio','Reintegro'],
    COMPRA:['Materias primas','Envases y etiquetas','Productos para reventa','Packaging','Otros insumos'],
    GASTO:['Alquiler y servicios','Transporte','Publicidad','Herramientas','Honorarios','Impuestos y comisiones','Otros gastos'],
    RETIRO:['Retiro Lucy']
  };
  return opciones[tipo]||null;
}
function FLORA_finValidar_(m) {
  if (!m || m.confirmado!==true) throw new Error('Confirmá el movimiento antes de guardar');
  var tipo=String(m.tipo||''); var opciones=FLORA_finLista_(tipo);
  if (!opciones || opciones.indexOf(m.categoria)<0) throw new Error('Tipo o categoría inválidos');
  var fecha=FLORA_finFecha_(m.fecha);
  var importe=Number(m.importe);
  if (!isFinite(importe)||importe<=0||importe>999999999||Math.abs(Math.round(importe*100)-importe*100)>0.00001) throw new Error('Importe inválido');
  var detalle=FLORA_finTexto_(m.detalle,'Detalle',120);
  var cuenta=FLORA_finTexto_(m.cuenta,'Cuenta',60);
  var medio=FLORA_finTexto_(m.medioPago,'Medio de pago',40);
  if (!((medio==='Efectivo'&&cuenta==='Efectivo')||(medio==='Transferencia'&&cuenta==='Mercado Pago'))) throw new Error('Elegí Efectivo o Mercado Pago');
  if (!/^[a-zA-Z0-9_-]{12,100}$/.test(String(m.requestId||''))) throw new Error('Identificador inválido');
  return {fecha:fecha,tipo:tipo,categoria:m.categoria,detalle:detalle,importe:importe,cuenta:cuenta,medio:medio,requestId:m.requestId};
}
function FLORA_finFechaDisplay_(valor) {
  if (Object.prototype.toString.call(valor)==='[object Date]') return Utilities.formatDate(valor,'America/Argentina/Buenos_Aires','yyyy-MM-dd');
  return String(valor);
}
function FLORA_finConsultar(mes) {
  var mesActual=Utilities.formatDate(new Date(),'America/Argentina/Buenos_Aires','yyyy-MM');
  mes=mes||mesActual;
  if (!/^\d{4}-\d{2}$/.test(mes)) throw new Error('Mes inválido');
  var hoja=FLORA_finHoja_();
  var rows=hoja.getLastRow()>1?hoja.getRange(2,1,hoja.getLastRow()-1,16).getValues():[];
  var items=rows.filter(function(r){return r[0] && FLORA_finFechaDisplay_(r[1]).slice(0,7)===mes && r[8]==='CONFIRMADO';}).map(function(r){return {id:String(r[0]),fecha:FLORA_finFechaDisplay_(r[1]),origen:String(r[9]),tipo:String(r[2]),categoria:String(r[3]),detalle:String(r[4]),importe:Number(r[5]),cuenta:String(r[6]),medioPago:String(r[7]),version:FLORA_finVersion_(r),referencia:String(r[10])};});
  var resumen={ingresos:0,compras:0,gastos:0,retiros:0,resultado:0,flujo:0};
  items.forEach(function(m){if(m.tipo==='INGRESO')resumen.ingresos+=m.importe; else if(m.tipo==='COMPRA')resumen.compras+=m.importe;else if(m.tipo==='GASTO')resumen.gastos+=m.importe;else if(m.tipo==='RETIRO')resumen.retiros+=m.importe;});
  resumen.resultado=resumen.ingresos-resumen.compras-resumen.gastos;
  resumen.flujo=resumen.resultado-resumen.retiros;
  return {mes:mes,movimientos:items.reverse(),resumen:resumen,modo:'REAL',aviso:'No incluye saldo inicial ni cobranzas de Ventas que todavía no estén integradas.'};
}
function FLORA_finRegistrar(m) {
  var dato=FLORA_finValidar_(m);
  var lock=LockService.getScriptLock();
  if(!lock.tryLock(30000)) throw new Error('Sistema ocupado. Intentá de nuevo.');
  try {
    var hoja=FLORA_finHoja_(); var rows=hoja.getLastRow()>1?hoja.getRange(2,1,hoja.getLastRow()-1,16).getValues():[];
    var repetidos=rows.filter(function(r){return String(r[11])===dato.requestId;});
    if(repetidos.length){
      var r=repetidos[0];
      if(FLORA_finFechaDisplay_(r[1])!==dato.fecha||String(r[2])!==dato.tipo||String(r[3])!==dato.categoria||String(r[4])!==dato.detalle||Number(r[5])!==dato.importe||String(r[6])!==dato.cuenta||String(r[7])!==dato.medio) throw new Error('Identificador usado para otro movimiento');
      return {guardado:true,duplicado:true,id:String(r[0]),requestId:dato.requestId};
    }
    var now=new Date();var marca=Utilities.formatDate(now,'America/Argentina/Buenos_Aires',"yyyy-MM-dd'T'HH:mm:ss");
    var id='FLF-'+Utilities.getUuid(); var email=Session.getActiveUser().getEmail();
    hoja.appendRow([id,dato.fecha,dato.tipo,dato.categoria,dato.detalle,dato.importe,dato.cuenta,dato.medio,'CONFIRMADO','MANUAL','',dato.requestId,marca,email,'',dato.fecha.slice(0,7)]);
    SpreadsheetApp.flush();
    var ultimo=hoja.getRange(hoja.getLastRow(),1,1,16).getValues()[0];
    if(ultimo[0]!==id||ultimo[11]!==dato.requestId) throw new Error('No se pudo verificar el guardado');
    return {guardado:true,duplicado:false,id:id,requestId:dato.requestId};
  } finally {lock.releaseLock();}
}

/** Anula un movimiento manual sin borrarlo de la auditoría. */
function FLORA_finAnular(id) {
  if (typeof id!=='string' || !/^FLF-[a-f0-9-]{36}$/.test(id)) throw new Error('Movimiento inválido');
  var lock=LockService.getScriptLock();
  if (!lock.tryLock(30000)) throw new Error('Sistema ocupado. Reintentá.');
  try {
    var hoja=FLORA_finHoja_();
    var rows=hoja.getLastRow()>1?hoja.getRange(2,1,hoja.getLastRow()-1,16).getValues():[];
    var pos=rows.findIndex(function(r){return String(r[0])===id;});
    if(pos<0) throw new Error('Movimiento inexistente');
    var fila=rows[pos];
    if(String(fila[9])!=='MANUAL') throw new Error('Solo se pueden eliminar movimientos manuales');
    if(String(fila[8])==='ANULADO') return {anulado:true,duplicado:true,id:id};
    if(String(fila[8])!=='CONFIRMADO') throw new Error('Estado no permitido');
    var fecha=Utilities.formatDate(new Date(),'America/Argentina/Buenos_Aires',"yyyy-MM-dd'T'HH:mm:ss");
    var correo=Session.getActiveUser().getEmail();
    hoja.getRange(pos+2,9).setValue('ANULADO');
    hoja.getRange(pos+2,15).setValue(String(fila[14]||'')+' | Anulado '+fecha+' por '+correo);
    SpreadsheetApp.flush();
    if(String(hoja.getRange(pos+2,9).getValue())!=='ANULADO') throw new Error('No se verificó la anulación');
    return {anulado:true,duplicado:false,id:id};
  } finally {lock.releaseLock();}
}

function FLORA_finVersion_(r){return JSON.stringify([FLORA_finFechaDisplay_(r[1]),String(r[2]),String(r[3]),String(r[4]),Number(r[5]),String(r[6]),String(r[7]),String(r[14]||'')]);}
function FLORA_finEditar(m){
  if(!m||!/^FLF-[a-f0-9-]{36}$/.test(String(m.id||'')))throw new Error('Movimiento inválido');
  var lock=LockService.getScriptLock();if(!lock.tryLock(30000))throw new Error('Sistema ocupado');
  try{
    var h=FLORA_finHoja_(),rs=FLORA_saldoFilas_(h,16),i=rs.findIndex(function(r){return r[0]===m.id;});
    if(i<0)throw new Error('Movimiento inexistente');
    var r=rs[i];if(r[9]!=='MANUAL'||r[8]!=='CONFIRMADO')throw new Error('Solo movimientos manuales confirmados. Las ventas se editan desde Ventas.');
    m.requestId=String(r[11]);var d=FLORA_finValidar_(m);
    if(d.tipo!==r[2])throw new Error('No se puede cambiar el tipo del movimiento');
    var nuevo=r.slice();nuevo[1]=d.fecha;nuevo[3]=d.categoria;nuevo[4]=d.detalle;nuevo[5]=d.importe;nuevo[6]=d.cuenta;nuevo[7]=d.medio;nuevo[15]=d.fecha.slice(0,7);
    if(FLORA_finVersion_(nuevo)===FLORA_finVersion_(r))return {guardado:true};
    if(m.version!==FLORA_finVersion_(r))throw new Error('El movimiento cambió. Actualizá el listado.');
    nuevo[14]=String(r[14]||'')+' | Edición '+Utilities.formatDate(new Date(),'America/Argentina/Buenos_Aires','yyyy-MM-dd HH:mm:ss')+' por '+Session.getActiveUser().getEmail()+' | Antes: '+JSON.stringify([FLORA_finFechaDisplay_(r[1]),r[3],r[4],r[5],r[6],r[7]]);
    h.getRange(i+2,1,1,16).setValues([nuevo]);SpreadsheetApp.flush();
    if(FLORA_finVersion_(h.getRange(i+2,1,1,16).getValues()[0])!==FLORA_finVersion_(nuevo))throw new Error('No se verificó la edición; revisá el movimiento');
    return {guardado:true};
  }finally{lock.releaseLock();}
}
