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
  return h.getRange(2,1,n-1,FLORA_AGENDA_HEADERS.length).getValues().filter(function(r){return r[0];}).map(function(r){return {id:String(r[0]),fecha:FLORA_agendaFecha_(r[1]),hora:FLORA_agendaHora_(r[2]),cliente:String(r[4]||''),servicio:String(r[5]||''),senia:Number(r[6]||0),estado:String(r[7]||'PENDIENTE'),notas:String(r[8]||''),version:FLORA_agendaVersion_(r)};}).sort(function(a,b){return (a.fecha+' '+a.hora).localeCompare(b.fecha+' '+b.hora);});
}
function FLORA_agendaGuardar(m){
  if(!m) throw new Error('Faltan los datos del turno');
  var fecha=String(m.fecha||''), hora=String(m.hora||''), cliente=String(m.cliente||'').trim(), servicio=String(m.servicio||'').trim();
  FLORA_finFecha_(fecha);
  if(!/^([01]\d|2[0-3]):[0-5]\d$/.test(hora)) throw new Error('Ingresá una hora válida');
  if(!cliente || cliente.length>120) throw new Error('Ingresá el nombre del cliente');
  if(['Revolución solar','Terapia floral','Terapia floral con gotero','Terapia floral sin gotero','Tarot'].indexOf(servicio)<0) throw new Error('Ingresá el servicio');
  var senia=0;

  var notas=String(m.notas||'').trim(); if(notas.length>500) throw new Error('Las notas no pueden superar 500 caracteres');
  var estado='PENDIENTE';
  var requestId=String(m.requestId||''); if(!requestId || requestId.length>100) throw new Error('Solicitud inválida');
  var lock=LockService.getScriptLock(); if(!lock.tryLock(30000)) throw new Error('Sistema ocupado. Intentá de nuevo.');
  try{
    var h=FLORA_agendaHoja_(), n=h.getLastRow();
    if(n>1){var filas=h.getRange(2,1,n-1,12).getValues();var anterior=filas.find(function(r){return String(r[9])===requestId;});if(anterior){if(FLORA_agendaFecha_(anterior[1])!==fecha||FLORA_agendaHora_(anterior[2])!==hora||String(anterior[4])!==cliente||String(anterior[5])!==servicio||String(anterior[8]||'')!==notas)throw new Error('Solicitud ya usada con otros datos');return {id:String(anterior[0]),duplicado:true};}FLORA_agendaConflicto_(filas,fecha,hora,'');}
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
    for(var i=0;i<ids.length;i++) if(String(ids[i][0])===String(id)){var filas=h.getRange(2,1,n-1,12).getValues(),r=filas[i];if(estado==='PENDIENTE'||estado==='CONFIRMADO')FLORA_agendaConflicto_(filas,FLORA_agendaFecha_(r[1]),FLORA_agendaHora_(r[2]),String(id));h.getRange(i+2,8).setValue(estado);SpreadsheetApp.flush();return {ok:true};}
    throw new Error('No se encontró el turno');
  } finally {lock.releaseLock();}
}

function FLORA_agendaHora_(v){
 if(Object.prototype.toString.call(v)==='[object Date]')return Utilities.formatDate(v,'America/Argentina/Buenos_Aires','HH:mm');
 if(typeof v==='number'&&v>=0&&v<1){var min=Math.round(v*1440)%1440;return ('0'+Math.floor(min/60)).slice(-2)+':'+('0'+min%60).slice(-2);}
 var m=String(v||'').match(/^(\d{1,2}):(\d{2})(?::\d{2})?$/);return m?('0'+m[1]).slice(-2)+':'+m[2]:String(v||'');
}
function FLORA_agendaConflicto_(filas,fecha,hora,excluir){
 if(filas.some(function(r){return r[0]&&String(r[0])!==excluir&&String(r[7]).toUpperCase()!=='CANCELADO'&&FLORA_agendaFecha_(r[1])===fecha&&FLORA_agendaHora_(r[2])===hora;}))throw new Error('Ya hay un turno a las '+hora+' de ese día. Elegí otro horario.');
}
function FLORA_agendaVersion_(r){return JSON.stringify([FLORA_agendaFecha_(r[1]),FLORA_agendaHora_(r[2]),String(r[4]||''),String(r[5]||''),String(r[7]||''),String(r[8]||'')]);}
function FLORA_agendaEditar(m){
 if(!m||!m.id)throw new Error('Turno inválido');
 var fecha=FLORA_finFecha_(m.fecha),hora=String(m.hora||''),cliente=String(m.cliente||'').trim(),servicio=String(m.servicio||''),notas=String(m.notas||'').trim();
 if(!/^([01]\d|2[0-3]):[0-5]\d$/.test(hora)||!cliente||cliente.length>120||['Revolución solar','Terapia floral','Terapia floral con gotero','Terapia floral sin gotero','Tarot'].indexOf(servicio)<0||notas.length>500)throw new Error('Revisá los datos');
 var lock=LockService.getScriptLock();if(!lock.tryLock(30000))throw new Error('Sistema ocupado');
 try{
 var h=FLORA_agendaHoja_(),filas=h.getLastRow()>1?h.getRange(2,1,h.getLastRow()-1,12).getValues():[],i=filas.findIndex(function(r){return String(r[0])===String(m.id);});
 if(i<0)throw new Error('Turno inexistente');
 var r=filas[i],nuevo=r.slice();
 if(['PENDIENTE','CONFIRMADO'].indexOf(String(r[7]))<0)throw new Error('Solo se editan turnos pendientes o confirmados');
 nuevo[1]=fecha;nuevo[2]=hora;nuevo[4]=cliente;nuevo[5]=servicio;nuevo[8]=notas;
 if(FLORA_agendaVersion_(nuevo)===FLORA_agendaVersion_(r))return {id:m.id,guardado:true};
 if(m.version!==FLORA_agendaVersion_(r))throw new Error('El turno cambió. Actualizá la agenda.');
 FLORA_agendaConflicto_(filas,fecha,hora,String(m.id));
 if(String(r[4])!==cliente){nuevo[3]='';var cs=FLORA_productosPrivadosLibro_().getSheetByName('CLIENTES');if(cs&&cs.getLastRow()>1){var match=cs.getRange(2,1,cs.getLastRow()-1,2).getValues().find(function(x){return String(x[1]).trim().toLowerCase()===cliente.toLowerCase();});if(match)nuevo[3]=String(match[0]);}}
 h.getRange(i+2,1,1,12).setValues([nuevo]);SpreadsheetApp.flush();
 if(FLORA_agendaVersion_(h.getRange(i+2,1,1,12).getValues()[0])!==FLORA_agendaVersion_(nuevo))throw new Error('No se verificó el cambio; revisá la agenda');
 return {id:m.id,guardado:true};
 }finally{lock.releaseLock();}
}
