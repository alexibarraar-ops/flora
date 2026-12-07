/** Mis pendientes: datos privados, independientes de Agenda y Finanzas. */
var FLORA_PEND_HEADERS=['PENDIENTE_ID','TIPO','TITULO','FECHA','NOTAS','ESTADO','CREADO_EN','ACTUALIZADO_EN','REQUEST_ID'];
function FLORA_pendHoja_(){
 var b=FLORA_productosPrivadosLibro_(),h=b.getSheetByName('PENDIENTES');
 if(!h){h=b.insertSheet('PENDIENTES');h.getRange(1,1,1,9).setValues([FLORA_PEND_HEADERS]);h.setFrozenRows(1);h.getRange('A1:I1').setBackground('#527359').setFontColor('#ffffff').setFontWeight('bold');h.getRange('D2:D').setNumberFormat('@');}
 if(h.getLastRow()<1)throw Error('Falta configurar PENDIENTES');
 FLORA_ventasValidarEncabezados_(h,FLORA_PEND_HEADERS,'PENDIENTES');return h;
}
function FLORA_pendFilas_(h){return h.getLastRow()>1?h.getRange(2,1,h.getLastRow()-1,9).getValues():[];}
function FLORA_pendObjeto_(r){return {id:String(r[0]),tipo:String(r[1]),titulo:String(r[2]),fecha:FLORA_agendaFecha_(r[3]),notas:String(r[4]||''),estado:String(r[5]),version:String(r[7])};}
function FLORA_pendValidar_(m){
 if(!m)throw Error('Faltan datos');
 var tipo=String(m.tipo||''),titulo=String(m.titulo||'').trim(),fecha=String(m.fecha||''),notas=String(m.notas||'').trim();
 if(['TAREA','VENCIMIENTO','NOTA'].indexOf(tipo)<0||!titulo||titulo.length>140||notas.length>1000||/^[=+@-]/.test(titulo)||/^[=+@-]/.test(notas))throw Error('Revisá el título y las notas.');
 if(fecha)FLORA_finFecha_(fecha);
 if(tipo==='VENCIMIENTO'&&!fecha)throw Error('Elegí la fecha del vencimiento.');
 return {tipo:tipo,titulo:titulo,fecha:fecha,notas:notas};
}
function FLORA_pendListar(){
 FLORA_productosPrivadosLibro_();var l=LockService.getScriptLock();if(!l.tryLock(10000))throw Error('Intentá nuevamente.');
 try{return {hoy:Utilities.formatDate(new Date(),'America/Argentina/Buenos_Aires','yyyy-MM-dd'),items:FLORA_pendFilas_(FLORA_pendHoja_()).filter(function(r){return r[0]&&r[5]!=='ARCHIVADO';}).map(FLORA_pendObjeto_)};}finally{l.releaseLock();}
}
function FLORA_pendGuardar(m){
 FLORA_productosPrivadosLibro_();var d=FLORA_pendValidar_(m),l=LockService.getScriptLock();if(!l.tryLock(10000))throw Error('Intentá nuevamente.');
 try{
 var h=FLORA_pendHoja_(),rs=FLORA_pendFilas_(h),i=rs.findIndex(function(r){return r[0]===m.id;}),now=new Date().toISOString(),req=String(m.requestId||'');
 if(!/^[A-Za-z0-9_-]{12,100}$/.test(req))throw Error('Solicitud inválida');
 var prev=rs.find(function(r){return String(r[8])===req;});
 if(prev){var p=FLORA_pendObjeto_(prev);if((m.id&&p.id!==m.id)||p.tipo!==d.tipo||p.titulo!==d.titulo||p.fecha!==d.fecha||p.notas!==d.notas)throw Error('Solicitud ya utilizada');return p;}
 if(m.id){if(i<0||rs[i][5]==='ARCHIVADO')throw Error('No se encontró el pendiente');if(String(rs[i][7])!==String(m.version))throw Error('El pendiente cambió. Actualizá la lista.');}
 var r=m.id?rs[i].slice():['FLP-'+Utilities.getUuid(),'','','','','PENDIENTE',now,now,req];
 r[1]=d.tipo;r[2]=d.titulo;r[3]=d.fecha;r[4]=d.notas;r[7]=now;r[8]=req;
 var pos=m.id?i+2:h.getLastRow()+1;h.getRange(pos,4).setNumberFormat('@');h.getRange(pos,7,1,2).setNumberFormat('@');h.getRange(pos,1,1,9).setValues([r]);SpreadsheetApp.flush();
 return FLORA_pendObjeto_(h.getRange(pos,1,1,9).getValues()[0]);
 }finally{l.releaseLock();}
}
function FLORA_pendEstado(m){
 FLORA_productosPrivadosLibro_();if(!m||['PENDIENTE','HECHO','ARCHIVADO'].indexOf(m.estado)<0)throw Error('Estado inválido');
 var l=LockService.getScriptLock();if(!l.tryLock(10000))throw Error('Intentá nuevamente.');
 try{var h=FLORA_pendHoja_(),rs=FLORA_pendFilas_(h),i=rs.findIndex(function(r){return r[0]===m.id;});if(i<0)throw Error('No se encontró el pendiente');var r=rs[i];if(r[5]===m.estado)return {ok:true};if(r[5]==='ARCHIVADO'||String(r[7])!==String(m.version))throw Error('El pendiente cambió. Actualizá la lista.');r[5]=m.estado;r[7]=new Date().toISOString();h.getRange(i+2,1,1,9).setValues([r]);SpreadsheetApp.flush();return {ok:true};}finally{l.releaseLock();}
}
