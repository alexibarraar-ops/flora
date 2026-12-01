/** Módulo Agenda: escribe solo en AGENDA; no usa Finanzas. */
var FLORA_AGENDA_HEADERS = ['AGENDA_ID','FECHA','HORA','CLIENTE_ID','CLIENTE_NOMBRE','SERVICIO','SENIA','ESTADO','NOTAS','REQUEST_ID','CREADO_EN','REGISTRADO_POR'];
function FLORA_agendaValidarAcceso_(){ FLORA_productosPrivadosLibro_(); }
function FLORA_agendaHoja_(){
  var hoja=FLORA_productosPrivadosLibro_().getSheetByName('AGENDA');
  if(!hoja) throw new Error('Falta la hoja AGENDA');
  var actual=hoja.getRange(1,1,1,FLORA_AGENDA_HEADERS.length).getValues()[0];
  for(var i=0;i<FLORA_AGENDA_HEADERS.length;i++) if(String(actual[i]||'')!==FLORA_AGENDA_HEADERS[i]) throw new Error('Encabezados incompatibles en AGENDA');
  return hoja;
}
function FLORA_agendaFecha_(v){
  if(Object.prototype.toString.call(v)==='[object Date]') return Utilities.formatDate(v,'America/Argentina/Buenos_Aires','yyyy-MM-dd');
  return String(v||'');
}
function FLORA_agendaListar(){
  var h=FLORA_agendaHoja_(), n=h.getLastRow();
  if(n<2) return [];
  return h.getRange(2,1,n-1,FLORA_AGENDA_HEADERS.length).getValues().filter(function(r){return r[0];}).map(function(r){return {id:String(r[0]),fecha:FLORA_agendaFecha_(r[1]),hora:String(r[2]||''),cliente:String(r[4]||''),servicio:String(r[5]||''),senia:Number(r[6]||0),estado:String(r[7]||'PENDIENTE'),notas:String(r[8]||'')};}).sort(function(a,b){return (a.fecha+' '+a.hora).localeCompare(b.fecha+' '+b.hora);});
}
function FLORA_agendaGuardar(m){
  if(!m) throw new Error('Faltan los datos del turno');
  var fecha=String(m.fecha||''), hora=String(m.hora||''), cliente=String(m.cliente||'').trim(), servicio=String(m.servicio||'').trim();
  if(!/^\d{4}-\d{2}-\d{2}$/.test(fecha) || isNaN(new Date(fecha+'T12:00:00Z').getTime())) throw new Error('Ingresá una fecha válida');
  if(!/^([01]\d|2[0-3]):[0-5]\d$/.test(hora)) throw new Error('Ingresá una hora válida');
  if(!cliente || cliente.length>120) throw new Error('Ingresá el nombre del cliente');
  if(!servicio || servicio.length>120) throw new Error('Ingresá el servicio');
  var senia=Number(String(m.senia||'0').replace(',','.'));
  if(!Number.isFinite(senia) || senia<0) throw new Error('La seña debe ser cero o un importe válido');
  var notas=String(m.notas||'').trim(); if(notas.length>500) throw new Error('Las notas no pueden superar 500 caracteres');
  var estado='PENDIENTE';
  var requestId=String(m.requestId||''); if(!requestId || requestId.length>100) throw new Error('Solicitud inválida');
  var lock=LockService.getScriptLock(); if(!lock.tryLock(30000)) throw new Error('Sistema ocupado. Intentá de nuevo.');
  try{
    var h=FLORA_agendaHoja_(), n=h.getLastRow();
    if(n>1){var ids=h.getRange(2,10,n-1,1).getValues(); for(var i=0;i<ids.length;i++) if(String(ids[i][0])===requestId) return {id:'DUPLICADO',duplicado:true};}
    var libro=FLORA_productosPrivadosLibro_(), clientes=libro.getSheetByName('CLIENTES'), clienteId='';
    if(clientes && clientes.getLastRow()>1){var cs=clientes.getRange(2,1,clientes.getLastRow()-1,2).getValues(); for(var j=0;j<cs.length;j++) if(String(cs[j][1]||'').trim().toLowerCase()===cliente.toLowerCase()){clienteId=String(cs[j][0]||'');break;}}
    var id='FAG-'+Utilities.getUuid();
    h.appendRow([id,fecha,hora,clienteId,cliente,servicio,senia,estado,notas,requestId,new Date(),Session.getActiveUser().getEmail()||'']);
    SpreadsheetApp.flush();
    return {id:id,duplicado:false};
  } finally {lock.releaseLock();}
}

function FLORA_agendaCambiarEstado(id, estado){
  var permitidos=['PENDIENTE','CONFIRMADO','REALIZADO','CANCELADO'];
  if(permitidos.indexOf(String(estado))<0) throw new Error('Estado inválido');
  var lock=LockService.getScriptLock(); if(!lock.tryLock(30000)) throw new Error('Sistema ocupado. Intentá de nuevo.');
  try{
    var h=FLORA_agendaHoja_(), n=h.getLastRow();
    if(n<2) throw new Error('No se encontró el turno');
    var ids=h.getRange(2,1,n-1,1).getValues();
    for(var i=0;i<ids.length;i++) if(String(ids[i][0])===String(id)){h.getRange(i+2,8).setValue(estado);SpreadsheetApp.flush();return {ok:true};}
    throw new Error('No se encontró el turno');
  } finally {lock.releaseLock();}
}
